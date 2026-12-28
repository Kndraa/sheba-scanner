# Sheba Scanner

Point your phone at an adidas tag and see where that item is stored, using the "Sheba clothes storage" Google Sheet (tab "טבלת ביגוד").
The app reads the printed item code (like `JZ7808`), not the barcode. It only reads the sheet and never changes it.

Works in Chrome and Samsung Internet on Android, and Safari on iPhone. Hebrew and English.

## 1. Make the sheet readable by the app

The sheet is already shared as **"Anyone with the link" → Viewer**, so this step is done. If that ever changes:
Google Sheets → **Share** → General access → **Anyone with the link** → **Viewer**.

The app turns the normal sheet link into a CSV download of the "טבלת ביגוד" tab
(`…/gviz/tq?tqx=out:csv&headers=0&gid=1437869156`).

**If loading fails** (this could not be tested from the build machine, which has no internet), use one of these instead and paste its link into the app's settings:

- **Plan B, Publish to web:** File → Share → **Publish to web** → choose the **טבלת ביגוד** tab → **Comma-separated values (.csv)** → Publish → copy the link.
- **Plan C, Apps Script:** follow the steps at the top of `apps-script.gs`, then paste the Web app link (it ends in `/exec`).

Known limitation of the normal link: Google guesses one type per column. A code made only of digits (the sheet has one, `280647`) can come back empty. Plan B and Plan C don't have this problem.

## 2. Put the app on GitHub Pages

1. Create a repository (it can be public, because the sheet link is **not** in the code).
2. Upload `index.html`, `manifest.webmanifest`, `sw.js`, `icon-192.png` and `icon-512.png` to the root of the repository. Never commit a copy of the store's sheet data to a public repository.
3. In the repository, go to **Settings → Pages → Build and deployment**. Pick **Deploy from a branch**, choose `main` and `/ (root)`, then **Save**.
4. After about a minute the site is live at `https://<your-user>.github.io/<repo>/`.

## 3. Set up a phone

1. Open the GitHub Pages address in **Chrome**.
2. Paste the sheet link (copied from Share → Copy link) and tap **Save & load**.
3. Allow the camera.
4. Chrome menu (⋮) → **Add to Home screen**. After that the app opens fast and works offline with the last data it downloaded.

The first time, the text reader downloads about 7 MB (from cdn.jsdelivr.net). After that it is cached on the phone.
Phones whose browser can't read barcodes itself (iPhone, some Androids) download a ~1 MB barcode reader once. These tags carry EAN-13 and Code 128 barcodes, and both are read.

**Coworkers:** open ⚙ Settings → **Link for coworkers** → share. When they open that link on their phone, the app sets itself up.
Only send it to the team, because the link lets someone view the sheet.

## Using it

- There's no need to aim. Point the camera at the tag or label. The app finds the labels in the picture on its own. To see what it found, turn on Settings → Advanced → Debugging → "Show boxes around detected labels" (a thin outline around each label, green once its code is on the card). "Show what the camera reads" in the same section shows the raw text per frame. Both are off by default.
- With small sewn labels, move the phone closer. The app mostly reads what it recognises as a label; the middle of the picture is only read now and then.
- The tag can be sideways or upside down.
- The app shows a location as soon as it reads a code that is in the table, and it always shows the newest code it read. That makes it fast, but a bad read can briefly show the wrong item. **Always check that the big code on the card matches the tag.**
- A code that is in the table always wins over one that isn't. A code that is not in the table shows as "Not in the storage table", together with the code itself.
- If two tags are in view, both are listed. Each one shows its own code above its locations, and the one nearest the middle comes first.
- A result fades and is marked "previous scan" after 3 seconds without being read. It disappears after 12 seconds. Tap ✕ to clear it straight away.
- If a code isn't in the table, you'll see **"Not in the storage table"**, plus any similar codes. Check those against the tag.
- **Barcodes:** the same live scan also reads EAN-13 / UPC-A barcodes, at the same time as the printed code. Whichever is read first shows first. A barcode is looked up in the sheet's **barcodes** tab (item code + size), then in the location table, so the card shows the item code, the size and its locations. A barcode that isn't in the barcodes tab shows as "Barcode not in the database" with its digits. If the bars won't decode (some tags print the barcode sideways in a crowded label), the app also reads the printed 13-digit number next to it and looks that up, so the item code and size still come up. A text read of the same item code never replaces a barcode result, so the size stays on the card. Uploaded photos are checked for barcodes first too.
- The barcodes tab (~26,000 rows) is saved on the phone and downloaded again in the background whenever the app loads the sheet. It is read with the sheet's CSV export (not the link in section 1), because that link blanks most sizes. This only works with a normal sheet link, not with Plan B or Plan C.
- Other options are **Upload photo** (you can pick several photos) and **Type code**.
- ⚙ Settings has, from top to bottom, the language, result card size (75–150%), the coworker link, theme, and an **Advanced** section (closed by default, tap to open; it opens by itself when there is no data yet) with the data source (with refresh), the Debugging options and the **usage log**. The usage log is a record of how scanning went: speed, what was read, and what was shown. It stays on the phone and is never sent anywhere by itself. **Share log** makes a file you can send (`.txt`, with JSON inside). **Clear log** deletes it (after asking first). **Delete saved data** (also asks first) removes the downloaded sheet data and the sheet link, and the app goes back to setup. "Save small images" is off by default. The log keeps about the last 5,000 frames and 150 images. **Unlimited log** (off by default) keeps everything instead. It asks before it turns on, because it can take up a lot of storage on the phone: roughly 1 MB per hour of scanning, and roughly 30 MB per hour with "Save small images" on. Turning it off again deletes everything except the newest 5,000 entries and 150 images, and it asks first if that would delete anything. The data chip at the top shows when the data was last updated. Tap it to update the data now (settings are under ⚙). While the app is open it also updates by itself every 5 minutes, without clearing the result on screen. The barcodes tab (~1.5 MB) is downloaded again automatically at most once an hour.
- The torch button appears if the phone supports it.

