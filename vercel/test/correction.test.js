'use strict';
/* The correction policy.
 *
 * The allow-list is shipped dark: CORRECTION.AUTO_APPLY is false, so every
 * correction still queues and the audit row still says pending. These tests
 * prove that, and they prove the machinery behind the switch by turning it on
 * in-process, so flipping the config value is the only step left. */

process.env.ERCV_ACCEPTING = '1';
process.env.ERCV_INDEX_SALT = 'unit-test-salt-0123456789abcdef';
process.env.ERCV_SOURCE_ID = 'unit-test-source-id';
process.env.ERCV_DIAG_TOKEN = 'unit-test-diag-token';
delete process.env.ERCV_AUTO_APPLY;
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

const OLD_ID = '29505121201237'; // 1995-05-12, Cairo
const PHONE = '+201012345678';
const SHEET = 'متطوعين';
const REVIEW = 'طلبات_مراجعة_المتطوعين';

const mock = install({ seed: {} });

const bootstrap = require('../api/bootstrap');
const begin = require('../api/begin');
const submit = require('../api/submit');
const audit = require('../lib/audit');
const core = require('../lib/ercv-core');
const store = require('../lib/store');

function makeRes() {
  return { statusCode: 0, headers: {}, payload: null, setHeader() {}, end(s) { this.payload = JSON.parse(s); } };
}
async function call(handler, body) {
  const res = makeRes();
  await handler({ method: 'POST', headers: { 'x-forwarded-for': '41.0.0.1' }, body }, res);
  return res.payload;
}

function row(overrides) {
  const base = ['1', 'اسم قديم كامل', OLD_ID, PHONE, 'لا', '', 'القاهرة', PHONE];
  return Object.assign(base, overrides || {});
}

/* Fresh volunteer row, empty review queue, audit row count noted. */
function reset(seedRow) {
  mock.tabs[SHEET] = [mock.tabs[SHEET][0], seedRow || row()];
  mock.tabs[REVIEW] = [mock.tabs[REVIEW][0]];
  return store.invalidateIndex();
}

function auditTail() {
  const grid = mock.tabs[audit.TAB] || [];
  return grid.length > 1 ? grid[grid.length - 1] : [];
}

function payloadFor(extra) {
  const details = core._nationalIdDetails_(OLD_ID);
  return Object.assign({
    date: core._today_(), specialty: SHEET, fullName: 'اسم قديم كامل',
    identityType: 'NATIONAL_ID', identityNumber: OLD_ID, nationality: 'مصري', visaValid: 'NA',
    identityDetailsVersion: 1, birthDate: details.birthDate, sex: details.sex,
    birthGovernorate: details.birthGovernorate,
    profileVersion: 1, contactPhone: PHONE, hasMembership: false, membershipNumber: '',
    issuingCenter: '', residenceGovernorate: 'القاهرة', currentGovernorate: 'القاهرة',
    missionName: 'قافلة أطراف', whatsapp: PHONE, whatsappConfirm: PHONE,
    requestCorrection: true, notes: '',
  }, extra || {});
}

let requestSeq = 0;
async function submitCorrection(extra) {
  const details = core._nationalIdDetails_(OLD_ID);
  const cfg = await call(bootstrap, {});
  const started = await call(begin, {
    nonce: cfg.nonce, identityType: 'NATIONAL_ID', identityNumber: OLD_ID, nationality: 'مصري',
    visaValid: 'NA', identityDetailsVersion: 1, birthDate: details.birthDate, sex: details.sex,
    birthGovernorate: details.birthGovernorate,
  });
  assert.equal(started.ok, true, JSON.stringify(started));
  assert.equal(started.existing, true);
  requestSeq += 1;
  const n = String(requestSeq).padStart(8, '0');
  const payload = payloadFor(extra);
  const done = await call(submit, {
    sessionToken: started.sessionToken,
    requestId: 'aaaaaaaa-1111-4222-8333-' + n + n.slice(0, 4),
    payload,
  });
  return { done, payload };
}

function attendanceColumn(date) {
  return 7 + Number(date.slice(-2));
}

/* ---------- shipped dark ---------- */

