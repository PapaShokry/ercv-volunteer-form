/* =====================================================================
 * SUPERSEDED - DO NOT INSTALL
 * ---------------------------------------------------------------------
 * This patch is not needed. ERCV_AT_setup in ERCV_AutoTransfer.gs already
 * installs a one-minute trigger on _ERCV_AT_retryApprovedQueue_, and that
 * trigger drained the whole backlog on its own.
 *
 * Do not paste this file on top of a working module. Its five-minute sweep
 * would put a second scheduler on the same queue alongside the built-in
 * retry trigger, which only wastes quota and makes the two fight over the
 * script lock. The file is kept for reference only.
 * ===================================================================== */

/* =====================================================================
 * ERCV transfer backlog patch — append-only
 * ---------------------------------------------------------------------
 * Paste this whole file at the END of ERCV_AutoTransfer.gs. It adds four
 * functions and changes nothing that already exists.
 *
 *   ERCV_AT_processBacklog()   run by hand, once, to clear the queue
 *   ERCV_AT_sweep()            the recurring sweep (safe to run any time)
 *   ERCV_AT_installSweep()     run by hand, once, installs the 5-minute trigger
 *   ERCV_AT_uninstallSweep()   run by hand if you ever want the sweep gone
 *
 * It uses only functions the module already has (_ERCV_AT_review_,
 * _ERCV_AT_receipt_, _ERCV_AT_enqueueRows_, _ERCV_AT_drainQueue_,
 * _ERCV_AT_log_, _auth_) and the ERCV config. It never reads or writes the
 * status note, so it does not care which note format the deployed module
 * writes. It never touches a row's decision, only its status through the
 * module's own transfer path.
 *
 * WHAT IT DOES NOT TOUCH
 * Rows whose decision is not موافقة are left alone. Rows already TRANSFERRED
 * are skipped. TRANSFER_CONFLICT and TRANSFER_ERROR rows are left for a
 * human: retrying a row that has already failed three times just makes noise.
 * ===================================================================== */

/* ---------------------------------------------------------------------
 * Two optional edits, NOT included as code below because they change
 * existing functions. Do them only if you want a single approval event to
 * move more than five rows immediately.
 *
 * 1) In _ERCV_AT_drainQueue_, find this line:
 *
 *      var max = Math.min(5, Math.max(0, Number(limit) || 5)), started = new Date().getTime(), out = { ok: true, processed: [], queued: 0, paused: 0, busy: false };
 *
 *    and replace it with:
 *
 *      var max = Math.max(0, Number(limit) || 5), started = new Date().getTime(), out = { ok: true, processed: [], queued: 0, paused: 0, busy: false };
 *
 *    (the only change is dropping the Math.min(5, ...) wrapper).
 *
 * 2) Then in _ERCV_AT_onEdit_, find:
 *
 *      _ERCV_AT_drainQueue_(receipts, 5, 10000);
 *
 *    and replace it with:
 *
 *      _ERCV_AT_drainQueue_(receipts, Math.max(5, receipts.length), 10000);
 *
 * Be aware of what this buys and does not buy: _ERCV_AT_drainQueue_ has its
 * own 45-second budget inside the loop, so one event still cannot process
 * dozens of rows. The sweep below is what guarantees the rest, within five
 * minutes, whatever the event did.
 * --------------------------------------------------------------------- */

/* Rows that are approved and still waiting, oldest first. */
function _ERCV_AT_pendingApprovedRows_(review) {
  var out = [];
  var last = review.getLastRow();
  var n = Math.max(0, last - 1);
  if (!n) return out;
  var status = review.getRange(2, 3, n, 1).getDisplayValues();
  var decision = review.getRange(2, 4, n, 1).getDisplayValues();
  for (var i = 0; i < n; i++) {
    var st = String(status[i] && status[i][0] != null ? status[i][0] : "").trim();
    var de = String(decision[i] && decision[i][0] != null ? decision[i][0] : "").trim();
    if (de !== "موافقة") continue;
    if (st !== "PENDING") continue;
    out.push(i + 2);
  }
  return out;
}

/* One row through the module's own path: enqueue just that row, drain just
 * that item, then read the status back. Returns the status after the attempt. */
function _ERCV_AT_drainOneRow_(review, row) {
  var receipt = "";
  try { receipt = _ERCV_AT_receipt_(review, row); } catch (e) { receipt = ""; }
  var before = String(review.getRange(row, 3).getDisplayValue());
  if (!receipt) {
    return { row: row, receipt: "", before: before, after: before, result: "NO_RECEIPT" };
  }
  try {
    _ERCV_AT_enqueueRows_(review, row, row);
    _ERCV_AT_drainQueue_([receipt], 1, 5000);
  } catch (e) {
    _ERCV_AT_log_({ backlogRow: row, receipt: receipt, result: "THREW", code: String((e && e.message) || e) });
  }
  var after = String(review.getRange(row, 3).getDisplayValue());
  var result = after === "TRANSFERRED" ? "TRANSFERRED"
    : (after === "TRANSFER_CONFLICT" ? "TRANSFER_CONFLICT"
    : (after === "TRANSFER_ERROR" ? "TRANSFER_ERROR"
    : (after === before ? "UNCHANGED" : after)));
  _ERCV_AT_log_({ backlogRow: row, receipt: receipt, before: before, after: after, result: result });
  return { row: row, receipt: receipt, before: before, after: after, result: result };
}

