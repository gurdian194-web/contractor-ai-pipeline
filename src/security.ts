const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function clip(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

export function optionalEmail(value: unknown): string | null {
  const email = clip(value, 120).toLowerCase();
  if (!email) return null;
  if (!EMAIL_RE.test(email)) throw new Error("Enter a valid email.");
  return email;
}

export function requiredEmail(value: unknown): string {
  const email = optionalEmail(value);
  if (!email) throw new Error("Enter a valid email.");
  return email;
}

export function safeBookingUrl(value: unknown): string {
  const raw = clip(value, 300);
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Booking URL must be an https link.");
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Booking URL must be an https link.");
  }
  return url.toString();
}

export function safePdfName(value: string): string {
  const cleaned = value.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 40);
  return cleaned || "estimate";
}

export function parseFollowupDays(value: unknown): number[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(value ?? ""));
  } catch {
    throw new Error("Follow-up days must be a JSON list of day numbers.");
  }
  if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 6) {
    throw new Error("Follow-up days must be a JSON list of day numbers.");
  }
  const days = parsed.map((item) => Number(item));
  if (days.some((day) => !Number.isInteger(day) || day < 1 || day > 60)) {
    throw new Error("Follow-up days must be a JSON list of day numbers.");
  }
  return days;
}

export function parseTaxRate(value: unknown): string {
  const rate = Number(value);
  if (!Number.isFinite(rate) || rate < 0 || rate > 0.2) {
    throw new Error("Tax rate must be between 0 and 0.2.");
  }
  return String(rate);
}

const hits = new Map<string, number[]>();

export function allowRequest(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((stamp) => now - stamp < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [bucket, stamps] of hits) {
      if (stamps.every((stamp) => now - stamp >= windowMs)) hits.delete(bucket);
    }
  }
  return true;
}

export function clientKey(request: Request, fallback = "local"): string {
  return request.headers.get("cf-connecting-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || fallback;
}
