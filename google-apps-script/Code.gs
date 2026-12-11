/**
 * Cartonne quote form -> Google Sheet -> Meta Conversions API.
 *
 * 1. The website posts every quote request here (doPost). Each one becomes a row.
 * 2. The team works the lead and sets its Disposition from the dropdown.
 * 3. When a row's Disposition becomes "Qualified", the lead is sent to Meta
 *    as a conversion event, and the row records whether Meta accepted it.
 *
 * Setup steps are in README.md. Run setup() once from the Apps Script editor.
 */

// ---- Settings ---------------------------------------------------------------

const SHEET_NAME = 'Quote requests';

// Dropdown values for the Disposition column. QUALIFIED is the one that sends to Meta.
const DISPOSITIONS = ['New', 'Contacted', 'Qualified', 'Not qualified', 'Quoted', 'Won', 'Lost', 'Spam'];
const QUALIFIED = 'Qualified';

// The event name Meta receives. Use this name when you pick the optimisation event in Ads Manager.
const META_EVENT_NAME = 'QualifiedLead';
const META_API_VERSION = 'v23.0';

// Optional: an address to email on every new request. Leave empty for none.
const NOTIFY_EMAIL = '';

// Columns, in order, for a new sheet. key = form field name the website sends ('' = filled by this script).
const COLUMNS = [
  { header: 'Received',        key: '' },
  { header: 'Lead ID',         key: '' },
  { header: 'Name',            key: 'name' },
  { header: 'Phone',           key: 'phone' },
  { header: 'Email',           key: 'email' },
  { header: 'Format',          key: 'type' },
  { header: 'Quantity',        key: 'qty' },
  { header: 'Disposition',     key: '' },
  { header: 'Notes',           key: '' },
  { header: 'Qualified at',    key: '' },
  { header: 'Meta status',     key: '' },
  { header: 'Meta sent at',    key: '' },
  { header: 'Form',            key: 'form' },
  { header: 'Page',            key: 'page' },
  { header: 'Landing page',    key: 'landing' },
  { header: 'Referrer',        key: 'referrer' },
  { header: 'UTM source',      key: 'utm_source' },
  { header: 'UTM medium',      key: 'utm_medium' },
  { header: 'UTM campaign',    key: 'utm_campaign' },
  { header: 'UTM content',     key: 'utm_content' },
  { header: 'UTM term',        key: 'utm_term' },
  { header: 'fbclid',          key: 'fbclid' },
  { header: 'fbc',             key: 'fbc' },
  { header: 'fbp',             key: 'fbp' },
  { header: 'User agent',      key: 'user_agent' },
  { header: 'Event ID',        key: 'event_id' },
];
// Technical columns that setup() hides, to keep the sheet readable for the sales team.
const HIDDEN_FROM = 'Landing page';

