/**
 * Cartonne quote form -> Google Sheet.
 *
 * Bound to the Google Sheet that collects quote requests (Extensions > Apps Script).
 * Deploy as a web app (Execute as: Me, Who has access: Anyone) and paste the
 * /exec URL into SHEET_URL in app.js. Each form submission becomes one row.
 */

const SHEET_NAME = 'Quote requests';
const FIELDS = ['name', 'phone', 'email', 'type', 'qty', 'form', 'page'];
const HEADERS = ['Received', 'Name', 'Phone', 'Email', 'Format', 'Quantity', 'Form', 'Page'];

// Optional: an address to email on every new request. Leave empty for none.
const NOTIFY_EMAIL = '';

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const p = (e && e.parameter) || {};
    if (!p.name || !(p.phone || p.email)) return reply({ ok: false, error: 'missing fields' });

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS);
      sheet.setFrozenRows(1);
    }
    const row = [new Date()].concat(FIELDS.map(function (f) { return clean(p[f]); }));
    sheet.appendRow(row);

    if (NOTIFY_EMAIL) {
      MailApp.sendEmail(NOTIFY_EMAIL, 'New quote request: ' + clean(p.name),
        HEADERS.slice(1).map(function (h, i) { return h + ': ' + row[i + 1]; }).join('\n'));
    }
    return reply({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

// Opening the /exec URL in a browser shows this, so you can check the deployment is live.
function doGet() {
  return reply({ ok: true, message: 'Cartonne quote endpoint is running.' });
}

// Trims, caps length, and stops a value starting with = + - @ from running as a spreadsheet formula.
function clean(v) {
  v = String(v == null ? '' : v).trim().slice(0, 500);
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
