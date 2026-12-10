'use strict';
process.env.ERCV_ACCEPTING = '1';
process.env.ERCV_SOURCE_ID = 'unit-test-source-id';
process.env.ERCV_DIAG_TOKEN = 'unit-test-diag-token';
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;

// A throwaway RSA key so the service-account JWT path runs for real against the
// mocked Sheets API (no network, no Google project needed).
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
const { install, createWorkbook } = require('./mock-sheets');

const NEW_ID = '29901150112345';   // 1999-01-15, Cairo, female
const OLD_ID = '29505121201237';   // 1995-05-12, Cairo

const mock = install({ seed: {} });

const bootstrap = require('../api/bootstrap');
const begin = require('../api/begin');
const submit = require('../api/submit');
const core = require('../lib/ercv-core');
const store = require('../lib/store');

function makeReq(body) {
  return { method: 'POST', headers: { 'x-forwarded-for': '41.0.0.1' }, body };
}
function makeRes() {
  return {
    statusCode: 0, headers: {}, payload: null,
    setHeader(k, v) { this.headers[k] = v; },
    end(s) { this.payload = JSON.parse(s); },
  };
}
async function call(handler, body) {
  const res = makeRes();
  await handler(makeReq(body), res);
  return res.payload;
}

function payloadFor(id, details, extra) {
  return Object.assign({
    date: core._today_(),
    specialty: 'متطوعين',
    fullName: 'اسم تجريبي كامل',
    identityType: 'NATIONAL_ID',
    identityNumber: id,
    nationality: 'مصري',
    visaValid: 'NA',
    identityDetailsVersion: 1,
    birthDate: details.birthDate,
    sex: details.sex,
    birthGovernorate: details.birthGovernorate,
    hasMembership: false,
    membershipNumber: '',
    issuingCenter: '',
    residenceGovernorate: 'القاهرة',
    currentGovernorate: 'القاهرة',
    missionName: 'قافلة أطراف',
    whatsapp: '+201012345678',
    whatsappConfirm: '+201012345678',
    requestCorrection: false,
    notes: '',
  }, extra || {});
}

test('config lists come from the deployed Apps Script', () => {
  const cfg = core._config_();
  assert.equal(cfg.ok, true);
  assert.equal(cfg.specialties.length, 7);
  assert.equal(cfg.governorates.length, 27);
  assert.ok(cfg.nationalities.includes('مصري'));
  assert.match(cfg.today, /^\d{4}-\d{2}-\d{2}$/);
});

test('hash is ASCII-lossy exactly like Apps Script computeDigest', () => {
  assert.equal(core._hash_({ a: 'مرحبا', b: 1 }), core._hash_({ a: '?????', b: 1 }));
  assert.notEqual(core._hash_({ a: 'x', b: 1 }), core._hash_({ a: 'x', b: 2 }));
});

test('national id parsing matches the form summary', () => {
  const d = core._nationalIdDetails_(NEW_ID);
  assert.equal(d.birthDate, '1999-01-15');
  assert.equal(d.sex, 'FEMALE');
  assert.equal(d.birthGovernorate, 'القاهرة');
});

test('bootstrap returns a fresh nonce', async () => {
  const first = await call(bootstrap, {});
  const second = await call(bootstrap, {});
  assert.equal(first.ok, true);
  assert.notEqual(first.nonce, second.nonce);
});

test('new volunteer: begin then submit appends one pending review row', async () => {
  const cfg = await call(bootstrap, {});
  const started = await call(begin, {
    nonce: cfg.nonce,
    identityType: 'NATIONAL_ID',
    identityNumber: NEW_ID,
    nationality: 'مصري',
    visaValid: 'NA',
    identityDetailsVersion: 1,
    birthDate: '1999-01-15',
    sex: 'FEMALE',
    birthGovernorate: 'القاهرة',
  });
  assert.equal(started.ok, true, JSON.stringify(started));
  assert.equal(started.existing, false);

  const requestId = '11111111-2222-4333-8444-555555555555';
  const payload = payloadFor(NEW_ID, core._nationalIdDetails_(NEW_ID));
  const done = await call(submit, { sessionToken: started.sessionToken, requestId, payload });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(done.status, 'pending');
  assert.match(done.receipt, /^ERCV-[0-9A-F]{16}$/);

  const rows = mock.tabs['طلبات_مراجعة_المتطوعين'];
  assert.equal(rows.length, 2);
  const row = rows[1];
  assert.equal(row.length, 30);
  assert.equal(row[0], done.receipt);
  assert.equal(row[2], 'PENDING');
  assert.equal(row[3], 'معلق');
  assert.equal(row[5], payload.date);
  assert.equal(row[6], 'متطوعين');
  assert.equal(row[9], NEW_ID);
  assert.equal(row[18], '+201012345678');
  assert.equal(row[19], 'لا');
  assert.ok(row[21].startsWith('تفاصيل الهوية التي أكدها المتقدم'), 'readable was: ' + JSON.stringify(String(row[21]).slice(0, 80)));
  const stored = JSON.parse(row[25]);
  assert.equal(core._hash_(stored), row[24]);
  assert.equal(row[26], false);
  assert.equal(row[29], 0);
});

