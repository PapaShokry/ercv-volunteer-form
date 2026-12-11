'use strict';
/* The audit trail: append-only, PII-free, and unable to break a request. */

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
const { install } = require('./mock-sheets');

const NEW_ID = '30005121234567';
const NEW_PHONE = '+201012345678';
const mock = install({ seed: {} });

const bootstrap = require('../api/bootstrap');
const begin = require('../api/begin');
const submit = require('../api/submit');
const health = require('../api/health');
const audit = require('../lib/audit');
const core = require('../lib/ercv-core');
const store = require('../lib/store');
const sheets = require('../lib/sheets');

function makeRes() {
  return { statusCode: 0, headers: {}, payload: null, setHeader() {}, end(s) { this.payload = JSON.parse(s); } };
}
async function call(handler, body, headers) {
  const res = makeRes();
  await handler({ method: 'POST', headers: Object.assign({ 'x-forwarded-for': '41.0.0.1' }, headers || {}), body }, res);
  return res.payload;
}
function details(id) {
  const d = core._nationalIdDetails_(id);
  return {
    identityType: 'NATIONAL_ID', identityNumber: id, nationality: 'مصري', visaValid: 'NA',
    identityDetailsVersion: 1, birthDate: d.birthDate, sex: d.sex, birthGovernorate: d.birthGovernorate,
  };
}
function payloadFor(id, phone) {
  return Object.assign({
    date: core._today_(), specialty: 'متطوعين', fullName: 'اسم تجريبي كامل',
    identityType: 'NATIONAL_ID', identityNumber: id, nationality: 'مصري', visaValid: 'NA',
    identityDetailsVersion: 1, hasMembership: false, membershipNumber: '', issuingCenter: '',
    residenceGovernorate: 'القاهرة', currentGovernorate: 'القاهرة',
    missionName: 'قافلة أطراف', whatsapp: phone, whatsappConfirm: phone,
    requestCorrection: false, notes: '',
  }, details(id));
}

function auditRows() {
  const grid = mock.tabs[audit.TAB] || [];
  return grid.slice(1);
}

test('the audit tab is created with its header and stays append-only', async () => {
  const cfg = await call(bootstrap, {});
  const started = await call(begin, Object.assign({ nonce: cfg.nonce }, details(NEW_ID)));
  assert.equal(started.ok, true, JSON.stringify(started));
  const done = await call(submit, {
    sessionToken: started.sessionToken,
    requestId: '22222222-3333-4444-8555-666666666666',
    payload: payloadFor(NEW_ID, NEW_PHONE),
  });
  assert.equal(done.ok, true, JSON.stringify(done));

  assert.ok(mock.tabs[audit.TAB], 'the audit tab was not created');
  assert.deepEqual(mock.tabs[audit.TAB][0], audit.HEAD);
  const rows = auditRows();
  assert.ok(rows.length >= 2, 'expected a begin row and a submit row, got ' + rows.length);
  const actions = rows.map((r) => r[2]);
  assert.ok(actions.includes('begin'));
  assert.ok(actions.includes('review_append'));
  for (const row of rows) {
    assert.equal(row.length, audit.COLUMNS);
    assert.match(row[0], /^\d{4}-\d{2}-\d{2}T/);
  }
});

test('the audit trail carries no identity, phone or name', async () => {
  const dump = JSON.stringify(auditRows());
  assert.equal(dump.includes(NEW_ID), false, 'identity in the audit tab');
  assert.equal(dump.includes(NEW_PHONE), false, 'phone in the audit tab');
  assert.equal(dump.includes('اسم تجريبي'), false, 'name in the audit tab');
  const refs = auditRows().map((r) => r[6]).filter(Boolean);
  assert.ok(refs.length > 0);
  for (const ref of refs) assert.match(ref, /^[0-9a-f]{12}$/);
});

test('a refused write lands in the audit tab with its reason and status', async () => {
  const cfg = await call(bootstrap, {});
  const started = await call(begin, Object.assign({ nonce: cfg.nonce }, details(NEW_ID)));
  const realAppend = store.appendReview;
  store.appendReview = async () => {
    throw new Error('SHEETS_400: Invalid requests[0]: You are trying to edit a protected cell or object.');
  };
  let refused;
  try {
    refused = await call(submit, {
      sessionToken: started.sessionToken,
      requestId: '33333333-4444-4555-8666-777777777777',
      payload: payloadFor(NEW_ID, NEW_PHONE),
    });
  } finally {
    store.appendReview = realAppend;
  }
  assert.equal(refused.ok, false);
  assert.equal(refused.notAccepted, true);
  assert.match(refused.message, /سجل المراجعة/);
  const row = auditRows().filter((r) => r[1] === '33333333-4444-4555-8666-777777777777').pop();
  assert.ok(row, 'no audit row for the refused request');
  assert.equal(row[2], 'error');
  assert.equal(row[3], 'refused');
  assert.equal(row[4], 'WRITE_REFUSED');
  assert.equal(Number(row[5]), 400);
});

test('the audit append failing does not fail the request', async () => {
  const cfg = await call(bootstrap, {});
  const started = await call(begin, Object.assign({ nonce: cfg.nonce }, details(NEW_ID)));
  const realAppend = sheets.append;
  const logged = [];
  const realLog = console.log;
  console.log = (line) => logged.push(String(line));
  sheets.append = async (id, range, values) => {
    if (String(range).indexOf(audit.TAB) >= 0) throw new Error('SHEETS_400: You are trying to edit a protected cell or object.');
    return realAppend(id, range, values);
  };
  let done;
  try {
    done = await call(submit, {
      sessionToken: started.sessionToken,
      requestId: '44444444-5555-4666-8777-888888888888',
      payload: payloadFor(NEW_ID, NEW_PHONE),
    });
  } finally {
    sheets.append = realAppend;
    console.log = realLog;
  }
  assert.equal(done.ok, true, 'the request should still succeed: ' + JSON.stringify(done));
  const parsed = logged.map((line) => { try { return JSON.parse(line); } catch (e) { return null; } }).filter(Boolean);
  const auditError = parsed.find((line) => line.stage === 'audit');
  assert.ok(auditError, 'the audit failure was not logged');
  assert.equal(auditError.reason, 'WRITE_REFUSED');
});

test('the diagnostics endpoint shows the audit tail and recent failures', async () => {
  const report = await call(health, {}, { 'x-ercv-diag-token': process.env.ERCV_DIAG_TOKEN });
  assert.equal(report.auditTab, audit.TAB);
  assert.ok(Array.isArray(report.auditTail) && report.auditTail.length > 0);
  assert.ok(Array.isArray(report.recentFailures));
  assert.ok(report.recentFailures.some((e) => e.reason === 'WRITE_REFUSED'), JSON.stringify(report.recentFailures));
  // A healthy submission is not a failure, however it ends.
  assert.ok(report.recentFailures.every((e) => e.outcome === 'refused' || e.outcome === 'failed'),
    JSON.stringify(report.recentFailures));
  const publicReport = await call(health, {});
  assert.deepEqual(Object.keys(publicReport).sort(), ['data', 'ok', 'status']);
});
