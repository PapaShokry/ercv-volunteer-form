'use strict';
/* Sheet-backed store: the same reads and writes the Apps Script app makes, with
 * the hot lookups cached in Redis. */

const crypto = require('crypto');
const core = require('./ercv-core');
const sheets = require('./sheets');
const redis = require('./redis');
const secrets = require('./secrets');

const ERCV = core.ERCV;
const REVIEW = ERCV.REVIEW_SHEET;
const RESIDENCE_SHEET = '_ERCV_RESIDENCE_PROFILE_V1';
const COLS = 40; // A..AN: serial, profile, 31 attendance days, total

const TTL = {
  meta: 900,
  headers: 900,
  index: Number(process.env.ERCV_INDEX_TTL || 180),
  residence: 300,
};

const KEY = {
  meta: 'ercv:meta:v2',
  index: 'ercv:idx:v2',
  // residence keys are already an HMAC of the identity (see ercv-core), so the
  // map holds digests, never a national ID.
  residence: 'ercv:residence:v1',
  residenceApproved: 'ercv:residence-approved:v1',
  headers: (s) => 'ercv:head:v2:' + s,
};

/* The sheet id is configuration, never source: this repo is public, and the
 * sheet is link-shared, so a committed id is a committed edit link. */
function sourceId() {
  const id = String(process.env.ERCV_SOURCE_ID || '').trim();
  if (!id) {
    const error = new Error('ERCV_SOURCE_ID_MISSING');
    error.setup = true;
    throw error;
  }
  return id;
}