// ---- Website endpoint -------------------------------------------------------

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const p = (e && e.parameter) || {};
    if (!p.name || !(p.phone || p.email)) return reply({ ok: false, error: 'missing fields' });

    const sheet = getSheet_();
    const col = columnIndex_(sheet);
    const row = new Array(sheet.getLastColumn()).fill('');
    COLUMNS.forEach(function (c) { if (c.key) row[col[c.header]] = clean_(p[c.key]); });
    row[col['Received']] = new Date();
    row[col['Lead ID']] = 'CT-' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyMMdd-HHmmss') + '-' +
      Math.random().toString(36).slice(2, 5).toUpperCase();
    row[col['Disposition']] = 'New';
    if (!row[col['Event ID']]) row[col['Event ID']] = Utilities.getUuid();
    sheet.appendRow(row);
    sheet.getRange(sheet.getLastRow(), col['Disposition'] + 1).setDataValidation(dispositionRule_());

    if (NOTIFY_EMAIL) {
      MailApp.sendEmail(NOTIFY_EMAIL, 'New quote request: ' + clean_(p.name),
        ['Name', 'Phone', 'Email', 'Format', 'Quantity', 'Page', 'UTM source', 'UTM campaign']
          .map(function (h) { return h + ': ' + row[col[h]]; }).join('\n'));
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

// ---- One-time setup ---------------------------------------------------------

/** Run once from the editor: builds the columns and dropdown, and turns on the Disposition watcher. */
function setup() {
  const sheet = getSheet_();
  const col = columnIndex_(sheet);
  // New leads are written below the last filled row, so room for 5,000 keeps them inside the dropdown and colours.
  if (sheet.getMaxRows() < 5000) sheet.insertRowsAfter(sheet.getMaxRows(), 5000 - sheet.getMaxRows());
  const rows = sheet.getMaxRows() - 1;

  sheet.getRange(2, col['Disposition'] + 1, rows, 1).setDataValidation(dispositionRule_());

  // Colour the dispositions so the list reads at a glance.
  const colours = { 'New': '#E8EEF9', 'Contacted': '#FFF4D6', 'Qualified': '#D7F2DF', 'Quoted': '#E6F0FF',
    'Won': '#B9E6C6', 'Not qualified': '#F1F1F1', 'Lost': '#F9DEDC', 'Spam': '#F1F1F1' };
  const range = sheet.getRange(2, col['Disposition'] + 1, rows, 1);
  const others = sheet.getConditionalFormatRules().filter(function (r) {
    return !r.getRanges().some(function (g) { return g.getColumn() === range.getColumn(); });
  });
  sheet.setConditionalFormatRules(others.concat(Object.keys(colours).map(function (v) {
    return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(v).setBackground(colours[v]).setRanges([range]).build();
  })));

  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, sheet.getLastColumn()).setFontWeight('bold');
  sheet.getRange(2, col['Received'] + 1, rows, 1).setNumberFormat('dd mmm yyyy, hh:mm');
  if (col[HIDDEN_FROM] != null) sheet.hideColumns(col[HIDDEN_FROM] + 1, sheet.getLastColumn() - col[HIDDEN_FROM]);

  // Installable edit trigger: simple onEdit triggers are not allowed to call external services like Meta.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const exists = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'onDispositionEdit'; });
  if (!exists) ScriptApp.newTrigger('onDispositionEdit').forSpreadsheet(ss).onEdit().create();

  const props = PropertiesService.getScriptProperties();
  const missing = ['META_PIXEL_ID', 'META_ACCESS_TOKEN'].filter(function (k) { return !props.getProperty(k); });
  Logger.log(missing.length
    ? 'Sheet ready. Add ' + missing.join(' and ') + ' in Project Settings > Script properties to start sending to Meta.'
    : 'Sheet ready, and Meta is configured.');
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Cartonne')
    .addItem('Send qualified leads to Meta now', 'sendPendingQualified')
    .addItem('Set up sheet', 'setup')
    .addToUi();
}

// ---- Disposition -> Meta ----------------------------------------------------

/** Runs on every edit. Sends a row to Meta when its Disposition is set to Qualified. */
function onDispositionEdit(e) {
  const range = e && e.range;
  if (!range || range.getSheet().getName() !== SHEET_NAME) return;
  const sheet = range.getSheet();
  const col = columnIndex_(sheet);
  const dc = col['Disposition'] + 1;
  if (dc < range.getColumn() || dc > range.getLastColumn()) return;

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    for (let r = Math.max(2, range.getRow()); r <= range.getLastRow(); r++) processRow_(sheet, col, r);
  } finally {
    lock.releaseLock();
  }
}

/** Menu action: sends every Qualified row that Meta has not accepted yet (for example after a failure). */
function sendPendingQualified() {
  const sheet = getSheet_();
  const col = columnIndex_(sheet);
  let sent = 0, failed = 0;
  for (let r = 2; r <= sheet.getLastRow(); r++) {
    const res = processRow_(sheet, col, r);
    if (res === true) sent++; else if (res === false) failed++;
  }
  SpreadsheetApp.getActive().toast(sent + ' sent to Meta, ' + failed + ' failed. See the Meta status column.', 'Cartonne', 8);
}