test('dark policy: a correction still queues, the row is untouched, audit says pending', async () => {
  await reset();
  const { done, payload } = await submitCorrection({
    fullName: 'اسم مصحح كامل', hasMembership: true, membershipNumber: 'M-77',
    issuingCenter: 'مدينة نصر - المركز العام', currentGovernorate: 'الجيزة',
  });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(done.status, 'pending', 'a correction must not apply while the policy is dark');
  assert.match(done.receipt, /^ERCV-[0-9A-F]{16}$/);

  assert.equal(mock.tabs[REVIEW].length, 2, 'exactly one queued review row');
  assert.equal(mock.tabs[REVIEW][1][19], 'نعم');
  assert.equal(mock.tabs[REVIEW][1][26], true);

  const stored = mock.tabs[SHEET][1];
  assert.equal(stored[1], 'اسم قديم كامل', 'name untouched');
  assert.equal(stored[4], 'لا', 'membership untouched');
  assert.equal(stored[6], 'القاهرة', 'governorate untouched');
  assert.equal(stored[attendanceColumn(payload.date)], undefined, 'no attendance mark');

  const last = auditTail();
  assert.equal(last[2], 'correction', 'audit action: ' + JSON.stringify(last));
  assert.equal(last[3], 'pending');
  assert.equal(last[4], 'OK');
  assert.match(String(last[7]), /receipt=ERCV-/);
});

test('dark policy: the log still records what the policy would have done', async () => {
  await reset();
  const lines = [];
  const real = console.log;
  console.log = (line) => lines.push(String(line));
  try {
    await submitCorrection({ currentGovernorate: 'الجيزة' });
  } finally {
    console.log = real;
  }
  const submitLine = lines.map((l) => { try { return JSON.parse(l); } catch (e) { return null; } })
    .filter(Boolean).find((o) => o.stage === 'submit');
  assert.ok(submitLine, 'no submit log line: ' + lines.join(' | '));
  assert.match(String(submitLine.policy), /auto=off/);
  assert.match(String(submitLine.policy), /would=apply/, 'governorate alone would have applied');
  assert.match(String(submitLine.policy), /fields=currentGovernorate/);
  assert.doesNotMatch(String(submitLine.policy), /الجيزة/, 'the log must not carry the value');
});

/* ---------- the switch ---------- */

