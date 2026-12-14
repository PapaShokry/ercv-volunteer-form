var ERCV = {
  OWNER: "islamshokry7@gmail.com",
  SOURCE_ID: "1XhUSABVSdNc6Kl7b_YsH0KzAAkKCmO6pKuA3DlhfmZU",
  REVIEW_SHEET: "طلبات_مراجعة_المتطوعين",
  // YEAR/MONTH removed — the script now reads the real current month automatically.
  TZ: "Africa/Cairo",
  MARKER: 1,
  ACCEPTING: true,
  PAUSE_MESSAGE:
    "التسجيل متوقف مؤقتًا. لن نستقبل أو نحفظ أي بيانات جديدة عبر هذا الرابط الآن. يرجى العودة لاحقًا بعد إعلان إعادة فتح التسجيل.",
  NATIONALITIES: [
    "مصري",
    "فلسطيني",
    "سوري",
    "سوداني",
    "ليبي",
    "يمني",
    "عراقي",
    "أردني",
    "لبناني",
    "سعودي",
    "إماراتي",
    "كويتي",
    "قطري",
    "بحريني",
    "عُماني",
    "تونسي",
    "جزائري",
    "مغربي",
    "موريتاني",
    "صومالي",
    "جيبوتي",
    "قمري",
    "إثيوبي",
    "إريتري",
    "جنوب سوداني",
    "تشادي",
    "نيجيري",
    "كيني",
    "أوغندي",
    "تنزاني",
    "رواندي",
    "كونغولي",
    "غاني",
    "كاميروني",
    "سنغالي",
    "نيجري",
    "مالي",
    "بوركيني",
    "أنغولي",
    "أفغاني",
    "إيراني",
    "تركي",
    "باكستاني",
    "هندي",
    "بنغلاديشي",
    "نيبالي",
    "سريلانكي",
    "صيني",
    "ياباني",
    "كوري جنوبي",
    "فلبيني",
    "إندونيسي",
    "ماليزي",
    "تايلاندي",
    "أسترالي",
    "نيوزيلندي",
    "روسي",
    "أوكراني",
    "بريطاني",
    "فرنسي",
    "ألماني",
    "إيطالي",
    "إسباني",
    "هولندي",
    "سويدي",
    "يوناني",
    "بولندي",
    "روماني",
    "بلغاري",
    "أمريكي",
    "كندي",
    "مكسيكي",
    "برازيلي",
    "أرجنتيني",
    "تشيلي",
    "فنزويلي",
    "كوبي",
    "هايتي",
    "جامايكي",
    "تركمانستاني",
    "أوزبكي",
    "كازاخستاني",
    "أذربيجاني",
    "جورجي",
    "أرميني",
    "ألباني",
    "صربي",
    "كرواتي",
    "بوسني",
    "تشيكي",
    "برتغالي",
    "آيسلندي",
    "نرويجي",
    "دنماركي",
    "فنلندي",
    "بلجيكي",
    "سويسري",
    "نمساوي",
    "إيرلندي",
    "أخرى",
  ],
  SHEETS: [
    "متطوعين",
    "ممارسين عام",
    "اخصائين",
    "صيادلة",
    "علاج طبيعي",
    "تمريض",
    "عمال",
  ],
  HEADERS: [
    "م",
    "الاسم",
    "الرقم القومي",
    "رقم الهاتف",
    "رقم العضوية في الهلال",
    "الفرع الصادر منه العضوية",
    "محافظة التطوع",
    "whatsapp",
  ],
  GOVERNORATES: [
    "القاهرة",
    "الجيزة",
    "القليوبية",
    "الإسكندرية",
    "البحيرة",
    "مطروح",
    "دمياط",
    "الدقهلية",
    "الشرقية",
    "الغربية",
    "المنوفية",
    "كفر الشيخ",
    "بورسعيد",
    "الإسماعيلية",
    "السويس",
    "شمال سيناء",
    "جنوب سيناء",
    "بني سويف",
    "الفيوم",
    "المنيا",
    "أسيوط",
    "سوهاج",
    "قنا",
    "الأقصر",
    "أسوان",
    "البحر الأحمر",
    "الوادي الجديد",
  ],
  MISSIONS: ["قافلة أطراف", "الصحة روضة العبور", "صفحة كفر طهرمس", "أخرى"],
  ID_GOVERNORATES: {
    "01":"القاهرة", "02":"الإسكندرية", "03":"بورسعيد", "04":"السويس",
    "11":"دمياط", "12":"الدقهلية", "13":"الشرقية", "14":"القليوبية",
    "15":"كفر الشيخ", "16":"الغربية", "17":"المنوفية", "18":"البحيرة", "19":"الإسماعيلية",
    "21":"الجيزة", "22":"بني سويف", "23":"الفيوم", "24":"المنيا", "25":"أسيوط",
    "26":"سوهاج", "27":"قنا", "28":"أسوان", "29":"الأقصر",
    "31":"البحر الأحمر", "32":"الوادي الجديد", "33":"مطروح", "34":"شمال سيناء",
    "35":"جنوب سيناء", "88":"خارج مصر"
  },
  MAX_REQUESTS: 10000,
  PAYLOAD_KEYS: [
    "date",
    "specialty",
    "fullName",
    "identityType",
    "identityNumber",
    "nationality",
    "visaValid",
    "hasMembership",
    "membershipNumber",
    "issuingCenter",
    "residenceGovernorate",
    "currentGovernorate",
    "missionName",
    "whatsapp",
    "whatsappConfirm",
    "requestCorrection",
    "notes",
  ],
  QHEAD: [
    "رقم الإيصال",
    "وقت الاستلام",
    "الحالة",
    "قرار المشرف",
    "ملاحظة المشرف",
    "تاريخ الحضور",
    "التخصص",
    "الاسم",
    "نوع الهوية",
    "رقم الهوية كاملًا",
    "الجنسية",
    "التأشيرة",
    "هل لديه عضوية",
    "رقم العضوية",
    "جهة الإصدار",
    "محافظة الإقامة",
    "محافظة المهمة",
    "اسم المهمة",
    "واتساب",
    "طلب تصحيح",
    "ملاحظات المتطوع",
    "كامل تفاصيل السجلات المطابقة",
    "لقطات السجلات المطابقة JSON",
    "requestId",
    "payloadHash",
    "rawJSON",
    "existing",
    "تأكيد واتساب",
    "تأكيد صحة البيانات",
    "عدد السجلات المطابقة",
  ],
};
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
function _auth_() {
  if (
    String(Session.getActiveUser().getEmail() || "").toLowerCase() !==
    ERCV.OWNER
  )
    throw new Error("هذه العملية للمشرف فقط.");
}
function _source_() {
  return SpreadsheetApp.openById(ERCV.SOURCE_ID);
}
function _grid_(sh, rows, cols) {
  if (sh.getMaxColumns && sh.getMaxColumns() < cols)
    sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
  if (sh.getMaxRows && sh.getMaxRows() < rows)
    sh.insertRowsAfter(sh.getMaxRows(), Math.max(100, rows - sh.getMaxRows()));
}
function _headers_(sh, supplied) {
  var h = supplied || sh.getRange(1, 1, 1, 40).getDisplayValues()[0];
  for (var i = 0; i < 8; i++) {
    var x = String(h[i]).trim();
    if (x !== ERCV.HEADERS[i] && !(i === 2 && x === "الرقم القومي / الباسبور"))
      throw new Error("تغيّرت عناوين بيانات المصدر.");
  }
  for (var d = 1; d <= 31; d++)
    if (_digits_(h[7 + d], 10) !== String(d))
      throw new Error("تغيّرت أعمدة أيام الحضور.");
  if (String(h[39]).trim() !== "عدد الايام")
    throw new Error("تغيّر عمود إجمالي الأيام.");
  return h;
}
function _reviewSheet_(create) {
  var ss = _source_(),
    sh = ss.getSheetByName(ERCV.REVIEW_SHEET);
  if (!sh) {
    if (!create) return null;
    sh = ss.insertSheet(ERCV.REVIEW_SHEET);
    _grid_(sh, 100, ERCV.QHEAD.length);
    sh.getRange(1, 1, 1, ERCV.QHEAD.length).setValues([ERCV.QHEAD]);
  } else {
    var h = sh.getRange(1, 1, 1, ERCV.QHEAD.length).getDisplayValues()[0];
    if (JSON.stringify(h) !== JSON.stringify(ERCV.QHEAD))
      throw new Error("عناوين تبويب المراجعة مختلفة؛ لم يتم الكتابة.");
  }
  return sh;
}
// Live server-side column queries; no directory cache or client-side record list.
function _identityQuery_(id) {
  var needle = _match_(id);
  var gap = "[\\s\\-\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*";
  var parts = needle.split("").map(function(c) {
    if (/^[0-9]$/.test(c)) {
      var n = Number(c);
      return "[" + c + String.fromCharCode(1632+n) + String.fromCharCode(1776+n) + "]";
    }
    return c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });
  return "^" + gap + "'?" + gap + parts.join(gap) + gap + "$";
}
function _find_(id) {
  var ss=_source_(), out=[], needle=_match_(id), query=_identityQuery_(needle);
  ERCV.SHEETS.forEach(function(name) {
    var sh=ss.getSheetByName(name);
    if (!sh) throw new Error("ورقة مصدر مفقودة.");
    var head=_headers_(sh), n=sh.getLastRow()-1;
    if (n<1) return;
    var hits=sh.getRange(2,3,n,1).createTextFinder(query).useRegularExpression(true)
      .matchEntireCell(true).matchCase(false).matchFormulaText(false).findAll();
    if (!hits.length) return;
    var last=Math.max(40,sh.getLastColumn());
    if (last>40) head=head.concat(sh.getRange(1,41,1,last-40).getDisplayValues()[0]);
    hits.sort(function(a,b){return a.getRow()-b.getRow();});
    hits.forEach(function(hit) {
      var row=hit.getRow(), r=sh.getRange(row,1,1,last).getDisplayValues()[0];
      if (_match_(r[2])!==needle) return;
      var whatsappCell=sh.getRange(row,8), whatsappFormula=String(whatsappCell.getFormula() || "");
      out.push({sheet:name,row:row,fullName:r[1],identityNumber:r[2],profile:r.slice(0,8),
        contactPhone:_cellPhone_(sh.getRange(row,4),r[3]),
        whatsappPhone:_cellPhone_(whatsappCell,r[7],whatsappFormula),whatsappFormula:whatsappFormula,
        fields:head.map(function(h,j){return {header:String(h),value:r[j]==null?"":String(r[j])};})});
    });
  });
  return out;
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
function _cellPhone_(cell, display, suppliedFormula) {
  var direct = _storedPhone_(display) || _phoneFromLink_(display);
  if (direct) return direct;
  var links = [], rich = typeof cell.getRichTextValue === "function" ? cell.getRichTextValue() : null;
  if (rich) {
    if (typeof rich.getLinkUrl === "function") links.push(rich.getLinkUrl());
    if (typeof rich.getRuns === "function") rich.getRuns().forEach(function (run) { if (typeof run.getLinkUrl === "function") links.push(run.getLinkUrl()); });
  }
  var formula = suppliedFormula !== undefined ? String(suppliedFormula || "") : (typeof cell.getFormula === "function" ? String(cell.getFormula() || "") : "");
  (formula.match(/"https?:[^"]+"/gi) || []).forEach(function (part) { links.push(part.slice(1, -1)); });
  for (var i = 0; i < links.length; i++) { var phone = _phoneFromLink_(links[i]); if (phone) return phone; }
  return "";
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
/* The public link now opens the form on Vercel. An Apps Script page is served
 * inside a sandboxed frame, and the app sends X-Frame-Options: SAMEORIGIN, so it
 * cannot be shown inside that frame and a script cannot move the top window
 * without a user gesture. Hence one button, opening in a new tab.
 * Everything else in this file is untouched. */
function doGet() {
  var target = "https://ercv-volunteer-form-58xi.vercel.app/";
  var html = [
    '<!doctype html>',
    '<html lang="ar" dir="rtl">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    '<meta name="theme-color" content="#b5122b">',
    '<title>الهلال الأحمر المصري | تسجيل المتطوعين</title>',
    '<link rel="canonical" href="' + target + '">',
    '<style>',
    ':root{--red:#b5122b;--red-dark:#8e0d21;--ink:#252525;--muted:#6b6870;--line:#e5dfe1;--soft:#fff5f6}',
    '*{box-sizing:border-box}',
    'html,body{margin:0;min-height:100%;background:#faf8f8;color:var(--ink)}',
    'body{font-family:Amiri,"Times New Roman",serif;font-size:18px;line-height:1.55;min-height:100vh;display:flex;flex-direction:column}',
    'header{background:#fff;border-bottom:4px solid var(--red);padding:22px 0 16px}',
    '.shell{width:min(100%,760px);margin:0 auto;padding:0 16px}',
    'h1{margin:0;color:var(--red);font-size:24px;line-height:1.15}',
    '.en{margin:3px 0 0;font-family:"Times New Roman",serif;font-size:14px;color:var(--muted);direction:ltr;text-align:right}',
    'main{flex:1;display:flex;align-items:center;justify-content:center;padding:32px 0 56px}',
    '.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:26px 20px;box-shadow:0 4px 15px rgba(75,20,30,.04);text-align:center;width:100%}',
    'h2{color:var(--red-dark);margin:0 0 6px;font-size:23px}',
    'p{margin:0 0 6px;color:var(--muted)}',
    '.target{font-family:"Times New Roman",serif;direction:ltr;background:#f6f2f2;border-radius:8px;padding:9px 10px;margin:16px 0 20px;font-size:15px;color:var(--ink);overflow-wrap:anywhere}',
    '.go{display:inline-block;background:var(--red);color:#fff;text-decoration:none;font-weight:700;border-radius:9px;padding:12px 26px;min-height:48px;line-height:1.4}',
    '.fallback{margin:16px 0 0;font-size:16px}',
    '</style>',
    '</head>',
    '<body>',
    '<header><div class="shell"><h1>الهلال الأحمر المصري</h1><p class="en">EGYPTIAN RED CRESCENT</p></div></header>',
    '<main class="shell"><div class="card">',
    '<h2>نموذج التسجيل انتقل إلى عنوان جديد</h2>',
    '<p>تسجيل المشاركة التطوعية والحضور صار على الرابط التالي.</p>',
    '<div class="target">ercv-volunteer-form-58xi.vercel.app</div>',
    '<a class="go" href="' + target + '" target="_blank" rel="noopener">فتح نموذج التسجيل</a>',
    '<p class="fallback">يفتح النموذج في نافذة جديدة. إن لم يفتح، انسخ الرابط أعلاه والصقه في المتصفح.</p>',
    '</div></main>',
    '</body>',
    '</html>'
  ].join("\n");
  return HtmlService.createHtmlOutput(html)
    .setTitle("الهلال الأحمر المصري | تسجيل المتطوعين")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}
function _pausedHtml_() {
  return (
    '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>body{font-family:Arial;text-align:center;margin:4em}h1{color:#b5122b}</style></head><body><h1>الهلال الأحمر المصري</h1><h2>التسجيل متوقف مؤقتًا</h2><p>' +
    ERCV.PAUSE_MESSAGE.replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;") +
    "</p></body></html>"
  );
}
function ercvBootstrap() {
  if (!ERCV.ACCEPTING)
    return {
      ok: true,
      paused: true,
      title: "تسجيل المشاركة التطوعية والحضور",
      message: ERCV.PAUSE_MESSAGE,
    };
  try {
    if (!_reviewSheet_(false)) throw new Error("Missing review tab");
    var c = _config_();
    CacheService.getScriptCache().put(
      "nonce:" + c.nonce,
      JSON.stringify({ attempts: 0 }),
      1800,
    );
    return c;
  } catch (e) {
    return { ok: false, message: "النموذج غير متاح مؤقتًا. تواصل مع المشرف." };
  }
}
function ercvBegin(a) {
  if (!ERCV.ACCEPTING)
    return {
      ok: false,
      notAccepted: true,
      paused: true,
      message: ERCV.PAUSE_MESSAGE,
    };
  try {
    a = a || {};
    if (a.honeypot) throw _input_("لم يُقبل الطلب.");
    var cache = CacheService.getScriptCache(),
      nonce = _text_(a.nonce, 100),
      key = "nonce:" + nonce,
      raw = cache.get(key);
    if (!raw) throw _input_("انتهت الجلسة. أعد تحميل النموذج.");
    var n = JSON.parse(raw);
    if (n.attempts >= 5)
      throw _input_("تجاوزت المحاولات المتاحة. أعد تحميل النموذج.");
    n.attempts++;
    cache.put(key, JSON.stringify(n), 1800);
    var f = _identityFields_(a), identityDetails = _identityDetails_(a, f), matches = _find_(f.id);
    if (matches.length > 1)
      throw _input_("يوجد أكثر من سجل مطابق للهوية. تواصل مع المشرف لتحديد السجل الصحيح دون إنشاء نسخة مكررة.");
    var existing = matches.length === 1, profile = existing ? _publicProfile_(matches[0]) : null,
      token = Utilities.getUuid();
    cache.put(
      "session:" + token,
      JSON.stringify({ f: f, identityDetails: identityDetails, existing: existing, profileHashVersion: 2, profileHash: existing ? _profileHash_(matches[0]) : null }),
      1800,
    );
    return {
      ok: true,
      sessionToken: token,
      existing: existing,
      profile: profile,
      identityDetails: identityDetails,
      message: "تمت مطابقة البيانات لإعداد الطلب للمراجعة.",
    };
  } catch (e) {
    return {
      ok: false,
      notAccepted: true,
      message: e.input
        ? e.message
        : "تعذر فحص الطلب. حاول لاحقًا أو تواصل مع المشرف.",
    };
  }
}
function _oldRequest_(sh, id) {
  var n=sh.getLastRow()-1;
  if (n<1) return null;
  var hits=sh.getRange(2,24,n,1).createTextFinder(String(id)).useRegularExpression(false)
    .matchEntireCell(true).matchCase(true).matchFormulaText(false).findAll();
  if (!hits.length) return null;
  hits.sort(function(a,b){return a.getRow()-b.getRow();});
  var row=hits[0].getRow(), vals=sh.getRange(row,24,1,4).getValues()[0];
  if (String(vals[0])!==String(id)) return null;
  return {row:row,receipt:String(sh.getRange(row,1).getValue()),hash:String(vals[1]),
    payload:String(vals[2]),existing:vals[3]===true};
}
function _pausedReplay_(a) {
  try {
    var id = _text_(a && a.requestId, 80),
      sh = _reviewSheet_(false),
      old = sh && _oldRequest_(sh, id);
    if (!old) return null;
    var p = _payload_(a.payload, old.existing, false);
    if (_hash_(p) !== old.hash)
      return {
        ok: false,
        message: "رقم الطلب محفوظ ببيانات مختلفة. لم تتغير النسخة المحفوظة.",
      };
    return {
      ok: true,
      receipt: old.receipt,
      status: "pending",
      message: "سبق استلام هذا الطلب للمراجعة؛ لم يُنشأ طلب مكرر.",
    };
  } catch (ignore) {
    return null;
  }
}
function ercvSubmit(a) {
  if (!ERCV.ACCEPTING)
    return (
      _pausedReplay_(a) || {
        ok: false,
        notAccepted: true,
        paused: true,
        message: ERCV.PAUSE_MESSAGE,
      }
    );
  var lock = LockService.getScriptLock(),
    writing = false;
  if (!lock.tryLock(10000))
    return {
      ok: false,
      message:
        "تعذر تأكيد الإرسال. أعد المحاولة بنفس الطلب دون تغيير البيانات.",
    };
  try {
    a = a || {};
    if (a.honeypot) throw _input_("لم يُقبل الطلب.");
    var id = _text_(a.requestId, 80);
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      )
    )
      throw _input_("رقم الطلب غير صالح.");
    var sh = _reviewSheet_(false);
    if (!sh) throw new Error("تبويب المراجعة غير مهيأ.");
    var old = _oldRequest_(sh, id);
    if (old) {
      var rp;
      try {
        rp = _payload_(a.payload, old.existing, false);
      } catch (ignore) {
        return {
          ok: false,
          message: "رقم الطلب محفوظ ببيانات مختلفة. لم تتغير النسخة المحفوظة.",
        };
      }
      if (_hash_(rp) !== old.hash)
        return {
          ok: false,
          message: "رقم الطلب محفوظ ببيانات مختلفة. لم تتغير النسخة المحفوظة.",
        };
      return {
        ok: true,
        receipt: old.receipt,
        status: "pending",
        message: "سبق استلام هذا الطلب للمراجعة؛ لم يُنشأ طلب مكرر.",
      };
    }
    var sessionText = CacheService.getScriptCache().get(
      "session:" + _text_(a.sessionToken, 100),
    );
    if (!sessionText)
      throw _input_("انتهت الجلسة. عُد إلى خطوة الهوية أو أعد تحميل النموذج.");
    var session = JSON.parse(sessionText),
      p = _payload_(a.payload, session.existing, true),
      f = _identityFields_(p);
    if (JSON.stringify(f) !== JSON.stringify(session.f))
      throw _input_("تغيّرت بيانات الهوية. عُد إلى خطوة الهوية.");
    if (session.identityDetails && (p.identityDetailsVersion !== 1 || JSON.stringify(_identityDetails_(p, f)) !== JSON.stringify(session.identityDetails)))
      throw _input_("تغيّر ملخص الهوية بعد تأكيده. عُد إلى خطوة الهوية وأعد التأكيد.");
    var matches = _find_(p.identityNumber);
    if (session.existing) {
      if (session.profileHashVersion === 2 && p.profileVersion !== 1)
        throw _input_("نسخة بيانات السجل غير صالحة. أعد خطوة الهوية.");
      if (matches.length !== 1 || matches[0].sheet !== p.specialty)
        throw _input_("تغيّر السجل أو التخصص المطابق. أعد خطوة الهوية أو تواصل مع المشرف.");
      var sourceStable = session.profileHashVersion === 2
        ? _profileHash_(matches[0]) === session.profileHash
        : _legacyProfileHashMatches_(matches[0], session.profileHash);
      if (!sourceStable)
        throw _input_(session.profileHashVersion === 2
          ? "تغيّرت بيانات السجل بعد عرضها. أعد خطوة الهوية لمراجعة أحدث بيانات."
          : "تغيّر السجل بعد إنشاء المسودة القديمة؛ لم نطبّق المسودة تلقائيًا. أعد خطوة الهوية لمراجعة أحدث بيانات.");
    }
    if (p.profileVersion === 1) {
      if (!p.requestCorrection && !_sameProfileRequest_(p, _publicProfile_(matches[0])))
        throw _input_("لتغيير البيانات المحفوظة اختر تعديل البيانات، ثم أرسل التصحيح للمراجعة.");
    }
    // An unchanged matched profile is attendance-only: record the selected day now.
    // New volunteers and explicit corrections remain approval-gated below.
    if (session.existing && !p.requestCorrection) {
      var direct = _ERCV_AT_directAttendance_(p, matches);
      return {
        ok: true,
        status: "recorded",
        existing: true,
        sheet: direct.sheet,
        row: direct.row,
        attendance: p.date,
        message: "تم تسجيل حضورك في التاريخ المحدد.",
      };
    }
    var snapshot = JSON.stringify(matches), readable = _readableMatches_(matches);
    if (p.profileVersion === 1 && p.requestCorrection)
      readable = _correctionSummary_(p) + "\n\n" + readable;
    if (p.identityDetailsVersion === 1)
      readable = _identityDetailsSummary_(p) + "\n\n" + readable;
    if (snapshot.length > 45000 || readable.length > 45000)
      throw _input_(
        "السجلات المطابقة كثيرة؛ تواصل مع المشرف للمراجعة المباشرة.",
      );
    if (sh.getLastRow() > ERCV.MAX_REQUESTS)
      throw _input_("بلغ النموذج حد السجلات. تواصل مع المشرف.");
    var receipt =
      "ERCV-" +
      Utilities.getUuid().replace(/-/g, "").slice(0, 16).toUpperCase();
    var row = [
      receipt,
      new Date(),
      "PENDING",
      "معلق",
      "",
      p.date,
      p.specialty,
      p.fullName,
      p.identityType,
      p.identityNumber,
      p.nationality,
      p.visaValid,
      p.hasMembership === null ? "غير مُدخل" : p.hasMembership ? "نعم" : "لا",
      p.membershipNumber,
      p.issuingCenter,
      p.residenceGovernorate,
      p.currentGovernorate,
      p.missionName,
      p.whatsapp,
      p.requestCorrection ? "نعم" : "لا",
      p.notes,
      readable,
      snapshot,
      id,
      _hash_(p),
      JSON.stringify(p),
      session.existing,
      p.whatsappConfirm,
      "",
      matches.length,
    ];
    var next = sh.getLastRow() + 1;
    _grid_(sh, next, ERCV.QHEAD.length);
    writing = true;
    sh.getRange(next, 1, 1, ERCV.QHEAD.length).setValues([_literalRow_(row)]);
    SpreadsheetApp.flush();
    return {
      ok: true,
      receipt: receipt,
      status: "pending",
      message:
        "تم حفظ الطلب معلقًا للمراجعة. لا يُسجّل الحضور ولا يُطبّق التصحيح على السجل إلا بعد موافقة المشرف.",
    };
  } catch (e) {
    return !writing && e.input
      ? { ok: false, notAccepted: true, message: e.message }
      : {
          ok: false,
          message:
            "تعذر تأكيد الإرسال. أعد المحاولة بنفس الطلب دون تغيير البيانات.",
        };
  } finally {
    try {
      lock.releaseLock();
    } catch (ignore) {}
  }
}
function _protectReview_(sh) {
  if (!sh.protect) return;
  var p = sh.getProtections(SpreadsheetApp.ProtectionType.SHEET),
    x = p.length ? p[0] : sh.protect();
  x.setDescription("ERCV review owner only").setWarningOnly(false);
  x.addEditor(ERCV.OWNER);
  var others = x.getEditors().filter(function (u) {
    return u.getEmail().toLowerCase() !== ERCV.OWNER;
  });
  if (others.length) x.removeEditors(others);
  if (x.canDomainEdit()) x.setDomainEdit(false);
}
function ERCV_initialize() {
  _auth_();
  var sh = _reviewSheet_(true),
    ss = _source_();
  sh.setRightToLeft(true);
  sh.setFrozenRows(1);
  sh.setFrozenColumns(1);
  sh.setTabColor("#b5122b");
  sh.getDataRange().setFontFamily("Amiri").setFontSize(12).setWrap(true);
  sh.getRange(1, 1, 1, ERCV.QHEAD.length)
    .setBackground("#b5122b")
    .setFontColor("#ffffff")
    .setFontWeight("bold");
  sh.setColumnWidths(1, ERCV.QHEAD.length, 160);
  sh.setColumnWidth(22, 450);
  sh.setColumnWidth(23, 400);
  sh.setColumnWidth(26, 400);
  var rows = Math.max(1, sh.getMaxRows() - 1);
  [10, 14, 19, 24, 25, 28].forEach(function (c) {
    sh.getRange(2, c, rows, 1).setNumberFormat("@");
  });
  var decision = SpreadsheetApp.newDataValidation()
    .requireValueInList(["معلق", "موافقة", "رفض"], true)
    .setAllowInvalid(false)
    .build();
  sh.getRange(2, 4, rows, 1).setDataValidation(decision);
  sh.getRange(1, 4).setNote(
    "قرار المراجعة فقط. لا يسبب أي نقل أو تعديل تلقائي. بعد الموافقة انقل البيانات وسجل اليوم يدويًا في التبويب العادي.",
  );
  sh.getRange(1, 3).setNote(
    "PENDING عند الاستلام. يمكنك كتابة APPROVED_MANUAL أو REJECTED أو TRANSFERRED_MANUAL يدويًا بحسب الإجراء الذي نفذته.",
  );
  _protectReview_(sh);
  var result = {
    ok: true,
    reviewSheet: ERCV.REVIEW_SHEET,
    sourceId: ERCV.SOURCE_ID,
    sheetId: sh.getSheetId(),
    reviewUrl: ss.getUrl() + "#gid=" + sh.getSheetId(),
    ordinaryTabsUntouched: true,
    sharingUnchanged: true,
    manualReviewOnly: true,
  };
  console.log(JSON.stringify(result));
  return result;
}
function ERCV_processReviews() {
  _auth_();
  return {
    ok: true,
    manualReviewOnly: true,
    processed: 0,
    errors: 0,
    message: "لا توجد معالجة تلقائية؛ القرار والنقل اليدويان فقط.",
  };
}
function _reviewEdit_(e) {
  return;
}
function ERCV_status() {
  _auth_();
  var sh = _reviewSheet_(false),
    counts = {},
    n = sh ? sh.getLastRow() - 1 : 0;
  if (n > 0)
    sh.getRange(2, 3, n, 1)
      .getValues()
      .forEach(function (r) {
        var s = String(r[0]);
        counts[s] = (counts[s] || 0) + 1;
      });
  var result = {
    reviewSheet: ERCV.REVIEW_SHEET,
    reviewUrl: sh ? _source_().getUrl() + "#gid=" + sh.getSheetId() : "",
    requestStatuses: counts,
    manualReviewOnly: true,
  };
  console.log(JSON.stringify(result));
  return result;
}
function ERCV_inspectWorkbookHeaders() {
  _auth_();
  var ss = _source_(),
    out = [];
  ss.getSheets().forEach(function (sh) {
    out.push({
      sheet: sh.getName(),
      headers: sh
        .getRange(1, 1, 1, Math.max(1, sh.getLastColumn()))
        .getDisplayValues()[0],
    });
  });
  console.log(JSON.stringify(out));
  return out;
}
function ERCV_diagnoseSource() {
  _auth_();
  return ERCV_inspectWorkbookHeaders();
}
function ERCV_testInternalDestination() {
  _auth_();
  var old = ERCV.ACCEPTING,
    requestId = Utilities.getUuid(),
    receipt = "",
    result = { ok: false },
    p = null;
  try {
    ERCV.ACCEPTING = true;
    var c = ercvBootstrap();
    if (!c.ok || c.paused) throw new Error("bootstrap failed");
    p = {
      date: c.maxDate,
      specialty: ERCV.SHEETS[0],
      fullName: "تجربة تقنية — لا تعتمد",
      identityType: "PASSPORT",
      identityNumber:
        "TEST" +
        Utilities.getUuid().replace(/-/g, "").slice(0, 12).toUpperCase(),
      nationality: "فلسطيني",
      visaValid: "NO",
      hasMembership: false,
      membershipNumber: "",
      issuingCenter: "",
      residenceGovernorate: "القاهرة",
      currentGovernorate: "القاهرة",
      missionName: ERCV.MISSIONS[0],
      whatsapp: "+99912345678",
      whatsappConfirm: "+99912345678",
      requestCorrection: false,
      notes: "تجربة تقنية — لا تعتمد",
    };
    var b = ercvBegin({
      nonce: c.nonce,
      identityType: p.identityType,
      identityNumber: p.identityNumber,
      nationality: p.nationality,
      visaValid: p.visaValid,
    });
    if (!b.ok) throw new Error("begin failed");
    var r = ercvSubmit({
      sessionToken: b.sessionToken,
      requestId: requestId,
      payload: p,
    });
    if (!r.ok) throw new Error("submit failed");
    receipt = r.receipt;
    var sh = _reviewSheet_(false),
      stored = _oldRequest_(sh, requestId);
    if (!stored || stored.receipt !== receipt)
      throw new Error("stored request missing");
    var values = sh
      .getRange(stored.row, 1, 1, ERCV.QHEAD.length)
      .getValues()[0];
    if (
      stored.hash !== _hash_(_payload_(p, false, false)) ||
      values[2] !== "PENDING" ||
      String(values[10]) !== p.nationality ||
      String(values[27]) !== p.whatsappConfirm ||
      String(values[28]) !== ""
    )
      throw new Error("stored data mismatch");
    var n = sh.getLastRow(),
      replay = ercvSubmit({ requestId: requestId, payload: p });
    if (!replay.ok || replay.receipt !== receipt || sh.getLastRow() !== n)
      throw new Error("idempotency failed");
    sh.getRange(stored.row, 4).setValue("موافقة");
    var before = ERCV.SHEETS.map(function (name) {
        return _source_().getSheetByName(name).getLastRow();
      }),
      manual = ERCV_processReviews(),
      after = ERCV.SHEETS.map(function (name) {
        return _source_().getSheetByName(name).getLastRow();
      });
    if (
      !manual.manualReviewOnly ||
      manual.processed !== 0 ||
      JSON.stringify(before) !== JSON.stringify(after)
    )
      throw new Error("manual-only processing failed");
    result = {
      ok: true,
      manualReviewOnly: true,
      receipt: receipt,
      requestId: requestId,
      sourceId: ERCV.SOURCE_ID,
      reviewSheet: ERCV.REVIEW_SHEET,
      verified: [
        "stored payload/hash/nationality/WhatsApp/confirmation",
        "idempotent replay",
        "manual-only processing",
        "ordinary row counts unchanged",
      ],
    };
  } catch (e) {
    result = {
      ok: false,
      error: e.message,
      requestId: requestId,
      receipt: receipt,
    };
  } finally {
    try {
      var cleanupSheet = _reviewSheet_(false),
        own = cleanupSheet && _oldRequest_(cleanupSheet, requestId);
      if (
        own &&
        String(cleanupSheet.getRange(own.row, 8).getValue()) ===
          "تجربة تقنية — لا تعتمد"
      ) {
        cleanupSheet.deleteRow(own.row);
        result.testRowCleaned = true;
      } else result.testRowCleaned = !own;
    } catch (clean) {
      result.testRowCleaned = false;
      result.cleanupRequired = "تجربة تقنية — لا تعتمد / " + requestId;
    }
    ERCV.ACCEPTING = old;
  }
  console.log(JSON.stringify(result));
  return result;
}

function _findLegacyBenchmark_(id) {
  var ss = _source_(),
    out = [],
    needle = _match_(id);
  ERCV.SHEETS.forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh) throw new Error("ورقة مصدر مفقودة.");
    _headers_(sh);
    var last = Math.max(40, sh.getLastColumn()),
      n = sh.getLastRow() - 1;
    if (n < 1) return;
    var head = sh.getRange(1, 1, 1, last).getDisplayValues()[0],
      display = sh.getRange(2, 1, n, last).getDisplayValues();
    display.forEach(function (r, i) {
      if (_match_(r[2]) === needle) {
        var fields = head.map(function (h, j) {
          return { header: String(h), value: r[j] == null ? "" : String(r[j]) };
        });
        out.push({
          sheet: name,
          row: i + 2,
          fullName: r[1],
          identityNumber: r[2],
          profile: r.slice(0, 8),
          contactPhone: _cellPhone_(sh.getRange(i + 2, 4), r[3]),
          whatsappPhone: _cellPhone_(sh.getRange(i + 2, 8), r[7]),
          whatsappFormula: String(sh.getRange(i + 2, 8).getFormula() || ""),
          fields: fields,
        });
      }
    });
  });
  return out;
}

