'use strict';
const crypto = require('crypto');
const core = require('../lib/ercv-core');
const store = require('../lib/store');
const redis = require('../lib/redis');
const secrets = require('../lib/secrets');
const reqState = require('../lib/state');
const { respond, readBody, clientIp, accepting } = require('../lib/http');

const RETRY_MESSAGE = 'تعذر تأكيد الإرسال. أعد المحاولة بنفس الطلب دون تغيير البيانات.';
const DIFFERENT = 'رقم الطلب محفوظ ببيانات مختلفة. لم تتغير النسخة المحفوظة.';
const SESSION_GONE = 'انتهت الجلسة. عُد إلى خطوة الهوية أو أعد تحميل النموذج.';
const SETUP_MESSAGE = 'الخدمة غير مهيأة على الخادم. تواصل مع المشرف.';
const REPLAY_MESSAGE = 'سبق استلام هذا الطلب للمراجعة؛ لم يُنشأ طلب مكرر.';
const PENDING_MESSAGE = 'تم حفظ الطلب معلقًا للمراجعة. لا يُسجّل الحضور ولا يُطبّق التصحيح على السجل إلا بعد موافقة المشرف.';
const RECORDED_MESSAGE = 'تم تسجيل حضورك في التاريخ المحدد.';

function stamp() {
  return core.Utilities.formatDate(new Date(), core.ERCV.TZ, 'yyyy-MM-dd HH:mm:ss');
}

function sameRequest(payload, old) {
  return core._hash_(payload) === old.hash && JSON.stringify(payload) === old.payload;
}

