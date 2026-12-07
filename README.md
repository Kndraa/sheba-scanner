# Sheba Scanner

Point your phone at an adidas tag and see where that item is stored, using the "Sheba clothes storage" Google Sheet (tab "טבלת ביגוד").
The app reads the printed item code (like `JZ7808`), not the barcode. It only reads the sheet and never changes it.

Works in Chrome on Android. Hebrew and English.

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
2. Upload the files from the `site/` folder (`index.html`, `manifest.webmanifest`, `sw.js`, `icon-192.png`, `icon-512.png`) to the root of the repository. Another option is to rename `site/` to `docs/` and choose `/docs` in step 3. Don't upload `tests/` or `review/` to a public repository, because they contain a copy of the store's sheet data. The top-level `.gitignore` already excludes them.
3. In the repository, go to **Settings → Pages → Build and deployment**. Pick **Deploy from a branch**, choose `main` and `/ (root)`, then **Save**.
4. After about a minute the site is live at `https://<your-user>.github.io/<repo>/`.

## 3. Set up a phone

1. Open the GitHub Pages address in **Chrome**.
2. Paste the sheet link (copied from Share → Copy link) and tap **Save & load**.
3. Allow the camera.
4. Chrome menu (⋮) → **Add to Home screen**. After that the app opens fast and works offline with the last data it downloaded.

The first time, the text reader downloads about 7 MB (from cdn.jsdelivr.net). After that it is cached on the phone.

**Coworkers:** open ⚙ Settings → **Link for coworkers** → share. When they open that link on their phone, the app sets itself up.
Only send it to the team, because the link lets someone view the sheet.

## Using it

- There's no need to aim. Point the camera at the tag or label. The app finds the labels in the picture on its own. To see what it found, turn on Settings → Debugging → "Show boxes around detected labels" (a thin outline around each label, green once its code is on the card). "Show what the camera reads" in the same section shows the raw text per frame. Both are off by default.
- With small sewn labels, move the phone closer. If the app finds no label, it reads the middle of the picture, zoomed in.
- The tag can be sideways or upside down.
- The app shows a location as soon as it reads a code that is in the table, and it always shows the newest code it read. That makes it fast, but a bad read can briefly show the wrong item. **Always check that the big code on the card matches the tag.**
- A code that is in the table always wins over one that isn't. A code that is not in the table shows as "Not in the storage table", together with the code itself.
- If two tags are in view, both are listed. Each one shows its own code above its locations, and the one nearest the middle comes first.
- A result fades and is marked "previous scan" after 3 seconds without being read. It disappears after 12 seconds. Tap ✕ to clear it straight away.
- If a code isn't in the table, you'll see **"Not in the storage table"**, plus any similar codes. Check those against the tag.
- Other options are **Upload photo** (you can pick several photos) and **Type code**.
- ⚙ Settings has the language, result card size (75–150%), data source, refresh, theme, the coworker link, and the **usage log**. The usage log is a record of how scanning went: speed, what was read, and what was shown. It stays on the phone and is never sent anywhere by itself. **Share log** makes a file you can send (`.txt`, with JSON inside). **Clear log** deletes it. "Save small images" is off by default. The log keeps about the last 5,000 frames. The data chip at the top shows when the data was last updated. Tap it to open settings.
- The torch button appears if the phone supports it.

## Files

| File | What it is |
|---|---|
| `index.html` | The whole app. The first `<script id="core">` block holds the logic (no screen code), and the tests run it directly. |
| `manifest.webmanifest`, `icon-*.png` | Let you add the app to the home screen |
| `sw.js` | Offline support. Caches the app and the fixed-version text-reader files. Sheet data is stored separately by the app. |
| `apps-script.gs` | Optional Plan C data link (read-only) |
| `../tests/`, `../review/` | Test scripts, a local copy of the sheet data, and the results and screenshots. They sit next to `site/`, not inside it, and are kept out of git. |

## Testing (summary)

Run these from the project folder, the one that contains `site/` and `tests/`.


- `node tests/run_logic_tests.js`: tests the logic (sheet parsing, code reading rules, the "latest read wins" rule) against a copy of the real sheet.
- `NODE_PATH=/opt/npm-tools/node_modules node tests/ocr_eval.js`: runs the app's real image preparation and reading rules on the 10 example photos. It uses the tesseract command-line tool with the same settings as the app. Results are in `tests/ocr_results_app.txt`.
- `node tests/ui_test.js`: opens the app in headless Chrome on a 390×844 phone screen with a fake camera and a stand-in text reader. Screenshots are in `tests/screenshots/`.

One difference from the real app: the build machine's text reader uses Tesseract's smaller "fast" English model. The app uses the more accurate `4.0.0_best_int` model. Real accuracy on a phone should be the same or better, and speed is untested (see the report).