## How scanning works (1.4.1)

Measured on real sessions with the usage log; the numbers below come from those logs.

- **Camera pictures are copied in the background:** copying a camera picture into memory blocked the page for about 65 ms on a phone, some 10 times a second, so the page was busy two thirds of the time. The page now only takes a reference to the picture (`VideoFrame`) and background workers do the copying: one copy per text read, shared by the label search and the crop, and a separate worker with its own barcode detector. On a computer the page's copying time fell from 4.5 s to 0.3 s per 30 s of scanning, with the same labels, crops and reads. On a phone the share of page time spent copying fell from 57% to 5%, and screen updates rose from about 40 to 60 a second.
  - *Safety:* after each camera start, and when the phone is turned, the old way is used until a background picture matched the page's own copy (same size, same way up). Both are taken at the same moment, and a moving or plain picture only means another try, never giving up (in 1.3.10.3 the frame was taken after the page's ~65 ms copy, so the check failed while the phone moved and the background way never ran). A picture that is turned or mirrored 3 times switches it off. An error or no answer within 4 s goes back to the old way; after 3 of them (barcodes: 2) it stays there until the app is reopened. Browsers without `VideoFrame` or without a barcode detector in workers keep the old way. Every 10th barcode check always uses the old way.
  - *In the log:* `grab` entries say when the background way was switched on, retried or switched off, and why, with how much the two pictures differed (`diff`) and how much they would differ if turned, mirrored or flipped. Frames read that way have `bg: true` and `ms.grab`. `page` entries have `background` (copies, ms in workers) and `barcodeTries` per way (tries, tries that saw a barcode).
- **Stays on an almost-right read:** when a read holds a code-like word with a wrong character or two ("KFGO0706" for KF6075) or a price the right way up, the same label is read again at the same angle, at most twice in a row; then the other labels get their turn. In all logs (220 such reads) doing that gave the code 42% of the time, going to another label 11%, and the app went elsewhere 3 times out of 4. A turned (upside-down) read that is almost right now also keeps its angle. Reads made this way log `again: true`.
- **Another reading of an unclear letter:** a letter among the digits was only ever read as one digit (T = 7, O = 0), so "INT500" showed as IN7500 "not in table" while the tag said IN1500, and "JMO185" as JM0185 instead of JM9185. When the usual digit gives no code from the table, T = 1 and O = 9 are tried too, and used only when exactly one code in the table fits. Characters read as digits are never changed, because neighbouring numbers (KF6072 / KF6075) are different items.
- **Upside-down stickers are turned at once:** when a read looks like a sticker upside down ("L 06692 LYSS" = JM5541 with its price), the same picture is turned and read again straight away. Before, the app waited for the next picture and tried at most once a second. The rule was checked on 2,078 real reads: it catches 87 of 97 upside-down labels and asks for a second read of 12% of the others (before: 83 and 21%). In the log: `turned` (1 = the turned read was used, and the text of the other read) and `ms.turn`.
- **Reads the right label first:** based on 13,000 live reads from real sessions.
  - *No label found in the picture:* nothing is read, the app just looks at the next picture. 5,151 such reads (the middle of the picture, or where a label was one picture earlier) gave no code at all and took 42% of the scanning time. One read of the middle every 12 pictures stays as a safety net, and sharpness is still measured for the "too close" hint.
  - *Which label first:* labels as long as a code line (11-13 letter heights; 1 read in 10 gave a code) go before the rest. Labels under 9 letters (logos, creases, fabric; 1 in 800, and 45% of all label reads) are only read when nothing better is in view, every 3rd picture.
  - *Test:* on 750 scenes put together from real label pictures, the typical time to a code fell from about 1.75 s to 1.1 s and the slowest tenth from about 8.7 s to 5.5 s (simulated reading times). On a phone the share of reads that hold a code rose from 3% to 11%, and the typical time to a text code fell from 0.85 s to 0.5 s (11 and 16 results).
  - *In the log:* `labels` lists every label in view per read (id, length in letters, letter height, score, position), `looks` counts the pictures looked at without reading.
