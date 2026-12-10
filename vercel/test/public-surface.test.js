'use strict';
/* Every public endpoint is reachable by anyone with the link, so none of them
 * may echo the source sheet's identity or the upstream error text. The source
 * sheet is link-shared: publishing its id publishes an edit link. */

process.env.ERCV_ACCEPTING = '1';
process.env.ERCV_INDEX_SALT = 'unit-test-salt-0123456789abcdef';
process.env.ERCV_SOURCE_ID = 'unit-test-source-id';
process.env.ERCV_DIAG_TOKEN = 'unit-test-diag-token';
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;

const { generateKeyPairSync } = require('crypto');
const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
process.env.GOOGLE_SERVICE_ACCOUNT_JSON = JSON.stringify({
  type: 'service_account',
  client_email: 'ercv-test@example.iam.gserviceaccount.com',
  private_key: privateKey,
});

const test = require('node:test');
const assert = require('node:assert/strict');

const UPSTREAM = 'Sheets API 403: The caller does not have permission for spreadsheet unit-test-source-id';

/* Every outbound call fails, the way an expired key or a revoked share would. */
globalThis.fetch = async () => ({
  ok: false,
  status: 403,
  headers: { get: () => 'application/json' },
  text: async () => JSON.stringify({ error: { code: 403, message: UPSTREAM, status: 'PERMISSION_DENIED' } }),
  json: async () => ({ error: { code: 403, message: UPSTREAM, status: 'PERMISSION_DENIED' } }),
});

const bootstrap = require('../api/bootstrap');
const begin = require('../api/begin');
const submit = require('../api/submit');
const health = require('../api/health');
const core = require('../lib/ercv-core');

function call(handler, body, headers) {
  const res = {
    statusCode: 0, headers: {}, payload: null,
    setHeader() {},
    end(s) { this.payload = JSON.parse(s); },
  };
  const req = { method: 'POST', headers: Object.assign({ 'x-forwarded-for': '41.0.0.1' }, headers || {}), body };
  return handler(req, res).then(() => ({ status: res.statusCode, body: res.payload, text: JSON.stringify(res.payload) }));
}

const IDENTIFYING = [
  'unit-test-source-id',
  core.ERCV.REVIEW_SHEET,
  ...core.ERCV.SHEETS,
  '_ERCV_RESIDENCE_PROFILE_V1',
];
const UPSTREAM_TEXT = ['Sheets API', 'PERMISSION_DENIED', '403', 'does not have permission', 'service_account', 'stack'];

function assertClean(name, text) {
  for (const value of IDENTIFYING) assert.equal(text.includes(value), false, name + ' leaked ' + value);
  for (const value of UPSTREAM_TEXT) assert.equal(text.includes(value), false, name + ' leaked upstream text: ' + value);
}

test('health with unreachable data says only that', async () => {
  const { status, body, text } = await call(health, {});
  assert.equal(status, 503);
  assert.deepEqual(Object.keys(body).sort(), ['data', 'ok', 'status']);
  assert.equal(body.data, 'unreachable');
  assertClean('health', text);
});

test('bootstrap with unreachable data stays generic', async () => {
  const { body, text } = await call(bootstrap, {});
  assert.equal(body.ok, false);
  assert.match(body.message, /غير متاح/);
  assertClean('bootstrap', text);
});

test('begin with unreachable data stays generic', async () => {
  const { body, text } = await call(begin, { nonce: 'n', identityNumber: '29001011234567', identityType: 'NATIONAL_ID', nationality: 'مصري', visaValid: 'NA' });
  assert.equal(body.ok, false);
  assert.equal(body.notAccepted, true);
  // Either the nonce check or the sheet read fails first; both stay generic.
  assert.match(body.message, /تعذر فحص الطلب|انتهت الجلسة/);
  assertClean('begin', text);
});

test('submit with unreachable data stays generic', async () => {
  const { body, text } = await call(submit, {
    sessionToken: 'x', requestId: '99999999-8888-4777-8666-555555555555', payload: {},
  });
  assert.equal(body.ok, false);
  assertClean('submit', text);
});

