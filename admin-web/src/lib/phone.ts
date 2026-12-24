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
    const digits = cleaned.slice(1);
    if (!/^\d{7,15}$/.test(digits)) {
      throw new Error("Enter a valid phone number.");
    }
    return `+${digits}`;
  }

  if (!/^\d{7,15}$/.test(cleaned)) {
    throw new Error("Enter a valid phone number.");
  }

  const noTrunkZero = cleaned.length === 11 && cleaned.startsWith("0") ? cleaned.slice(1) : cleaned;

  if (noTrunkZero.length === 10) {
    return `+${defaultCountryCode}${noTrunkZero}`;
  }
  return `+${noTrunkZero}`;
}

export function tryNormalizePhoneE164(raw: string): string {
  try {
    return normalizePhoneE164(raw);
  } catch {
    return raw.trim();
  }
}

export function phoneToAuthEmail(rawPhone: string): string {
  const normalized = normalizePhoneE164(rawPhone);
  return `fc_${normalized.slice(1)}@auth.familycircle.app`;
}
