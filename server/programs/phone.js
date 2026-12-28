// Normalize and validate international phone numbers (E.164 format).
// Converts Arabic-Indic digits (٠-٩) and Persian digits (۰-۹) to ASCII,
// strips separators, converts leading 00 to +, and enforces +[1-9][0-9]{7,14}.

const ARABIC_DIGITS = /[٠-٩]/g;
const PERSIAN_DIGITS = /[۰-۹]/g;

export function toAsciiDigits(value) {
  return String(value || "")
    .replace(ARABIC_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(PERSIAN_DIGITS, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function normalizePhoneE164(raw) {
  if (typeof raw !== "string") return null;
  let cleaned = toAsciiDigits(raw).trim().replace(/[\s\-().]/g, "");
  if (!cleaned) return null;
  if (cleaned.startsWith("00")) cleaned = "+" + cleaned.slice(2);
  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) return null;
  return cleaned;
}

export function looksLikePhoneIdentifier(raw) {
  if (typeof raw !== "string") return false;
  const cleaned = toAsciiDigits(raw).trim();
  return /^(\+|00)?[\d\s\-().]{8,22}$/.test(cleaned);
}
