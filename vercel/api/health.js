'use strict';
const core = require('../lib/ercv-core');
const store = require('../lib/store');
const sheets = require('../lib/sheets');
const redis = require('../lib/redis');
const secrets = require('../lib/secrets');
const state = require('../lib/state');
const { respond, accepting } = require('../lib/http');

module.exports = async (req, res) => {
  const report = {
    ok: false,
    app: 'ercv-volunteer-form',
    accepting: accepting(),
    googleCredentials: sheets.hasCredentials(),
    redis: redis.enabled ? 'upstash' : 'memory-fallback',
    identityHashing: secrets.enabled ? 'hmac-sha256' : 'off',
    indexCache: secrets.enabled ? (redis.enabled ? 'shared-redis' : 'per-instance') : 'disabled',
    sessions: state.enabled ? 'sealed-token' : 'per-instance-memory',
    requestState: state.enabled ? 'stateless' : 'per-instance',
    sourceId: store.sourceId(),
    today: core._today_(),
    monthWindow: { min: core._minDate_(), max: core._maxDate_() },
  };
  if (!secrets.enabled) {
    report.warnings = ['ERCV_INDEX_SALT is not set: the identity index is not cached in Redis and sessions stay in this instance.'];
  }
  try {
    const meta = await store.meta();
    report.sheetTitle = meta.title;
    report.tabs = (meta.sheets || []).map((s) => s.title);
    const review = await store.assertReady();
    report.reviewTab = review.title;
    report.sheetReadable = true;
    report.ok = true;
  } catch (error) {
    report.error = String((error && error.message) || error).slice(0, 200);
    if (error && error.setup) report.setupRequired = true;
  }
  return respond(res, report.ok ? 200 : 503, report);
};
