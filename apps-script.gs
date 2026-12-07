/**
 * Sheba Scanner - optional data endpoint (Google Apps Script web app). READ-ONLY.
 *
 * Use this only if the normal sheet link does not work for you (see README, "Plan C").
 * It returns the rows of the "טבלת ביגוד" tab as JSON: {"ok":true,"sheet":"טבלת ביגוד","updated":"...","rows":[[...],...]}
 * Every cell is returned as the text you see in the sheet (getDisplayValues), so nothing is lost to number formatting.
 *
 * Setup (once):
 *  1. Open the "Sheba clothes storage" spreadsheet -> Extensions -> Apps Script.
 *  2. Replace the code in Code.gs with this file and click Save.
 *  3. Deploy -> New deployment -> type "Web app".
 *       Execute as: Me        Who has access: Anyone
 *  4. Authorize, then copy the Web app URL (ends with /exec) and paste it into the scanner's settings.
 * After editing this script, use Deploy -> Manage deployments -> Edit -> Version: New version (the URL stays the same).
 */
var TAB_NAME = 'טבלת ביגוד';

function doGet(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(TAB_NAME);
    if (!sheet) return json_({ ok: false, error: 'Tab not found: ' + TAB_NAME });
    var lastRow = sheet.getLastRow(), lastCol = sheet.getLastColumn();
    var rows = lastRow && lastCol ? sheet.getRange(1, 1, lastRow, lastCol).getDisplayValues() : [];
    // trim cells and drop trailing empty cells to keep the response small
    rows = rows.map(function (r) {
      var out = r.map(function (v) { return String(v).trim(); });
      while (out.length && out[out.length - 1] === '') out.pop();
      return out;
    });
    return json_({ ok: true, sheet: TAB_NAME, updated: new Date().toISOString(), rows: rows });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
