'use strict';
/* Minimal Google Sheets v4 client: service-account JWT -> access token, then
 * plain REST calls. No SDK, so cold starts stay tiny. */

const crypto = require('crypto');
const API = 'https://sheets.googleapis.com/v4/spreadsheets';
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';

let tokenCache = { value: '', expiresAt: 0 };

function credentials() {
  const raw = String(process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) throw Object.assign(new Error('MISSING_GOOGLE_CREDENTIALS'), { setup: true });
  let text = raw;
  if (text.charAt(0) !== '{') {
    try { text = Buffer.from(text, 'base64').toString('utf8').trim(); } catch (e) { /* keep original */ }
  }
  let json = null;
  try { json = JSON.parse(text); } catch (e) { json = null; }
  if (!json || !json.client_email || !json.private_key) {
    throw Object.assign(new Error('BAD_GOOGLE_CREDENTIALS'), { setup: true });
  }
  json.private_key = String(json.private_key).replace(/\\n/g, '\n');
  return json;
}

function hasCredentials() {
  try { credentials(); return true; } catch (e) { return false; }
}

async function accessToken() {
  const now = Math.floor(Date.now() / 1000);
  if (tokenCache.value && tokenCache.expiresAt - 120 > now) return tokenCache.value;
  const c = credentials();
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({
    iss: c.client_email,
    scope: SCOPE,
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  });
  const signature = crypto.createSign('RSA-SHA256').update(unsigned).sign(c.private_key, 'base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: unsigned + '.' + signature,
    }).toString(),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body || !body.access_token) {
    const why = (body && (body.error_description || body.error)) || ('HTTP ' + res.status);
    throw new Error('GOOGLE_AUTH_FAILED: ' + why);
  }
  tokenCache = { value: body.access_token, expiresAt: now + Number(body.expires_in || 3600) };
  return tokenCache.value;
}

async function request(path, init) {
  let lastError = null;
  const attempts = 3;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const token = await accessToken();
    const headers = Object.assign({ authorization: 'Bearer ' + token }, (init && init.headers) || {});
    const res = await fetch(API + path, Object.assign({}, init, { headers }));
    if (res.status === 401 && attempt < attempts - 1) { tokenCache = { value: '', expiresAt: 0 }; continue; }
    if ((res.status === 429 || res.status >= 500) && attempt < attempts - 1) {
      // Sheets allows 60 reads a minute per user; wait it out rather than fail.
      await new Promise((r) => setTimeout(r, 700 * Math.pow(2, attempt)));
      lastError = 'HTTP ' + res.status;
      continue;
    }
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch (e) { body = null; }
    if (!res.ok) {
      const message = (body && body.error && body.error.message) || String(text).slice(0, 240);
      throw new Error('SHEETS_' + res.status + ': ' + message);
    }
    return body;
  }
  throw new Error('SHEETS_UNAVAILABLE: ' + (lastError || 'retries exhausted'));
}

function quote(sheet) { return "'" + String(sheet).replace(/'/g, "''") + "'"; }
function range(sheet, a1) { return quote(sheet) + '!' + a1; }

async function getMeta(id) {
  return request('/' + encodeURIComponent(id) + '?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title,index)');
}

async function getValues(id, a1, render) {
  const q = '?valueRenderOption=' + (render || 'UNFORMATTED_VALUE') + '&majorDimension=ROWS';
  const body = await request('/' + encodeURIComponent(id) + '/values/' + encodeURIComponent(a1) + q);
  return (body && body.values) || [];
}

/* values:batchGet takes its ranges as repeated query parameters. Posting a
 * JSON body to it returns Google's HTML 400 page, which is what broke the
 * duplicate-identity check for every identity that already had a row. */
async function batchGet(id, ranges, render) {
  const params = new URLSearchParams();
  params.set('valueRenderOption', render || 'UNFORMATTED_VALUE');
  params.set('majorDimension', 'ROWS');
  for (const r of ranges) params.append('ranges', r);
  const body = await request('/' + encodeURIComponent(id) + '/values:batchGet?' + params.toString());
  return (body && body.valueRanges) || [];
}

/* Creating a tab is the one structural write the app does, for the audit tab. */
async function addSheet(id, title) {
  return request('/' + encodeURIComponent(id) + ':batchUpdate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ requests: [{ addSheet: { properties: { title } } }] }),
  });
}

async function append(id, a1, values) {
  return request('/' + encodeURIComponent(id) + '/values/' + encodeURIComponent(a1) +
    ':append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS&includeValuesInResponse=false', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ majorDimension: 'ROWS', values }),
  });
}

async function update(id, a1, values) {
  return request('/' + encodeURIComponent(id) + '/values/' + encodeURIComponent(a1) +
    '?valueInputOption=USER_ENTERED&includeValuesInResponse=false', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ majorDimension: 'ROWS', values }),
  });
}

/* Structural and formatting writes: tab creation, cell colour, cell notes. */
async function batchUpdate(id, requests) {
  return request('/' + encodeURIComponent(id) + ':batchUpdate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ requests }),
  });
}

module.exports = { hasCredentials, credentials, accessToken, getMeta, getValues, batchGet, append, update, addSheet, batchUpdate, quote, range };
