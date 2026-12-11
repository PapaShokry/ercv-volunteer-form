'use strict';
/*
 * ERCV core: the Apps Script validation/identity/payload logic, ported verbatim
 * from the deployed Code.gs (functions extracted mechanically, not retyped) so
 * every rule, message and hash stays byte-identical to the Apps Script version.
 * Only the Google runtime calls are shimmed: Utilities.* and _residenceGet_.
 */
const crypto = require('crypto');
const ERCV = require('./ercv-config.json');

// ---- Google Apps Script `Utilities` shim --------------------------------
const pad2 = (n) => (n < 10 ? '0' : '') + n;
const Utilities = {
  DigestAlgorithm: { SHA_256: 'sha256' },
  // Apps Script's computeDigest defaults to US_ASCII, so every non-ASCII
  // character is hashed as '?'. Verified against 9 stored payload hashes in the
  // live review sheet: this reproduces all of them byte for byte.
  computeDigest(_alg, value) {
    const bytes = Buffer.isBuffer(value) || Array.isArray(value) || value instanceof Uint8Array
      ? Buffer.from(value)
      : Buffer.from(String(value).replace(/[^\x00-\x7f]/g, '?'), 'latin1');
    return crypto.createHash('sha256').update(bytes).digest();
  },
  base64EncodeWebSafe(bytes) {
    // Apps Script keeps the '=' padding on web-safe base64 (stored hashes are 44 chars).
    const b = Buffer.from(bytes).toString('base64url');
    return b + '='.repeat((4 - (b.length % 4)) % 4);
  },
  getUuid() {
    return crypto.randomUUID();
  },
  formatDate(date, tz, pattern) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz || ERCV.TZ,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).formatToParts(date).reduce((acc, p) => { acc[p.type] = p.value; return acc; }, {});
    return String(pattern)
      .replace(/yyyy/g, parts.year)
      .replace(/MM/g, parts.month)
      .replace(/dd/g, parts.day)
      .replace(/HH/g, parts.hour === '24' ? '00' : parts.hour)
      .replace(/mm/g, parts.minute)
      .replace(/ss/g, parts.second);
  },
};

// ---- residence profile store -------------------------------------------
// Apps Script keeps an HMAC(identity) -> residence governorate sheet. The HMAC
// secret lives in Script Properties, so the lookup is optional here: with
// ERCV_RESIDENCE_HMAC_SECRET set (and a reader supplied by the store layer) the
// prefill works exactly as before; without it the form just asks the volunteer.
let residenceReader = null;
let residenceFallback = null;
let residenceSecret = process.env.ERCV_RESIDENCE_HMAC_SECRET || '';
function setResidenceReader(fn) { residenceReader = fn; }
function _residenceKey_(identity, createSecret) {
  const normalized = _match_(identity);
  if (!normalized) return '';
  const secret = residenceSecret;
  if (!secret) return '';
  const hex = crypto.createHmac('sha256', secret).update('ERCV_RESIDENCE_V1\n' + normalized, 'utf8').digest('hex');
  return 'h1_' + hex;
}
/* Residence fallback, for when the HMAC secret the residence tab was built with
 * is not configured. The store registers one: it reads the residence a
 * supervisor approved (review receipt -> residence tab), so residence can be
 * compared instead of being assumed unchanged. */
function setResidenceFallback(fn) { residenceFallback = fn; }
function _residenceGet_(identity) {
  var key = _match_(identity);
  if (!key) return '';
  try {
    if (residenceReader && residenceSecret) {
      var stored = residenceReader(_residenceKey_(key, false));
      if (stored) return stored;
    }
    if (residenceFallback) return residenceFallback(key) || '';
  } catch (e) { /* a residence read must never fail a request */ }
  return '';
}

