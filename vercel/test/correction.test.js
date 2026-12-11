'use strict';
/* The correction policy.
 *
 * A submission that changes nothing is recorded as attendance and never enters
 * the queue. A real edit applies itself, colours the changed cells and leaves
 * the previous value in a cell note. Phones, the national ID, the passport and
 * residence still need a supervisor. */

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
const RESIDENCE = '_ERCV_RESIDENCE_PROFILE_V1';
const APPROVED_RECEIPT = 'ERCV-SEEDED0000001';
const APPROVED_RESIDENCE = 'القاهرة';
const OTHER_GOVERNORATE = 'الجيزة';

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

/* A review row that the transfer module already applied, so the residence the
 * supervisor approved is known for this identity (identity -> receipt -> tab). */
function approvedReviewRow() {
  const r = new Array(30).fill('');
  r[0] = APPROVED_RECEIPT;
  r[1] = '2026-12-01 10:00:00';
  r[2] = 'TRANSFERRED';
  r[3] = 'موافقة';
  r[5] = '2026-12-01';
  r[6] = SHEET;
  r[8] = 'NATIONAL_ID';
  r[9] = OLD_ID;
  return r;
}

/* Fresh volunteer row, empty review queue, and residence known or not. */
function reset(options) {
  const opts = options || {};
  mock.tabs[SHEET] = [mock.tabs[SHEET][0], opts.seedRow || row()];
  mock.tabs[REVIEW] = [mock.tabs[REVIEW][0], approvedReviewRow()];
  if (opts.residenceKnown === false) {
    delete mock.tabs[RESIDENCE];
  } else {
    mock.tabs[RESIDENCE] = [
      ['identity_hmac_v1', 'residence_govern', 'approved_receipt', 'updated_at'],
      ['h1_seeded', opts.residence || APPROVED_RESIDENCE, APPROVED_RECEIPT, '2026-12-01'],
    ];
  }
  mock.formats.length = 0;
  mock.notes.length = 0;
  return store.approvedResidenceMap(true).catch(() => null).then(() => store.invalidateIndex());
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
    issuingCenter: '', residenceGovernorate: APPROVED_RESIDENCE, currentGovernorate: 'القاهرة',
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
  return { done, payload, started };
}

function attendanceColumn(date) {
  return 7 + Number(date.slice(-2));
}

/* ---------- nothing changed: no queue row, just the day ---------- */

test('a submission that changes nothing records the day and never reaches the queue', async () => {
  await reset();
  const { done, payload } = await submitCorrection({});
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(done.status, 'recorded', JSON.stringify(done));
  assert.equal(done.existing, true);
  assert.equal(done.row, 2);

  assert.equal(mock.tabs[REVIEW].length, 2, 'no review row was added');
  assert.equal(mock.tabs[SHEET][1][attendanceColumn(payload.date)], 1, 'the day is recorded');
  assert.equal(mock.tabs[SHEET][1][1], 'اسم قديم كامل', 'nothing was rewritten');
  assert.equal(mock.formats.length, 0, 'nothing was coloured');
  assert.equal(mock.notes.length, 0, 'nothing was annotated');

  const last = auditTail();
  assert.equal(last[2], 'correction');
  assert.equal(last[3], 'recorded');
  assert.equal(last[4], 'OK');
  assert.match(String(last[7]), /no_change/);
});

test('a no-change submission still records the day when the policy is switched off', async () => {
  await reset();
  process.env.ERCV_AUTO_APPLY = '0';
  let done;
  try {
    ({ done } = await submitCorrection({}));
  } finally {
    delete process.env.ERCV_AUTO_APPLY;
  }
  assert.equal(done.status, 'recorded', JSON.stringify(done));
  assert.equal(mock.tabs[REVIEW].length, 2);
});

/* ---------- real edits apply, coloured and annotated ---------- */

test('an allow-listed edit applies itself, coloured, with the previous value in a note', async () => {
  await reset();
  const { done, payload } = await submitCorrection({
    fullName: 'اسم مصحح كامل', currentGovernorate: OTHER_GOVERNORATE,
  });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(done.status, 'recorded', JSON.stringify(done));
  assert.equal(mock.tabs[REVIEW].length, 2, 'nothing queued');

  const stored = mock.tabs[SHEET][1];
  assert.equal(stored[1], 'اسم مصحح كامل', 'name applied');
  assert.equal(stored[6], OTHER_GOVERNORATE, 'governorate applied');
  assert.equal(stored[attendanceColumn(payload.date)], 1, 'the day is recorded');

  assert.equal(mock.formats.length, 2, 'two cells coloured');
  const highlight = mock.formats[0].cell.userEnteredFormat.backgroundColor;
  assert.deepEqual(highlight, { red: 1, green: 242 / 255, blue: 204 / 255 }, '#FFF2CC');
  assert.equal(mock.formats[0].fields, 'userEnteredFormat.backgroundColor');
  const columns = mock.formats.map((f) => f.range.startColumnIndex).sort((a, b) => a - b);
  assert.deepEqual(columns, [1, 6], 'name column B and governorate column G');

  assert.equal(mock.notes.length, 2, 'one note per changed cell');
  const noteTexts = mock.notes.map((n) => n.rows[0].values[0].note);
  assert.ok(noteTexts.some((t) => t.includes('اسم قديم كامل')), 'note carries the previous name');
  assert.ok(noteTexts.some((t) => t.includes('القاهرة')), 'note carries the previous governorate');
  for (const text of noteTexts) {
    assert.match(text, /قيمة سابقة/);
    assert.match(text, /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/, 'the note carries a timestamp');
    assert.equal(mock.notes[0].fields, 'note');
  }

  const last = auditTail();
  assert.equal(last[2], 'correction');
  assert.equal(last[3], 'auto_applied');
  assert.equal(last[4], 'OK');
  const detail = String(last[7]);
  assert.match(detail, /row=2/);
  assert.match(detail, /fullName=[0-9a-f]{6}>[0-9a-f]{6}/);
  assert.match(detail, /currentGovernorate=[0-9a-f]{6}>[0-9a-f]{6}/);
  assert.doesNotMatch(detail, /اسم مصحح|الجيزة/, 'no values in the audit detail');
});

