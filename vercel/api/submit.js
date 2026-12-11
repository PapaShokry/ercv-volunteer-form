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

const RETRY_MESSAGE = 'تعذر تأكيد الإرسال. أعد المحاولة بنفس الطلب دون تغيير البيانات.';
const DIFFERENT = 'رقم الطلب محفوظ ببيانات مختلفة. لم تتغير النسخة المحفوظة.';
const SESSION_GONE = 'انتهت الجلسة. عُد إلى خطوة الهوية أو أعد تحميل النموذج.';
const SETUP_MESSAGE = 'الخدمة غير مهيأة على الخادم. تواصل مع المشرف.';
const REPLAY_MESSAGE = 'سبق استلام هذا الطلب للمراجعة؛ لم يُنشأ طلب مكرر.';
const PENDING_MESSAGE = 'تم حفظ الطلب معلقًا للمراجعة. لا يُسجّل الحضور ولا يُطبّق التصحيح على السجل إلا بعد موافقة المشرف.';
const RECORDED_MESSAGE = 'تم تسجيل حضورك في التاريخ المحدد.';
/* Google refused the write itself: a protected range, or no edit permission. No
 * amount of retrying fixes that, so the volunteer is told plainly and the
 * supervisor is named, instead of being asked to try again. */
const WRITE_REFUSED_MESSAGE = 'تعذر حفظ الطلب في سجل المراجعة؛ لم يُحفظ أي شيء. تواصل مع المشرف لمراجعة صلاحيات الملف.';

function stamp() {
  return core.Utilities.formatDate(new Date(), core.ERCV.TZ, 'yyyy-MM-dd HH:mm:ss');
}

/** Audit detail for an auto-applied correction: the fields that changed and a
 * short keyed digest of each before/after value, never the values themselves. */
