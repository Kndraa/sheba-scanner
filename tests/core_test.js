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
// text reader self-repair: a sudden lasting slowdown asks for one restart, then measures whether it helped
if (Core.SlowWatch) {
  const w = new Core.SlowWatch(); let t = 0, r = null;
  for (let i = 0; i < 20; i++) { t += 400; assert.strictEqual(w.push(200, t), null); }             // normal reads: nothing
  for (let i = 0; i < 12 && !r; i++) { t += 2000; r = w.push(2100, t); }                            // ~2 s reads for a while
  assert.ok(r && r.restart && r.median > 1200, 'slow reads ask for a restart');
  let res = null; for (let i = 0; i < 8; i++) { t += 300; res = w.push(180, t) || res; }
  eq([res.result, res.helped], [true, true]);                                                        // fast again: it helped
  for (let i = 0; i < 12; i++) { t += 2000; assert.strictEqual(w.push(2100, t), null); }            // within 3 min: no new restart
  const w2 = new Core.SlowWatch(); let t2 = 0, r2 = null;
  for (let i = 0; i < 12 && !r2; i++) { t2 += 2000; r2 = w2.push(2100, t2); }
  let res2 = null; for (let i = 0; i < 8; i++) { t2 += 2000; res2 = w2.push(2000, t2) || res2; }
  eq(res2.helped, false);                                                                            // still slow: the phone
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
