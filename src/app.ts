import type { SqlDb } from "./db";
import { id, nowIso } from "./db";
import { buildDailyDigest } from "./domain/digest";
import { parseInboundEmail } from "./domain/email-parse";
import { calculateEstimate } from "./domain/estimate";
import { decideFollowUp, followUpCopy, planFollowUps, stageAfterFollowUp } from "./domain/followup";
import { extractAnswers, greeting, nextQualifierPrompt } from "./domain/qualify";
import { missingQualificationFields, normalizeTimeline, scoreLead } from "./domain/scoring";
import type { EstimateLineInput, PriceItem, QualificationAnswers, Stage } from "./domain/types";
import { STAGES } from "./domain/types";
import { bytesToBase64, renderEstimatePdf } from "./pdf/estimate-pdf";
import { WhatsAppChannelStub } from "./providers/channels";
import type { EmailProvider } from "./providers/email";
import type { LlmProvider } from "./providers/llm";
import { clip, optionalEmail, parseFollowupDays, parseTaxRate, safeBookingUrl } from "./security";
import { ensureSeeded, seedDemo } from "./seed";

export interface AppEnv {
  db: SqlDb;
  email: EmailProvider;
  llm: LlmProvider;
  bookingUrlFallback: string;
}

interface LeadRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  source: string;
  stage: Stage;
  score: string | null;
  score_points: number | null;
  score_rationale: string | null;
  project_type: string | null;
  scope: string | null;
  budget_range: string | null;
  timeline: string | null;
  city: string | null;
  zip: string | null;
  homeowner: number | null;
  estimated_value_cents: number;
  booking_url: string | null;
  last_inbound_at: string | null;
  last_outbound_at: string | null;
  followup_stopped: number;
  notes: string | null;
  chat_token: string | null;
  created_at: string;
  updated_at: string;
}

export async function getSettings(db: SqlDb): Promise<Record<string, string>> {
  const rows = await db.prepare("SELECT key, value FROM settings").all<{ key: string; value: string }>();
  return Object.fromEntries(rows.results.map((row) => [row.key, row.value]));
}

async function setSetting(db: SqlDb, key: string, value: string): Promise<void> {
  await db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).bind(key, value).run();
}

async function logActivity(db: SqlDb, leadId: string | null, kind: string, detail: string): Promise<void> {
  await db.prepare(
    "INSERT INTO activity (id, lead_id, kind, detail, created_at) VALUES (?, ?, ?, ?, ?)",
  ).bind(id(), leadId, kind, detail, nowIso()).run();
}

