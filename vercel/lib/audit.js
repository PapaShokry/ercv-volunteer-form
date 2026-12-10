'use strict';
/* Append-only audit trail in its own tab, for the people who run this form.
 *
 * Every begin and every submit outcome lands here: when, which request, what
 * was attempted, how it ended, why, Google's status if there was one, a keyed
 * digest of the identity, and a short non-identifying detail such as a receipt
 * or a row reference. The tab is only ever appended to, never rewritten.
 *
 * It degrades: if the tab cannot be created or the append fails, the request
 * still completes and the failure is logged. An audit trail that can break the
 * form is worse than no audit trail. */

const store = require('./store');
const sheets = require('./sheets');
const redis = require('./redis');
const core = require('./ercv-core');
const log = require('./log');

const TAB = core.ERCV.AUDIT_SHEET || 'سجل_التطبيق';
const HEAD = core.ERCV.AUDIT_HEAD ||
  ['الوقت', 'requestId', 'الإجراء', 'النتيجة', 'رمز السبب', 'HTTP', 'مرجع الهوية', 'تفصيل'];
const READY_KEY = 'ercv:audit:ready:v1';
const COLUMNS = 8;

let ensured = false;

function enabled() {
  const v = String(process.env.ERCV_AUDIT == null ? '1' : process.env.ERCV_AUDIT).trim().toLowerCase();
  return !(v === '0' || v === 'false' || v === 'no' || v === 'off');
}

async function ensureTab() {
  if (ensured) return true;
  if (await redis.getJSON(READY_KEY)) { ensured = true; return true; }
  const meta = await store.meta();
  const found = (meta.sheets || []).some((s) => s.title === TAB);
  if (!found) {
    await sheets.addSheet(store.sourceId(), TAB);
    await sheets.update(store.sourceId(), sheets.range(TAB, 'A1:H1'), [HEAD]);
    await store.invalidateMeta();
  }
  ensured = true;
  await redis.setJSON(READY_KEY, { at: Date.now() }, 900);
  return true;
}

/** Append one entry. Never throws, never blocks the caller's result. */
async function append(entry) {
  if (!enabled()) return false;
  try {
    await ensureTab();
    const row = [
      new Date().toISOString(),
      String(entry.req || '').slice(0, 64),
      String(entry.action || '').slice(0, 40),
      String(entry.outcome || '').slice(0, 40),
      String(entry.reason || 'OK').slice(0, 40),
      entry.gstatus === '' || entry.gstatus == null ? '' : Number(entry.gstatus),
      String(entry.ref || '').slice(0, 24),
      String(entry.detail || '').slice(0, 200),
    ].slice(0, COLUMNS);
    await sheets.append(store.sourceId(), sheets.range(TAB, 'A1'), [row]);
    return true;
  } catch (error) {
    log.log({
      stage: 'audit', step: 'append', outcome: 'error',
      reason: log.reasonFor(error), gstatus: log.gstatusFor(error),
      gmsg: String((error && error.message) || error),
    });
    return false;
  }
}

/** The last `limit` entries, newest last. Used by the diagnostics endpoint. */
async function recent(limit) {
  const want = Math.max(1, Math.min(50, Number(limit) || 10));
  try {
    const rows = await sheets.getValues(store.sourceId(), sheets.range(TAB, 'A2:H'), 'FORMATTED_VALUE');
    return rows.slice(-want).map((r) => ({
      at: String(r[0] == null ? '' : r[0]),
      req: String(r[1] == null ? '' : r[1]),
      action: String(r[2] == null ? '' : r[2]),
      outcome: String(r[3] == null ? '' : r[3]),
      reason: String(r[4] == null ? '' : r[4]),
      status: String(r[5] == null ? '' : r[5]),
      ref: String(r[6] == null ? '' : r[6]),
      detail: String(r[7] == null ? '' : r[7]),
    }));
  } catch (error) {
    return { error: log.reasonFor(error) };
  }
}

module.exports = { TAB, HEAD, COLUMNS, enabled, ensureTab, append, recent };