async function pausedReplay(a) {
  try {
    const id = core._text_(a && a.requestId, 80);
    const old = await store.oldRequest(id);
    if (!old.found) return null;
    const p = core._payload_(a.payload, old.existing, false);
    if (!sameRequest(p, old)) return { ok: false, message: DIFFERENT };
    return { ok: true, receipt: old.receipt, status: 'pending', message: REPLAY_MESSAGE };
  } catch (e) {
    return null;
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return respond(res, 405, { ok: false, message: RETRY_MESSAGE });
  const a = readBody(req);

  if (!accepting()) {
    const replay = await pausedReplay(a);
    return respond(res, 200, replay || { ok: false, notAccepted: true, paused: true, message: core.ERCV.PAUSE_MESSAGE });
  }

  let writing = false;
  try {
    const attempts = await redis.incr('ercv:rl:submit:' + secrets.ipKey(clientIp(req)), 60);
    if (attempts > 30) throw core._input_('محاولات كثيرة في وقت قصير. انتظر دقيقة ثم أعد المحاولة.');
    if (a.honeypot) throw core._input_('لم يُقبل الطلب.');

    const id = core._text_(a.requestId, 80);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      throw core._input_('رقم الطلب غير صالح.');
    }

    await store.assertReady();
    const old = await store.oldRequest(id);
    if (old.found) {
      let rebuilt;
      try {
        rebuilt = core._payload_(a.payload, old.existing, false);
      } catch (error) {
        return respond(res, 200, { ok: false, message: DIFFERENT });
      }
      if (!sameRequest(rebuilt, old)) return respond(res, 200, { ok: false, message: DIFFERENT });
      return respond(res, 200, { ok: true, receipt: old.receipt, status: 'pending', message: REPLAY_MESSAGE });
    }

    const tokenText = core._text_(a.sessionToken, 2000);
    const session = reqState.openSession(tokenText) ||
      await secrets.sessionStore().getJSON(secrets.sessionKey(tokenText));
    if (!session) throw core._input_(SESSION_GONE);

    const p = core._payload_(a.payload, session.existing, true);
    const f = core._identityFields_(p);
    if (!secrets.sealMatches(session.f, f)) {
      throw core._input_('تغيّرت بيانات الهوية. عُد إلى خطوة الهوية.');
    }
    if (session.identityDetails &&
      (p.identityDetailsVersion !== 1 ||
        !secrets.sealMatches(session.identityDetails, core._identityDetails_(p, f)))) {
      throw core._input_('تغيّر ملخص الهوية بعد تأكيده. عُد إلى خطوة الهوية وأعد التأكيد.');
    }

    const matches = await store.findMatches(p.identityNumber, { force: true });

    if (session.existing) {
      if (session.profileHashVersion === 2 && p.profileVersion !== 1) {
        throw core._input_('نسخة بيانات السجل غير صالحة. أعد خطوة الهوية.');
      }
      if (matches.length !== 1 || matches[0].sheet !== p.specialty) {
        throw core._input_('تغيّر السجل أو التخصص المطابق. أعد خطوة الهوية أو تواصل مع المشرف.');
      }
      const stable = session.profileHashVersion === 2
        ? core._profileHash_(matches[0]) === session.profileHash
        : core._legacyProfileHashMatches_(matches[0], session.profileHash);
      if (!stable) {
        throw core._input_(session.profileHashVersion === 2
          ? 'تغيّرت بيانات السجل بعد عرضها. أعد خطوة الهوية لمراجعة أحدث بيانات.'
          : 'تغيّر السجل بعد إنشاء المسودة القديمة؛ لم نطبّق المسودة تلقائيًا. أعد خطوة الهوية لمراجعة أحدث بيانات.');
      }
    }

    if (p.profileVersion === 1) {
      if (!p.requestCorrection && !core._sameProfileRequest_(p, core._publicProfile_(matches[0]))) {
        throw core._input_('لتغيير البيانات المحفوظة اختر تعديل البيانات، ثم أرسل التصحيح للمراجعة.');
      }
    }

    if (session.existing && !p.requestCorrection) {
      const direct = await store.directAttendance(p, matches);
      return respond(res, 200, {
        ok: true,
        status: 'recorded',
        existing: true,
        sheet: direct.sheet,
        row: direct.row,
        attendance: p.date,
        message: RECORDED_MESSAGE,
      });
    }

    let snapshot = JSON.stringify(matches);
    let readable = core._readableMatches_(matches);
    if (p.profileVersion === 1 && p.requestCorrection) readable = core._correctionSummary_(p) + '\n\n' + readable;
    if (p.identityDetailsVersion === 1) readable = core._identityDetailsSummary_(p) + '\n\n' + readable;
    if (snapshot.length > 45000 || readable.length > 45000) {
      throw core._input_('السجلات المطابقة كثيرة؛ تواصل مع المشرف للمراجعة المباشرة.');
    }
    if (old.lastRow > core.ERCV.MAX_REQUESTS) {
      throw core._input_('بلغ النموذج حد السجلات. تواصل مع المشرف.');
    }

    const receipt = 'ERCV-' + crypto.randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase();
    const row = [
      receipt, stamp(), 'PENDING', 'معلق', '', p.date, p.specialty, p.fullName,
      p.identityType, p.identityNumber, p.nationality, p.visaValid,
      p.hasMembership === null ? 'غير مُدخل' : p.hasMembership ? 'نعم' : 'لا',
      p.membershipNumber, p.issuingCenter, p.residenceGovernorate, p.currentGovernorate,
      p.missionName, p.whatsapp, p.requestCorrection ? 'نعم' : 'لا', p.notes,
      readable, snapshot, id, core._hash_(p), JSON.stringify(p), session.existing,
      p.whatsappConfirm, '', matches.length,
    ];

    writing = true;
    const saved = await store.appendReview(row);
    return respond(res, 200, {
      ok: true,
      receipt: saved.receipt || receipt,
      status: 'pending',
      message: PENDING_MESSAGE,
    });
  } catch (error) {
    if (!writing && error && error.input) {
      return respond(res, 200, { ok: false, notAccepted: true, message: error.message });
    }
    if (error && error.setup) return respond(res, 200, { ok: false, message: SETUP_MESSAGE });
    return respond(res, 200, { ok: false, message: RETRY_MESSAGE });
  }
};
