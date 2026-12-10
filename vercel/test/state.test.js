'use strict';
/* Two requests in a row can land on two different Vercel instances. Nothing the
 * form needs may live only in one instance's memory. */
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

const ID = '29901150112345';
const mock = install({ seed: {} });

const bootstrap = require('../api/bootstrap');
const begin = require('../api/begin');
const submit = require('../api/submit');
const core = require('../lib/ercv-core');
const redis = require('../lib/redis');
const state = require('../lib/state');

function makeRes() {
  return { statusCode: 0, headers: {}, payload: null, setHeader() {}, end(s) { this.payload = JSON.parse(s); } };
}
async function call(handler, body) {
  const res = makeRes();
  await handler({ method: 'POST', headers: { 'x-forwarded-for': '41.0.0.1' }, body }, res);
  return res.payload;
}
const details = core._nationalIdDetails_(ID);
function payload() {
  return {
    date: core._today_(), specialty: 'متطوعين', fullName: 'اسم تجريبي كامل',
    identityType: 'NATIONAL_ID', identityNumber: ID, nationality: 'مصري', visaValid: 'NA',
    identityDetailsVersion: 1, birthDate: details.birthDate, sex: details.sex,
    birthGovernorate: details.birthGovernorate, hasMembership: false, membershipNumber: '',
    issuingCenter: '', residenceGovernorate: 'القاهرة', currentGovernorate: 'القاهرة',
    missionName: 'قافلة أطراف', whatsapp: '+201012345678', whatsappConfirm: '+201012345678',
    requestCorrection: false, notes: '',
  };
}

test('a nonce from one instance is accepted by another', async () => {
  assert.equal(state.enabled, true);
  const cfg = await call(bootstrap, {});
  assert.match(cfg.nonce, /^v1\./);
  redis._clear(); // the next request lands on a fresh instance
  const started = await call(begin, {
    nonce: cfg.nonce, identityType: 'NATIONAL_ID', identityNumber: ID, nationality: 'مصري',
    visaValid: 'NA', identityDetailsVersion: 1, birthDate: details.birthDate, sex: details.sex,
    birthGovernorate: details.birthGovernorate,
  });
  assert.equal(started.ok, true, JSON.stringify(started));

  redis._clear(); // and so does the submit
  const done = await call(submit, {
    sessionToken: started.sessionToken,
    requestId: '12121212-3434-4565-8787-909090909090',
    payload: payload(),
  });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(mock.tabs['طلبات_مراجعة_المتطوعين'].length, 2);
});

test('a tampered nonce or session token is refused', async () => {
  const cfg = await call(bootstrap, {});
  const broken = cfg.nonce.slice(0, -1) + (cfg.nonce.slice(-1) === 'A' ? 'B' : 'A');
  const refused = await call(begin, {
    nonce: broken, identityType: 'NATIONAL_ID', identityNumber: ID, nationality: 'مصري',
    visaValid: 'NA', identityDetailsVersion: 1, birthDate: details.birthDate, sex: details.sex,
    birthGovernorate: details.birthGovernorate,
  });
  assert.equal(refused.ok, false);
  assert.equal(refused.message, 'انتهت الجلسة. أعد تحميل النموذج.');

  const started = await call(begin, {
    nonce: cfg.nonce, identityType: 'NATIONAL_ID', identityNumber: ID, nationality: 'مصري',
    visaValid: 'NA', identityDetailsVersion: 1, birthDate: details.birthDate, sex: details.sex,
    birthGovernorate: details.birthGovernorate,
  });
  assert.equal(started.ok, true, JSON.stringify(started));
  const forged = started.sessionToken.slice(0, -4) + 'AAAA';
  const bad = await call(submit, {
    sessionToken: forged, requestId: '56565656-7878-4901-8234-565656565656', payload: payload(),
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.message, 'انتهت الجلسة. عُد إلى خطوة الهوية أو أعد تحميل النموذج.');
});

test('an old nonce is refused', async () => {
  const realNow = Date.now;
  const cfg = await call(bootstrap, {});
  Date.now = () => realNow() + 3 * 60 * 60 * 1000; // three hours later
  try {
    const late = await call(begin, {
      nonce: cfg.nonce, identityType: 'NATIONAL_ID', identityNumber: ID, nationality: 'مصري',
      visaValid: 'NA', identityDetailsVersion: 1, birthDate: details.birthDate, sex: details.sex,
      birthGovernorate: details.birthGovernorate,
    });
    assert.equal(late.ok, false);
    assert.equal(late.message, 'انتهت الجلسة. أعد تحميل النموذج.');
  } finally {
    Date.now = realNow;
  }
});
