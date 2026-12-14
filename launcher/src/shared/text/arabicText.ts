// Copied from the shared library L3 (WL src/shared/arabicText.ts @ 6c949e4, 2026-12-13): search normalization only.
// Folds hamza alef forms, teh marbuta, alef maksura, Persian yeh/keheh, diacritics, tatweel and digits so «الاهلي» finds «الأهلي».

const ARABIC_INDIC_AND_PERSIAN_DIGITS = /[٠-٩۰-۹]/g;
const DIACRITICS_AND_TATWEEL = /[ً-ٰٟـ]/g;
const ALEF_VARIANTS = /[أإآٱ]/g; // أ إ آ ٱ
const TEH_MARBUTA = /ة/g; // ة
const ALEF_MAKSURA = /ى/g; // ى
const PERSIAN_YEH = /ی/g; // ی ← ي
const PERSIAN_KEHEH = /ک/g; // ک ← ك
const INVISIBLE_MARKS = /[‌‎‏؜]/g; // ZWNJ LRM RLM ALM
const ISOLATE_CONTROLS = /[⁦-⁩]/g; // LRI RLI FSI PDI

/**
 * يوحّد الأرقام الهندية (U+0660–0669) والفارسية (U+06F0–06F9) إلى 0-9 فقط.
 * للتخزين والمطابقة بالهوية: لا يمس الحالة ولا التشكيل ولا المسافات.
 */
export const normalizeDigits = (s: string): string => {
  return s.replace(ARABIC_INDIC_AND_PERSIAN_DIGITS, (ch) => {
    const c = ch.charCodeAt(0);
    return String.fromCharCode(48 + (c >= 0x06f0 ? c - 0x06f0 : c - 0x0660));
  });
};

/**
 * مفتاح البحث: NFC، أرقام لاتينية، بلا تشكيل ولا تطويل، أ/إ/آ/ٱ←ا، ة←ه، ى/ی←ي، ک←ك،
 * أحرف لاتينية صغيرة، مسافات مطوية ومقصوصة. يحذف محارف العزل U+2066–2069 وZWNJ وLRM/RLM/ALM
 * حتى لا يخفق البحث بنص منسوخ من سمة title أو بحرف غير مرئي داخل الكلمة. ؤ/ئ/ء لا تُطوى (تغيّر المعنى). `%` و`_` تبقيان حرفيتين (التهريب لـescapeLike).
 */
export const normalizeSearch = (s: string): string => {
  return normalizeDigits(s.replace(ISOLATE_CONTROLS, "").replace(INVISIBLE_MARKS, "").normalize("NFC"))
    .replace(DIACRITICS_AND_TATWEEL, "")
    .replace(ALEF_VARIANTS, "ا")
    .replace(TEH_MARBUTA, "ه")
    .replace(ALEF_MAKSURA, "ي")
    .replace(PERSIAN_YEH, "ي")
    .replace(PERSIAN_KEHEH, "ك")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
};

/** هل يحوي النص الاستعلام بعد تطبيعهما؟ الاستعلام الفارغ (أو مسافات) = true؛ النص الغائب = false. */
export const matchesSearch = (text: string | null | undefined, query: string): boolean => {
  const q = normalizeSearch(query);
  if (q === "") {
    return true;
  }
  if (text === null || text === undefined) {
    return false;
  }
  return normalizeSearch(text).includes(q);
};
