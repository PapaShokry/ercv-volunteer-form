'use strict';
/* Nothing identifying may reach the cache: the identity index is keyed by an
 * HMAC, sessions keep a digest, and rate-limit keys hold a digest of the IP. */
process.env.ERCV_ACCEPTING = '1';
process.env.ERCV_SOURCE_ID = 'unit-test-source-id';
process.env.ERCV_DIAG_TOKEN = 'unit-test-diag-token';
process.env.ERCV_INDEX_SALT = 'unit-test-salt-0123456789abcdef';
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

const KNOWN_ID = '29001011234567';   // synthetic, seeded in the sheet
const KNOWN_PHONE = '+201000000001';
const NEW_ID = '29901150112345';     // synthetic, not in the sheet
const NEW_PHONE = '+201012345678';

const dayCells = Array.from({ length: 31 }, () => '');
const seededRow = [
  '1', 'اسم مستخدم تجريبي', KNOWN_ID, KNOWN_PHONE, '', '', 'القاهرة', KNOWN_PHONE,
  ...dayCells, 0,
];
const mock = install({ seed: { 'متطوعين': [seededRow] } });

const bootstrap = require('../api/bootstrap');
const begin = require('../api/begin');
const submit = require('../api/submit');
const health = require('../api/health');
const core = require('../lib/ercv-core');
const store = require('../lib/store');
const redis = require('../lib/redis');
const secrets = require('../lib/secrets');

function makeReq(body) {
  return { method: 'POST', headers: { 'x-forwarded-for': '41.0.0.1' }, body };
}
function makeRes() {
  return { statusCode: 0, headers: {}, payload: null, setHeader() {}, end(s) { this.payload = JSON.parse(s); } };
}
async function call(handler, body) {
  const res = makeRes();
  await handler(makeReq(body), res);
  return res.payload;
}
/* Health diagnostics need the token; the public surface must not carry them. */
async function callDiag(handler, body, token) {
  const res = makeRes();
  await handler({
    method: 'GET',
    headers: { 'x-forwarded-for': '41.0.0.1', 'x-ercv-diag-token': token === undefined ? process.env.ERCV_DIAG_TOKEN : token },
    body,
  }, res);
  return res.payload;
}
function identityBody(id) {
  const d = core._nationalIdDetails_(id);
  return {
    identityType: 'NATIONAL_ID', identityNumber: id, nationality: 'مصري', visaValid: 'NA',
    identityDetailsVersion: 1, birthDate: d.birthDate, sex: d.sex, birthGovernorate: d.birthGovernorate,
  };
}
function payloadFor(id, phone) {
  const d = core._nationalIdDetails_(id);
  return Object.assign({
    date: core._today_(), specialty: 'متطوعين', fullName: 'اسم تجريبي كامل',
    identityType: 'NATIONAL_ID', identityNumber: id, nationality: 'مصري', visaValid: 'NA',
    identityDetailsVersion: 1, birthDate: d.birthDate, sex: d.sex, birthGovernorate: d.birthGovernorate,
    hasMembership: false, membershipNumber: '', issuingCenter: '',
    residenceGovernorate: 'القاهرة', currentGovernorate: 'القاهرة',
    missionName: 'قافلة أطراف', whatsapp: phone, whatsappConfirm: phone,
    requestCorrection: false, notes: '',
  });
}

function cacheDump() {
  return JSON.stringify(redis._dump());
}

test('the salt is active for this run', () => {
  assert.equal(secrets.enabled, true);
  assert.equal(secrets.idKey(KNOWN_ID).length, 64);
  assert.equal(secrets.idKey(KNOWN_ID), secrets.idKey(KNOWN_ID));
  assert.notEqual(secrets.idKey(KNOWN_ID), secrets.idKey(NEW_ID));
});

test('identity index is keyed by digest, never by the identity itself', async () => {
  await store.identityIndex(true);
  const dump = redis._dump();
  const entry = dump.find(([k]) => k === 'ercv:idx:v2');
  assert.ok(entry, 'index was cached');
  const keys = Object.keys(entry[1].sheets['متطوعين']);
  assert.ok(keys.length >= 1);
  for (const k of keys) assert.match(k, /^[0-9a-f]{64}$/);
  assert.ok(!keys.includes(KNOWN_ID));
  assert.ok(!cacheDump().includes(KNOWN_ID), 'raw identity found in the cache');
  assert.ok(!cacheDump().includes(KNOWN_PHONE), 'raw phone found in the cache');
});

test('duplicate detection still finds the seeded row', async () => {
  const cfg = await call(bootstrap, {});
  const started = await call(begin, Object.assign({ nonce: cfg.nonce }, identityBody(KNOWN_ID)));
  assert.equal(started.ok, true, JSON.stringify(started));
  assert.equal(started.existing, true);
  assert.equal(started.profile.fullName, 'اسم مستخدم تجريبي');
  const matches = await store.findMatches(KNOWN_ID);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].row, 2);
});

