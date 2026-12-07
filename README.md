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

- Hold the tag so the code is inside the white frame. For small sewn labels, move close enough that the code fills the dashed box in the middle.
- The tag can be sideways or upside down.
- The app only shows a location after it has read the same code twice. That takes a second or two, and it means it won't show a wrong location because of one bad read.
- The result stays on screen until a different code is read. Tap ✕ to clear it.
- If a code isn't in the table, you'll see **"Not in the storage table"**, plus any similar codes. Check those against the tag.
- Other options are **Upload photo** (you can pick several photos) and **Type code**.
- ⚙ Settings has the language, result card size (75–150%), data source, refresh, theme and the coworker link. The data chip at the top shows when the data was last updated. Tap it to open settings.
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


- `node tests/run_logic_tests.js`: tests the logic (sheet parsing, code reading rules, the "read twice" filter) against a copy of the real sheet.
- `NODE_PATH=/opt/npm-tools/node_modules node tests/ocr_eval.js`: runs the app's real image preparation and reading rules on the 10 example photos. It uses the tesseract command-line tool with the same settings as the app. Results are in `tests/ocr_results_app.txt`.
- `node tests/ui_test.js`: opens the app in headless Chrome on a 390×844 phone screen with a fake camera and a stand-in text reader. Screenshots are in `tests/screenshots/`.

One difference from the real app: the build machine's text reader uses Tesseract's smaller "fast" English model. The app uses the more accurate `4.0.0_best_int` model. Real accuracy on a phone should be the same or better, and speed is untested (see the report).