// ---- extracted from the deployed Code.gs --------------------------------
function _input_(m) {
  var e = new Error(m);
  e.input = true;
  return e;
}
function _text_(v, max) {
  var s = v == null ? "" : String(v).trim();
  if (s.length > max) throw _input_("تجاوز طول الحقل الحد المسموح.");
  return s;
}
function _digits_(v, max) {
  return _text_(v, max || 1000)
    .replace(/[٠-٩]/g, function (c) {
      return String(c.charCodeAt(0) - 1632);
    })
    .replace(/[۰-۹]/g, function (c) {
      return String(c.charCodeAt(0) - 1776);
    });
}
function _safe_(v, max) {
  return _digits_(v, max)
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
}
function _match_(v) {
  if (
    typeof v === "number" &&
    isFinite(v) &&
    Math.floor(v) === v &&
    Math.abs(v) <= 9007199254740991
  )
    v = v.toFixed(0);
  return _digits_(v, 160)
    .toUpperCase()
    .replace(/^['']/, "")
    .replace(/[\s-]+/g, "");
}
function _today_() {
  return Utilities.formatDate(new Date(), ERCV.TZ, "yyyy-MM-dd");
}
// --- NEW: dynamic month/year, replaces the old hardcoded ERCV.YEAR / ERCV.MONTH ---
function _currentYear_() {
  return Number(Utilities.formatDate(new Date(), ERCV.TZ, "yyyy"));
}
function _currentMonth_() {
  return Number(Utilities.formatDate(new Date(), ERCV.TZ, "MM"));
}
function _minDate_() {
  return _currentYear_() + "-" + ("0" + _currentMonth_()).slice(-2) + "-01";
}
function _monthEnd_() {
  var y = _currentYear_(),
    m = _currentMonth_();
  return (
    y +
    "-" +
    ("0" + m).slice(-2) +
    "-" +
    new Date(Date.UTC(y, m, 0)).getUTCDate()
  );
}
// --- end dynamic-date block ---
function _maxDate_() {
  var t = _today_(),
    e = _monthEnd_();
  return t < e ? t : e;
}
function _dateValid_(d) {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= _minDate_() && d <= _maxDate_();
}
function _phone_(v) {
  var s = _digits_(v, 32).replace(/[ ()-]/g, "");
  if (/^01[0125]\d{8}$/.test(s)) return "+20" + s.slice(1);
  if (/^\+[1-9]\d{7,14}$/.test(s)) return s;
  throw _input_("صيغة رقم الهاتف غير صحيحة.");
}
function _identity_(type, v) {
  var s = _match_(v);
  if (type === "NATIONAL_ID") {
    if (!/^[23]\d{13}$/.test(s))
      throw _input_("الرقم القومي المصري يجب أن يتكون من 14 رقمًا.");
    var y = (s[0] === "2" ? 1900 : 2000) + Number(s.slice(1, 3)),
      m = Number(s.slice(3, 5)),
      d0 = Number(s.slice(5, 7)),
      d = new Date(Date.UTC(y, m - 1, d0));
    if (
      d.getUTCFullYear() !== y ||
      d.getUTCMonth() !== m - 1 ||
      d.getUTCDate() !== d0 ||
      y + "-" + ("0" + m).slice(-2) + "-" + ("0" + d0).slice(-2) > _today_() ||
      s.slice(7, 9) === "00"
    )
      throw _input_("تاريخ الميلاد أو صيغة الرقم القومي غير صحيحة.");
    return s;
  }
  if (type === "PASSPORT" && /^[A-Z0-9]{4,20}$/.test(s)) return s;
  throw _input_("نوع الهوية أو صيغة جواز السفر غير صحيحة.");
}
function _choice_(v, a, l) {
  var s = _safe_(v, 160);
  if (a.indexOf(s) < 0) throw _input_(l + " غير صالح.");
  return s;
}
function _identityFields_(a) {
  var t = _safe_(a.identityType, 20),
    n = _safe_(a.nationality, 80),
    f = {
      type: t,
      id: _identity_(t, a.identityNumber),
      nationality: n,
      visa: _safe_(a.visaValid, 3),
    };
  if (ERCV.NATIONALITIES.indexOf(f.nationality) < 0)
    throw _input_("اختر الجنسية من القائمة.");
  if (t === "NATIONAL_ID" && n !== "مصري")
    throw _input_("الجنسية لا تتفق مع نوع الهوية.");
  if (t === "NATIONAL_ID" && f.visa !== "NA")
    throw _input_("بيانات التأشيرة غير صحيحة.");
  if (t === "PASSPORT" && ["YES", "NO"].indexOf(f.visa) < 0)
    throw _input_("اختر حالة التأشيرة.");
  return f;
}
// A structural reading, not a Civil Status authenticity check or a residence inference.
function _birthDate_(value) {
  var b = _safe_(value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b)) throw _input_("أدخل تاريخ ميلاد صحيحًا.");
  var y = Number(b.slice(0,4)), m = Number(b.slice(5,7)), d = Number(b.slice(8,10));
  var date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d || b > _today_())
    throw _input_("تاريخ الميلاد غير صحيح أو في المستقبل.");
  return b;
}
function _ageAt_(birthDate, today) {
  return Number(today.slice(0,4)) - Number(birthDate.slice(0,4)) - (today.slice(5) < birthDate.slice(5) ? 1 : 0);
}
function _nationalIdDetails_(id) {
  var n = _identity_("NATIONAL_ID", id), code = n.slice(7,9);
  var governorate = ERCV.ID_GOVERNORATES[code];
  if (!governorate) throw _input_("كود محافظة الميلاد في الرقم القومي غير معروف. راجع الرقم.");
  return {
    birthDate: _birthDate_((n.charAt(0) === "2" ? "19" : "20") + n.slice(1,3) + "-" + n.slice(3,5) + "-" + n.slice(5,7)),
    sex: Number(n.charAt(12)) % 2 ? "MALE" : "FEMALE",
    birthGovernorate: governorate
  };
}
function _identityDetails_(a, f) {
  if (a.identityDetailsVersion !== 1)
    throw _input_("تعذر قراءة ملخص بيانات الهوية. حدّث الصفحة وأعد خطوة الهوية.");
  var details = { birthDate: _birthDate_(a.birthDate),
    sex: _choice_(a.sex, ["MALE", "FEMALE"], "الجنس"),
    birthGovernorate: _safe_(a.birthGovernorate, 80) };
  if (!details.birthGovernorate) throw _input_("أدخل محافظة أو منطقة الميلاد.");
  if (f.type === "NATIONAL_ID" && JSON.stringify(details) !== JSON.stringify(_nationalIdDetails_(f.id)))
    throw _input_("تفاصيل الملخص لا تتفق مع الرقم القومي. راجع الهوية وأعد التأكيد.");
  return details;
}
function _identityDetailsSummary_(p) {
  return "تفاصيل الهوية التي أكدها المتقدم (قراءة مبدئية، وليست تحققًا رسميًا):\n" +
    "تاريخ الميلاد: " + p.birthDate + " | العمر عند الطلب: " + _ageAt_(p.birthDate, _today_()) +
    " سنة | الجنس: " + (p.sex === "MALE" ? "ذكر" : "أنثى") + " | محافظة / منطقة الميلاد: " + p.birthGovernorate +
    "\nمحافظة الميلاد ليست محافظة الإقامة أو المحافظة الحالية.";
}
function _payload_(a, existing, checkDate) {
  if (
    !a ||
    typeof a !== "object" ||
    Array.isArray(a) ||
    JSON.stringify(a).length > 12000
  )
    throw _input_("بيانات الطلب غير صالحة.");
  var f = _identityFields_(a),
    p = {
      date: _safe_(a.date, 10),
      specialty: _choice_(a.specialty, ERCV.SHEETS, "التخصص"),
      fullName: _safe_(a.fullName, 160),
      identityType: f.type,
      identityNumber: f.id,
      nationality: f.nationality,
      visaValid: f.visa,
      hasMembership:
        typeof a.hasMembership === "boolean" ? a.hasMembership : null,
      membershipNumber: _safe_(a.membershipNumber, 60),
      issuingCenter: _safe_(a.issuingCenter, 120),
      residenceGovernorate: _safe_(a.residenceGovernorate, 80),
      currentGovernorate: existing && a.profileVersion === 1 && a.requestCorrection !== true
        ? _safe_(a.currentGovernorate, 80)
        : _choice_(a.currentGovernorate, ERCV.GOVERNORATES, "المحافظة"),
      missionName: _safe_(a.missionName, 120),
      whatsapp: _phone_(a.whatsapp),
      whatsappConfirm: _phone_(a.whatsappConfirm),
      requestCorrection: a.requestCorrection === true,
      notes: _safe_(a.notes, 1000),
    };
  if (checkDate !== false && !_dateValid_(p.date))
    throw _input_("التاريخ خارج الشهر المتاح أو في المستقبل.");
  if (p.fullName.length < 2 || !p.missionName)
    throw _input_("الاسم والمهمة مطلوبان.");
  if (p.whatsapp !== p.whatsappConfirm)
    throw _input_("رقما واتساب غير متطابقين.");
  if (!existing || p.requestCorrection) {
    _choice_(p.residenceGovernorate, ERCV.GOVERNORATES, "محافظة الإقامة");
    if (typeof a.hasMembership !== "boolean")
      throw _input_("اختر حالة العضوية.");
    if (p.hasMembership && (!p.membershipNumber || !p.issuingCenter))
      throw _input_("رقم العضوية وجهة الإصدار مطلوبان.");
  }
  // Append v1 fields only for new matched-profile payloads. Legacy hashes stay unchanged.
  if (a.profileVersion === 1) {
    if (!existing) throw _input_("نسخة بيانات السجل غير صالحة. أعد خطوة الهوية.");
    p.profileVersion = 1;
    var contact = _safe_(a.contactPhone, 40);
    p.contactPhone = contact ? _phone_(contact) : "";
    if (p.hasMembership === false) { p.membershipNumber = ""; p.issuingCenter = ""; }
  }
  // Keep the structural identity summary for validation; it is not an applicant attestation.
  if (a.identityDetailsVersion !== undefined) {
    var details = _identityDetails_(a, f);
    p.identityDetailsVersion = 1;
    p.birthDate = details.birthDate;
    p.sex = details.sex;
    p.birthGovernorate = details.birthGovernorate;
  }
  return p;
}
function _hash_(v) {
  return Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      JSON.stringify(v),
    ),
  );
}
function _literal_(v) {
  return typeof v === "string" && (/^[=+\-@]/.test(v) || /^\d+$/.test(v))
    ? "'" + v
    : v;
}
function _literalRow_(r) {
  return r.map(_literal_);
}
function _storedPhone_(v) {
  var s = _digits_(v, 80).trim().replace(/^'/, "").replace(/[ ()-]/g, "");
  if (!s) return "";
  // Sheets may have stored an Egyptian mobile as a number and removed its first zero.
  if (/^1[0125]\d{8}$/.test(s)) s = "0" + s;
  if (/^20[1-9]\d{8,12}$/.test(s)) s = "+" + s;
  if (/^00[1-9]\d{7,14}$/.test(s)) s = "+" + s.slice(2);
  try { return _phone_(s); } catch (ignore) { return ""; }
}
function _phoneFromLink_(url) {
  var s = String(url || "").trim().replace(/&amp;/g, "&"), value = "", low = s.toLowerCase();
  if (low.indexOf("tel:") === 0) value = s.slice(4);
  else {
    if (low.indexOf("https://") === 0) s = s.slice(8);
    else if (low.indexOf("http://") === 0) s = s.slice(7);
    else return "";
    low = s.toLowerCase();
    if (low.indexOf("wa.me/") === 0) value = s.slice(6).split("?")[0].split("#")[0].split("/")[0];
    else if (low.indexOf("api.whatsapp.com/send?") === 0 || low.indexOf("web.whatsapp.com/send?") === 0) {
      s.slice(s.indexOf("?") + 1).split("#")[0].split("&").some(function (part) {
        if (part.toLowerCase().indexOf("phone=") !== 0) return false;
        value = part.slice(6); return true;
      });
    }
  }
  try { return _storedPhone_(decodeURIComponent(value)); } catch (ignore) { return ""; }
}
function _publicProfile_(m) {
  var r = m.profile, member = _safe_(r[4], 60), issuer = _safe_(r[5], 120);
  var noMember = ["لا", "لا يوجد", "بدون", "0", "-"].indexOf(member) >= 0;
  var hasMembership = noMember ? false : (member || issuer ? true : null);
  var contact = m.contactPhone || _storedPhone_(r[3]), whatsapp = m.whatsappPhone || _storedPhone_(r[7]);
  // Deliberately exclude row numbers, attendance, totals, other fields and all match snapshots.
  return {
    specialty: m.sheet,
    fullName: _safe_(r[1], 160),
    contactPhone: contact,
    hasMembership: hasMembership,
    membershipNumber: noMember ? "" : member,
    issuingCenter: noMember ? "" : issuer,
    currentGovernorate: _safe_(r[6], 80),
    residenceGovernorate: _residenceGet_(_match_(m.identityNumber || r[2])),
    whatsapp: whatsapp || contact
  };
}
function _profileHash_(m) {
  var p = _publicProfile_(m);
  delete p.residenceGovernorate; // Keep the canonical v2 hash compatible with pre-helper sessions.
  return _hash_({
    sheet: m.sheet,
    identityNumber: _match_(m.identityNumber || m.profile[2]),
    serial: _match_(m.profile[0]),
    profile: p
  });
}
function _legacyProfileHashMatches_(m, saved) {
  if (!saved) return false;
  var p = _publicProfile_(m);
  return saved === _hash_({ sheet: m.sheet, profile: m.profile }) ||
    saved === _hash_({ sheet: m.sheet, profile: m.profile, contactPhone: p.contactPhone, whatsappPhone: p.whatsapp });
}
function _sameProfileRequest_(p, saved) {
  return ["fullName", "contactPhone", "hasMembership", "membershipNumber", "issuingCenter", "currentGovernorate", "whatsapp"].every(function (k) {
    return p[k] === saved[k];
  });
}
/* Correction policy: one allow-list, evaluated in one place.
 *
 * A correction may apply itself only when every field it changes is on the
 * allow-list. Anything on the review list queues, and so does anything on
 * neither list, so a field added later fails closed instead of auto-applying by
 * accident. Identity fields never reach this: a change to them is refused
 * earlier by the sealed session check. */
function _correctionRules_() {
  var cfg = ERCV.CORRECTION || {};
  var env = String(typeof process !== "undefined" && process.env ? process.env.ERCV_AUTO_APPLY || "" : "").trim();
  var on = env === "1" ? true : env === "0" ? false : cfg.AUTO_APPLY === true;
  return {
    AUTO_APPLY: on,
    FIELDS: (cfg.FIELDS || []).slice(),
    REVIEW_FIELDS: (cfg.REVIEW_FIELDS || []).slice(),
  };
}

/* Field-level diff between what the volunteer just sent and what the record
 * holds. Values are normalized the way the transfer normalizes them: trimmed
 * text, membership fields emptied when there is no membership.
 *
 * Returns {changes, unknown}. A field whose stored value cannot be read is
 * reported in `unknown`, never treated as unchanged: residence lives in its own
 * tab, and guessing there would drop the volunteer's edit. */
function _correctionDiff_(p, saved) {
  var s = saved || {},
    changes = {},
    unknown = [];
  function note(name, before, after) {
    var b = _safe_(before, 200).trim(),
      a = _safe_(after, 200).trim();
    if (b !== a) changes[name] = { before: b, after: a };
  }
  var member = p.hasMembership === true;
  note("fullName", s.fullName, p.fullName);
  note("contactPhone", s.contactPhone, p.contactPhone || "");
  note("hasMembership", s.hasMembership === true ? "1" : "0", member ? "1" : "0");
  note("membershipNumber", s.membershipNumber, member ? p.membershipNumber : "");
  note("issuingCenter", s.issuingCenter, member ? p.issuingCenter : "");
  note("currentGovernorate", s.currentGovernorate, p.currentGovernorate);
  if (s.residenceGovernorate) note("residenceGovernorate", s.residenceGovernorate, p.residenceGovernorate);
  else if (_safe_(p.residenceGovernorate, 80).trim()) unknown.push("residenceGovernorate");
  note("whatsapp", s.whatsapp, p.whatsapp);
  note("specialty", s.specialty, p.specialty);
  return { changes: changes, unknown: unknown };
}

/* The decision, pure: apply, or queue and say which field blocked it.
 *
 *  - nothing changed and nothing unverified -> record the day, never queue it;
 *  - a changed field on the review list, on no list at all, or a field that
 *    could not be compared -> queue;
 *  - otherwise apply. */
function _correctionDecision_(diff, rules) {
  var changes = (diff && diff.changes) || {},
    unknown = (diff && diff.unknown) || [],
    fields = Object.keys(changes),
    cfg = rules || {};
  if (!fields.length && !unknown.length) {
    return { apply: true, mode: "no_change", fields: [], blocked: [], unverified: [] };
  }
  if (cfg.AUTO_APPLY !== true) {
    return { apply: false, disabled: true, mode: "queued", fields: fields, blocked: [], unverified: unknown };
  }
  var allow = cfg.FIELDS || [],
    review = cfg.REVIEW_FIELDS || [];
  var blocked = fields.filter(function (f) {
    return review.indexOf(f) >= 0 || allow.indexOf(f) < 0;
  });
  if (blocked.length || unknown.length) {
    return { apply: false, disabled: false, mode: "queued", fields: fields, blocked: blocked, unverified: unknown };
  }
  return { apply: true, mode: "apply", disabled: false, fields: fields, blocked: [], unverified: [] };
}

function _correctionSummary_(p) {
  return [
    "التصحيح المقترح للسجل الحالي — لا يُطبق قبل موافقة المشرف",
    "الاسم المقترح: " + p.fullName,
    "رقم الهاتف المقترح: " + (p.contactPhone || "غير مدخل"),
    "واتساب المقترح: " + p.whatsapp,
    "العضوية: " + (p.hasMembership === true ? "نعم" : "لا"),
    "رقم العضوية المقترح: " + (p.hasMembership === true ? p.membershipNumber : ""),
    "جهة الإصدار المقترحة: " + (p.hasMembership === true ? p.issuingCenter : ""),
    "المحافظة المقترحة: " + p.currentGovernorate,
    "الهوية والتخصص ثابتان؛ السجل الأصلي للمقارنة أدناه:"
  ].join("\n");
}
function _readableMatches_(matches) {
  return matches
    .map(function (m) {
      return (
        "الورقة: " +
        m.sheet +
        " | الصف: " +
        m.row +
        "\n" +
        m.fields
          .map(function (x) {
            return x.header + ": " + x.value;
          })
          .join(" | ")
      );
    })
    .join("\n\n");
}
function _config_() {
  return {
    ok: true,
    title: "تسجيل المشاركة التطوعية والحضور",
    version: _currentYear_() + "." + ("0" + _currentMonth_()).slice(-2),
    today: _today_(),
    minDate: _minDate_(),
    maxDate: _maxDate_(),
    specialties: ERCV.SHEETS.slice(),
    governorates: ERCV.GOVERNORATES.slice(),
    missions: ERCV.MISSIONS.slice(),
    nationalities: ERCV.NATIONALITIES.slice(),
    idGovernorates: JSON.parse(JSON.stringify(ERCV.ID_GOVERNORATES)),
    nonce: Utilities.getUuid(),
    logoUrl: "",
    notice:
      "تتم مطابقة الرقم داخليًا مع السجلات المتاحة لإعداد الطلب للمراجعة.",
  };
}

// ---- exports ------------------------------------------------------------
module.exports = {
  ERCV, Utilities, setResidenceReader, _residenceKey_,
  _input_, _text_, _digits_, _safe_, _match_, _today_, _currentYear_, _currentMonth_,
  _minDate_, _monthEnd_, _maxDate_, _dateValid_, _phone_, _identity_, _choice_,
  _identityFields_, _birthDate_, _ageAt_, _nationalIdDetails_, _identityDetails_,
  _identityDetailsSummary_, _payload_, _hash_, _literal_, _literalRow_, _storedPhone_,
  _phoneFromLink_, _publicProfile_, _profileHash_, _legacyProfileHashMatches_,
  _sameProfileRequest_, _correctionSummary_, _readableMatches_, _config_,
  _correctionRules_, _correctionDiff_, _correctionDecision_, setResidenceFallback,
};