- **No wrong entry next to a barcode:** a text read that isn't in the table and differs in one character from a code a barcode just gave (barcode KF6078, text "KF8078") is taken as a misread and shown only when it is read twice.
- **Text reads no longer stall:** in two long sessions text reads suddenly went from about 0.2 s to 2 s (up to 13 s) and stayed there, while barcodes kept working. The text reader's library turned every picture into a PNG with the browser's `canvas.toBlob()`, and Chrome does that only when the page has a free moment, otherwise it waits for fixed timeouts. Pictures now go to the text reader as raw grey pixels, so there is nothing to wait for. Same result: 178 of 178 pictures from the app read identically both ways; on a page with no free moments a read took 0.1 s instead of 1.2 s (tested on a computer with the real text reader, not yet on a phone in a long session).
- **Page log:** to find out why Chrome stops giving the page free moments, the usage log gets a `page` entry every 30 s while scanning: how long the page waits for a free moment (`idleMs`, null = none within 3 s), how long a tiny PNG takes (`pngMs`, the old stall), whether the page is blocked (`timerLagMs`), screen updates per second (`fps`), time spent per part of the app (`work`: count, ms), long tasks and what caused the longest (`long`), dropped camera frames, memory, CPU pressure where the browser reports it, and battery. `slowReads` marks when text reads turn slow and when they recover. A `battery` entry is written each time the camera starts.
- **No more flashing "new" for the same tag:** one tag is often found as two labels (its text block and its barcode block). Reading the code from both used to re-show it as new many times a second; now it stays one result.
- **"Too close" hint:** phone cameras can't focus closer than about 7–10 cm (and many switch to a worse lens up close). When a big, tag-shaped label (not a long thin strip like a hanger or a single text line) turns very blurry while the phone is held steady, or disappears into blur right after being big, the app shows "Too close — move the phone back a little (about 15 cm)". The "small label" hint now also says about 15 cm. The app never zooms the camera itself.
- **Battery saver only when there is nothing to scan:** the app slows down (text reader every 0.6 s) only after 20 s without code-like text *and* 5 s with no label in view and the picture not moving. Before, the first condition alone was used, so it often idled while a new tag was being brought in.
- **A code with one extra character is shown:** the reader often adds a letter right after the two-letter start ("KNG6105" for KN6105, "JMS5556" for JM5556). When dropping exactly one character gives exactly one code in the sheet, the app now shows that code instead of only listing it as a similar code. In the usage logs 21 of 29 "similar" reads were this; showing them would have saved about 1.7 s each and found one item that was never shown. A read with one wrong letter ("JX7808") still only counts as similar and is never shown.
- **Angles follow the text direction:** the app estimates which way the lines of text run from how the letters line up (a horizontal line = upright or upside down, a vertical "tall" line = sideways). On 80 real images of correctly read codes that estimate was right every time, so live scanning now tries the estimated angle, then the same angle upside down, and only then the other direction. For sideways tags the right angle now comes 1st or 2nd (1.45 tries on average, was 2.40); upright tags stay at the 1st try. Uploads are unchanged.
- **Faster barcode checks while a label is in view:** about back to back (every 75 ms plus the ~0.1 s decode, ~7 a second) instead of every 150 ms (~5 a second). Frames log `bcFast`.
- **Better usage log:**
  - every result records `sinceView`: the time in ms from the last big picture change (≈ when the tag was brought in) to the result, and what found it (`won`: `barcode` or `text`);
  - "a tag was brought in" adapts to each phone: the app keeps the last 10 s of picture changes and judges each frame against their middle value, so shaky and steady hands both work. The levels can go down for steadier hands but are capped (moving at most 45, settled at most 25), so a long stretch of moving can't raise them until movement stops counting. Every frame records the change (`diff`), the levels used (`thr`: moving, settled) and whether the app was idling (`idle`);
  - a `camera` entry per session (which camera the browser picked, its zoom range, focus modes and closest focus distance, and the phone's list of cameras by name; never device ids), and per frame the size of the label being read (`labelSize`, % of the picture);
  - an item that is already on the card no longer counts as a failed scan.

Tried in betas and removed: "read two angles at once" (made each text read 5–30 times slower on a real phone), "barcode first" (paused the text reader 21 times across two sessions without a single barcode win during a pause) "use one fixed back camera" (the test phone shows the browser only one back camera, so it couldn't help), restarting the text reader when reads turn slow (the wait was in the page, not in the text reader) and a "Lock screen" setting that kept the app vertical (browsers only allow a real lock for apps opened from the home screen; turning the page back in a browser tab did not work well).

## Beta

A test version lives at the same address plus `/beta/` (for example `https://<your-user>.github.io/<repo>/beta/`).
New changes go there first; the normal app only changes when the beta is promoted.

- The beta keeps **everything separate**: its own settings, its own copy of the sheet data, its own usage log and its own offline copy. Trying it never changes the normal app. The first time you open it, paste the sheet link again (or open a coworker link made from the beta).
- Beta builds add a fourth number to the version of the release they lead to (1.3.9 → 1.3.9.1 → 1.3.9.2 …); the normal app's version only changes when the beta is promoted. It shows "Version x.y.z.n-beta" at the bottom of settings, and its usage log records the same version, so beta and normal logs can't be mixed up.
- It can be added to the home screen as a separate app called **Sheba Beta**.
- A coworker link made in the beta opens the beta.
- **Promoting the beta:** copy `beta/index.html` over `index.html` (the same file works in both places; it detects `/beta/` itself), then set `VERSION` in `index.html` to the release number (drop the fourth number, e.g. 1.3.9.9 → 1.3.9). `sw.js` is shared and already identical. Leave `beta/manifest.webmanifest` as it is.

What is in the beta now (1.4.2.1-beta, leading to release 1.4.2), compared to the normal app (1.4.1):

- **Labels with too little text wait:** the amount of text in a label (its `score` in the log) says whether it can hold a code. In 1,941 label reads with exact scores, labels under 5 never gave one (0 of 437), so they are only read every 3rd picture when nothing better is in view. While shoe boxes are being scanned the limit is 8 (0 of 185 reads there; the box reads with a code had 14 and up), because the code on a box sits in a big block of text. On clothes it stays at 5, because price stickers are at 7-10.
  - *How it knows:* for 20 s after a barcode with a shoe size ("5-", "8-K"; 45 of 45 barcodes in a box session, 1 of 517 in clothes sessions) or a read with words from a box label ("SPEZIAL", "ORIGINALS"). A barcode with a clothes size ends it. Reads made in this state log `box: true`.
  - *Tested:* on scenes put together from real label pictures it was about as fast as before, for boxes and for clothes, with slightly fewer wasted reads; those scenes show box labels with less text than in real life. Only one real box session so far, so the limits are careful.
  - *Tried and dropped:* moving long labels up in the order (no gain on boxes, slightly slower on clothes) and a limit of 14 for boxes (no safety margin).

## Files

| File | What it is |
|---|---|
| `index.html` | The whole app. The first `<script id="core">` block holds the logic (no screen code), and the tests run it directly. |
| `manifest.webmanifest`, `icon-*.png` | Let you add the app to the home screen |
| `beta/` | The beta (see "Beta"): `index.html`, `sw.js` (same file as the root one), its own `manifest.webmanifest` and icons |
| `sw.js` | Offline support. Caches the app and the fixed-version text-reader and barcode-reader files. Sheet data is stored separately by the app. |
| `apps-script.gs` | Optional Plan C data link (read-only) |
| `tests/core_test.js` | Quick test of the logic, using a small made-up table |

## Testing

`node tests/core_test.js` checks the logic in the `<script id="core">` block: code cleanup, sheet parsing, the barcode table, reading OCR text, the "latest read wins" rule, and the image preparation steps. It uses a small made-up table, not the real sheet.