test('membership fields apply together and are coloured', async () => {
  await reset();
  const { done } = await submitCorrection({
    hasMembership: true, membershipNumber: 'M-77', issuingCenter: 'مدينة نصر - المركز العام',
  });
  assert.equal(done.status, 'recorded', JSON.stringify(done));
  const stored = mock.tabs[SHEET][1];
  assert.equal(String(stored[4]).replace(/^'/, ''), 'M-77');
  assert.equal(String(stored[5]).replace(/^'/, ''), 'مدينة نصر - المركز العام');
  assert.equal(mock.formats.length, 2, 'columns E and F coloured');
  const cols = mock.formats.map((f) => f.range.startColumnIndex).sort((a, b) => a - b);
  assert.deepEqual(cols, [4, 5]);
});

/* ---------- what still needs a supervisor ---------- */

test('a phone change still queues, with the reason naming the field', async () => {
  await reset();
  const { done } = await submitCorrection({ whatsapp: '+201099999999', whatsappConfirm: '+201099999999' });
  assert.equal(done.status, 'pending', JSON.stringify(done));
  assert.equal(mock.tabs[REVIEW].length, 3);
  assert.equal(mock.tabs[SHEET][1][7], PHONE, 'the phone on the record was not touched');
  const last = auditTail();
  assert.equal(last[3], 'pending');
  assert.equal(last[4], 'AUTO_APPLY_BLOCKED');
  assert.match(String(last[7]), /blocked=whatsapp/);
});

test('a stored contact phone change still queues', async () => {
  await reset();
  const { done } = await submitCorrection({ contactPhone: '+201088888888' });
  assert.equal(done.status, 'pending', JSON.stringify(done));
  assert.equal(auditTail()[4], 'AUTO_APPLY_BLOCKED');
  assert.match(String(auditTail()[7]), /blocked=contactPhone/);
});

test('a changed national ID is refused before it can reach the queue', async () => {
  await reset();
  const details = core._nationalIdDetails_('29505121201237');
  const cfg = await call(bootstrap, {});
  const started = await call(begin, {
    nonce: cfg.nonce, identityType: 'NATIONAL_ID', identityNumber: OLD_ID, nationality: 'مصري',
    visaValid: 'NA', identityDetailsVersion: 1, birthDate: details.birthDate, sex: details.sex,
    birthGovernorate: details.birthGovernorate,
  });
  const payload = payloadFor({ identityNumber: '29505121201245' });
  const done = await call(submit, {
    sessionToken: started.sessionToken,
    requestId: 'bbbbbbbb-1111-4222-8333-999999990000',
    payload,
  });
  assert.equal(done.ok, false, JSON.stringify(done));
  assert.equal(done.notAccepted, true);
  assert.equal(mock.tabs[REVIEW].length, 2, 'nothing was queued');
  assert.equal(mock.tabs[SHEET][1][2], OLD_ID, 'the identity on the record was not touched');
});

test('a changed specialty is refused, because it would create a duplicate record', async () => {
  await reset();
  const details = core._nationalIdDetails_(OLD_ID);
  const cfg = await call(bootstrap, {});
  const started = await call(begin, {
    nonce: cfg.nonce, identityType: 'NATIONAL_ID', identityNumber: OLD_ID, nationality: 'مصري',
    visaValid: 'NA', identityDetailsVersion: 1, birthDate: details.birthDate, sex: details.sex,
    birthGovernorate: details.birthGovernorate,
  });
  const done = await call(submit, {
    sessionToken: started.sessionToken,
    requestId: 'cccccccc-1111-4222-8333-999999990001',
    payload: payloadFor({ specialty: 'تمريض' }),
  });
  assert.equal(done.ok, false, JSON.stringify(done));
  assert.equal(mock.tabs[REVIEW].length, 2);
});

/* ---------- residence ---------- */

test('a residence-only change is detected and queued, never dropped', async () => {
  await reset();
  const { done } = await submitCorrection({ residenceGovernorate: OTHER_GOVERNORATE });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(done.status, 'pending', JSON.stringify(done));
  assert.equal(mock.tabs[REVIEW].length, 3, 'the change reached the queue');
  const last = auditTail();
  assert.equal(last[4], 'AUTO_APPLY_BLOCKED');
  assert.match(String(last[7]), /blocked=residenceGovernorate/);
});

test('an unreadable residence falls back to review instead of being assumed unchanged', async () => {
  await reset({ residenceKnown: false });
  const { done } = await submitCorrection({});
  assert.equal(done.status, 'pending', JSON.stringify(done));
  assert.equal(mock.tabs[REVIEW].length, 3);
  const last = auditTail();
  assert.equal(last[4], 'AUTO_APPLY_BLOCKED');
  assert.match(String(last[7]), /unverified=residenceGovernorate/);
});

/* ---------- safety rails ---------- */

test('a formula in a target cell sends the correction to the queue, not to a failure', async () => {
  await reset({ seedRow: row({ 6: '=UPPER("x")' }) });
  const { done } = await submitCorrection({ currentGovernorate: OTHER_GOVERNORATE });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(done.status, 'pending', 'the correction must not be lost');
  assert.equal(mock.tabs[REVIEW].length, 3);
  const last = auditTail();
  assert.equal(last[4], 'CONFLICT');
  assert.match(String(last[7]), /auto_apply_conflict/);
});

test('switching the policy off queues a real edit and leaves it to a supervisor', async () => {
  await reset();
  process.env.ERCV_AUTO_APPLY = '0';
  let done;
  try {
    ({ done } = await submitCorrection({ currentGovernorate: OTHER_GOVERNORATE }));
  } finally {
    delete process.env.ERCV_AUTO_APPLY;
  }
  assert.equal(done.status, 'pending', JSON.stringify(done));
  assert.equal(mock.tabs[SHEET][1][6], 'القاهرة', 'nothing applied');
  const last = auditTail();
  assert.equal(last[3], 'pending');
  assert.equal(last[4], 'OK', 'with the policy off the queue is the normal path, not a block');
});

/* ---------- the rules themselves ---------- */

test('the shipped allow-list auto-applies names and membership, and queues phones', () => {
  const rules = core._correctionRules_();
  assert.equal(rules.AUTO_APPLY, true, 'the policy is on');
  for (const field of ['fullName', 'hasMembership', 'membershipNumber', 'issuingCenter', 'currentGovernorate']) {
    assert.ok(rules.FIELDS.includes(field), field + ' should auto-apply');
  }
  for (const field of ['contactPhone', 'whatsapp', 'residenceGovernorate', 'specialty']) {
    assert.ok(rules.REVIEW_FIELDS.includes(field), field + ' should need a supervisor');
    assert.ok(!rules.FIELDS.includes(field), field + ' must not auto-apply');
  }
});

test('the decision fails closed for a field on neither list', () => {
  const rules = core._correctionRules_();
  const decision = core._correctionDecision_({ changes: { mystery: { before: 'a', after: 'b' } }, unknown: [] }, rules);
  assert.equal(decision.apply, false);
  assert.deepEqual(decision.blocked, ['mystery']);
});

test('nothing changed means record the day, whatever the policy says', () => {
  const rules = core._correctionRules_();
  const empty = { changes: {}, unknown: [] };
  assert.equal(core._correctionDecision_(empty, rules).mode, 'no_change');
  assert.equal(core._correctionDecision_(empty, Object.assign({}, rules, { AUTO_APPLY: false })).mode, 'no_change');
  const unverified = { changes: {}, unknown: ['residenceGovernorate'] };
  assert.equal(core._correctionDecision_(unverified, rules).apply, false);
});

test('the diff reports an unknown residence instead of an unchanged one', () => {
  const saved = {
    fullName: 'اسم قديم كامل', contactPhone: PHONE, hasMembership: false, membershipNumber: '',
    issuingCenter: '', currentGovernorate: 'القاهرة', residenceGovernorate: '', whatsapp: PHONE,
    specialty: SHEET,
  };
  const unknown = core._correctionDiff_(payloadFor({}), saved);
  assert.deepEqual(unknown.changes, {});
  assert.deepEqual(unknown.unknown, ['residenceGovernorate']);

  const known = core._correctionDiff_(payloadFor({}), Object.assign({}, saved, { residenceGovernorate: APPROVED_RESIDENCE }));
  assert.deepEqual(known.changes, {});
  assert.deepEqual(known.unknown, []);

  const moved = core._correctionDiff_(payloadFor({ currentGovernorate: OTHER_GOVERNORATE }),
    Object.assign({}, saved, { residenceGovernorate: APPROVED_RESIDENCE }));
  assert.deepEqual(Object.keys(moved.changes), ['currentGovernorate']);
  assert.deepEqual(moved.changes.currentGovernorate, { before: 'القاهرة', after: OTHER_GOVERNORATE });
});
