/**
 * Cartonne leads -> Google Sheet -> Meta Conversions API and Google Ads.
 *
 * 1. The website (and, through Zapier/Make, Meta instant forms) posts every lead here (doPost).
 *    Each one becomes a row.
 * 2. The team works the lead and sets its Disposition from the dropdown.
 * 3. When a row's Disposition becomes "Qualified":
 *    - Meta leads (instant form, or a website visit from a Meta ad) are sent to the Meta
 *      Conversions API straight away.
 *    - Google Ads leads (with a Google click ID) are added to the "Google Ads upload" tab,
 *      which Google Ads imports on a schedule.
 *    Each row records what happened in Meta status and Google Ads status.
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

// Google Ads: the exact name of the import conversion action you create in Google Ads.
const GOOGLE_CONVERSION_NAME = 'Qualified lead';
const GOOGLE_UPLOAD_SHEET = 'Google Ads upload';
// Optional value per qualified lead, for value-based bidding. Leave '' for none.
const GOOGLE_CONVERSION_VALUE = '';
const GOOGLE_CONVERSION_CURRENCY = 'INR';
const TIME_ZONE = 'Asia/Kolkata';

// Every new lead is emailed here, from the Google account that owns the script.
// Several addresses: separate them with commas. Leave '' to turn emails off.
const NOTIFY_EMAIL = 'hello@cartonne.in';

// Columns, in order, for a new sheet. key = form field name the website sends ('' = filled by this script).
const COLUMNS = [
  { header: 'Received',        key: '' },
  { header: 'Lead ID',         key: '' },
  { header: 'Source',          key: '' },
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
  { header: 'Google Ads status', key: '' },
  { header: 'Form',            key: 'form' },
  { header: 'Page',            key: 'page' },
  { header: 'Landing page',    key: 'landing' },
  { header: 'Referrer',        key: 'referrer' },
  { header: 'UTM source',      key: 'utm_source' },
  { header: 'UTM medium',      key: 'utm_medium' },
  { header: 'UTM campaign',    key: 'utm_campaign' },
  { header: 'UTM content',     key: 'utm_content' },
  { header: 'UTM term',        key: 'utm_term' },
  { header: 'gclid',           key: 'gclid' },
  { header: 'gbraid',          key: 'gbraid' },
  { header: 'wbraid',          key: 'wbraid' },
  { header: 'fbclid',          key: 'fbclid' },
  { header: 'fbc',             key: 'fbc' },
  { header: 'fbp',             key: 'fbp' },
  { header: 'Meta lead ID',    key: 'meta_lead_id' },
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
    row[col['Source']] = clean_(p.source) || sourceOf_(p);
    if (!row[col['Event ID']]) row[col['Event ID']] = Utilities.getUuid();
    // Instant-form leads arrive with an ISO date string from Zapier/Make; keep the real lead time.
    if (p.created_time && !isNaN(Date.parse(p.created_time))) row[col['Received']] = new Date(p.created_time);
    sheet.appendRow(row);
    sheet.getRange(sheet.getLastRow(), col['Disposition'] + 1).setDataValidation(dispositionRule_());

    if (NOTIFY_EMAIL) notify_(row, col);
    return reply({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

// Emails the new lead to NOTIFY_EMAIL. Replying to the email replies to the lead.
// A failed email never loses the lead: the row is already saved.
function notify_(row, col) {
  try {
    const v = function (h) { return String(row[col[h]] == null ? '' : row[col[h]]).replace(/^'/, ''); };
    const esc = function (t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    const fields = ['Name', 'Phone', 'Email', 'Format', 'Quantity', 'Source', 'Form', 'UTM campaign', 'Lead ID'];
    const phone = v('Phone').replace(/\D/g, '');
    const tel = phone.length === 10 ? '+91' + phone : (phone ? '+' + phone : '');
    const html = '<p style="font:16px Arial,sans-serif">New quote request from the website.</p>' +
      '<table style="font:14px Arial,sans-serif;border-collapse:collapse">' +
      fields.filter(function (h) { return v(h); }).map(function (h) {
        let cell = esc(v(h));
        if (h === 'Phone' && tel) cell = '<a href="tel:' + tel + '">' + cell + '</a>';
        if (h === 'Email') cell = '<a href="mailto:' + esc(v(h)) + '">' + cell + '</a>';
        return '<tr><td style="padding:4px 16px 4px 0;color:#565C68">' + h + '</td><td style="padding:4px 0"><b>' + cell + '</b></td></tr>';
      }).join('') + '</table>' +
      '<p style="font:14px Arial,sans-serif"><a href="' + SpreadsheetApp.getActiveSpreadsheet().getUrl() + '">Open the leads sheet</a></p>';
    const options = {
      to: NOTIFY_EMAIL,
      name: 'Cartonne website',
      subject: 'New quote request: ' + v('Name') + (v('Format') ? ' (' + v('Format') + (v('Quantity') ? ', ' + v('Quantity') : '') + ')' : ''),
      body: fields.filter(function (h) { return v(h); }).map(function (h) { return h + ': ' + v(h); }).join('\n'),
      htmlBody: html,
    };
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('Email'))) options.replyTo = v('Email');
    MailApp.sendEmail(options);
  } catch (err) {
    console.error('Lead email failed: ' + err);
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
    .addItem('Send qualified leads to Meta and Google Ads now', 'sendPendingQualified')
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

/** Menu action: retries every Qualified row that has not gone through yet (for example after a failure). */
function sendPendingQualified() {
  const sheet = getSheet_();
  const col = columnIndex_(sheet);
  let done = 0, failed = 0;
  for (let r = 2; r <= sheet.getLastRow(); r++) {
    const res = processRow_(sheet, col, r);
    done += res.done; failed += res.failed;
  }
  SpreadsheetApp.getActive().toast(done + ' sent or queued, ' + failed + ' failed. See the status columns.', 'Cartonne', 8);
}

