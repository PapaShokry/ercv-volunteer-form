'use strict';
/* Without ERCV_INDEX_SALT the app must not touch the shared cache for anything
 * identifying: the index is built per request and sessions stay in this
 * instance's memory. */
process.env.ERCV_ACCEPTING = '1';
process.env.ERCV_SOURCE_ID = 'unit-test-source-id';
process.env.ERCV_DIAG_TOKEN = 'unit-test-diag-token';
delete process.env.ERCV_INDEX_SALT;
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

const ID = '29901150112345';
const mock = install({ seed: {} });

const redis = require('../lib/redis');
const secrets = require('../lib/secrets');
const bootstrap = require('../api/bootstrap');
const begin = require('../api/begin');
const submit = require('../api/submit');
const health = require('../api/health');
const core = require('../lib/ercv-core');

// Record what would go to the shared cache, then keep it in this instance's
// memory so the flow still runs.
const sharedWrites = [];
redis.setJSON = async (key, value, ttl) => {
  sharedWrites.push(key);
  return redis.local.setJSON(key, value, ttl);
};

function makeRes() {
  return { statusCode: 0, headers: {}, payload: null, setHeader() {}, end(s) { this.payload = JSON.parse(s); } };
}
async function call(handler, body) {
  const res = makeRes();
  await handler({ method: 'POST', headers: { 'x-forwarded-for': '41.0.0.1' }, body }, res);
  return res.payload;
}
async function callDiag(handler, body) {
  const res = makeRes();
  await handler({
    method: 'GET',
    headers: { 'x-forwarded-for': '41.0.0.1', 'x-ercv-diag-token': process.env.ERCV_DIAG_TOKEN },
    body,
  }, res);
  return res.payload;
}

test('no salt: the app still works', async () => {
  assert.equal(secrets.enabled, false);
  const cfg = await call(bootstrap, {});
  const d = core._nationalIdDetails_(ID);
  const started = await call(begin, {
    nonce: cfg.nonce, identityType: 'NATIONAL_ID', identityNumber: ID, nationality: 'مصري',
    visaValid: 'NA', identityDetailsVersion: 1, birthDate: d.birthDate, sex: d.sex,
    birthGovernorate: d.birthGovernorate,
  });
  assert.equal(started.ok, true, JSON.stringify(started));
  const payload = Object.assign({
    date: core._today_(), specialty: 'متطوعين', fullName: 'اسم تجريبي كامل',
    identityType: 'NATIONAL_ID', identityNumber: ID, nationality: 'مصري', visaValid: 'NA',
    identityDetailsVersion: 1, birthDate: d.birthDate, sex: d.sex, birthGovernorate: d.birthGovernorate,
    hasMembership: false, membershipNumber: '', issuingCenter: '',
    residenceGovernorate: 'القاهرة', currentGovernorate: 'القاهرة',
    missionName: 'قافلة أطراف', whatsapp: '+201012345678', whatsappConfirm: '+201012345678',
    requestCorrection: false, notes: '',
  });
  const done = await call(submit, {
    sessionToken: started.sessionToken, requestId: '77777777-6666-4555-8444-333333333333', payload,
  });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(mock.tabs['طلبات_مراجعة_المتطوعين'].length, 2);
});

test('no salt: nothing identifying is offered to the shared cache', () => {
  assert.ok(sharedWrites.length > 0, 'the nonce and headers still use the cache');
  const identifying = sharedWrites.filter((k) => k.startsWith('ercv:idx:') || k.startsWith('ercv:ses:') || k.startsWith('ercv:rl:'));
  assert.deepEqual(identifying, []);
});

test('no salt: health says hashing is off', async () => {
  const report = await callDiag(health, {});
  assert.equal(report.identityHashing, 'off');
  assert.equal(report.indexCache, 'disabled');
  assert.equal(report.sessions, 'per-instance-memory');
  assert.match(report.warnings[0], /ERCV_INDEX_SALT/);
});
