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
    throw new Error("Include country code in E.164 format (e.g. +919876543210).");
  }

  const digits = cleaned.slice(1);
  if (!/^\d{7,15}$/.test(digits)) {
    throw new Error("Phone number must contain 7 to 15 digits after '+' country code.");
  }

  return `+${digits}`;
}

export function tryNormalizePhoneE164(raw: string): string {
  try {
    return normalizePhoneE164(raw);
  } catch {
    return raw.trim();
  }
}

export function phoneToAuthEmail(e164Phone: string): string {
  const normalized = normalizePhoneE164(e164Phone);
  return `fc_${normalized.slice(1)}@auth.familycircle.app`;
}
