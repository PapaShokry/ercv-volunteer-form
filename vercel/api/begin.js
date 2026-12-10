'use strict';
const crypto = require('crypto');
const core = require('../lib/ercv-core');
const store = require('../lib/store');
const redis = require('../lib/redis');
const secrets = require('../lib/secrets');
const reqState = require('../lib/state');
const log = require('../lib/log');
const audit = require('../lib/audit');
const { respond, readBody, clientIp, accepting } = require('../lib/http');

const NOT_ACCEPTED = 'تعذر فحص الطلب. حاول لاحقًا أو تواصل مع المشرف.';
const EXPIRED = 'انتهت الجلسة. أعد تحميل النموذج.';

module.exports = async (req, res) => {
  const t0 = log.started();
  const requestRef = log.requestId();
  let identityRef = '';
  let step = 'start';

  const finish = async (status, body, meta) => {
    const outcome = (meta && meta.outcome) || (body && body.ok ? 'ok' : 'refused');
    const reason = (meta && meta.reason) || 'OK';
    const gstatus = (meta && meta.gstatus) || '';
    const detail = (meta && meta.detail) || '';
    log.log({
      stage: 'begin', req: requestRef, step: (meta && meta.step) || step,
      outcome, reason, gstatus, ms: log.msSince(t0), ref: identityRef,
      existing: meta && meta.existing, matches: meta && meta.matches,
      gmsg: (meta && meta.gmsg) || undefined,
      detail: detail || undefined,
    });
    if (!meta || meta.audit !== false) {
      await audit.append({
        req: requestRef, action: 'begin', outcome, reason, gstatus, ref: identityRef,
        detail: detail || (meta && meta.existing != null ? 'existing=' + meta.existing + ' matches=' + meta.matches : ''),
      });
    }
    return respond(res, status, body);
  };

  if (req.method !== 'POST') {
    return finish(405, { ok: false, notAccepted: true, message: NOT_ACCEPTED },
      { step: 'method', outcome: 'refused', reason: 'INPUT_INVALID', audit: false });
  }
  if (!accepting()) {
    return finish(200, { ok: false, notAccepted: true, paused: true, message: core.ERCV.PAUSE_MESSAGE },
      { step: 'paused', outcome: 'refused', reason: 'INPUT_INVALID', audit: false });
  }
  const a = readBody(req);
  try {
    step = 'rate_limit';
    const attempts = await redis.incr('ercv:rl:begin:' + secrets.ipKey(clientIp(req)), 60);
    if (attempts > 60) {
      throw Object.assign(core._input_('محاولات كثيرة في وقت قصير. انتظر دقيقة ثم أعد المحاولة.'), { reason: 'RATE_LIMITED' });
    }
    if (a.honeypot) throw Object.assign(core._input_('لم يُقبل الطلب.'), { reason: 'INPUT_INVALID' });

    step = 'nonce';
    const nonce = core._text_(a.nonce, 300);
    if (reqState.enabled) {
      // The nonce proves itself; nothing has to be stored for it.
      if (!reqState.checkNonce(nonce)) throw Object.assign(core._input_(EXPIRED), { reason: 'SESSION_EXPIRED' });
      const counter = 'ercv:na:' + crypto.createHash('sha256').update(nonce, 'utf8').digest('hex').slice(0, 32);
      if (await redis.incr(counter, 1800) > 20) {
        throw Object.assign(core._input_('تجاوزت المحاولات المتاحة. أعد تحميل النموذج.'), { reason: 'RATE_LIMITED' });
      }
    } else {
      const nonceKey = 'ercv:nonce:' + nonce;
      const stored = await redis.getJSON(nonceKey);
      if (!stored) throw Object.assign(core._input_(EXPIRED), { reason: 'SESSION_EXPIRED' });
      if (Number(stored.attempts || 0) >= 5) {
        throw Object.assign(core._input_('تجاوزت المحاولات المتاحة. أعد تحميل النموذج.'), { reason: 'RATE_LIMITED' });
      }
      stored.attempts = Number(stored.attempts || 0) + 1;
      await redis.setJSON(nonceKey, stored, 1800);
    }

    step = 'identity';
    const f = core._identityFields_(a);
    identityRef = log.ref(f.id);
    const identityDetails = core._identityDetails_(a, f);

    step = 'match';
    const matches = await store.findMatches(f.id);
    if (matches.length > 1) {
      throw Object.assign(
        core._input_('يوجد أكثر من سجل مطابق للهوية. تواصل مع المشرف لتحديد السجل الصحيح دون إنشاء نسخة مكررة.'),
        { reason: 'MULTIPLE_MATCHES' });
    }
    const existing = matches.length === 1;
    const profile = existing ? core._publicProfile_(matches[0]) : null;
    // Sealed: a digest of the identity fields, never the fields themselves.
    const sessionState = {
      f: secrets.seal(f),
      identityDetails: secrets.seal(identityDetails),
      existing,
      profileHashVersion: 2,
      profileHash: existing ? core._profileHash_(matches[0]) : null,
    };
    let token;
    if (reqState.enabled) {
      token = reqState.sealSession(sessionState);
    } else {
      token = crypto.randomUUID();
      await secrets.sessionStore().setJSON(secrets.sessionKey(token), sessionState, 1800);
    }
    return finish(200, {
      ok: true,
      sessionToken: token,
      existing,
      profile,
      identityDetails,
      message: 'تمت مطابقة البيانات لإعداد الطلب للمراجعة.',
    }, {
      step: 'match', outcome: existing ? 'matched' : 'new', reason: 'OK',
      existing, matches: matches.length,
    });
  } catch (error) {
    const upstream = String((error && error.message) || error);
    const reason = log.reasonFor(error);
    const gstatus = log.gstatusFor(error);
    return finish(200, {
      ok: false,
      notAccepted: true,
      message: error && error.input ? error.message : NOT_ACCEPTED,
    }, {
      outcome: error && error.input ? 'refused' : 'failed', reason, gstatus,
      gmsg: upstream, detail: step + ': ' + upstream,
    });
  }
};
