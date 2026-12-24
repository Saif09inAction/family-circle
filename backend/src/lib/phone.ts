/**
 * Flexibly normalizes a phone number into E.164 format.
 * Country code is optional (defaults to +91 for 10-digit numbers).
 */
export function normalizePhoneE164(raw: string, defaultCountryCode = "91"): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Phone number is required.");
  }

  let cleaned = trimmed.replace(/[\s\-().]/g, "");
  if (cleaned.startsWith("00")) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  if (cleaned.startsWith("+")) {
    const digitsOnly = cleaned.slice(1);
    if (!/^\d{7,15}$/.test(digitsOnly)) {
      throw new Error("Invalid phone number.");
    }
    return `+${digitsOnly}`;
  }

  if (!/^\d{7,15}$/.test(cleaned)) {
    throw new Error("Invalid phone number.");
  }

  const noTrunkZero = cleaned.length === 11 && cleaned.startsWith("0") ? cleaned.slice(1) : cleaned;
  if (noTrunkZero.length === 10) {
    return `+${defaultCountryCode}${noTrunkZero}`;
  }
  return `+${noTrunkZero}`;
}

/**
 * Derives a deterministic internal Firebase Auth email from an E.164 phone number.
 */
export function phoneToAuthEmail(rawPhone: string): string {
  const normalized = normalizePhoneE164(rawPhone);
  const digits = normalized.slice(1);
  return `fc_${digits}@auth.familycircle.app`;
}

export function isValidE164(phone: string): boolean {
  return /^\+[1-9]\d{6,14}$/.test(phone);
}
