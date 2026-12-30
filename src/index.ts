import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  bootstrap,
  captureEmail,
  captureForm,
  chatTurn,
  createEstimate,
  getEstimatePdf,
  getLeadDetail,
  listDashboard,
  listEmailLog,
  listPrices,
  resetDemo,
  runDailyDigest,
  runFollowUps,
  saveSettings,
  startChat,
  updateStage,
  whatsappInbound,
  type AppEnv,
} from "./app";
import { createEmailProvider } from "./providers/email";
import { createLlmProvider } from "./providers/llm";
import { allowRequest, clientKey, safePdfName } from "./security";
import { d1Sql, durableObjectSql } from "./storage/adapters";
import { CrmStore } from "./storage/durable";

export { CrmStore };

type Bindings = {
  CRM: DurableObjectNamespace<CrmStore>;
  DB?: D1Database;
  AI?: Ai;
  ASSETS: Fetcher;
  STORAGE?: string;
  DEMO_MODE?: string;
  LLM_MODEL?: string;
  RESEND_API_KEY?: string;
  INBOUND_EMAIL_SECRET?: string;
  BOOKING_URL?: string;
};

function appEnv(env: Bindings): AppEnv {
  const useD1 = env.STORAGE === "d1" && env.DB;
  return {
    db: useD1 ? d1Sql(env.DB!) : durableObjectSql(env.CRM.getByName("hearth-and-beam")),
    email: createEmailProvider(env.RESEND_API_KEY, "Hearth & Beam <hello@hearthandbeam.example>"),
    llm: createLlmProvider(env.AI, env.LLM_MODEL || "@cf/meta/llama-3.1-8b-instruct-fast"),
    bookingUrlFallback: env.BOOKING_URL || "https://cal.com/hearth-and-beam/site-visit",
  };
}

function limited(request: Request, bucket: string, limit: number): boolean {
  return allowRequest(`${bucket}:${clientKey(request)}`, limit, 10 * 60 * 1000);
}

const app = new Hono<{ Bindings: Bindings }>();
app.use("/api/public/*", cors({
  origin: "*",
  allowMethods: ["POST", "OPTIONS"],
  allowHeaders: ["Content-Type"],
}));

app.onError((error, c) => {
  console.error(JSON.stringify({ event: "request.error", message: error.message }));
  return c.json({ error: error.message }, 400);
});

app.get("/api/health", async (c) => {
  const runtime = appEnv(c.env);
  await bootstrap(runtime);
  return c.json({
    ok: true,
    service: "contractor-ai-pipeline",
    storage: c.env.STORAGE === "d1" && c.env.DB ? "d1" : "durable-object-sqlite",
    llm: runtime.llm.name,
    model: runtime.llm.model,
  });
});

app.get("/api/dashboard", async (c) => c.json(await listDashboard(appEnv(c.env))));
app.get("/api/prices", async (c) => c.json({ items: await listPrices(appEnv(c.env)) }));
app.get("/api/leads/:id", async (c) => {
  const detail = await getLeadDetail(appEnv(c.env), c.req.param("id"));
  if (!detail) return c.json({ error: "Lead not found" }, 404);
  return c.json(detail);
});
app.post("/api/leads/:id/stage", async (c) => {
  const body = await c.req.json<{ stage: string }>();
  return c.json({ lead: await updateStage(appEnv(c.env), c.req.param("id"), body.stage) });
});
app.post("/api/estimates", async (c) => {
  const body = await c.req.json<{ leadId: string; lines: Array<{ priceItemId: string; quantity: number }>; scope?: string; photos?: string[] }>();
  return c.json(await createEstimate(appEnv(c.env), body));
});
app.get("/api/estimates/:id/pdf", async (c) => {
  const pdf = await getEstimatePdf(appEnv(c.env), c.req.param("id") ?? "");
  if (!pdf) return c.text("Estimate not found", 404);
  return new Response(pdf.bytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safePdfName(pdf.number)}.pdf"`,
    },
  });
});
app.post("/api/settings", async (c) => c.json({ settings: await saveSettings(appEnv(c.env), await c.req.json()) }));
app.post("/api/demo/reset", async (c) => {
  await resetDemo(appEnv(c.env));
  return c.json({ ok: true });
});
app.post("/api/demo/email", async (c) => {
  if (!limited(c.req.raw, "demo-email", 20)) return c.json({ error: "Too many requests. Try again shortly." }, 429);
  return c.json(await captureEmail(appEnv(c.env), await c.req.json()));
});
app.post("/api/jobs/follow-ups", async (c) => c.json(await runFollowUps(appEnv(c.env))));
app.post("/api/jobs/digest", async (c) => c.json(await runDailyDigest(appEnv(c.env))));
app.get("/api/email-log", async (c) => c.json({ messages: await listEmailLog(appEnv(c.env)) }));

app.post("/api/public/form", async (c) => {
  if (!limited(c.req.raw, "form", 12)) return c.json({ error: "Too many requests. Try again shortly." }, 429);
  return c.json(await captureForm(appEnv(c.env), await c.req.json()));
});
app.post("/api/public/chat/start", async (c) => {
  if (!limited(c.req.raw, "chat-start", 12)) return c.json({ error: "Too many requests. Try again shortly." }, 429);
  const body = await c.req.json().catch(() => ({})) as { name?: string; email?: string; phone?: string };
  return c.json(await startChat(appEnv(c.env), body));
});
app.post("/api/public/chat/message", async (c) => {
  if (!limited(c.req.raw, "chat-message", 40)) return c.json({ error: "Too many requests. Try again shortly." }, 429);
  const body = await c.req.json<{ leadId: string; chatToken: string; message: string }>();
  return c.json(await chatTurn(appEnv(c.env), body.leadId, body.message, body.chatToken));
});
app.post("/api/inbound/email", async (c) => {
  const secret = c.env.INBOUND_EMAIL_SECRET;
  if (!secret || c.req.header("x-inbound-secret") !== secret) return c.json({ error: "Unauthorized" }, 401);
  if (!limited(c.req.raw, "inbound-email", 30)) return c.json({ error: "Too many requests. Try again shortly." }, 429);
  return c.json(await captureEmail(appEnv(c.env), await c.req.json()));
});
app.post("/api/inbound/whatsapp", async (c) => {
  try {
    await whatsappInbound();
    return c.json({ ok: true });
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : "WhatsApp stub" }, 501);
  }
});

export default {
  fetch: app.fetch,
  async scheduled(event: ScheduledEvent, env: Bindings, ctx: ExecutionContext) {
    const runtime = appEnv(env);
    if (event.cron === "0 13 * * *") {
      ctx.waitUntil(runDailyDigest(runtime));
      return;
    }
    ctx.waitUntil(runFollowUps(runtime));
  },
};
