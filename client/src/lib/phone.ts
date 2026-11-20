/** Normalize a phone number to digits with an optional leading +. */
export function normalizePhone(phone: string | null): string {
  if (!phone) return "";
  const trimmed = phone.trim();
  const plus = trimmed.startsWith("+");
  const digits = trimmed.replace(/[^\d]/g, "");
  return plus ? `+${digits}` : digits;
}

/** wa.me deep link with optional prefilled message. */
export function whatsappUrl(phone: string | null, message?: string): string | null {
  const digits = normalizePhone(phone);
  if (!digits) return null;
  const url = `https://wa.me/${digits}`;
  return message ? `${url}?text=${encodeURIComponent(message)}` : url;
}

export function telUrl(phone: string | null): string | null {
  const digits = normalizePhone(phone);
  return digits ? `tel:+${digits}` : null;
}

export function mailtoUrl(
  email: string | null,
  subject?: string,
  body?: string,
): string | null {
  if (!email) return null;
  const params = new URLSearchParams();
  if (subject) params.set("subject", subject);
  if (body) params.set("body", body);
  const qs = params.toString();
  return `mailto:${email}${qs ? `?${qs}` : ""}`;
}