async function addMessage(
  db: SqlDb,
  leadId: string,
  direction: "inbound" | "outbound",
  channel: string,
  body: string,
): Promise<void> {
  const at = nowIso();
  await db.prepare(
    "INSERT INTO messages (id, lead_id, direction, channel, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).bind(id(), leadId, direction, channel, body, at).run();
  const column = direction === "inbound" ? "last_inbound_at" : "last_outbound_at";
  await db.prepare(`UPDATE leads SET ${column} = ?, updated_at = ? WHERE id = ?`).bind(at, at, leadId).run();
}

async function getLead(db: SqlDb, leadId: string): Promise<LeadRow | null> {
  return db.prepare("SELECT * FROM leads WHERE id = ?").bind(leadId).first<LeadRow>();
}

function withoutChatToken(lead: LeadRow | null): Omit<LeadRow, "chat_token"> | null {
  if (!lead) return null;
  const { chat_token: _chatToken, ...visible } = lead;
  return visible;
}

function answersFromLead(lead: LeadRow): QualificationAnswers {
  return {
    projectType: lead.project_type,
    scope: lead.scope,
    budgetRange: lead.budget_range,
    timeline: lead.timeline,
    city: lead.city,
    zip: lead.zip,
    homeowner: lead.homeowner === null ? null : lead.homeowner === 1,
  };
}

async function scheduleFollowUps(db: SqlDb, leadId: string, startedAt: string): Promise<void> {
  const settings = await getSettings(db);
  const days = JSON.parse(settings.followup_days || "[2,5,10]") as number[];
  await db.prepare("UPDATE followups SET status = 'cancelled' WHERE lead_id = ? AND status = 'scheduled'").bind(leadId).run();
  for (const item of planFollowUps(startedAt, days)) {
    await db.prepare(
      "INSERT INTO followups (id, lead_id, step, due_at, sent_at, status, body) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).bind(id(), leadId, item.step, item.dueAt, null, "scheduled", null).run();
  }
}

async function applyQualification(
  env: AppEnv,
  lead: LeadRow,
  answers: QualificationAnswers,
  options?: { skipChatNotice?: boolean },
): Promise<LeadRow> {
  const scored = scoreLead(answers);
  const settings = await getSettings(env.db);
  const complete = missingQualificationFields(answers).length === 0;
  const stage: Stage = complete && lead.stage === "new" ? "qualified" : lead.stage;
  const booking = scored.band === "hot" ? safeBookingUrl(settings.booking_url || env.bookingUrlFallback) : lead.booking_url;
  const at = nowIso();
  await env.db.prepare(`
    UPDATE leads SET
      project_type = ?, scope = ?, budget_range = ?, timeline = ?, city = ?, zip = ?, homeowner = ?,
      score = ?, score_points = ?, score_rationale = ?, estimated_value_cents = ?,
      stage = ?, booking_url = ?, updated_at = ?
    WHERE id = ?
  `).bind(
    answers.projectType ?? null,
    answers.scope ?? null,
    answers.budgetRange ?? null,
    answers.timeline ? normalizeTimeline(answers.timeline) : null,
    answers.city ?? null,
    answers.zip ?? null,
    answers.homeowner === null || answers.homeowner === undefined ? null : answers.homeowner ? 1 : 0,
    complete ? scored.band : lead.score,
    complete ? scored.points : lead.score_points,
    complete ? scored.rationale : lead.score_rationale,
    complete ? scored.estimatedValueCents : lead.estimated_value_cents,
    stage,
    booking,
    at,
    lead.id,
  ).run();

  if (complete) {
    await logActivity(env.db, lead.id, "qualified", `${scored.band} · ${scored.points} pts. ${scored.rationale}`);
    if (scored.band === "hot" && booking) {
      const body = `Thanks ${lead.name.split(" ")[0]}. This looks like a strong fit. Book a free site visit here: ${booking}`;
      if (!options?.skipChatNotice) await addMessage(env.db, lead.id, "outbound", "chat", body);
      if (lead.email) {
        await sendAndLog(env, lead.email, `Book your site visit with ${settings.company_name}`, body);
      }
    }
    await scheduleFollowUps(env.db, lead.id, at);
  }

  const updated = await getLead(env.db, lead.id);
  if (!updated) throw new Error("Lead disappeared after qualification.");
  return updated;
}

async function sendAndLog(env: AppEnv, to: string, subject: string, text: string, attachments?: Array<{ filename: string; contentBase64: string; contentType: string }>): Promise<void> {
  await env.email.send({ to, subject, text, attachments });
  await env.db.prepare(
    "INSERT INTO email_log (id, to_addr, subject, body, provider, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).bind(id(), to, subject, text, env.email.name, nowIso()).run();
}

async function createLead(env: AppEnv, input: {
  name: string;
  email?: string | null;
  phone?: string | null;
  source: string;
  notes?: string | null;
}): Promise<LeadRow> {
  const leadId = id();
  const at = nowIso();
  await env.db.prepare(`
    INSERT INTO leads (
      id, name, email, phone, source, stage, estimated_value_cents, followup_stopped, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'new', 0, 0, ?, ?, ?)
  `).bind(leadId, input.name, input.email ?? null, input.phone ?? null, input.source, input.notes ?? null, at, at).run();
  await logActivity(env.db, leadId, "captured", `Lead captured from ${input.source}.`);
  const lead = await getLead(env.db, leadId);
  if (!lead) throw new Error("Failed to create lead.");
  return lead;
}

async function ensureChatTokenColumn(db: SqlDb): Promise<void> {
  try {
    await db.prepare("SELECT chat_token FROM leads LIMIT 1").first();
  } catch {
    await db.prepare("ALTER TABLE leads ADD COLUMN chat_token TEXT").run();
  }
}

export async function bootstrap(env: AppEnv): Promise<void> {
  await ensureChatTokenColumn(env.db);
  await ensureSeeded(env.db);
}

export async function resetDemo(env: AppEnv): Promise<void> {
  await bootstrap(env);
  await seedDemo(env.db);
}

export async function listDashboard(env: AppEnv) {
  await bootstrap(env);
  const leads = await env.db.prepare("SELECT * FROM leads ORDER BY updated_at DESC").all<LeadRow>();
  const settings = await getSettings(env.db);
  const followups = await env.db.prepare(
    "SELECT lead_id FROM followups WHERE status = 'scheduled' AND due_at <= ?",
  ).bind(nowIso()).all<{ lead_id: string }>();
  const due = new Set(followups.results.map((row) => row.lead_id));
  const digest = buildDailyDigest(leads.results.map((lead) => ({
    id: lead.id,
    name: lead.name,
    stage: lead.stage,
    score: lead.score as "hot" | "warm" | "cold" | null,
    phone: lead.phone,
    city: lead.city,
    projectType: lead.project_type,
    lastInboundAt: lead.last_inbound_at,
    lastOutboundAt: lead.last_outbound_at,
    followupDue: due.has(lead.id),
  })), nowIso());

  const total = leads.results.length;
  const qualified = leads.results.filter((lead) => lead.stage !== "new" && lead.score).length;
  const estimates = await env.db.prepare("SELECT COUNT(*) AS count FROM estimates").first<{ count: number }>();
  const openValue = leads.results
    .filter((lead) => lead.stage !== "won" && lead.stage !== "lost")
    .reduce((sum, lead) => sum + (lead.estimated_value_cents || 0), 0);
  const won = leads.results.filter((lead) => lead.stage === "won").length;
  const lost = leads.results.filter((lead) => lead.stage === "lost").length;
  const closed = won + lost;

  return {
    settings,
    leads: leads.results.map((lead) => withoutChatToken(lead)),
    digest,
    metrics: {
      leads: total,
      qualificationRate: total ? Math.round((qualified / total) * 100) : 0,
      estimatesSent: estimates?.count ?? 0,
      pipelineValueCents: openValue,
      winRate: closed ? Math.round((won / closed) * 100) : 0,
    },
    stages: STAGES,
  };
}

export async function getLeadDetail(env: AppEnv, leadId: string) {
  const lead = await getLead(env.db, leadId);
  if (!lead) return null;
  const messages = await env.db.prepare(
    "SELECT * FROM messages WHERE lead_id = ? ORDER BY created_at ASC",
  ).bind(leadId).all();
  const estimates = await env.db.prepare(
    "SELECT id, number, total_cents, emailed_at, created_at FROM estimates WHERE lead_id = ? ORDER BY created_at DESC",
  ).bind(leadId).all();
  const followups = await env.db.prepare(
    "SELECT * FROM followups WHERE lead_id = ? ORDER BY step ASC",
  ).bind(leadId).all();
  return { lead: withoutChatToken(lead), messages: messages.results, estimates: estimates.results, followups: followups.results };
}

export async function captureForm(env: AppEnv, input: {
  name?: string;
  email?: string;
  phone?: string;
  projectType?: string;
  message?: string;
  city?: string;
  zip?: string;
}) {
  await bootstrap(env);
  const name = clip(input.name, 80);
  if (!name) throw new Error("Name is required.");
  const email = optionalEmail(input.email);
  const phone = clip(input.phone, 40) || null;
  const message = clip(input.message, 2000);
  const projectType = clip(input.projectType, 80);
  const city = clip(input.city, 80);
  const zip = clip(input.zip, 10);
  const lead = await createLead(env, {
    name,
    email,
    phone,
    source: "form",
    notes: message || null,
  });
  const body = message || "Submitted the website form.";
  await addMessage(env.db, lead.id, "inbound", "form", body);
  const answers = extractAnswers(
    [projectType, message, city, zip].filter(Boolean).join(". "),
    {
      projectType: projectType || null,
      city: city || (zip.startsWith("787") ? "Austin" : null),
      zip: zip || null,
      scope: message || null,
    },
  );
  const updated = await applyQualification(env, lead, answers);
  const settings = await getSettings(env.db);
  await addMessage(env.db, lead.id, "outbound", "form", greeting(settings.company_name || "our team"));
  return { lead: withoutChatToken(updated), nextPrompt: nextQualifierPrompt(answersFromLead(updated)) };
}

export async function startChat(env: AppEnv, input: { name?: string; email?: string; phone?: string }) {
  await bootstrap(env);
  const settings = await getSettings(env.db);
  const lead = await createLead(env, {
    name: clip(input.name, 80) || "Website visitor",
    email: optionalEmail(input.email),
    phone: clip(input.phone, 40) || null,
    source: "chat",
  });
  const chatToken = id();
  await env.db.prepare("UPDATE leads SET chat_token = ? WHERE id = ?").bind(chatToken, lead.id).run();
  const fallback = greeting(settings.company_name || "our team");
  const hello = env.llm.name === "scripted"
    ? fallback
    : await env.llm.complete([
      { role: "system", content: "You are the website project assistant for a remodeling contractor. Greet the visitor by first name only. Do not assume a title or gender. Ask what remodeling project they are planning. Do not invent project details. Keep it under 40 words." },
      { role: "user", content: `Visitor name: ${lead.name}. Company: ${settings.company_name || "our team"}.` },
    ]);
  if (!hello) throw new Error("The qualifier model returned an empty reply.");
  await addMessage(env.db, lead.id, "outbound", "chat", hello);
  return { leadId: lead.id, chatToken, reply: hello, qualifier: env.llm.name, model: env.llm.model };
}

export async function chatTurn(env: AppEnv, leadId: string, message: string, chatToken: string) {
  const lead = await getLead(env.db, leadId);
  if (!lead || !lead.chat_token || lead.chat_token !== chatToken) throw new Error("Chat session not found.");
  const text = clip(message, 2000);
  if (!text) throw new Error("Message is required.");
  await addMessage(env.db, leadId, "inbound", "chat", text);

  if (lead.followup_stopped === 0) {
    await env.db.prepare(
      "UPDATE followups SET status = 'cancelled' WHERE lead_id = ? AND status = 'scheduled'",
    ).bind(leadId).run();
    await env.db.prepare("UPDATE leads SET followup_stopped = 1, updated_at = ? WHERE id = ?").bind(nowIso(), leadId).run();
  }

  let answers = extractAnswers(text, answersFromLead(lead));
  answers = fillExpectedField(answersFromLead(lead), answers, text);
  const llmHint = await maybeLlmExtract(env, lead, text, answers);
  if (llmHint) answers = { ...answers, ...definedFields(llmHint) };

  const updated = await applyQualification(env, { ...lead, followup_stopped: 1 }, answers, {
    skipChatNotice: env.llm.name !== "scripted",
  });
  const missing = missingQualificationFields(answersFromLead(updated));
  const fallback = missing.length === 0
    ? (updated.score === "hot" && updated.booking_url
      ? `Thank you. I scored this as a hot lead. Book a site visit here: ${updated.booking_url}`
      : `Thank you. I have what I need and scored this lead ${updated.score ?? "warm"}. The team will follow up shortly.`)
    : (nextQualifierPrompt(answersFromLead(updated)) || "Thanks — tell me a little more.");
  const reply = await qualifierReply(env, updated, text, fallback, missing.length === 0);
  await addMessage(env.db, leadId, "outbound", "chat", reply);
  if (missing.length > 0) {
    await env.db.prepare("UPDATE leads SET followup_stopped = 0 WHERE id = ?").bind(leadId).run();
    await scheduleFollowUps(env.db, leadId, nowIso());
  }
  return { reply, lead: withoutChatToken(await getLead(env.db, leadId)), done: missing.length === 0, qualifier: env.llm.name, model: env.llm.model };
}

function definedFields(input: Partial<QualificationAnswers>): Partial<QualificationAnswers> {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== null && value !== undefined && value !== "")) as Partial<QualificationAnswers>;
}

function fillExpectedField(before: QualificationAnswers, extracted: QualificationAnswers, text: string): QualificationAnswers {
  const next = { ...extracted };
  const expected = missingQualificationFields(before)[0];
  if (!expected) return next;
  if (expected === "projectType" && !next.projectType) next.projectType = text.slice(0, 80);
  if (expected === "scope" && !next.scope) next.scope = text.slice(0, 500);
  if (expected === "budgetRange" && !next.budgetRange) next.budgetRange = text;
  if (expected === "timeline" && !next.timeline) next.timeline = text;
  if (expected === "location" && !next.city && !next.zip) next.city = text.slice(0, 80);
  if (expected === "homeowner" && (next.homeowner === null || next.homeowner === undefined)) {
    if (/\b(yes|yep|own|homeowner)\b/i.test(text)) next.homeowner = true;
    if (/\b(no|nope|rent|tenant)\b/i.test(text)) next.homeowner = false;
  }
  return next;
}

async function maybeLlmExtract(
  env: AppEnv,
  lead: LeadRow,
  text: string,
  current: QualificationAnswers,
): Promise<Partial<QualificationAnswers> | null> {
  if (env.llm.name === "scripted") return null;
  try {
    const raw = await env.llm.complete([
      {
        role: "system",
        content: "Extract remodeling lead fields as JSON only with keys projectType, scope, budgetRange, timeline, city, zip, homeowner. Use null when unknown. homeowner must be true, false, or null. budgetRange one of under_5k, 5_15k, 15_40k, 40k_plus or null.",
      },
      { role: "user", content: JSON.stringify({ current, latest: text, leadName: lead.name }) },
    ]);
    const json = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
    if (!json) return null;
    return JSON.parse(json) as Partial<QualificationAnswers>;
  } catch {
    return null;
  }
}

async function qualifierReply(env: AppEnv, lead: LeadRow, text: string, fallback: string, done: boolean): Promise<string> {
  if (env.llm.name === "scripted") return fallback;
  const reply = await env.llm.complete([
    {
      role: "system",
      content: done
        ? "You are the website project assistant for a remodeling contractor. Write one short closing reply. Do not invent prices, appointments, or project details. If a booking link is provided, include it exactly and invite the visitor to book. Do not say a visit is already booked. Keep it under 45 words."
        : "You are the website project assistant for a remodeling contractor. Ask exactly one short question that collects the next missing detail named in the required reply intent. Do not invent prices, rooms, measurements, or other project details. Do not assume a title or gender. Keep it under 40 words.",
    },
    {
      role: "user",
      content: `Lead said: ${text}\nRequired reply intent: ${fallback}\nKnown details: ${JSON.stringify(answersFromLead(lead))}`,
    },
  ]);
  if (!reply) throw new Error("The qualifier model returned an empty reply.");
  return reply;
}

export async function captureEmail(env: AppEnv, payload: { from: string; subject?: string; text?: string }) {
  await bootstrap(env);
  const parsed = parseInboundEmail({
    from: clip(payload.from, 200),
    subject: clip(payload.subject, 200),
    text: clip(payload.text, 8000),
  });
  parsed.name = clip(parsed.name, 80) || "Inbound lead";
  parsed.subject = clip(parsed.subject, 200) || "Project inquiry";
  parsed.body = clip(parsed.body, 8000) || "(empty message)";
  const existing = await env.db.prepare("SELECT * FROM leads WHERE email = ? ORDER BY created_at DESC").bind(parsed.email).first<LeadRow>();
  const lead = existing ?? await createLead(env, {
    name: parsed.name,
    email: parsed.email,
    phone: parsed.phone,
    source: "email",
    notes: parsed.subject,
  });
  await addMessage(env.db, lead.id, "inbound", "email", `${parsed.subject}\n\n${parsed.body}`);
  await env.db.prepare(
    "UPDATE followups SET status = 'cancelled' WHERE lead_id = ? AND status = 'scheduled'",
  ).bind(lead.id).run();
  await env.db.prepare("UPDATE leads SET followup_stopped = 1, phone = COALESCE(phone, ?), updated_at = ? WHERE id = ?")
    .bind(parsed.phone, nowIso(), lead.id).run();
  const answers = extractAnswers(`${parsed.subject}. ${parsed.body}`, answersFromLead(lead));
  const updated = await applyQualification(env, lead, answers);
  return { lead: withoutChatToken(updated) };
}

export async function updateStage(env: AppEnv, leadId: string, stage: string) {
  if (!STAGES.includes(stage as Stage)) throw new Error("Unknown stage.");
  const at = nowIso();
  await env.db.prepare("UPDATE leads SET stage = ?, updated_at = ? WHERE id = ?").bind(stage, at, leadId).run();
  if (stage === "won" || stage === "lost") {
    await env.db.prepare("UPDATE leads SET followup_stopped = 1 WHERE id = ?").bind(leadId).run();
    await env.db.prepare("UPDATE followups SET status = 'cancelled' WHERE lead_id = ? AND status = 'scheduled'").bind(leadId).run();
  }
  await logActivity(env.db, leadId, "stage", `Moved to ${stage}.`);
  return withoutChatToken(await getLead(env.db, leadId));
}

export async function listPrices(env: AppEnv) {
  await bootstrap(env);
  const rows = await env.db.prepare("SELECT * FROM price_items ORDER BY sort_order ASC").all<PriceItem & {
    project_type: string;
    unit_price_cents: number;
    waste_pct: number;
  }>();
  return rows.results.map((row) => ({
    id: row.id,
    projectType: row.project_type,
    name: row.name,
    unit: row.unit,
    unitPriceCents: row.unit_price_cents,
    wastePct: row.waste_pct,
  }));
}

export async function createEstimate(env: AppEnv, input: {
  leadId: string;
  lines: EstimateLineInput[];
  scope?: string;
  photos?: string[];
}) {
  const lead = await getLead(env.db, clip(input.leadId, 80));
  if (!lead) throw new Error("Lead not found.");
  const lines = (input.lines ?? []).slice(0, 40).map((line) => {
    const quantity = Number(line.quantity);
    if (!Number.isFinite(quantity) || quantity < 0 || quantity > 100000) throw new Error("Enter a valid quantity.");
    return { priceItemId: clip(line.priceItemId, 80), quantity };
  });
  const scope = clip(input.scope, 2000);
  const photos = (input.photos ?? []).slice(0, 5).map((photo) => clip(photo, 120)).filter(Boolean);
  const catalog = await listPrices(env);
  const settings = await getSettings(env.db);
  const taxRate = Number(settings.tax_rate || "0");
  const totals = calculateEstimate(catalog, lines, taxRate);
  const count = await env.db.prepare("SELECT COUNT(*) AS count FROM estimates").first<{ count: number }>();
  const number = `HB-${1000 + (count?.count ?? 0) + 1}`;
  const pdf = await renderEstimatePdf({
    companyName: settings.company_name || "Contractor",
    companyPhone: settings.company_phone || "",
    companyEmail: settings.company_email || "",
    companyCity: settings.company_city || "",
    estimateNumber: number,
    clientName: lead.name,
    clientEmail: lead.email || "",
    projectType: lead.project_type || "Remodeling project",
    scope: scope || lead.scope || "",
    city: [lead.city, lead.zip].filter(Boolean).join(" "),
    totals,
    issuedOn: new Date().toISOString().slice(0, 10),
  });
  const estimateId = id();
  const at = nowIso();
  const pdfBase64 = bytesToBase64(pdf);
  await env.db.prepare(`
    INSERT INTO estimates (id, lead_id, number, payload, total_cents, pdf_base64, emailed_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    estimateId,
    lead.id,
    number,
    JSON.stringify({ lines: totals.lines, photos: photos.length, scope: scope || lead.scope }),
    totals.totalCents,
    pdfBase64,
    lead.email ? at : null,
    at,
  ).run();

  await env.db.prepare(
    "UPDATE leads SET stage = 'estimate_sent', estimated_value_cents = ?, updated_at = ? WHERE id = ?",
  ).bind(totals.totalCents, at, lead.id).run();

  const summary = `Your free estimate ${number} is ready. Planning total: $${(totals.totalCents / 100).toFixed(2)}. This is not a contract; we confirm pricing at the site visit.`;
  await addMessage(env.db, lead.id, "outbound", "email", summary);
  if (lead.email) {
    await sendAndLog(env, lead.email, `${settings.company_name} estimate ${number}`, summary, [
      { filename: `${number}.pdf`, contentBase64: pdfBase64, contentType: "application/pdf" },
    ]);
  }
  await scheduleFollowUps(env.db, lead.id, at);
  await env.db.prepare("UPDATE leads SET followup_stopped = 0 WHERE id = ?").bind(lead.id).run();
  await logActivity(env.db, lead.id, "estimate", `Estimate ${number} sent.`);
  return { id: estimateId, number, totals, pdfBase64 };
}

export async function getEstimatePdf(env: AppEnv, estimateId: string): Promise<{ number: string; bytes: Uint8Array } | null> {
  const row = await env.db.prepare("SELECT number, pdf_base64 FROM estimates WHERE id = ?").bind(estimateId).first<{ number: string; pdf_base64: string }>();
  if (!row?.pdf_base64) return null;
  const binary = atob(row.pdf_base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { number: row.number, bytes };
}

export async function saveSettings(env: AppEnv, patch: Record<string, string>) {
  const limits: Record<string, number> = {
    company_name: 80,
    company_phone: 40,
    company_city: 80,
    owner_name: 80,
    service_area: 160,
  };
  for (const [key, max] of Object.entries(limits)) {
    if (typeof patch[key] === "string") await setSetting(env.db, key, clip(patch[key], max));
  }
  if (typeof patch.company_email === "string") await setSetting(env.db, "company_email", optionalEmail(patch.company_email) ?? "");
  if (typeof patch.owner_email === "string") await setSetting(env.db, "owner_email", optionalEmail(patch.owner_email) ?? "");
  if (typeof patch.booking_url === "string") await setSetting(env.db, "booking_url", safeBookingUrl(patch.booking_url));
  if (typeof patch.followup_days === "string") await setSetting(env.db, "followup_days", JSON.stringify(parseFollowupDays(patch.followup_days)));
  if (typeof patch.tax_rate === "string") await setSetting(env.db, "tax_rate", parseTaxRate(patch.tax_rate));
  return getSettings(env.db);
}

export async function runFollowUps(env: AppEnv, now = nowIso()) {
  await bootstrap(env);
  const settings = await getSettings(env.db);
  const days = JSON.parse(settings.followup_days || "[2,5,10]") as number[];
  const leads = await env.db.prepare("SELECT * FROM leads").all<LeadRow>();
  const sent: string[] = [];

  for (const lead of leads.results) {
    const rows = await env.db.prepare(
      "SELECT step, status, due_at FROM followups WHERE lead_id = ?",
    ).bind(lead.id).all<{ step: number; status: string; due_at: string }>();
    const sentSteps = rows.results.filter((row) => row.status === "sent").map((row) => row.step);
    const started = rows.results[0]?.due_at
      ? lead.last_outbound_at || lead.created_at
      : lead.created_at;
    const decision = decideFollowUp({
      stage: lead.stage,
      followupStopped: lead.followup_stopped === 1,
      lastInboundAt: lead.last_inbound_at,
      lastOutboundAt: lead.last_outbound_at,
      sequenceStartedAt: lead.last_outbound_at || lead.created_at,
      sentSteps,
      now,
      dayOffsets: days,
    });

    if (decision.action === "stop" && decision.reason === "replied") {
      await env.db.prepare("UPDATE followups SET status = 'cancelled' WHERE lead_id = ? AND status = 'scheduled'").bind(lead.id).run();
      await env.db.prepare("UPDATE leads SET followup_stopped = 1 WHERE id = ?").bind(lead.id).run();
      continue;
    }
    if (decision.action !== "send") continue;

    const body = followUpCopy({
      step: decision.step,
      name: lead.name,
      projectType: lead.project_type,
      city: lead.city,
      companyName: settings.company_name || "our team",
    });
    await addMessage(env.db, lead.id, "outbound", "email", body);
    if (lead.email) await sendAndLog(env, lead.email, `Following up from ${settings.company_name}`, body);
    await env.db.prepare(
      "UPDATE followups SET status = 'sent', sent_at = ?, body = ? WHERE lead_id = ? AND step = ?",
    ).bind(now, body, lead.id, decision.step).run();
    const nextStage = stageAfterFollowUp(lead.stage, decision.step, days.length);
    if (nextStage !== lead.stage) {
      await env.db.prepare("UPDATE leads SET stage = ?, updated_at = ? WHERE id = ?").bind(nextStage, now, lead.id).run();
    }
    await logActivity(env.db, lead.id, "followup", `Sent day-${decision.dayOffset} follow-up.`);
    sent.push(lead.id);
    void started;
  }

  return { sent: sent.length, leadIds: sent };
}

export async function runDailyDigest(env: AppEnv) {
  const dashboard = await listDashboard(env);
  const settings = dashboard.settings;
  const lines = dashboard.digest.map((item) => `• ${item.name}${item.phone ? ` (${item.phone})` : ""}: ${item.reason}`);
  const text = lines.length
    ? `Calls for today:\n${lines.join("\n")}`
    : "No calls queued for today.";
  if (settings.owner_email) {
    await sendAndLog(env, settings.owner_email, `${settings.company_name} daily call list`, text);
  }
  await logActivity(env.db, null, "digest", text);
  return { text, items: dashboard.digest };
}

export async function whatsappInbound() {
  const stub = new WhatsAppChannelStub();
  return stub.parseInbound();
}

export async function listEmailLog(env: AppEnv) {
  const rows = await env.db.prepare("SELECT * FROM email_log ORDER BY created_at DESC LIMIT 50").all();
  return rows.results;
}
