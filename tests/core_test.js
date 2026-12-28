// Smoke test for the Core block in index.html, using a small made-up table (no real sheet data).
// Run: node tests/core_test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
// Tests the normal app (index.html) and the beta (beta/index.html), whichever exist.
const eq = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);
for (const file of ['index.html', 'beta/index.html']) {
const full = path.join(__dirname, '..', file);
if (!fs.existsSync(full)) continue;
const html = fs.readFileSync(full, 'utf8');
const src = html.match(/<script id="core">([\s\S]*?)<\/script>/)[1];
const ctx = { module: { exports: {} } };
vm.runInNewContext(src, ctx);
const Core = ctx.module.exports;

// codes
eq(['jz7808', 'IF9482-S', ' KK3581 ', 'JZ 7808', '.'].map(Core.normalizeCode), ['JZ7808', 'IF9482', 'KK3581', 'JZ7808', '']);

// data: CSV and Apps Script JSON
const csv = 'Location:,Dept:,Codes\nL-001,Women,JZ7808,IF9482-S\n,,KK3581\n\nL-002,,JZ7808\nL-002,Men,AB1234\n';
const idx = Core.buildIndex(Core.compactRows(Core.parseData(csv)));
eq(idx.byCode.JZ7808, [{ loc: 'L-001', dept: 'Women' }, { loc: 'L-002', dept: 'Men' }]);
eq(idx.byCode.KK3581, [{ loc: 'L-001', dept: 'Women' }]);
eq(idx.codeCount, 4);
eq(Core.parseData('{"ok":true,"rows":[["L-001","W","JZ7808"]]}'), [['L-001', 'W', 'JZ7808']]);
assert.throws(() => Core.parseData('<html>'), e => e.code === 'html');
assert.throws(() => Core.parseData('{"ok":false,"error":"x"}'), e => e.code === 'apps-script');
assert.match(Core.sourceToUrl('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit#gid=0').url, /gviz\/tq\?tqx=out:csv/);

// OCR text -> candidates
const top = s => { const c = Core.extractCandidates(s, idx)[0]; return c && c.code + ':' + c.cls; };
eq(top('ART JZ7808 SIZE M'), 'JZ7808:strong');
eq(top('JZ78O8'), 'JZ7808:strong');          // O read as 0
eq(top('JZ 7808'), 'JZ7808:weak');           // joined
eq(top('ZZ9999'), 'ZZ9999:unknown');
eq(Core.similarCodes(idx, 'JZ7809'), ['JZ7808']);
// one extra character on a sheet code ("KNG6105" for KN6105 in the logs) is shown; one wrong letter stays "similar"
{
  eq(['JZG7808', 'JZ7S808', 'KKE3581'].map(top), ['JZ7808:weak', 'JZ7808:weak', 'KK3581:weak']);
  eq(['JX7808', 'JQ7808'].map(top), ['JZ7808:fuzzy', 'JZ7808:fuzzy']);   // one wrong letter: still only "similar", never shown
}

// live rule: latest sheet read wins; a not-in-sheet read needs two in a row to replace it
const f = new Core.ScanFilter(), c = s => Core.extractCandidates(s, idx);
eq(f.push(c('JZ7808')).result, { code: 'JZ7808', found: true });
eq(f.push(c('KK3581')).result, { code: 'KK3581', found: true });
eq(f.push(c('ZZ9999')).result.code, 'KK3581');
eq(f.push(c('ZZ9999')).result, { code: 'ZZ9999', found: false });

// barcodes: 13 digits always, sized row wins over the blank-size duplicate, UPC-A padded, junk skipped
eq(['4003427036597', '885652012515', '0885652012515', '12345', ''].map(Core.barcodeKey), ['4003427036597', '0885652012515', '0885652012515', '', '']);
const bix = Core.buildBarcodeIndex([['JZ7808', '4066748000001', ''], ['JZ7808', '4066748000001', '7-'], ['JZ7808', '4066748000001', ''],
  ['ga3309', '885652016810', ''], ['19310', '4003427036597', '6-'], ['KK3581', '', 'XL']]);
eq(bix.get('4066748000001'), { code: 'JZ7808', size: '7-' });
eq(bix.get('0885652016810'), { code: 'GA3309', size: '' });
eq(bix.get('4003427036597'), { code: '19310', size: '6-' });
eq(bix.size, 3);

// tracker: a barcode result keeps its size; a later text read of the same code does not replace it
const tr = new Core.RegionTracker(), reg = tr.update([{ x: 0.1, y: 0.1, w: 0.3, h: 0.2, score: 10 }])[0];
tr.barcode.box = { x: 0.5, y: 0.5, w: 0, h: 0 };
assert.ok(tr.report(tr.barcode, 0, [{ code: 'JZ7808', cls: 'strong', inSheet: true, ean: '4066748000001', size: '7-' }], null, 1000));
assert.ok(!tr.report(reg, 0, c('JZ7808'), null, 1100));
eq(tr.visible(1200).map(r => [r.code, r.size, r.trackId]), [['JZ7808', '7-', 'barcode']]);
assert.ok(tr.report(tr.barcode, 0, [{ code: 'JZ7808', cls: 'strong', inSheet: true, ean: '4066748000002', size: '8-' }], null, 1300));   // other size, same item
eq(tr.visible(1400).map(r => r.size), ['8-']);

// image pipeline: six hollow "letters" (dark outlines) on white, both modes, straight and tilted
const W = 120, H = 60, data = new Uint8ClampedArray(W * H * 4).fill(255);
for (let k = 0; k < 6; k++) for (let y = 20; y < 40; y++) for (let x = 10 + k * 18; x < 22 + k * 18; x++) {
  if (y > 21 && y < 38 && x > 11 + k * 18 && x < 20 + k * 18) continue;
  const p = (y * W + x) * 4; data[p] = data[p + 1] = data[p + 2] = 20;
}
for (const mode of ['adaptive', 'masked']) {
  const pre = Core.preprocess({ data, width: W, height: H }, { mode, offset: 20, flat: true });
  assert.strictEqual(pre.data.length, W * H);
  assert.ok(pre.boxes.length >= 6, mode + ' finds the letters');
  for (const a of [0, 90, 30]) { const r = Core.prepareRotation(pre, a); assert.strictEqual(r.data.length, r.width * r.height); }
}
// one tag found as two labels (e.g. its text block and its barcode block): reading the same code from both must
// keep ONE result and not show it as new again and again.
{
  const t2 = new Core.RegionTracker(), regs = t2.update([{ x: 0.1, y: 0.1, w: 0.3, h: 0.15, score: 10 }, { x: 0.1, y: 0.3, w: 0.3, h: 0.15, score: 9 }]);
  assert.ok(t2.report(regs[0], 0, c('JZ7808'), null, 1000), 'first read is new');
  eq([1100, 1200, 1300, 1400].map((t, i) => t2.report(regs[i % 2 ? 0 : 1], 0, c('JZ7808'), null, t)), [false, false, false, false]);
  eq(t2.visible(1500).map(r => r.code), ['JZ7808']);
  assert.ok(t2.report(regs[0], 0, c('KK3581'), null, 1600), 'a different code on the tag is new');   // ... and replaces it
  eq(t2.visible(1700).map(r => r.code), ['KK3581']);
  assert.ok(!t2.report(t2.center, 0, c('KK3581'), null, 1800));   // the centre fallback reading the same code changes nothing
}
// label choice: a label as long as a code line (11-13 letters) goes first, bits of print wait, no label = no read
if (Core.codeFit) {
  const codeLabel = { x: 0.55, y: 0.6, w: 0.36, h: 0.1, size: 0.03, score: 12 }, logo = { x: 0.4, y: 0.42, w: 0.18, h: 0.08, size: 0.03, score: 30 };
  assert.ok(Core.codeFit(codeLabel, 0.5) > 0.9 && Core.codeFit(logo, 0.5) < 0.05);
  const t3 = new Core.RegionTracker(), is = (t, b) => !!t && t.box === b;
  for (let i = 0; i < 5; i++) { t3.update([logo, codeLabel]); const p = t3.pick(); assert.ok(is(p, codeLabel), 'code-sized label first'); t3.report(p, 0, [], [], 1000 + i); }
  t3.update([logo, codeLabel]); assert.strictEqual(t3.pick().kind, 'center', 'every 6th read is the middle');
  const none = new Core.RegionTracker(), seen = [];
  for (let i = 0; i < 24; i++) { none.update([]); const p = none.pick(); seen.push(p ? p.kind : '-'); }
  eq([seen.filter(x => x === 'center').length, seen.indexOf('center')], [2, 11]);                        // no label: safety reads only
  const tiny = new Core.RegionTracker(), got = [];
  for (let i = 0; i < 18; i++) { tiny.update([logo]); const p = tiny.pick(); got.push(p ? p.kind : '-'); }
  eq([got.filter(x => x === 'region').length, got.filter(x => x === 'center').length], [4, 2]);         // only bits of print: every 3rd picture
  tiny.update([]); assert.strictEqual(tiny.pick(), null, 'a label from the picture before is not read');
}
// a text misread of the code a barcode just gave (one character off, not in the table) is held back until read twice
if (Core.RegionTracker.prototype.dropMisreads) {
  const unk = x => [{ code: x, cls: 'unknown', inSheet: false }], bar = [{ code: 'JZ7808', cls: 'strong', inSheet: true, ean: '4066748000001', size: 'M' }];
  const mk = () => { const t = new Core.RegionTracker(); return [t, t.update([{ x: 0.1, y: 0.1, w: 0.36, h: 0.1, size: 0.03, score: 10 }])[0]]; };
  let [t4, r4] = mk(); t4.report(t4.barcode, 0, bar, null, 1000);
  assert.ok(!t4.report(r4, 0, unk('JZ7806'), null, 1200)); eq(t4.visible(1300).map(r => r.code), ['JZ7808']);
  assert.ok(t4.report(r4, 0, unk('JZ7806'), null, 1500), 'read twice: shown');
  [t4, r4] = mk(); t4.report(t4.barcode, 0, bar, null, 1000); assert.ok(t4.report(r4, 0, unk('JA1234'), null, 1200), 'a really different code is shown');
  [t4, r4] = mk(); t4.report(r4, 0, unk('JZ7806'), null, 900); t4.report(t4.barcode, 0, bar, null, 1000); eq(t4.visible(1100).map(r => r.code), ['JZ7808']);   // misread came first
}
// new-tag detection adapts to the phone: with a shaky hand (holding ~15-25, moving ~45-70) it still finds the settle
if (Core.ViewDetector) {
  const vd = new Core.ViewDetector(); let t = 0, settles = 0;
  const feed = ds => ds.forEach(d => { t += 300; if (vd.push(d, t).settled) settles++; });
  feed([255, 50, 60, 45, 55, 20, 18, 22, 25, 15]);            // first tag: moving, then held (warming up on fixed levels)
  feed([60, 70, 55, 48, 65, 18, 22, 16, 24, 19, 21]);         // second tag: moving, then held
  assert.ok(settles >= 2, 'one settle per tag');
  const lv = vd.levels(); assert.ok(lv.move > 30 && lv.settle >= 15 && lv.settle < 30, JSON.stringify(lv));
  assert.ok(t - vd.lastMoveAt <= 1800 && t - vd.lastMoveAt >= 1500);   // last big move was ~6 frames ago
}
// upside-down tags: a sharp nonsense read asks for the opposite angle next; at most once per 1.5 s; not while sticky
if (Core.LiveScheduler.prototype.flipNext) {
  const sc = new Core.LiveScheduler();
  eq(sc.next([]).angle, 0);
  eq(sc.flipNext(0, 1000), 180);
  eq(sc.next([]), { angle: 180, planLength: 4, flipped: true });
  assert.ok(sc.next([]).angle !== 180, 'back to the plan');
  eq(sc.flipNext(90, 1500), null);                               // too soon after the last flip (1 s)
  sc.report(90, [{ code: 'JZ7808', cls: 'strong' }], null);       // an angle works -> no flipping
  eq(sc.flipNext(90, 5000), null);
}
if (Core.looksUpsideDown) {   // real upside-down reads from the logs vs fabric / blur reads
  eq(['959LL 0CE S66VZ', '2 088 08 S094', 'S088Z 086E 82094M', '08665 89LEZ'].map(Core.looksUpsideDown), [true, true, true, true]);
  eq(['LF FL 3 A F W P YR Y PA FA 45', 'A XW EN PI', 'N WR N 5 TY J', 'KK'].map(Core.looksUpsideDown), [false, false, false, false]);
  eq(['KF6G72 34989 27110', 'KH072 TTSWPNT ALK NOIR', 'LJ TP KQ8469 WLPNTD'].map(Core.looksUpsideDown), [false, false, false]);   // near-miss codes the right way up
}
if (Core.looksUpsideDown && !Core.LiveScheduler.prototype.flipNext) {   // 1.4.0.6 rule: more upside-down stickers, no right-way-up prices
  eq(['L 06692 LYSS', '86 LOLPSM', 'OL 08 CLOO9AM', '6 LOLPSM 2', 'L L6669Z LPSSING FNT', 'LY 08608 UN'].map(Core.looksUpsideDown), [true, true, true, true, true, true]);
  eq(['31980 27110', 'TNN 41990 35585', 'JMEE41 W44440 26990', 'AR W G 82 333 51 A ANT N AEE SN Z'].map(Core.looksUpsideDown), [false, false, false, false]);
}
// almost-right reads: another reading of a letter, and staying on that label at that angle for 2 more reads
if (Core.almostRight) {
  const one = (w, ix, conf) => Core.extractCandidates([[{ text: w, conf: conf || 90 }]], ix).map(x => x.code + ':' + x.cls);
  const ixA = Core.buildIndex([['L-1', 'Men', 'IN1500'], ['L-2', 'Men', 'JM9185'], ['L-3', 'Men', 'KF6072'], ['L-4', 'Men', 'KF6075']]);
  eq([one('INT500', ixA), one('JMO185', ixA), one('INT500', ixA, 30)], [['IN1500:weak'], ['JM9185:weak'], ['IN1500:fuzzy']]);
  eq(one('KF6079', ixA), ['KF6079:unknown']);                                       // read digits are never changed
  const ixB = Core.buildIndex([['L-1', 'Men', 'IN1500'], ['L-2', 'Men', 'IN7500']]), ixC = Core.buildIndex([['L-1', 'Men', 'JM9905'], ['L-2', 'Men', 'JM0995']]);
  eq([one('INT500', ixB), one('JMOO05', ixC)], [['IN7500:strong'], ['JM9905:weak']]);   // the usual reading wins when it is in the table
  eq(one('JMOO05', Core.buildIndex([['L-1', 'Men', 'JM9005'], ['L-2', 'Men', 'JM0905']])), []);   // two codes fit: neither is shown
  eq(['KFGO0706 33000', 'KQB2006', '269 26990', 'KFE8075 35995'].map(Core.almostRight), [true, true, true, true]);
  eq(['ESIC JESE Y4 2 JO', 'LUE H 17 140414', '0 0BBEL SLO9HA', ''].map(Core.almostRight), [false, false, false, false]);
  const A = { x: 0.3, y: 0.4, w: 0.36, h: 0.1, size: 0.03, score: 10 }, B = { x: 0.3, y: 0.6, w: 0.36, h: 0.1, size: 0.03, score: 10 }, L = w => [[{ text: w, conf: 20 }]];
  const t5 = new Core.RegionTracker(); let now = 0; const step = (boxes, word) => { t5.update(boxes); const p = t5.pick(); t5.report(p, 80, [], L(word), now += 300); return p; };
  const first = step([A, B], 'KFGO0706'), seq = [1, 2, 3].map(() => step([A, B], 'KFGO0706') === first);
  eq(seq, [true, true, false]);                                                     // 2 more reads, then another label gets its turn
  eq(first.sched.sticky, 80);
  const t6 = new Core.RegionTracker(); t6.update([A, B]); const p6 = t6.pick(); t6.report(p6, 80, [], L('KQB2006'), 1);
  const mv = p6.box === A ? { x: 0.34, y: 0.36, w: 0.36, h: 0.1, size: 0.03, score: 10 } : { x: 0.34, y: 0.64, w: 0.36, h: 0.1, size: 0.03, score: 10 }, rest = p6.box === A ? B : A;
  t6.update([mv, rest]); eq(t6.pick().box === mv, true);
}
// shoe boxes: a shoe-size barcode or box words make labels with little text wait; clothes stickers are not affected
if (Core.shoeSize) {
  eq(['5-', '6K', '8-K', '-7', '12', '9-'].map(Core.shoeSize), [true, true, true, true, true, true]);
  eq(['M', 'XL', '7"', 'M 7"', '34"', '3232', '164', '92', '1', '', undefined].map(Core.shoeSize), Array(11).fill(false));
  const sticker = { x: 0.3, y: 0.4, w: 0.36, h: 0.1, size: 0.03, score: 7 }, speck = { x: 0.3, y: 0.4, w: 0.36, h: 0.1, size: 0.03, score: 3 };
  const picks = (t, b, now) => { let n = 0; for (let i = 0; i < 9; i++) { t.update([b]); if (t.pick(now)) n++; } return n; };
  const bar = size => [{ code: 'KI2204', cls: 'strong', inSheet: true, ean: '4069987537790', size }], T7 = () => new Core.RegionTracker();
  eq([picks(T7(), sticker, 1000), picks(T7(), speck, 1000)], [9, 3]);                                  // clothes: sticker always, specks every 3rd picture
  const t7 = T7(); t7.report(t7.barcode, 0, bar('5-'), null, 1000);
  eq([picks(t7, sticker, 2000), picks(t7, sticker, 22000)], [3, 9]);                                   // boxes: waits, for 20 s
  const t8 = T7(); t8.report(t8.barcode, 0, bar('5-'), null, 1000); t8.report(t8.barcode, 0, bar('M'), null, 1500); eq(picks(t8, sticker, 2000), 9);   // back to clothes
  const t9 = T7(), r9 = t9.update([{ x: 0.1, y: 0.1, w: 0.8, h: 0.3, size: 0.03, score: 30 }])[0];
  t9.report(r9, 0, [], [[{ text: 'BALL', conf: 80 }, { text: 'SPEZIAL', conf: 80 }]], 1000); assert.strictEqual(t9.boxAt, 1000);
  t9.report(r9, 0, [], 'JZ7808 P ESS JKT', 2000); assert.strictEqual(t9.boxAt, 1000);                    // plain text instead of words
  t9.report(r9, 0, [], 'BALL SPEZIAL LO', 3000); assert.strictEqual(t9.boxAt, 3000);
}
// slow text reads: one note when they turn slow and stay slow, one when they are back to normal
if (Core.toPGM) {
  const w = new Core.SlowWatch(), notes = []; let t = 0;
  const feed = (n, ms, gap) => { for (let i = 0; i < n; i++) { t += gap; const r = w.push(ms, t); if (r) notes.push(r); } };
  feed(20, 200, 400); eq(notes, []);
  feed(20, 2100, 2000); eq(notes.map(n => n.slow), [true]);
  feed(30, 180, 400); feed(30, 180, 400); eq(notes.map(n => n.slow), [true, false]);
  assert.ok(notes[0].median > 1200 && notes[1].median < 600 && notes[1].lastedMs > 0);
  // raw picture for the text reader: header + one grey byte per pixel
  const pgm = Core.toPGM(new Uint8ClampedArray([10, 10, 10, 255, 200, 200, 200, 255]), 2, 1);
  eq(Array.from(pgm), [...Buffer.from('P5\n2 1\n255\n'), 10, 200]);
}
// live angles: without an estimate the quarter turns; with one, the estimate, its upside-down twin, then the rest
eq(Core.rotationPlan([], true), [0, 90, 270, 180]);
{
  const row = (vertical) => Array.from({ length: 8 }, (_, i) => vertical ? { cx: 50, cy: 20 + i * 14, w: 12, h: 10 } : { cx: 20 + i * 14, cy: 50, w: 10, h: 12 });
  const ph = Core.rotationPlan(row(false), true), pv = Core.rotationPlan(row(true), true);
  const fam = a => { a = ((a % 180) + 180) % 180; return a < 45 || a > 135 ? 'flat' : 'side'; };
  eq([fam(ph[0]), fam(ph[1])], ['flat', 'flat']);                 // a horizontal line: upright family first, both ways up
  eq([fam(pv[0]), fam(pv[1])], ['side', 'side']);                 // a vertical ("tall") line: sideways family first, both ways
  eq((((pv[1] - pv[0]) % 360) + 360) % 360, 180);
}
console.log('core_test: ' + file + ' passed');
}
console.log('core_test: all passed');