// Statuses that mean "finished, never do this again" for a row.
const FINAL_META = /^(Sent|Skipped)/;
const FINAL_GOOGLE = /^(Queued|Skipped)/;

function processRow_(sheet, col, r) {
  const out = { done: 0, failed: 0 };
  const values = sheet.getRange(r, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (String(values[col['Disposition']]).trim() !== QUALIFIED) return out;

  let qualifiedAt = values[col['Qualified at']];
  if (!qualifiedAt) {
    qualifiedAt = new Date();
    sheet.getRange(r, col['Qualified at'] + 1).setValue(qualifiedAt);
    values[col['Qualified at']] = qualifiedAt;
  }
  const lead = rowObject_(values, col);

  if (!FINAL_META.test(String(lead['Meta status']))) {
    const m = isMetaLead_(lead) ? sendToMeta_(lead) : { ok: true, status: 'Skipped: not a Meta lead' };
    sheet.getRange(r, col['Meta status'] + 1).setValue(m.status);
    if (m.ok && m.status.indexOf('Sent') === 0) sheet.getRange(r, col['Meta sent at'] + 1).setValue(new Date());
    m.ok ? out.done++ : out.failed++;
  }
  if (!FINAL_GOOGLE.test(String(lead['Google Ads status']))) {
    sheet.getRange(r, col['Google Ads status'] + 1).setValue(queueForGoogle_(lead));
    out.done++;
  }
  return out;
}

function isMetaLead_(lead) {
  return !!(lead['Meta lead ID'] || lead['fbc'] || lead['fbp'] || lead['fbclid'] ||
    /facebook|instagram|meta|^fb$|^ig$/i.test(String(lead['UTM source'] || '')));
}

function sourceOf_(p) {
  if (p.meta_lead_id) return 'Meta instant form';
  if (p.gclid || p.gbraid || p.wbraid) return 'Google Ads';
  if (p.fbclid || /facebook|instagram|meta|^fb$|^ig$/i.test(p.utm_source || '')) return 'Meta ads (website)';
  if (p.utm_source) return 'Website (' + clean_(p.utm_source) + ')';
  return 'Website';
}

// ---- Qualified -> Google Ads (scheduled import from the "Google Ads upload" tab) ---------------

function queueForGoogle_(lead) {
  const gclid = String(lead['gclid'] || '').trim();
  if (!gclid) {
    return (lead['gbraid'] || lead['wbraid'])
      ? 'Skipped: iOS click (gbraid/wbraid only), which sheet uploads cannot match'
      : 'Skipped: no Google click ID';
  }
  const up = getUploadSheet_();
  const when = Utilities.formatDate(new Date(lead['Qualified at']), TIME_ZONE, 'yyyy-MM-dd HH:mm:ss');
  const email = String(lead['Email'] || '').trim().toLowerCase();
  const phone = normalisePhone_(lead['Phone']);
  const r = up.getLastRow() + 1;
  up.getRange(r, 1, 1, 8).setNumberFormat('@').setValues([[
    gclid, GOOGLE_CONVERSION_NAME, when, String(GOOGLE_CONVERSION_VALUE), GOOGLE_CONVERSION_VALUE === '' ? '' : GOOGLE_CONVERSION_CURRENCY,
    email ? hashList_([email])[0] : '', phone ? hashList_(['+' + phone])[0] : '', String(lead['Lead ID'] || ''),
  ]]);
  return 'Queued ' + Utilities.formatDate(new Date(), TIME_ZONE, 'dd MMM yyyy, HH:mm') + ' for the next Google Ads import';
}

// Google's import template: a parameters row, then the column headers, then one row per conversion.
function getUploadSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let up = ss.getSheetByName(GOOGLE_UPLOAD_SHEET);
  if (!up) {
    up = ss.insertSheet(GOOGLE_UPLOAD_SHEET);
    up.getRange(1, 1).setValue('Parameters:TimeZone=' + TIME_ZONE);
    up.getRange(2, 1, 1, 8).setValues([['Google Click ID', 'Conversion Name', 'Conversion Time', 'Conversion Value',
      'Conversion Currency', 'Email', 'Phone Number', 'Order ID']]).setFontWeight('bold');
    up.setFrozenRows(2);
  }
  return up;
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

  const metaLeadId = String(lead['Meta lead ID'] || '').replace(/\D/g, '');
  if (metaLeadId) userData.lead_id = metaLeadId; // instant form: Meta matches on its own lead ID

  const event = {
    event_name: META_EVENT_NAME,
    event_time: Math.floor(Date.now() / 1000),
    event_id: String(lead['Event ID'] || lead['Lead ID']),
    // Instant-form leads and rows without browser details go as CRM ("system_generated") events.
    // "website" needs the visitor's browser details.
    action_source: (metaLeadId || !userData.client_user_agent) ? 'system_generated' : 'website',
    user_data: userData,
    custom_data: {
      lead_id: String(lead['Lead ID'] || ''),
      format: String(lead['Format'] || ''),
      quantity: String(lead['Quantity'] || ''),
      utm_source: String(lead['UTM source'] || ''),
      utm_campaign: String(lead['UTM campaign'] || ''),
    },
  };
  if (metaLeadId) {
    event.custom_data.event_source = 'crm';
    event.custom_data.lead_event_source = 'Cartonne Google Sheet';
  }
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