/* Run by hand to clear the queue. Safe to run again and again: a row that is
 * already TRANSFERRED is not picked up. Stops itself before the execution
 * ceiling and says so, so a second run continues where it stopped. */
function ERCV_AT_processBacklog() {
  var started = new Date().getTime();
  var budgetMs = 4 * 60 * 1000;
  if (typeof _ERCV_AT_review_ !== "function" || typeof _ERCV_AT_enqueueRows_ !== "function" ||
      typeof _ERCV_AT_drainQueue_ !== "function" || typeof _ERCV_AT_log_ !== "function") {
    return _ERCV_AT_log_({ ok: false, error: "MODULE_INCOMPLETE" });
  }
  var out = { ok: true, action: "processBacklog", pendingAtStart: 0, attempted: 0, transferred: 0,
    conflicts: 0, errors: 0, unchanged: 0, remaining: 0, stoppedEarly: false, ms: 0, rows: [] };
  try {
    var review = _ERCV_AT_review_();
    var rows = _ERCV_AT_pendingApprovedRows_(review);
    out.pendingAtStart = rows.length;
    for (var i = 0; i < rows.length; i++) {
      if (new Date().getTime() - started > budgetMs) { out.stoppedEarly = true; break; }
      var r = _ERCV_AT_drainOneRow_(review, rows[i]);
      out.attempted++;
      if (r.result === "TRANSFERRED") out.transferred++;
      else if (r.result === "TRANSFER_CONFLICT") out.conflicts++;
      else if (r.result === "TRANSFER_ERROR") out.errors++;
      else out.unchanged++;
      out.rows.push({ row: r.row, result: r.result, after: r.after });
    }
    out.remaining = _ERCV_AT_pendingApprovedRows_(review).length;
  } catch (e) {
    out.ok = false;
    out.error = String((e && e.message) || e);
  }
  out.ms = new Date().getTime() - started;
  return _ERCV_AT_log_(out);
}

/* The recurring sweep. Same work as the backlog, smaller budget so it always
 * finishes inside a five-minute trigger, and quiet when there is nothing to
 * do. This is what makes one missed edit event harmless. */
function ERCV_AT_sweep() {
  var started = new Date().getTime();
  var budgetMs = 3 * 60 * 1000;
  if (typeof _ERCV_AT_review_ !== "function" || typeof _ERCV_AT_enqueueRows_ !== "function" ||
      typeof _ERCV_AT_drainQueue_ !== "function" || typeof _ERCV_AT_log_ !== "function") {
    return _ERCV_AT_log_({ ok: false, error: "MODULE_INCOMPLETE" });
  }
  var out = { ok: true, action: "sweep", pendingAtStart: 0, attempted: 0, transferred: 0, remaining: 0, stoppedEarly: false, ms: 0 };
  try {
    var review = _ERCV_AT_review_();
    // First, finish anything an earlier event queued but could not process.
    try { _ERCV_AT_drainQueue_([], 5, 0); } catch (ignore) {}
    var rows = _ERCV_AT_pendingApprovedRows_(review);
    out.pendingAtStart = rows.length;
    for (var i = 0; i < rows.length; i++) {
      if (new Date().getTime() - started > budgetMs) { out.stoppedEarly = true; break; }
      var r = _ERCV_AT_drainOneRow_(review, rows[i]);
      out.attempted++;
      if (r.result === "TRANSFERRED") out.transferred++;
    }
    out.remaining = _ERCV_AT_pendingApprovedRows_(review).length;
  } catch (e) {
    out.ok = false;
    out.error = String((e && e.message) || e);
  }
  out.ms = new Date().getTime() - started;
  if (!out.pendingAtStart && !out.attempted) {
    out.idle = true;
    return out; // nothing to do, stay quiet
  }
  return _ERCV_AT_log_(out);
}

/* Run once. Installs exactly one sweep trigger and removes duplicates. */
function ERCV_AT_installSweep() {
  _auth_();
  var handler = "ERCV_AT_sweep";
  var found = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction && t.getHandlerFunction() === handler;
  });
  if (!found.length) {
    found.push(ScriptApp.newTrigger(handler).timeBased().everyMinutes(5).create());
  }
  for (var i = 1; i < found.length; i++) ScriptApp.deleteTrigger(found[i]);
  return _ERCV_AT_log_({ ok: true, handler: handler, everyMinutes: 5, triggerCount: found.length });
}

/* Run once if the sweep ever needs to go away. */
function ERCV_AT_uninstallSweep() {
  _auth_();
  var handler = "ERCV_AT_sweep";
  var removed = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction && t.getHandlerFunction() === handler) {
      ScriptApp.deleteTrigger(t);
      removed++;
    }
  });
  return _ERCV_AT_log_({ ok: true, handler: handler, removed: removed });
}
