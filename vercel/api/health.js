'use strict';
/* Public health: whether the app is up, and whether it can reach its data. That
 * is all an unauthenticated caller gets. The source sheet's id, its title and
 * its tab names stay out of the response: the source sheet is link-shared, so
 * its id doubles as an edit link to volunteers' records. The same goes for
 * upstream error text, which is logged instead of returned.
 *
 * Full diagnostics are behind ERCV_DIAG_TOKEN, sent as x-ercv-diag-token. With
 * no token configured there is no authenticated path at all. */

const crypto = require('crypto');
const store = require('../lib/store');
const sheets = require('../lib/sheets');
const redis = require('../lib/redis');
const secrets = require('../lib/secrets');
const state = require('../lib/state');
const audit = require('../lib/audit');
const log = require('../lib/log');
const { respond, accepting } = require('../lib/http');

const DIAG_TOKEN = String(process.env.ERCV_DIAG_TOKEN || '').trim();

function diagAllowed(req) {
  if (!DIAG_TOKEN) return false;
  const raw = req.headers && (req.headers['x-ercv-diag-token'] || '');
  const given = String(Array.isArray(raw) ? raw[0] : raw || '').trim();
  if (!given || given.length !== DIAG_TOKEN.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(given, 'utf8'), Buffer.from(DIAG_TOKEN, 'utf8'));
  } catch (error) {
    return false;
  }
}

/** Coarse code for the logs and the authenticated view. The upstream message
 * itself never leaves the process. */
function reasonFor(error) {
  const message = String((error && error.message) || '');
  if (error && error.setup) return 'setup_required';
  if (/^ERCV_SOURCE_ID/.test(message)) return 'source_id_missing';
  if (message === 'REVIEW_NOT_READY') return 'review_tab_missing';
  if (message === 'REVIEW_HEADERS') return 'review_headers_changed';
  if (/credential/i.test(message)) return 'credentials_rejected';
  return 'data_unreachable';
}

module.exports = async (req, res) => {
  const detail = {
    app: 'ercv-volunteer-form',
    accepting: accepting(),
    googleCredentials: sheets.hasCredentials(),
    redis: redis.enabled ? 'upstash' : 'memory-fallback',
    identityHashing: secrets.enabled ? 'hmac-sha256' : 'off',
    indexCache: secrets.enabled ? (redis.enabled ? 'shared-redis' : 'per-instance') : 'disabled',
    sessions: state.enabled ? 'sealed-token' : 'per-instance-memory',
    requestState: state.enabled ? 'stateless' : 'per-instance',
  };
  try {
    store.sourceId();
    detail.sourceConfigured = true;
  } catch (error) {
    detail.sourceConfigured = false;
  }
  if (!secrets.enabled) {
    detail.warnings = ['ERCV_INDEX_SALT is not set: the identity index is not cached in Redis and sessions stay in this instance.'];
  }

  let reachable = false;
  try {
    const meta = await store.meta();
    detail.sheetTitle = meta.title;
    detail.tabs = (meta.sheets || []).map((s) => s.title);
    const review = await store.assertReady();
    detail.reviewTab = review.title;
    reachable = true;
  } catch (error) {
    detail.reason = reasonFor(error);
    console.error('[health] data unreachable: ' + detail.reason + ' :: ' + String((error && error.message) || error).slice(0, 300));
  }

  log.log({
    stage: 'health', step: 'reachability', outcome: reachable ? 'ok' : 'failed',
    reason: reachable ? 'OK' : (detail.reason || 'UPSTREAM_ERROR'),
    identityHashing: detail.identityHashing, sessions: detail.sessions,
  });

  const body = reachable
    ? { ok: true, status: 'operational', data: 'reachable' }
    : { ok: false, status: 'degraded', data: 'unreachable' };
  if (diagAllowed(req)) {
    Object.assign(body, detail);
    /* What the operator actually wants to see: what failed recently, and the
     * tail of the audit tab, without shell access. */
    if (reachable) {
      const entries = await audit.recent(20);
      body.auditTab = audit.TAB;
      body.auditTail = Array.isArray(entries) ? entries.slice(-10) : entries;
      /* Only a refusal or a failure is a failure. A recorded, pending or
       * replayed request is the app working, and listing it here would send
       * whoever reads the report after a healthy submission. */
      body.recentFailures = Array.isArray(entries)
        ? entries.filter((e) => e.outcome === 'refused' || e.outcome === 'failed').slice(-10)
        : [];
    }
  }
  return respond(res, reachable ? 200 : 503, body);
};
