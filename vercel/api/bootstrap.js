'use strict';
const core = require('../lib/ercv-core');
const store = require('../lib/store');
const redis = require('../lib/redis');
const state = require('../lib/state');
const log = require('../lib/log');
const { respond, accepting } = require('../lib/http');

const UNAVAILABLE = 'النموذج غير متاح مؤقتًا. تواصل مع المشرف.';

module.exports = async (req, res) => {
  const t0 = log.started();
  const reqId = log.requestId();
  const done = (status, body, meta) => {
    log.log(Object.assign({
      stage: 'bootstrap', req: reqId, ms: log.msSince(t0),
    }, meta));
    return respond(res, status, body);
  };
  if (req.method !== 'POST' && req.method !== 'GET') {
    return done(405, { ok: false, message: UNAVAILABLE }, { step: 'method', outcome: 'refused', reason: 'INPUT_INVALID' });
  }
  if (!accepting()) {
    return done(200, {
      ok: true,
      paused: true,
      title: 'تسجيل المشاركة التطوعية والحضور',
      message: core.ERCV.PAUSE_MESSAGE,
    }, { step: 'paused', outcome: 'paused', reason: 'OK' });
  }
  try {
    await store.assertReady();
    const config = store.config();
    if (state.enabled) {
      config.nonce = state.issueNonce();
    } else {
      await redis.setJSON('ercv:nonce:' + config.nonce, { attempts: 0 }, 1800);
    }
    return done(200, config, { step: 'config', outcome: 'ok', reason: 'OK' });
  } catch (error) {
    const body = { ok: false, message: UNAVAILABLE };
    if (error && error.setup) body.setup = true;
    return done(200, body, {
      step: 'readiness', outcome: 'failed', reason: log.reasonFor(error),
      gstatus: log.gstatusFor(error), gmsg: String((error && error.message) || error),
    });
  }
};