// Owner-only, read-only probe; no identities or profile values are logged.
function ERCV_compareLiveQueryPerformance() {
  _auth_();
  var ss=_source_(), id=ss.getSheetByName(ERCV.SHEETS[0]).getRange(2,3).getDisplayValue();
  if (!String(id || "").trim()) throw new Error("No sample identity in first data row.");
  var t=Date.now(), first=_find_(id), firstMs=Date.now()-t;
  t=Date.now(); var before=_findLegacyBenchmark_(id), legacyMs=Date.now()-t;
  t=Date.now(); var after=_find_(id), warmMs=Date.now()-t;
  var result={readOnly:true,liveQueryFirstMs:firstMs,legacyMs:legacyMs,liveQueryWarmMs:warmMs,
    legacyMatchCount:before.length,queryMatchCount:after.length,
    identicalSnapshots:JSON.stringify(first)===JSON.stringify(after) && JSON.stringify(before)===JSON.stringify(after)};
  console.log(JSON.stringify(result)); return result;
}


// Approved residence profile is stored separately so attendance columns stay unchanged.
// The sheet contains only a versioned HMAC of the identity number, not the ID itself.
var ERCV_RESIDENCE_SHEET = "_ERCV_RESIDENCE_PROFILE_V1";
var ERCV_RESIDENCE_SECRET_PROPERTY = "ERCV_RESIDENCE_HMAC_SECRET_V1";
var ERCV_RESIDENCE_HEADERS = ["identity_hmac_v1", "residence_governorate", "approved_receipt", "updated_at"];
function _residenceKey_(identity, createSecret) {
  var normalized = _match_(identity);
  if (!normalized) return "";
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty(ERCV_RESIDENCE_SECRET_PROPERTY);
  if (!secret && createSecret) {
    // All writes are made under the script lock by the approval handler/backfill.
    secret = Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
    props.setProperty(ERCV_RESIDENCE_SECRET_PROPERTY, secret);
    secret = props.getProperty(ERCV_RESIDENCE_SECRET_PROPERTY);
  }
  if (!secret) return "";
  var bytes = Utilities.computeHmacSha256Signature("ERCV_RESIDENCE_V1\n" + normalized, secret);
  var hex = bytes.map(function (b) {
    var n = b < 0 ? b + 256 : b;
    return (n < 16 ? "0" : "") + n.toString(16);
  }).join("");
  return "h1_" + hex;
}
function _residenceSheet_(create) {
  var ss = _source_(), sh = ss.getSheetByName(ERCV_RESIDENCE_SHEET);
  if (!sh && !create) return null;
  if (!sh) {
    sh = ss.insertSheet(ERCV_RESIDENCE_SHEET);
    sh.getRange(1, 1, 1, ERCV_RESIDENCE_HEADERS.length).setValues([ERCV_RESIDENCE_HEADERS]);
    sh.setFrozenRows(1);
    try { sh.hideSheet(); } catch (ignore) {}
  } else {
    var headers = sh.getRange(1, 1, 1, ERCV_RESIDENCE_HEADERS.length).getDisplayValues()[0];
    if (JSON.stringify(headers) !== JSON.stringify(ERCV_RESIDENCE_HEADERS))
      throw new Error("RESIDENCE_STORE_HEADERS");
  }
  return sh;
}
function _residenceFind_(sh, key) {
  var n = Math.max(0, sh.getLastRow() - 1);
  if (!n) return [];
  return sh.getRange(2, 1, n, 1).createTextFinder(key).useRegularExpression(false)
    .matchEntireCell(true).matchCase(true).matchFormulaText(false).findAll();
}
function _residenceGet_(identity) {
  var key = _residenceKey_(identity, false);
  if (!key) return "";
  var sh = _residenceSheet_(false);
  if (!sh) return "";
  var hits = _residenceFind_(sh, key);
  if (hits.length !== 1) return "";
  var value = _safe_(sh.getRange(hits[0].getRow(), 2).getDisplayValue(), 80);
  return ERCV.GOVERNORATES.indexOf(value) >= 0 ? value : "";
}
function _residenceSave_(identity, governorate, receipt, onlyIfAbsent) {
  var normalized = _match_(identity);
  if (!normalized) throw new Error("RESIDENCE_IDENTITY");
  var value = _choice_(governorate, ERCV.GOVERNORATES, "محافظة الإقامة");
  var key = _residenceKey_(normalized, true);
  if (!key) throw new Error("RESIDENCE_KEY");
  var sh = _residenceSheet_(true), hits = _residenceFind_(sh, key);
  if (hits.length > 1) throw new Error("RESIDENCE_DUPLICATE");
  if (hits.length === 1 && onlyIfAbsent === true) return "UNCHANGED";
  var row = hits.length === 1 ? hits[0].getRow() : sh.getLastRow() + 1;
  var safeReceipt = _safe_(receipt || "", 80);
  sh.getRange(row, 1, 1, ERCV_RESIDENCE_HEADERS.length).setValues([[key, value, safeReceipt, new Date()]]);
  SpreadsheetApp.flush();
  var got = sh.getRange(row, 1, 1, ERCV_RESIDENCE_HEADERS.length).getDisplayValues()[0];
  if (got[0] !== key || got[1] !== value || got[2] !== safeReceipt)
    throw new Error("RESIDENCE_STORE_VERIFY");
  return hits.length === 1 ? "UPDATED" : "CREATED";
}