test('same requestId again returns the same receipt and writes nothing', async () => {
  const cfg = await call(bootstrap, {});
  const started = await call(begin, {
    nonce: cfg.nonce,
    identityType: 'NATIONAL_ID',
    identityNumber: NEW_ID,
    nationality: 'مصري',
    visaValid: 'NA',
    identityDetailsVersion: 1,
    birthDate: '1999-01-15',
    sex: 'FEMALE',
    birthGovernorate: 'القاهرة',
  });
  const requestId = '11111111-2222-4333-8444-555555555555';
  const payload = payloadFor(NEW_ID, core._nationalIdDetails_(NEW_ID));
  const before = mock.tabs['طلبات_مراجعة_المتطوعين'].length;
  const again = await call(submit, { sessionToken: started.sessionToken, requestId, payload });
  assert.equal(again.ok, true, JSON.stringify(again));
  assert.equal(again.message, 'سبق استلام هذا الطلب للمراجعة؛ لم يُنشأ طلب مكرر.');
  assert.equal(mock.tabs['طلبات_مراجعة_المتطوعين'].length, before);
});

test('a requestId reused with different data is rejected', async () => {
  const cfg = await call(bootstrap, {});
  const started = await call(begin, {
    nonce: cfg.nonce,
    identityType: 'NATIONAL_ID',
    identityNumber: NEW_ID,
    nationality: 'مصري',
    visaValid: 'NA',
    identityDetailsVersion: 1,
    birthDate: '1999-01-15',
    sex: 'FEMALE',
    birthGovernorate: 'القاهرة',
  });
  const requestId = '11111111-2222-4333-8444-555555555555';
  const payload = payloadFor(NEW_ID, core._nationalIdDetails_(NEW_ID), { missionName: 'أخرى' });
  const clash = await call(submit, { sessionToken: started.sessionToken, requestId, payload });
  assert.equal(clash.ok, false);
  assert.equal(clash.message, 'رقم الطلب محفوظ ببيانات مختلفة. لم تتغير النسخة المحفوظة.');
});

