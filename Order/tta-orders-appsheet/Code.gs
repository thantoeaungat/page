/**
 * TTA Order Management - Apps Script middleware for AppSheet REST API
 * Keep the AppSheet Application Access Key in Script Properties only.
 * Required Script Properties:
 *   APPSHEET_APP_ID
 *   APPSHEET_ACCESS_KEY
 *   APPSHEET_TABLE_NAME   (default: Orders)
 *   ADMIN_USERNAME
 *   ADMIN_PASSWORD_HASH  (SHA-256 hex; use hashPasswordForSetup() to generate)
 * Optional:
 *   VOUCHER_FOLDER_ID
 */

const APP_CONFIG = {
  REGION: 'www.appsheet.com',
  TOKEN_TTL_SECONDS: 21600, // 6 hours
  DEFAULT_TABLE: 'Orders',
  LOCALE: 'en-US'
};

function doGet(e) {
  try {
    const token = (e && e.parameter && e.parameter.token) || '';
    requireAuth_(token);
    const rows = callAppSheet_('Find', []);
    return json_(normalizeRows_(rows));
  } catch (err) {
    return json_({ status: 'error', message: safeMessage_(err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = String(body.action || '').toLowerCase();

    if (action === 'login') return handleLogin_(body);

    requireAuth_(body.token || '');

    if (action === 'create') return handleCreate_(body);
    if (action === 'update') return handleUpdate_(body);
    if (action === 'delete') return handleDelete_(body);

    throw new Error('Unsupported action.');
  } catch (err) {
    return json_({ status: 'error', message: safeMessage_(err) });
  }
}

function handleLogin_(body) {
  const props = PropertiesService.getScriptProperties();
  const expectedUser = props.getProperty('ADMIN_USERNAME') || '';
  const expectedHash = props.getProperty('ADMIN_PASSWORD_HASH') || '';
  const actualUser = String(body.username || '');
  const actualHash = sha256Hex_(String(body.password || ''));

  if (!expectedUser || !expectedHash) throw new Error('Admin login is not configured.');
  if (actualUser !== expectedUser || !constantTimeEqual_(actualHash, expectedHash)) {
    throw new Error('Invalid username or password.');
  }

  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('auth_' + token, 'admin', APP_CONFIG.TOKEN_TTL_SECONDS);
  return json_({ status: 'success', token: token, role: 'admin' });
}

function handleCreate_(body) {
  const rowId = String(body.rowId || '') || makeOrderId_();
  const voucherLink = saveVoucherIfProvided_(body) || String(body.existingVoucherLink || '');
  const row = {
    rowId: rowId,
    date: String(body.date || ''),
    name: String(body.name || '').trim(),
    phone: String(body.phone || '').trim(),
    address: String(body.address || '').trim(),
    username: String(body.username || '').trim(),
    status: String(body.status || 'မပို့ရသေး'),
    courier: String(body.courier || '').trim(),
    voucherLink: voucherLink
  };
  validateOrder_(row);
  callAppSheet_('Add', [row]);
  return json_({ status: 'success', rowId: rowId });
}

function handleUpdate_(body) {
  const rowId = String(body.rowId || '').trim();
  if (!rowId) throw new Error('Order ID is required for update.');
  const oldVoucher = String(body.existingVoucherLink || '');
  const voucherLink = saveVoucherIfProvided_(body) || oldVoucher;
  const row = {
    rowId: rowId,
    date: String(body.date || ''),
    name: String(body.name || '').trim(),
    phone: String(body.phone || '').trim(),
    address: String(body.address || '').trim(),
    username: String(body.username || '').trim(),
    status: String(body.status || 'မပို့ရသေး'),
    courier: String(body.courier || '').trim(),
    voucherLink: voucherLink
  };
  validateOrder_(row);
  callAppSheet_('Edit', [row]);
  return json_({ status: 'success', rowId: rowId });
}

function handleDelete_(body) {
  const rowId = String(body.rowId || '').trim();
  if (!rowId) throw new Error('Order ID is required for delete.');
  callAppSheet_('Delete', [{ rowId: rowId }]);
  return json_({ status: 'success' });
}

function callAppSheet_(action, rows) {
  const props = PropertiesService.getScriptProperties();
  const appId = props.getProperty('APPSHEET_APP_ID');
  const accessKey = props.getProperty('APPSHEET_ACCESS_KEY');
  const tableName = props.getProperty('APPSHEET_TABLE_NAME') || APP_CONFIG.DEFAULT_TABLE;
  if (!appId || !accessKey || !tableName) {
    throw new Error('AppSheet API settings are missing in Script Properties.');
  }

  const url = 'https://' + APP_CONFIG.REGION + '/api/v2/apps/' +
    encodeURIComponent(appId) + '/tables/' + encodeURIComponent(tableName) + '/Action';
  const payload = {
    Action: action,
    Properties: { Locale: APP_CONFIG.LOCALE, Timezone: 'Asia/Yangon' },
    Rows: rows || []
  };
  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { ApplicationAccessKey: accessKey },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  const code = response.getResponseCode();
  const text = response.getContentText();
  let parsed;
  try { parsed = text ? JSON.parse(text) : {}; } catch (_) { parsed = { raw: text }; }
  if (code < 200 || code >= 300) {
    const detail = (parsed && (parsed.Message || parsed.message || parsed.Error || parsed.error)) || text;
    throw new Error('AppSheet API error (' + code + '): ' + String(detail).slice(0, 500));
  }
  if (parsed && (parsed.Error || parsed.error)) {
    throw new Error('AppSheet API error: ' + String(parsed.Error || parsed.error));
  }
  return parsed;
}

function normalizeRows_(result) {
  if (Array.isArray(result)) return result;
  if (result && Array.isArray(result.Rows)) return result.Rows;
  if (result && Array.isArray(result.rows)) return result.rows;
  return [];
}

function saveVoucherIfProvided_(body) {
  if (!body.fileData) return '';
  const match = String(body.fileData).match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new Error('Voucher image data is invalid.');
  const mimeType = match[1];
  const bytes = Utilities.base64Decode(match[2]);
  const originalName = String(body.fileName || 'voucher').replace(/[\\/:*?"<>|]/g, '_');
  const blob = Utilities.newBlob(bytes, mimeType, Date.now() + '_' + originalName);
  const folderId = PropertiesService.getScriptProperties().getProperty('VOUCHER_FOLDER_ID');
  const file = folderId ? DriveApp.getFolderById(folderId).createFile(blob) : DriveApp.createFile(blob);
  // Deliberately do not make customer voucher files public. Grant Drive access only
  // to the intended admin/AppSheet users through the owning Google account/folder.
  return file.getUrl();
}

function validateOrder_(row) {
  if (!row.name || !row.phone || !row.address || !row.date) {
    throw new Error('Date, name, phone and address are required.');
  }
  if (row.status !== 'မပို့ရသေး' && row.status !== 'ပို့ပြီး') {
    throw new Error('Invalid delivery status.');
  }
}

function requireAuth_(token) {
  if (!token || CacheService.getScriptCache().get('auth_' + token) !== 'admin') {
    throw new Error('Session expired. Please login again.');
  }
}

function makeOrderId_() {
  const date = Utilities.formatDate(new Date(), 'Asia/Yangon', 'yyyyMMdd');
  return 'ORD-' + date + '-' + Utilities.getUuid().slice(0, 8).toUpperCase();
}

function sha256Hex_(value) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8);
  return bytes.map(function(b) { const v = (b + 256) % 256; return ('0' + v.toString(16)).slice(-2); }).join('');
}

function constantTimeEqual_(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

function safeMessage_(err) {
  return (err && err.message) ? err.message : 'Unexpected server error.';
}

// Run this helper with your own password in Apps Script, then copy the logged hash
// into Script Properties as ADMIN_PASSWORD_HASH. Do not leave a real password here.
function hashPasswordForSetup(password) {
  const hash = sha256Hex_(String(password || ''));
  console.log(hash);
  return hash;
}

// Optional connectivity test: run after setting AppSheet Script Properties.
function testAppSheetConnection() {
  const result = callAppSheet_('Find', []);
  console.log(JSON.stringify(result).slice(0, 4000));
}