function autoDetail(diff, direct) {
  const changes = (diff && diff.changes) || {};
  let out = 'row=' + direct.row + ' attendance=' + direct.attendance + (direct.marked === false ? ' marked=false' : '');
  for (const field of direct.fields || []) {
    const d = changes[field] || {};
    const pair = log.ref(d.before).slice(0, 6) + '>' + log.ref(d.after).slice(0, 6);
    out += ' ' + field + '=' + pair;
    if (out.length > 170) break;
  }
  return out.slice(0, 200);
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
  const t0 = log.started();
  let requestRef = log.requestId();
  let identityRef = '';
  let step = 'start';

  /* One exit for every outcome: a log line, an audit row, then the response.
   * The audit append cannot fail the request (see lib/audit.js). */
  const finish = async (status, body, meta) => {
    const outcome = (meta && meta.outcome) || (body && body.ok ? 'ok' : 'refused');
    const reason = (meta && meta.reason) || 'OK';
    const gstatus = (meta && meta.gstatus) || '';
    const detail = (meta && meta.detail) || '';
    log.log({
      stage: 'submit', req: requestRef, step: (meta && meta.step) || step,
      outcome, reason, gstatus, ms: log.msSince(t0), ref: identityRef,
      gmsg: (meta && meta.gmsg) || undefined,
      policy: (meta && meta.policy) || undefined,
      detail: detail || undefined,
    });
    if (!meta || meta.audit !== false) {
      await audit.append({
        req: requestRef,
        action: (meta && meta.action) || 'submit',
        outcome, reason, gstatus, ref: identityRef, detail,
      });
    }
    return respond(res, status, body);
  };

  if (req.method !== 'POST') {
    return finish(405, { ok: false, message: RETRY_MESSAGE }, { step: 'method', outcome: 'refused', reason: 'INPUT_INVALID', audit: false });
  }
  const a = readBody(req);

  if (!accepting()) {
    const replay = await pausedReplay(a);
    if (replay && replay.ok) return finish(200, replay, { step: 'paused', outcome: 'replay', reason: 'REPLAY', action: 'submit', detail: replay.receipt });
    return finish(200, replay || { ok: false, notAccepted: true, paused: true, message: core.ERCV.PAUSE_MESSAGE },
      { step: 'paused', outcome: 'refused', reason: 'INPUT_INVALID', audit: false });
  }

  let writing = false;
  try {
    step = 'rate_limit';
    const attempts = await redis.incr('ercv:rl:submit:' + secrets.ipKey(clientIp(req)), 60);
    if (attempts > 30) {
      throw Object.assign(core._input_('محاولات كثيرة في وقت قصير. انتظر دقيقة ثم أعد المحاولة.'), { reason: 'RATE_LIMITED' });
    }
    if (a.honeypot) throw Object.assign(core._input_('لم يُقبل الطلب.'), { reason: 'INPUT_INVALID' });

    step = 'request_id';
    const id = core._text_(a.requestId, 80);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      throw Object.assign(core._input_('رقم الطلب غير صالح.'), { reason: 'INPUT_INVALID' });
    }
    requestRef = id;

    step = 'readiness';
    await store.assertReady();
    step = 'idempotency';
    const old = await store.oldRequest(id);
    if (old.found) {
      let rebuilt;
      try {
        rebuilt = core._payload_(a.payload, old.existing, false);
      } catch (error) {
        return finish(200, { ok: false, message: DIFFERENT }, { step: 'idempotency', outcome: 'refused', reason: 'REQUEST_CONFLICT', action: 'submit', detail: 'payload differs from the stored request' });
      }
      if (!sameRequest(rebuilt, old)) {
        return finish(200, { ok: false, message: DIFFERENT }, { step: 'idempotency', outcome: 'refused', reason: 'REQUEST_CONFLICT', action: 'submit', detail: 'payload differs from the stored request' });
      }
      return finish(200, { ok: true, receipt: old.receipt, status: 'pending', message: REPLAY_MESSAGE },
        { step: 'idempotency', outcome: 'replay', reason: 'REPLAY', action: 'submit', detail: old.receipt });
    }

    step = 'session';
    const tokenText = core._text_(a.sessionToken, 2000);
    const session = reqState.openSession(tokenText) ||
      await secrets.sessionStore().getJSON(secrets.sessionKey(tokenText));
    if (!session) throw Object.assign(core._input_(SESSION_GONE), { reason: 'SESSION_EXPIRED' });

    step = 'payload';
    const p = core._payload_(a.payload, session.existing, true);
    const f = core._identityFields_(p);
    identityRef = log.ref(f.id);
    if (!secrets.sealMatches(session.f, f)) {
      throw Object.assign(core._input_('تغيّرت بيانات الهوية. عُد إلى خطوة الهوية.'), { reason: 'RECORD_CHANGED' });
    }
    if (session.identityDetails &&
      (p.identityDetailsVersion !== 1 ||
        !secrets.sealMatches(session.identityDetails, core._identityDetails_(p, f)))) {
      throw Object.assign(core._input_('تغيّر ملخص الهوية بعد تأكيده. عُد إلى خطوة الهوية وأعد التأكيد.'), { reason: 'RECORD_CHANGED' });
    }

    step = 'match';
    const matches = await store.findMatches(p.identityNumber, { force: true });

    if (session.existing) {
      if (session.profileHashVersion === 2 && p.profileVersion !== 1) {
        throw Object.assign(core._input_('نسخة بيانات السجل غير صالحة. أعد خطوة الهوية.'), { reason: 'INPUT_INVALID' });
      }
      if (matches.length !== 1 || matches[0].sheet !== p.specialty) {
        throw Object.assign(core._input_('تغيّر السجل أو التخصص المطابق. أعد خطوة الهوية أو تواصل مع المشرف.'), { reason: 'RECORD_CHANGED' });
      }
      const stable = session.profileHashVersion === 2
        ? core._profileHash_(matches[0]) === session.profileHash
        : core._legacyProfileHashMatches_(matches[0], session.profileHash);
      if (!stable) {
        throw Object.assign(core._input_(session.profileHashVersion === 2
          ? 'تغيّرت بيانات السجل بعد عرضها. أعد خطوة الهوية لمراجعة أحدث بيانات.'
          : 'تغيّر السجل بعد إنشاء المسودة القديمة؛ لم نطبّق المسودة تلقائيًا. أعد خطوة الهوية لمراجعة أحدث بيانات.'), { reason: 'RECORD_CHANGED' });
      }
    }

    if (p.profileVersion === 1) {
      if (!p.requestCorrection && !core._sameProfileRequest_(p, core._publicProfile_(matches[0]))) {
        throw Object.assign(core._input_('لتغيير البيانات المحفوظة اختر تعديل البيانات، ثم أرسل التصحيح للمراجعة.'), { reason: 'INPUT_INVALID' });
      }
    }

    /* The one place a correction decides between applying and queueing.
     * A submission that changes nothing is recorded as attendance and never
     * reaches the queue; a real edit applies itself unless it touches a field
     * that needs a supervisor, or one the app could not compare. */
    const diff = session.existing ? core._correctionDiff_(p, core._publicProfile_(matches[0]))
      : { changes: {}, unknown: [] };
    const rules = core._correctionRules_();
    const decision = core._correctionDecision_(diff, rules);
    const policy = 'auto=' + (rules.AUTO_APPLY ? 'on' : 'off') +
      ' fields=' + (decision.fields.join(',') || 'none') +
      (diff.unknown.length ? ' unverified=' + diff.unknown.join(',') : '') +
      ' verdict=' + decision.mode;
    let conflict = false;

    if (session.existing && (!p.requestCorrection || decision.apply)) {
      let direct = null;
      if (p.requestCorrection && decision.mode === 'apply') {
        step = 'correction_apply';
        try {
          direct = await store.applyCorrection(p, matches, diff);
        } catch (error) {
          /* A formula, a value already in the attendance cell, or an ambiguous
           * match: the correction goes to the queue instead of failing, because
           * a supervisor can settle it and the volunteer cannot. */
          if (!/TRANSFER_CONFLICT/.test(String((error && error.message) || error))) throw error;
          conflict = true;
        }
      } else {
        step = p.requestCorrection ? 'correction_noop' : 'attendance_write';
        direct = await store.directAttendance(p, matches);
        if (direct) direct = Object.assign({}, direct, { fields: [], marked: true });
      }
      if (direct) {
        return finish(200, {
          ok: true,
          status: 'recorded',
          existing: true,
          sheet: direct.sheet,
          row: direct.row,
          attendance: p.date,
          message: RECORDED_MESSAGE,
        }, {
          step,
          outcome: decision.mode === 'apply' ? 'auto_applied' : 'recorded',
          reason: 'OK',
          action: p.requestCorrection ? 'correction' : 'attendance_write',
          policy,
          detail: decision.mode === 'apply' ? autoDetail(diff, direct) : 'row=' + direct.row + ' no_change',
        });
      }
    }

    let snapshot = JSON.stringify(matches);
    let readable = core._readableMatches_(matches);
    if (p.profileVersion === 1 && p.requestCorrection) readable = core._correctionSummary_(p) + '\n\n' + readable;
    if (p.identityDetailsVersion === 1) readable = core._identityDetailsSummary_(p) + '\n\n' + readable;
    if (snapshot.length > 45000 || readable.length > 45000) {
      throw Object.assign(core._input_('السجلات المطابقة كثيرة؛ تواصل مع المشرف للمراجعة المباشرة.'), { reason: 'INPUT_INVALID' });
    }
    if (old.lastRow > core.ERCV.MAX_REQUESTS) {
      throw Object.assign(core._input_('بلغ النموذج حد السجلات. تواصل مع المشرف.'), { reason: 'INPUT_INVALID' });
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

    step = 'review_append';
    writing = true;
    const saved = await store.appendReview(row);
    return finish(200, {
      ok: true,
      receipt: saved.receipt || receipt,
      status: 'pending',
      message: PENDING_MESSAGE,
    }, {
      step: 'review_append', outcome: 'pending',
      reason: !decision.disabled && (decision.blocked.length || decision.unverified.length) ? 'AUTO_APPLY_BLOCKED'
        : (conflict ? 'CONFLICT' : 'OK'),
      action: p.requestCorrection ? 'correction' : 'review_append',
      policy,
      detail: (conflict ? 'auto_apply_conflict ' : '') +
        (!decision.disabled && decision.blocked.length ? 'blocked=' + decision.blocked.join(',') + ' ' : '') +
        (!decision.disabled && decision.unverified.length ? 'unverified=' + decision.unverified.join(',') + ' ' : '') +
        'receipt=' + (saved.receipt || receipt),
    });
  } catch (error) {
    /* The failing step and Google's own words go to the logs and the audit tab,
     * never to the caller. Without this a refused write is indistinguishable
     * from a network blip and nobody can tell what happened. */
    const upstream = String((error && error.message) || error);
    const reason = log.reasonFor(error);
    const gstatus = log.gstatusFor(error);
    if (!writing && error && error.input) {
      return finish(200, { ok: false, notAccepted: true, message: error.message },
        { outcome: 'refused', reason, gstatus, gmsg: upstream, action: 'error', detail: step + ': ' + upstream });
    }
    if (reason === 'WRITE_REFUSED') {
      return finish(200, { ok: false, notAccepted: true, message: WRITE_REFUSED_MESSAGE },
        { outcome: 'refused', reason, gstatus, gmsg: upstream, action: 'error', detail: step + ': ' + upstream });
    }
    if (error && error.setup) {
      return finish(200, { ok: false, message: SETUP_MESSAGE },
        { outcome: 'failed', reason: reason === 'OK' ? 'SETUP_REQUIRED' : reason, gstatus, gmsg: upstream, action: 'error', detail: step + ': ' + upstream });
    }
    return finish(200, { ok: false, message: RETRY_MESSAGE },
      { outcome: 'failed', reason, gstatus, gmsg: upstream, action: 'error', detail: step + ': ' + upstream });
  }
};