function columnLetter(n) {
  let s = '';
  let v = Number(n);
  while (v > 0) {
    const r = (v - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    v = Math.floor((v - 1) / 26);
  }
  return s;
}

function cellPhone(value) {
  const s = value == null ? '' : String(value);
  const direct = core._storedPhone_(s) || core._phoneFromLink_(s);
  if (direct) return direct;
  const links = s.match(/"https?:[^"]+"/gi) || [];
  for (const part of links) {
    const phone = core._phoneFromLink_(part.slice(1, -1));
    if (phone) return phone;
  }
  return '';
}

async function meta() {
  const cached = await redis.getJSON(KEY.meta);
  if (cached && cached.sheets) return cached;
  const raw = await sheets.getMeta(sourceId());
  const data = {
    title: (raw && raw.properties && raw.properties.title) || '',
    sheets: ((raw && raw.sheets) || []).map((s) => ({
      sheet_id: s.properties ? s.properties.sheetId : 0,
      title: s.properties ? s.properties.title : '',
    })),
  };
  await redis.setJSON(KEY.meta, data, TTL.meta);
  return data;
}

async function headerRow(sheet) {
  const key = KEY.headers(sheet);
  const cached = await redis.getJSON(key);
  if (Array.isArray(cached)) return cached;
  const values = await sheets.getValues(sourceId(), sheets.range(sheet, 'A1:AN1'), 'FORMATTED_VALUE');
  const head = (values[0] || []).map((v) => (v == null ? '' : String(v)));
  while (head.length < COLS) head.push('');
  await redis.setJSON(key, head, TTL.headers);
  return head;
}

/** Mirrors _headers_: the source tabs must keep their expected shape. */
function validateSourceHeaders(head) {
  for (let i = 0; i < 8; i++) {
    const x = String(head[i] == null ? '' : head[i]).trim();
    if (x !== ERCV.HEADERS[i] && !(i === 2 && x === 'الرقم القومي / الباسبور')) {
      throw new Error('تغيّرت عناوين بيانات المصدر.');
    }
  }
  for (let d = 1; d <= 31; d++) {
    if (core._digits_(head[7 + d], 10) !== String(d)) throw new Error('تغيّرت أعمدة أيام الحضور.');
  }
  if (String(head[39] == null ? '' : head[39]).trim() !== 'عدد الايام') {
    throw new Error('تغيّر عمود إجمالي الأيام.');
  }
  return true;
}

/** Mirrors ercvBootstrap's readiness check: review tab present with its headers. */
async function assertReady() {
  const m = await meta();
  const review = (m.sheets || []).find((s) => s.title === REVIEW);
  if (!review) throw new Error('REVIEW_NOT_READY');
  const head = await headerRow(REVIEW);
  const expected = ERCV.QHEAD;
  for (let i = 0; i < expected.length; i++) {
    if (String(head[i] == null ? '' : head[i]).trim() !== expected[i]) throw new Error('REVIEW_HEADERS');
  }
  return review;
}

let indexMemory = { at: 0, sheets: null };

/** Key for one identity in the index. HMAC when ERCV_INDEX_SALT is set; a raw
 * in-process key otherwise, and in that case the index is never cached outside
 * this instance. */
function indexKey(normalized) {
  return secrets.enabled ? secrets.idKey(normalized) : 'raw:' + normalized;
}

/* One batchGet for all seven tabs instead of seven reads, and the result is
 * held in this instance for TTL.index seconds. Sheets allows 60 read requests a
 * minute per user, and a burst of registrations would spend them all on index
 * rebuilds otherwise. */
async function identityIndex(force) {
  if (!force && indexMemory.sheets && Date.now() - indexMemory.at < TTL.index * 1000) {
    return indexMemory.sheets;
  }
  if (secrets.enabled && !force) {
    const cached = await redis.getJSON(KEY.index);
    if (cached && cached.sheets && cached.v === 2) {
      indexMemory = { at: Date.now(), sheets: cached.sheets };
      return cached.sheets;
    }
  }
  const ranges = ERCV.SHEETS.map((sheet) => sheets.range(sheet, 'C2:C'));
  const data = await sheets.batchGet(sourceId(), ranges, 'UNFORMATTED_VALUE');
  const pairs = ERCV.SHEETS.map((sheet, i) => {
    const values = (data[i] && data[i].values) || [];
    const map = Object.create(null);
    for (let j = 0; j < values.length; j++) {
      let key = '';
      try { key = core._match_(values[j] && values[j][0]); } catch (e) { key = ''; }
      if (!key) continue;
      const k = indexKey(key);
      if (!k) continue;
      if (!map[k]) map[k] = [];
      map[k].push(j + 2);
    }
    return [sheet, map];
  });
  const built = Object.fromEntries(pairs);
  indexMemory = { at: Date.now(), sheets: built };
  if (secrets.enabled) await redis.setJSON(KEY.index, { at: Date.now(), v: 2, sheets: built }, TTL.index);
  return built;
}

/** Drop the cached tab list, so a tab created at runtime is seen at once. */
async function invalidateMeta() {
  await redis.del(KEY.meta);
}

async function invalidateIndex() {
  indexMemory = { at: 0, sheets: null };
  await redis.del(KEY.index);
}

/** Mirrors _find_: every row whose identity column matches, with its profile. */
async function findMatches(identityNumber, opts) {
  const needle = core._match_(identityNumber);
  if (!needle) return [];
  // Residence is part of the profile; load it before the profile is built.
  try { await approvedResidenceMap(opts && opts.force); } catch (e) { /* not fatal: residence stays unknown */ }
  const index = await identityIndex(opts && opts.force);
  const key = indexKey(needle);
  const hits = [];
  for (const sheet of ERCV.SHEETS) {
    const rows = (index[sheet] && index[sheet][key]) || [];
    for (const row of rows) hits.push({ sheet, row: Number(row) });
  }
  if (!hits.length) return [];

  const involved = [...new Set(hits.map((h) => h.sheet))];
  const rowRanges = hits.map((h) => sheets.range(h.sheet, 'A' + h.row + ':AN' + h.row));
  const data = await sheets.batchGet(sourceId(), rowRanges, 'FORMULA');

  const heads = Object.create(null);
  for (const sheet of involved) {
    try { heads[sheet] = await headerRow(sheet); } catch (e) { heads[sheet] = []; }
  }

  const out = [];
  hits.forEach((hit, i) => {
    const vr = data[i];
    const row = (vr && vr.values && vr.values[0]) || [];
    if (!row.length) return;
    if (core._match_(row[2]) !== needle) return;
    const head = heads[hit.sheet] || [];
    const width = Math.max(COLS, row.length);
    const fields = [];
    for (let j = 0; j < width; j++) {
      fields.push({ header: String(head[j] == null ? '' : head[j]), value: row[j] == null ? '' : String(row[j]) });
    }
    const profile = [];
    for (let j = 0; j < 8; j++) profile.push(row[j] == null ? '' : row[j]);
    out.push({
      sheet: hit.sheet,
      row: hit.row,
      fullName: row[1] == null ? '' : String(row[1]),
      identityNumber: row[2] == null ? '' : String(row[2]),
      profile,
      contactPhone: cellPhone(row[3]),
      whatsappPhone: cellPhone(row[7]),
      whatsappFormula: row[7] == null ? '' : String(row[7]),
      fields,
    });
  });
  return out;
}

/** Mirrors _oldRequest_: idempotency by requestId in column X. */
async function oldRequest(requestId) {
  const wanted = String(requestId || '');
  if (!wanted) return { found: false, row: 0, lastRow: 0 };
  const values = await sheets.getValues(sourceId(), sheets.range(REVIEW, 'X2:X'), 'FORMATTED_VALUE');
  let row = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i] && values[i][0];
    if (v != null && String(v) === wanted) { row = i + 2; break; }
  }
  const lastRow = values.length + 1;
  if (!row) return { found: false, row: 0, lastRow };
  const cells = (await sheets.getValues(sourceId(), sheets.range(REVIEW, 'A' + row + ':AA' + row), 'FORMULA'))[0] || [];
  const str = (v) => (v == null ? '' : String(v)).replace(/^'/, '');
  return {
    found: true,
    lastRow,
    row,
    receipt: str(cells[0]),
    hash: str(cells[24]),
    payload: str(cells[25]),
    existing: cells[26] === true,
  };
}