/* === NEW: monthly rollover — backup the whole file, then clear last month's attendance marks === */
function _previousPeriod_() {
  var y = _currentYear_(), m = _currentMonth_() - 1;
  if (m < 1) { m = 12; y -= 1; }
  return { year: y, month: m };
}

function ERCV_monthlyRollover_() {
  _auth_();
  var prev = _previousPeriod_();
  var periodLabel = prev.year + "-" + ("0" + prev.month).slice(-2);
  var doneKey = "ERCV_ROLLOVER_DONE_" + periodLabel;
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty(doneKey)) return { ok: true, skipped: true, period: periodLabel };

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: "BUSY" };
  try {
    var ss = _source_();
    var archive = ss.copy("أرشيف " + ss.getName() + " " + periodLabel);

    ERCV.SHEETS.forEach(function (name) {
      var sh = ss.getSheetByName(name);
      if (!sh) return;
      var n = sh.getLastRow() - 1;
      if (n > 0) sh.getRange(2, 9, n, 31).clearContent(); // columns I:AM = the 31 day-attendance columns
    });
    SpreadsheetApp.flush();

    props.setProperty(doneKey, archive.getId());
    return { ok: true, archivedAs: archive.getName(), archiveId: archive.getId(), period: periodLabel };
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

function ERCV_setupMonthlyRollover() {
  _auth_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "ERCV_monthlyRollover_") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("ERCV_monthlyRollover_")
    .timeBased()
    .onMonthDay(1)
    .atHour(0)
    .nearMinute(10)
    .create();
  return { ok: true, message: "تم ضبط المهمة الشهرية التلقائية." };
}
/* === end monthly rollover block === */