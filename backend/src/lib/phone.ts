/**
 * Normalizes a phone number into strict E.164 format (e.g. +919876543210).
 * Strips spaces, dashes, parentheses, and converts leading 00 to +.
 */
export function normalizePhoneE164(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Phone number is required.");
  }

  let cleaned = trimmed.replace(/[\s\-().]/g, "");
  if (cleaned.startsWith("00")) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  if (!cleaned.startsWith("+")) {
    throw new Error("Phone number must include country code in E.164 format (e.g. +919876543210).");
  }

  const digitsOnly = cleaned.slice(1);
  if (!/^\d{7,15}$/.test(digitsOnly)) {
    throw new Error("Invalid phone number. Expected 7 to 15 digits after '+' country code.");
  }

  return `+${digitsOnly}`;
}

/**
 * Derives a deterministic internal Firebase Auth email from an E.164 phone number.
 * Allows password-based sign-in with phone number as User ID without SMS OTP.
 */
export function phoneToAuthEmail(e164Phone: string): string {
  const normalized = normalizePhoneE164(e164Phone);
  const digits = normalized.slice(1);
  return `fc_${digits}@auth.familycircle.app`;
}

export function isValidE164(phone: string): boolean {
  return /^\+[1-9]\d{6,14}$/.test(phone);
}