test('invalid national id is refused with the Arabic message', async () => {
  const cfg = await call(bootstrap, {});
  const bad = await call(begin, {
    nonce: cfg.nonce,
    identityType: 'NATIONAL_ID',
    identityNumber: '12345',
    nationality: 'مصري',
    visaValid: 'NA',
    identityDetailsVersion: 1,
    birthDate: '1999-01-15',
    sex: 'FEMALE',
    birthGovernorate: 'القاهرة',
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.notAccepted, true);
  assert.match(bad.message, /14/);
});

test('nonce attempt limit stops repeated lookups', async () => {
  const cfg = await call(bootstrap, {});
  const base = {
    nonce: cfg.nonce,
    identityType: 'NATIONAL_ID',
    identityNumber: NEW_ID,
    nationality: 'مصري',
    visaValid: 'NA',
    identityDetailsVersion: 1,
    birthDate: '1999-01-15',
    sex: 'FEMALE',
    birthGovernorate: 'القاهرة',
  };
  let last = null;
  for (let i = 0; i < 7; i++) last = await call(begin, base);
  assert.equal(last.ok, false);
  assert.match(last.message, /المحاولات/);
});

test('existing volunteer: unchanged profile records attendance on the matched row', async () => {
  mock.tabs['متطوعين'].push(['1', 'اسم قديم كامل', OLD_ID, '+201012345678', 'لا', '', 'القاهرة', '+201012345678']);
  await store.invalidateIndex();
  const details = core._nationalIdDetails_(OLD_ID);
  const cfg = await call(bootstrap, {});
  const started = await call(begin, {
    nonce: cfg.nonce, identityType: 'NATIONAL_ID', identityNumber: OLD_ID, nationality: 'مصري',
    visaValid: 'NA', identityDetailsVersion: 1, birthDate: details.birthDate, sex: details.sex,
    birthGovernorate: details.birthGovernorate,
  });
  assert.equal(started.ok, true, JSON.stringify(started));
  assert.equal(started.existing, true);
  assert.equal(started.profile.fullName, 'اسم قديم كامل');

  const payload = payloadFor(OLD_ID, details, {
    fullName: 'اسم قديم كامل', profileVersion: 1, contactPhone: '+201012345678',
  });
  const done = await call(submit, {
    sessionToken: started.sessionToken,
    requestId: '22222222-3333-4444-8555-666666666666',
    payload,
  });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(done.status, 'recorded');
  const day = Number(payload.date.slice(-2));
  assert.equal(mock.tabs['متطوعين'][1][7 + day], 1, 'attendance mark in the day column');
  assert.equal(mock.tabs[core.ERCV.REVIEW_SHEET].length, 2, 'no extra review row');
});

test('existing volunteer: a correction goes to review, source row untouched', async () => {
  await store.invalidateIndex();
  const details = core._nationalIdDetails_(OLD_ID);
  const cfg = await call(bootstrap, {});
  const started = await call(begin, {
    nonce: cfg.nonce, identityType: 'NATIONAL_ID', identityNumber: OLD_ID, nationality: 'مصري',
    visaValid: 'NA', identityDetailsVersion: 1, birthDate: details.birthDate, sex: details.sex,
    birthGovernorate: details.birthGovernorate,
  });
  const payload = payloadFor(OLD_ID, details, {
    fullName: 'اسم مصحح كامل', profileVersion: 1, contactPhone: '+201012345678',
    requestCorrection: true, hasMembership: true, membershipNumber: 'M-77',
    issuingCenter: 'مدينة نصر - المركز العام',
  });
  const done = await call(submit, {
    sessionToken: started.sessionToken,
    requestId: '33333333-4444-4555-8666-777777777777',
    payload,
  });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(done.status, 'pending');
  const row = mock.tabs[core.ERCV.REVIEW_SHEET].slice(-1)[0];
  assert.equal(row[19], 'نعم');
  assert.equal(row[26], true);
  assert.ok(row[21].startsWith('تفاصيل الهوية التي أكدها المتقدم'), row[21].slice(0, 40));
  assert.ok(row[21].includes('التصحيح المقترح للسجل الحالي'));
  assert.equal(mock.tabs['متطوعين'][1][1], 'اسم قديم كامل', 'source profile not changed');
});

test('a date outside the open month is refused', async () => {
  const details = core._nationalIdDetails_(NEW_ID);
  const cfg = await call(bootstrap, {});
  const started = await call(begin, {
    nonce: cfg.nonce, identityType: 'NATIONAL_ID', identityNumber: NEW_ID, nationality: 'مصري',
    visaValid: 'NA', identityDetailsVersion: 1, birthDate: details.birthDate, sex: details.sex,
    birthGovernorate: details.birthGovernorate,
  });
  const payload = payloadFor(NEW_ID, details, { date: '2020-01-05' });
  const done = await call(submit, {
    sessionToken: started.sessionToken,
    requestId: '44444444-5555-4666-8777-888888888888',
    payload,
  });
  assert.equal(done.ok, false);
  assert.match(done.message, /التاريخ/);
});

test('identity mismatch between begin and submit is refused', async () => {
  const details = core._nationalIdDetails_(NEW_ID);
  const cfg = await call(bootstrap, {});
  const started = await call(begin, {
    nonce: cfg.nonce, identityType: 'NATIONAL_ID', identityNumber: NEW_ID, nationality: 'مصري',
    visaValid: 'NA', identityDetailsVersion: 1, birthDate: details.birthDate, sex: details.sex,
    birthGovernorate: details.birthGovernorate,
  });
  const payload = payloadFor(NEW_ID, details, { fullName: 'اسم تجريبي كامل' });
  payload.identityNumber = OLD_ID;
  const done = await call(submit, {
    sessionToken: started.sessionToken,
    requestId: '55555555-6666-4777-8888-999999999999',
    payload,
  });
  assert.equal(done.ok, false);
  assert.equal(done.notAccepted, true);
});