/** Appends one pending review row exactly as ercvSubmit builds it. */
async function appendReview(rowValues) {
  const res = await sheets.append(sourceId(), sheets.range(REVIEW, 'A1'), [rowValues.map(core._literal_)]);
  const updatedRange = (res && res.updates && res.updates.updatedRange) || '';
  const match = /![A-Z]+(\d+)/.exec(updatedRange);
  const row = match ? Number(match[1]) : 0;
  const receipt = String(rowValues[0]);
  if (row) {
    const back = (await sheets.getValues(sourceId(), sheets.range(REVIEW, 'A' + row + ':A' + row), 'FORMATTED_VALUE'))[0] || [];
    const got = back[0] == null ? '' : String(back[0]).replace(/^'/, '');
    if (got !== receipt) throw new Error('REVIEW_WRITE_VERIFY');
  }
  await invalidateIndex();
  return { row, receipt };
}

/** Mirrors _ERCV_AT_directAttendance_: record the day on the matched row only. */
async function directAttendance(p, matches) {
  const same = matches.filter((m) => m.sheet === p.specialty);
  const other = matches.filter((m) => m.sheet !== p.specialty);
  if (matches.length !== 1 || same.length !== 1 || other.length) {
    throw new Error('TRANSFER_CONFLICT');
  }
  const target = same[0];
  const dayColumn = 8 + Number(p.date.slice(-2));
  const letter = columnLetter(dayColumn);
  const cellRange = sheets.range(target.sheet, letter + target.row);
  const before = (await sheets.getValues(sourceId(), cellRange, 'FORMULA'))[0] || [];
  const value = before[0];
  let outcome;
  if (value != null && String(value).charAt(0) === '=') throw new Error('TRANSFER_CONFLICT');
  if (value === 1 || String(value) === '1') {
    outcome = 'IDEMPOTENT';
  } else if (value == null || String(value) === '') {
    await sheets.update(sourceId(), cellRange, [[1]]);
    outcome = 'WRITTEN';
  } else {
    throw new Error('TRANSFER_CONFLICT');
  }
  const after = (await sheets.getValues(sourceId(), cellRange, 'FORMULA'))[0] || [];
  const written = after[0];
  if (!(written === 1 || String(written) === '1')) throw new Error('ATTENDANCE_VERIFY');
  const identity = (await sheets.getValues(sourceId(), sheets.range(target.sheet, 'C' + target.row), 'FORMATTED_VALUE'))[0] || [];
  if (core._match_(identity[0]) !== core._match_(p.identityNumber)) throw new Error('IDENTITY_VERIFY');
  await invalidateIndex();
  return { sheet: target.sheet, row: target.row, outcome };
}

/** Mirrors _ERCV_AT_applyCorrection_ for the allow-listed fields only.
 *
 * Writes just the columns the diff names, refuses a formula in any of them, and
 * reads everything back before reporting success. Phones and the residence
 * governorate are never written here: the transfer never writes them, so they
 * stay in the review queue. */
/* #FFF2CC, the sheet's light yellow, as exact 8-bit fractions so Google stores
 * the colour it is given instead of rounding it. */
const HIGHLIGHT = { red: 1, green: 242 / 255, blue: 204 / 255 };
const CORRECTION_COLUMN = { fullName: 2, membershipNumber: 5, issuingCenter: 6, currentGovernorate: 7 };

/** Colour each changed cell and leave the previous value in a cell note, so the
 * owner sees an automatic edit the moment he opens the tab. Best effort: the
 * values are already written and verified, so a formatting failure is reported
 * in the audit row rather than failing the volunteer's request. */
async function markCorrection(sheetTitle, row, written, changes) {
  if (!written.length) return true;
  const m = await meta();
  const info = (m.sheets || []).find((s) => s.title === sheetTitle);
  if (!info) return false;
  const stamp = core.Utilities.formatDate(new Date(), ERCV.TZ, 'yyyy-MM-dd HH:mm');
  const requests = [];
  for (const field of written) {
    const col = CORRECTION_COLUMN[field];
    if (!col) continue;
    const range = {
      sheetId: info.sheet_id,
      startRowIndex: row - 1, endRowIndex: row,
      startColumnIndex: col - 1, endColumnIndex: col,
    };
    requests.push({
      repeatCell: { range, fields: 'userEnteredFormat.backgroundColor', cell: { userEnteredFormat: { backgroundColor: HIGHLIGHT } } },
    });
    const before = String(((changes[field] || {}).before) || '').slice(0, 160);
    requests.push({
      updateCells: {
        range,
        rows: [{ values: [{ note: 'قيمة سابقة: ' + (before || '(فارغ)') + '\n' + stamp + ' — تعديل تلقائي من المتطوع' }] }],
        fields: 'note',
      },
    });
  }
  if (!requests.length) return true;
  await sheets.batchUpdate(sourceId(), requests);
  return true;
}

async function applyCorrection(p, matches, diff) {
  const same = matches.filter((m) => m.sheet === p.specialty);
  const other = matches.filter((m) => m.sheet !== p.specialty);
  if (matches.length !== 1 || same.length !== 1 || other.length) {
    throw new Error('TRANSFER_CONFLICT');
  }
  const target = same[0];
  const COLUMN = CORRECTION_COLUMN;
  const changes = (diff && diff.changes) || {};
  const intended = {
    fullName: p.fullName,
    membershipNumber: p.hasMembership === true ? p.membershipNumber : '',
    issuingCenter: p.hasMembership === true ? p.issuingCenter : '',
    currentGovernorate: p.currentGovernorate,
  };
  const headRange = sheets.range(target.sheet, 'A' + target.row + ':H' + target.row);
  const head = (await sheets.getValues(sourceId(), headRange, 'FORMULA'))[0] || [];
  if (core._match_(head[2]) !== core._match_(p.identityNumber)) throw new Error('IDENTITY_VERIFY');

  const written = [];
  for (const field of Object.keys(COLUMN)) {
    if (!changes[field]) continue;
    const cell = head[COLUMN[field] - 1];
    if (cell != null && String(cell).charAt(0) === '=') throw new Error('TRANSFER_CONFLICT');
    const a1 = sheets.range(target.sheet, columnLetter(COLUMN[field]) + target.row);
    await sheets.update(sourceId(), a1, [[core._literal_(intended[field])]]);
    written.push(field);
  }

  const dayColumn = 8 + Number(p.date.slice(-2));
  const cellRange = sheets.range(target.sheet, columnLetter(dayColumn) + target.row);
  const before = (await sheets.getValues(sourceId(), cellRange, 'FORMULA'))[0] || [];
  const value = before[0];
  if (value != null && String(value).charAt(0) === '=') throw new Error('TRANSFER_CONFLICT');
  let attendance;
  if (value === 1 || String(value) === '1') {
    attendance = 'IDEMPOTENT';
  } else if (value == null || String(value) === '') {
    await sheets.update(sourceId(), cellRange, [[1]]);
    attendance = 'WRITTEN';
  } else {
    throw new Error('TRANSFER_CONFLICT');
  }

  const after = (await sheets.getValues(sourceId(), headRange, 'FORMULA'))[0] || [];
  if (core._match_(after[2]) !== core._match_(p.identityNumber)) throw new Error('IDENTITY_VERIFY');
  for (const field of written) {
    const got = after[COLUMN[field] - 1] == null ? '' : String(after[COLUMN[field] - 1]).replace(/^'/, '').trim();
    if (got !== String(intended[field] == null ? '' : intended[field]).trim()) {
      throw new Error('CORRECTION_VERIFY');
    }
  }
  const dayAfter = (await sheets.getValues(sourceId(), cellRange, 'FORMULA'))[0] || [];
  if (!(dayAfter[0] === 1 || String(dayAfter[0]) === '1')) throw new Error('ATTENDANCE_VERIFY');
  let marked = false;
  let markError = '';
  try { marked = await markCorrection(target.sheet, target.row, written, changes); }
  catch (e) { marked = false; markError = String((e && e.message) || e); }
  await invalidateIndex();
  await approvedResidenceMap(true).catch(() => null);
  return { sheet: target.sheet, row: target.row, fields: written, attendance, marked, markError };
}

/* ---- residence the supervisor approved -----------------------------------
 * The residence tab is keyed by an HMAC of the identity whose secret lives in
 * the Apps Script project, so it cannot be read directly from here. The value is
 * still recoverable: the transfer module records the review receipt it came
 * from, so a TRANSFERRED review row gives identity -> receipt -> residence.
 * Cached under our own identity HMAC, so no national ID reaches Redis. */
let approvedResidence = { at: 0, values: null };

async function approvedResidenceMap(force) {
  if (!force && approvedResidence.values && Date.now() - approvedResidence.at < TTL.residence * 1000) {
    return approvedResidence.values;
  }
  if (secrets.enabled && !force) {
    const cached = await redis.getJSON(KEY.residenceApproved);
    if (cached && cached.values) {
      approvedResidence = { at: Date.now(), values: cached.values };
      return cached.values;
    }
  }
  const [tab, review] = await Promise.all([
    sheets.getValues(sourceId(), sheets.range(RESIDENCE_SHEET, 'A2:C'), 'FORMATTED_VALUE'),
    sheets.batchGet(sourceId(), [
      sheets.range(REVIEW, 'A2:A'), sheets.range(REVIEW, 'C2:C'), sheets.range(REVIEW, 'J2:J'),
    ], 'FORMATTED_VALUE'),
  ]);
  const byReceipt = Object.create(null);
  for (const row of tab || []) {
    const receipt = row && row[2] != null ? String(row[2]).trim() : '';
    const gov = row && row[1] != null ? String(row[1]).trim() : '';
    if (receipt && gov) byReceipt[receipt] = gov;
  }
  const cell = (vr, i) => {
    const rows = (vr && vr.values) || [];
    const row = rows[i] || [];
    return row[0] == null ? '' : String(row[0]).trim();
  };
  const receipts = review[0];
  const statuses = review[1];
  const identities = review[2];
  const count = ((receipts && receipts.values) || []).length;
  const values = Object.create(null);
  for (let i = 0; i < count; i++) {
    if (cell(statuses, i) !== 'TRANSFERRED') continue;
    const receipt = cell(receipts, i);
    const identity = cell(identities, i);
    if (!receipt || !identity) continue;
    const gov = byReceipt[receipt];
    if (gov) values[indexKey(core._match_(identity))] = gov;
  }
  approvedResidence = { at: Date.now(), values };
  if (secrets.enabled) await redis.setJSON(KEY.residenceApproved, { values }, TTL.residence);
  return values;
}

/** Sync getter the profile uses: '' when the approved residence is unknown. */
function approvedResidenceFor(identity) {
  if (!approvedResidence.values) return '';
  const key = indexKey(core._match_(identity));
  return approvedResidence.values[key] || '';
}

core.setResidenceFallback(approvedResidenceFor);

/** Residence prefill: only when ERCV_RESIDENCE_HMAC_SECRET is configured. */
async function residenceReader(key) {
  if (!key) return '';
  let map = await redis.getJSON(KEY.residence);
  if (!map || !map.values) {
    const values = await sheets.getValues(sourceId(), sheets.range(RESIDENCE_SHEET, 'A2:B'), 'FORMATTED_VALUE');
    const valuesMap = Object.create(null);
    for (const row of values) {
      const k = row && row[0] != null ? String(row[0]).trim() : '';
      const v = row && row[1] != null ? String(row[1]).trim() : '';
      if (k && v) valuesMap[k] = v;
    }
    map = { values: valuesMap };
    await redis.setJSON(KEY.residence, map, TTL.residence);
  }
  const found = map.values[key];
  return ERCV.GOVERNORATES.indexOf(found) >= 0 ? found : '';
}

core.setResidenceReader(residenceReader);

function config() { return core._config_(); }

module.exports = {
  ERCV, REVIEW, sourceId, columnLetter, meta, headerRow, validateSourceHeaders,
  assertReady, identityIndex, indexKey, invalidateMeta, invalidateIndex, findMatches, oldRequest, appendReview,
  directAttendance, applyCorrection, residenceReader, approvedResidenceMap, config,
};
