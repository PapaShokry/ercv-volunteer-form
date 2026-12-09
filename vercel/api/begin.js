'use strict';
const crypto = require('crypto');
const core = require('../lib/ercv-core');
const store = require('../lib/store');
const redis = require('../lib/redis');
const secrets = require('../lib/secrets');
const reqState = require('../lib/state');
const { respond, readBody, clientIp, accepting } = require('../lib/http');

const NOT_ACCEPTED = 'تعذر فحص الطلب. حاول لاحقًا أو تواصل مع المشرف.';
const EXPIRED = 'انتهت الجلسة. أعد تحميل النموذج.';

module.exports = async (req, res) => {
  if (req.method !== 'POST') return respond(res, 405, { ok: false, notAccepted: true, message: NOT_ACCEPTED });
  if (!accepting()) {
    return respond(res, 200, { ok: false, notAccepted: true, paused: true, message: core.ERCV.PAUSE_MESSAGE });
  }
  const a = readBody(req);
  try {
    const attempts = await redis.incr('ercv:rl:begin:' + secrets.ipKey(clientIp(req)), 60);
    if (attempts > 60) throw core._input_('محاولات كثيرة في وقت قصير. انتظر دقيقة ثم أعد المحاولة.');
    if (a.honeypot) throw core._input_('لم يُقبل الطلب.');

    const nonce = core._text_(a.nonce, 300);
    if (reqState.enabled) {
      // The nonce proves itself; nothing has to be stored for it.
      if (!reqState.checkNonce(nonce)) throw core._input_(EXPIRED);
      const counter = 'ercv:na:' + crypto.createHash('sha256').update(nonce, 'utf8').digest('hex').slice(0, 32);
      if (await redis.incr(counter, 1800) > 20) {
        throw core._input_('تجاوزت المحاولات المتاحة. أعد تحميل النموذج.');
      }
    } else {
      const nonceKey = 'ercv:nonce:' + nonce;
      const stored = await redis.getJSON(nonceKey);
      if (!stored) throw core._input_(EXPIRED);
      if (Number(stored.attempts || 0) >= 5) throw core._input_('تجاوزت المحاولات المتاحة. أعد تحميل النموذج.');
      stored.attempts = Number(stored.attempts || 0) + 1;
      await redis.setJSON(nonceKey, stored, 1800);
    }

    const f = core._identityFields_(a);
    const identityDetails = core._identityDetails_(a, f);
    const matches = await store.findMatches(f.id);
    if (matches.length > 1) {
      throw core._input_('يوجد أكثر من سجل مطابق للهوية. تواصل مع المشرف لتحديد السجل الصحيح دون إنشاء نسخة مكررة.');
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
    return respond(res, 200, {
      ok: true,
      sessionToken: token,
      existing,
      profile,
      identityDetails,
      message: 'تمت مطابقة البيانات لإعداد الطلب للمراجعة.',
    });
  } catch (error) {
    return respond(res, 200, {
      ok: false,
      notAccepted: true,
      message: error && error.input ? error.message : NOT_ACCEPTED,
    });
  }
};
