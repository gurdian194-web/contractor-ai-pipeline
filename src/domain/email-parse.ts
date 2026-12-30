export interface ParsedInboundEmail {
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  body: string;
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+?1[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/;

export function parseInboundEmail(input: {
  from: string;
  subject?: string;
  text?: string;
}): ParsedInboundEmail {
  const from = input.from.trim();
  const emailMatch = from.match(EMAIL_RE) ?? input.text?.match(EMAIL_RE);
  const email = emailMatch?.[0]?.toLowerCase() ?? "";
  if (!email) throw new Error("Inbound email is missing a sender address.");

  const nameFromHeader = from.replace(EMAIL_RE, "").replace(/[<>"]/g, "").trim();
  const body = (input.text ?? "").trim();
  const phone = body.match(PHONE_RE)?.[0] ?? null;
  const name = nameFromHeader || email.split("@")[0] || "Inbound lead";

  return {
    name,
    email,
    phone,
    subject: (input.subject ?? "Project inquiry").trim() || "Project inquiry",
    body: body || "(empty message)",
  };
}
