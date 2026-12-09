'use strict';
const core = require('../lib/ercv-core');
const store = require('../lib/store');
const redis = require('../lib/redis');
const state = require('../lib/state');
const { respond, accepting } = require('../lib/http');

const UNAVAILABLE = 'النموذج غير متاح مؤقتًا. تواصل مع المشرف.';

module.exports = async (req, res) => {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return respond(res, 405, { ok: false, message: UNAVAILABLE });
  }
  if (!accepting()) {
    return respond(res, 200, {
      ok: true,
      paused: true,
      title: 'تسجيل المشاركة التطوعية والحضور',
      message: core.ERCV.PAUSE_MESSAGE,
    });
  }
  try {
    await store.assertReady();
    const config = store.config();
    if (state.enabled) {
      config.nonce = state.issueNonce();
    } else {
      await redis.setJSON('ercv:nonce:' + config.nonce, { attempts: 0 }, 1800);
    }
    return respond(res, 200, config);
  } catch (error) {
    const body = { ok: false, message: UNAVAILABLE };
    if (error && error.setup) body.setup = true;
    return respond(res, 200, body);
  }
};