test('enabled: an allow-listed change applies and skips the queue', async () => {
  await reset();
  process.env.ERCV_AUTO_APPLY = '1';
  let done;
  let payload;
  try {
    ({ done, payload } = await submitCorrection({
      hasMembership: true, membershipNumber: 'M-77',
      issuingCenter: 'مدينة نصر - المركز العام', currentGovernorate: 'الجيزة',
    }));
  } finally {
    delete process.env.ERCV_AUTO_APPLY;
  }
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(done.status, 'recorded', JSON.stringify(done));
  assert.equal(done.existing, true);
  assert.equal(done.row, 2);

  assert.equal(mock.tabs[REVIEW].length, 1, 'nothing queued');

  const stored = mock.tabs[SHEET][1];
  assert.equal(stored[1], 'اسم قديم كامل', 'unchanged column left alone');
  assert.equal(String(stored[4]).replace(/^'/, ''), 'M-77');
  assert.equal(String(stored[5]).replace(/^'/, ''), 'مدينة نصر - المركز العام');
  assert.equal(stored[6], 'الجيزة');
  assert.equal(stored[attendanceColumn(payload.date)], 1, 'the day is recorded');

  const last = auditTail();
  assert.equal(last[2], 'correction');
  assert.equal(last[3], 'auto_applied');
  assert.equal(last[4], 'OK');
  const detail = String(last[7]);
  assert.match(detail, /row=2/);
  assert.match(detail, /attendance=WRITTEN/);
  assert.match(detail, /currentGovernorate=[0-9a-f]{6}>[0-9a-f]{6}/);
  assert.doesNotMatch(detail, /الجيزة|M-77|مدينة نصر/, 'no values in the audit detail');
});

test('enabled: a second identical correction is idempotent on the day cell', async () => {
  await reset();
  process.env.ERCV_AUTO_APPLY = '1';
  try {
    const first = await submitCorrection({ currentGovernorate: 'الجيزة' });
    assert.equal(first.done.status, 'recorded', JSON.stringify(first.done));
    const second = await submitCorrection({ currentGovernorate: 'الجيزة' });
    assert.equal(second.done.status, 'recorded', JSON.stringify(second.done));
  } finally {
    delete process.env.ERCV_AUTO_APPLY;
  }
  assert.equal(mock.tabs[REVIEW].length, 1, 'a correction with nothing to change is not a queue item');
  const last = auditTail();
  assert.equal(last[3], 'recorded', 'nothing changed, so nothing was auto-applied');
  assert.match(String(last[7]), /attendance=IDEMPOTENT/);
});

test('enabled: a name change still queues and names the blocking field', async () => {
  await reset();
  process.env.ERCV_AUTO_APPLY = '1';
  let done;
  try {
    ({ done } = await submitCorrection({ fullName: 'اسم مصحح كامل', currentGovernorate: 'الجيزة' }));
  } finally {
    delete process.env.ERCV_AUTO_APPLY;
  }
  assert.equal(done.status, 'pending', JSON.stringify(done));
  assert.equal(mock.tabs[REVIEW].length, 2);
  assert.equal(mock.tabs[SHEET][1][1], 'اسم قديم كامل', 'name untouched');
  assert.equal(mock.tabs[SHEET][1][6], 'القاهرة', 'nothing else applied either');
  const last = auditTail();
  assert.equal(last[3], 'pending');
  assert.equal(last[4], 'AUTO_APPLY_BLOCKED');
  assert.match(String(last[7]), /blocked=fullName/);
});

test('enabled: a phone change still queues', async () => {
  await reset();
  process.env.ERCV_AUTO_APPLY = '1';
  let done;
  try {
    ({ done } = await submitCorrection({ whatsapp: '+201099999999', whatsappConfirm: '+201099999999' }));
  } finally {
    delete process.env.ERCV_AUTO_APPLY;
  }
  assert.equal(done.status, 'pending', JSON.stringify(done));
  const last = auditTail();
  assert.equal(last[4], 'AUTO_APPLY_BLOCKED');
  assert.match(String(last[7]), /blocked=whatsapp/);
});

test('enabled: a formula in a target cell sends the correction to the queue, not to a failure', async () => {
  await reset(row({ 6: '=UPPER("x")' }));
  process.env.ERCV_AUTO_APPLY = '1';
  let done;
  try {
    ({ done } = await submitCorrection({ currentGovernorate: 'الجيزة' }));
  } finally {
    delete process.env.ERCV_AUTO_APPLY;
  }
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(done.status, 'pending', 'a protected formula cell must not lose the correction');
  assert.equal(mock.tabs[REVIEW].length, 2);
  const last = auditTail();
  assert.equal(last[3], 'pending');
  assert.equal(last[4], 'CONFLICT');
  assert.match(String(last[7]), /auto_apply_conflict/);
});

/* ---------- the rules themselves ---------- */

test('an empty diff applies as plain attendance, never as a queue item', () => {
  const rules = core._correctionRules_();
  const on = Object.assign({}, rules, { AUTO_APPLY: true });
  assert.equal(core._correctionDecision_({}, on).apply, true);
  assert.equal(core._correctionDecision_({}, rules).apply, false, 'dark: it still queues');
});

test('the decision fails closed: a field on neither list queues', () => {
  const rules = core._correctionRules_();
  const decision = core._correctionDecision_({ mysteryField: { before: 'a', after: 'b' } },
    Object.assign({}, rules, { AUTO_APPLY: true }));
  assert.equal(decision.apply, false);
  assert.deepEqual(decision.blocked, ['mysteryField']);
});

test('the decision applies only when every changed field is allow-listed', () => {
  const rules = core._correctionRules_();
  const on = Object.assign({}, rules, { AUTO_APPLY: true });
  const ok = core._correctionDecision_({
    currentGovernorate: { before: 'a', after: 'b' },
    membershipNumber: { before: '', after: 'M-1' },
  }, on);
  assert.equal(ok.apply, true);
  assert.deepEqual(ok.blocked, []);
  const mixed = core._correctionDecision_({
    currentGovernorate: { before: 'a', after: 'b' },
    fullName: { before: 'a', after: 'b' },
  }, on);
  assert.equal(mixed.apply, false);
  assert.deepEqual(mixed.blocked, ['fullName']);
});

test('the shipped allow-list leaves names and phones in review', () => {
  const rules = core._correctionRules_();
  assert.equal(rules.AUTO_APPLY, false, 'the policy ships dark');
  assert.ok(rules.REVIEW_FIELDS.includes('fullName'), 'fullName is in review until the owner answers');
  assert.ok(rules.REVIEW_FIELDS.includes('contactPhone'));
  assert.ok(rules.REVIEW_FIELDS.includes('whatsapp'));
  assert.ok(rules.REVIEW_FIELDS.includes('specialty'));
  assert.ok(!rules.FIELDS.includes('fullName'));
});

test('the diff compares normalized values and ignores an unknown residence', () => {
  const saved = {
    fullName: 'اسم قديم كامل', contactPhone: PHONE, hasMembership: false, membershipNumber: '',
    issuingCenter: '', currentGovernorate: 'القاهرة', residenceGovernorate: '', whatsapp: PHONE,
    specialty: SHEET,
  };
  const p = payloadFor({ fullName: ' اسم قديم كامل ' });
  assert.deepEqual(core._correctionDiff_(p, saved), {}, 'whitespace and an unknown residence are not changes');
  const changed = core._correctionDiff_(payloadFor({ currentGovernorate: 'الجيزة' }), saved);
  assert.deepEqual(Object.keys(changed), ['currentGovernorate']);
  assert.deepEqual(changed.currentGovernorate, { before: 'القاهرة', after: 'الجيزة' });
});