// Returns true (sent), false (failed) or null (nothing to do).
function processRow_(sheet, col, r) {
  const values = sheet.getRange(r, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (String(values[col['Disposition']]).trim() !== QUALIFIED) return null;
  if (String(values[col['Meta status']]).indexOf('Sent') === 0) return null; // never send a lead twice

  if (!values[col['Qualified at']]) sheet.getRange(r, col['Qualified at'] + 1).setValue(new Date());
  const result = sendToMeta_(rowObject_(values, col));
  sheet.getRange(r, col['Meta status'] + 1).setValue(result.status);
  if (result.ok) sheet.getRange(r, col['Meta sent at'] + 1).setValue(new Date());
  return result.ok;
}

function sendToMeta_(lead) {
  const props = PropertiesService.getScriptProperties();
  const pixel = props.getProperty('META_PIXEL_ID');
  const token = props.getProperty('META_ACCESS_TOKEN');
  const testCode = props.getProperty('META_TEST_EVENT_CODE');
  if (!pixel || !token) return { ok: false, status: 'Not sent: add META_PIXEL_ID and META_ACCESS_TOKEN' };

  const names = String(lead['Name'] || '').trim().toLowerCase().split(/\s+/);
  const userData = {
    em: hashList_([String(lead['Email'] || '').trim().toLowerCase()]),
    ph: hashList_([normalisePhone_(lead['Phone'])]),
    fn: hashList_([names[0]]),
    ln: hashList_([names.length > 1 ? names[names.length - 1] : '']),
    country: hashList_(['in']),
    external_id: hashList_([lead['Lead ID']]),
  };
  if (lead['fbc']) userData.fbc = String(lead['fbc']);
  if (lead['fbp']) userData.fbp = String(lead['fbp']);
  if (lead['User agent']) userData.client_user_agent = String(lead['User agent']);
  Object.keys(userData).forEach(function (k) { if (Array.isArray(userData[k]) && !userData[k].length) delete userData[k]; });

  const event = {
    event_name: META_EVENT_NAME,
    event_time: Math.floor(Date.now() / 1000),
    event_id: String(lead['Event ID'] || lead['Lead ID']),
    // "website" needs the visitor's browser details; older rows without them go as system_generated.
    action_source: userData.client_user_agent ? 'website' : 'system_generated',
    user_data: userData,
    custom_data: {
      lead_id: String(lead['Lead ID'] || ''),
      format: String(lead['Format'] || ''),
      quantity: String(lead['Quantity'] || ''),
      utm_source: String(lead['UTM source'] || ''),
      utm_campaign: String(lead['UTM campaign'] || ''),
    },
  };
  if (lead['Page']) event.event_source_url = String(lead['Page']);

  const payload = { data: [event], access_token: token };
  if (testCode) payload.test_event_code = testCode;

  try {
    const res = UrlFetchApp.fetch('https://graph.facebook.com/' + META_API_VERSION + '/' + pixel + '/events', {
      method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true,
    });
    const body = JSON.parse(res.getContentText() || '{}');
    if (res.getResponseCode() === 200 && body.events_received) {
      return { ok: true, status: 'Sent' + (testCode ? ' (test)' : '') + ', trace ' + (body.fbtrace_id || '') };
    }
    return { ok: false, status: 'Error: ' + ((body.error && body.error.message) || ('HTTP ' + res.getResponseCode())).slice(0, 200) };
  } catch (err) {
    return { ok: false, status: 'Error: ' + String(err).slice(0, 200) };
  }
}

// ---- Helpers ----------------------------------------------------------------

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  // Add any missing headers at the end, so a sheet made by an older version keeps its data.
  const have = sheet.getLastColumn() ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0] : [];
  const missing = COLUMNS.map(function (c) { return c.header; }).filter(function (h) { return have.indexOf(h) < 0; });
  if (missing.length) sheet.getRange(1, have.length + 1, 1, missing.length).setValues([missing]);
  return sheet;
}

function dispositionRule_() {
  return SpreadsheetApp.newDataValidation().requireValueInList(DISPOSITIONS, true).setAllowInvalid(false).build();
}

function columnIndex_(sheet) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const map = {};
  headers.forEach(function (h, i) { map[h] = i; });
  return map;
}

function rowObject_(values, col) {
  const o = {};
  Object.keys(col).forEach(function (h) { o[h] = values[col[h]]; });
  return o;
}

// Meta wants the phone as digits with country code: 98105 12657 -> 919810512657.
function normalisePhone_(v) {
  let d = String(v || '').replace(/\D/g, '').replace(/^0+/, '');
  if (d.length === 10) d = '91' + d;
  return d;
}

function hashList_(list) {
  return list.filter(function (v) { return v; }).map(function (v) {
    return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, v, Utilities.Charset.UTF_8)
      .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
  });
}

// Trims, caps length, and stops a value starting with = + - @ from running as a spreadsheet formula.
function clean_(v) {
  v = String(v == null ? '' : v).trim().slice(0, 1000);
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
