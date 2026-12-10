'use strict';
/* Structured request logging.
 *
 * One JSON line per event on stdout, which is what Vercel keeps. The rule is
 * absolute: no national ID, no phone, no name, no payload. When a line needs to
 * point at a person it carries `ref`, a short keyed digest, and when it needs to
 * point at a record it carries a row reference.
 *
 * Reason codes are the shared vocabulary of the logs, the audit tab and the
 * diagnostics endpoint. A refused write is WRITE_REFUSED, never a generic
 * failure: retrying cannot fix it, and the volunteer's message says so. */

const crypto = require('crypto');
const secrets = require('./secrets');

const REASONS = [
  'OK', 'INPUT_INVALID', 'RATE_LIMITED', 'SESSION_EXPIRED', 'MULTIPLE_MATCHES',
  'RECORD_CHANGED', 'REQUEST_CONFLICT', 'REPLAY', 'WRITE_REFUSED', 'WRITE_FAILED',
  'WRITE_UNVERIFIED', 'CONFLICT', 'SHEET_NOT_READY', 'SETUP_REQUIRED',
  'UPSTREAM_BUSY', 'UPSTREAM_ERROR', 'INTERNAL', 'AUTO_APPLY_BLOCKED',
];

function started() { return process.hrtime.bigint(); }
function msSince(t0) { return Math.round(Number(process.hrtime.bigint() - t0) / 1e6); }
function requestId() { return crypto.randomBytes(8).toString('hex'); }

/** Short keyed digest of an identity, for correlating without storing it. */
function ref(identity) {
  const v = String(identity == null ? '' : identity).trim();
  if (!v) return '';
  if (secrets.enabled) return secrets.idKey(v).slice(0, 12);
  return crypto.createHash('sha256').update('ref\n' + v, 'utf8').digest('hex').slice(0, 12);
}

/** Google's HTTP status, when the failure came from Google. */
function gstatusFor(error) {
  const message = String((error && error.message) || error || '');
  const hit = /SHEETS_(\d{3})/.exec(message);
  if (hit) return Number(hit[1]);
  if (/GOOGLE_AUTH_FAILED/.test(message)) return 401;
  return '';
}

function reasonFor(error) {
  if (!error) return 'OK';
  if (error.reason && REASONS.indexOf(error.reason) >= 0) return error.reason;
  const message = String(error.message || error);
  if (error.input) return 'INPUT_INVALID';
  if (/protected cell|protected object|PERMISSION_DENIED|SHEETS_403/.test(message)) return 'WRITE_REFUSED';
  if (/SHEETS_429|SHEETS_UNAVAILABLE|RATE_LIMIT/.test(message)) return 'UPSTREAM_BUSY';
  if (/GOOGLE_AUTH_FAILED|MISSING_GOOGLE|BAD_GOOGLE|ERCV_SOURCE_ID_MISSING/.test(message)) return 'SETUP_REQUIRED';
  if (/REVIEW_NOT_READY|REVIEW_HEADERS|تغيّرت عناوين|تغيّر عمود/.test(message)) return 'SHEET_NOT_READY';
  if (/REVIEW_WRITE_VERIFY|ATTENDANCE_VERIFY|CORRECTION_VERIFY|IDENTITY_VERIFY/.test(message)) return 'WRITE_UNVERIFIED';
  if (/TRANSFER_CONFLICT/.test(message)) return 'CONFLICT';
  if (/^SHEETS_\d{3}/.test(message)) return 'UPSTREAM_ERROR';
  return 'INTERNAL';
}

/** True when the failure means "Google refused this write". */
function isWriteRefused(error) {
  return reasonFor(error) === 'WRITE_REFUSED';
}

function log(fields) {
  const line = Object.assign({ ts: new Date().toISOString(), app: 'ercv' }, fields);
  if (line.gmsg) line.gmsg = String(line.gmsg).slice(0, 300);
  console.log(JSON.stringify(line));
}

module.exports = { REASONS, started, msSince, requestId, ref, gstatusFor, reasonFor, isWriteRefused, log };