test('sessions hold a digest and the full flow still works', async () => {
  const cfg = await call(bootstrap, {});
  const started = await call(begin, Object.assign({ nonce: cfg.nonce }, identityBody(NEW_ID)));
  assert.equal(started.ok, true, JSON.stringify(started));
  // With the salt set the session is a sealed token, not a cache entry.
  assert.match(started.sessionToken, /^s1\./);
  assert.ok(!started.sessionToken.includes(NEW_ID));
  const opened = require('../lib/state').openSession(started.sessionToken);
  assert.match(opened.f.d, /^[0-9a-f]{64}$/);
  assert.equal(opened.f.v, undefined);
  assert.equal(redis._dump().some(([k]) => k.startsWith('ercv:ses:')), false);

  const requestId = '99999999-8888-4777-8666-555555555555';
  const done = await call(submit, {
    sessionToken: started.sessionToken, requestId, payload: payloadFor(NEW_ID, NEW_PHONE),
  });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.match(done.receipt, /^ERCV-[0-9A-F]{16}$/);
  assert.equal(mock.tabs['طلبات_مراجعة_المتطوعين'].length, 2);

  const dump = cacheDump();
  assert.ok(!dump.includes(NEW_ID), 'raw identity leaked into the cache');
  assert.ok(!dump.includes(NEW_PHONE), 'raw phone leaked into the cache');
  assert.ok(!dump.includes('41.0.0.1'), 'raw client address leaked into the cache');
});

test('a refused write is reported as refused, not as retryable', async () => {
  const cfg = await call(bootstrap, {});
  const started = await call(begin, Object.assign({ nonce: cfg.nonce }, identityBody(NEW_ID)));
  assert.equal(started.ok, true, JSON.stringify(started));
  const realAppend = store.appendReview;
  const logged = [];
  const realError = console.error;
  const realLog = console.log;
  console.error = (line) => logged.push(String(line));
  console.log = (line) => logged.push(String(line));
  store.appendReview = async () => {
    throw new Error('SHEETS_400: Invalid requests[0]: You are trying to edit a protected cell or object.');
  };
  let refused;
  try {
    refused = await call(submit, {
      sessionToken: started.sessionToken,
      requestId: '11111111-2222-4333-8444-555555555555',
      payload: payloadFor(NEW_ID, NEW_PHONE),
    });
  } finally {
    store.appendReview = realAppend;
    console.error = realError;
    console.log = realLog;
  }
  assert.equal(refused.ok, false);
  assert.equal(refused.notAccepted, true);
  assert.match(refused.message, /سجل المراجعة/);
  assert.doesNotMatch(refused.message, /أعد المحاولة/);
  assert.equal(JSON.stringify(refused).includes('protected cell'), false, 'upstream text leaked to the caller');
  const parsed = logged.map((line) => { try { return JSON.parse(line); } catch (e) { return null; } }).filter(Boolean);
  const failure = parsed.find((line) => line.stage === 'submit' && line.outcome === 'refused');
  assert.ok(failure, 'no submit log line: ' + logged.join(' | '));
  assert.equal(failure.step, 'review_append');
  assert.equal(failure.reason, 'WRITE_REFUSED');
  assert.equal(failure.gstatus, 400);
  assert.match(failure.gmsg, /protected cell/, 'the upstream reason was not logged');
  assert.equal(JSON.stringify(failure).includes(NEW_ID), false, 'the identity reached the log');
});

test('health reports the hashing mode behind the diagnostics token', async () => {
  const report = await callDiag(health, {});
  assert.equal(report.identityHashing, 'hmac-sha256');
  assert.equal(report.sessions, 'sealed-token');
  assert.equal(report.requestState, 'stateless');
  assert.equal(report.warnings, undefined);
});

test('public health carries only up/down and reachability', async () => {
  const report = await call(health, {});
  assert.deepEqual(Object.keys(report).sort(), ['data', 'ok', 'status']);
  assert.equal(report.ok, true);
  assert.equal(report.status, 'operational');
  assert.equal(report.data, 'reachable');
  const text = JSON.stringify(report);
  for (const name of [core.ERCV.REVIEW_SHEET].concat(core.ERCV.SHEETS)) {
    assert.equal(text.includes(name), false, 'health leaked a sheet or tab name');
  }
  assert.equal(/[A-Za-z0-9_-]{25,}/.test(text), false, 'health leaked an opaque identifier');
  assert.equal(text.includes('unit-test-source-id'), false, 'health leaked the source id');
});

test('public health hides the same detail when the diagnostics token is wrong', async () => {
  const report = await callDiag(health, {}, 'not-the-token');
  assert.deepEqual(Object.keys(report).sort(), ['data', 'ok', 'status']);
});
