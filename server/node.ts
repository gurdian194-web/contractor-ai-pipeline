import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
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
} from "../src/app";
import { openSqlite } from "../src/sqlite-adapter";
import { LogEmailProvider } from "../src/providers/email";
import { ScriptedLlmProvider } from "../src/providers/llm";
import { ensureSeeded } from "../src/seed";

const root = fileURLToPath(new URL("..", import.meta.url));
mkdirSync(join(root, ".data"), { recursive: true });
const db = openSqlite(join(root, ".data", "demo.sqlite"));
const schema = readFileSync(join(root, "migrations", "0001_init.sql"), "utf8");
await db.exec?.(schema);

const env: AppEnv = {
  db,
  email: new LogEmailProvider(),
  llm: new ScriptedLlmProvider(),
  bookingUrlFallback: "https://cal.com/hearth-and-beam/site-visit",
};
await ensureSeeded(db);

const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".pdf": "application/pdf",
  ".svg": "image/svg+xml",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
  });
}

async function handleApi(request: Request): Promise<Response> {
  const url = new URL(request.url);
  try {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type" } });
    if (url.pathname === "/api/health") return json({ ok: true, service: "contractor-ai-pipeline", runtime: "node-demo" });
    if (url.pathname === "/api/dashboard") return json(await listDashboard(env));
    if (url.pathname === "/api/prices") return json({ items: await listPrices(env) });
    if (url.pathname === "/api/email-log") return json({ messages: await listEmailLog(env) });
    const leadMatch = url.pathname.match(/^\/api\/leads\/([^/]+)$/);
    if (leadMatch && request.method === "GET") {
      const detail = await getLeadDetail(env, leadMatch[1]!);
      return detail ? json(detail) : json({ error: "Lead not found" }, 404);
    }
    const stageMatch = url.pathname.match(/^\/api\/leads\/([^/]+)\/stage$/);
    if (stageMatch && request.method === "POST") {
      const body = await request.json() as { stage: string };
      return json({ lead: await updateStage(env, stageMatch[1]!, body.stage) });
    }
    if (url.pathname === "/api/estimates" && request.method === "POST") return json(await createEstimate(env, await request.json() as never));
    if (url.pathname === "/api/settings" && request.method === "POST") return json({ settings: await saveSettings(env, await request.json() as Record<string, string>) });
    if (url.pathname === "/api/demo/reset" && request.method === "POST") {
      await resetDemo(env);
      return json({ ok: true });
    }
    if (url.pathname === "/api/jobs/follow-ups" && request.method === "POST") return json(await runFollowUps(env));
    if (url.pathname === "/api/jobs/digest" && request.method === "POST") return json(await runDailyDigest(env));
    if (url.pathname === "/api/public/form" && request.method === "POST") return json(await captureForm(env, await request.json() as never));
    if (url.pathname === "/api/public/chat/start" && request.method === "POST") return json(await startChat(env, await request.json().catch(() => ({})) as never));
    if (url.pathname === "/api/public/chat/message" && request.method === "POST") {
      const body = await request.json() as { leadId: string; message: string };
      return json(await chatTurn(env, body.leadId, body.message));
    }
    if (url.pathname === "/api/inbound/email" && request.method === "POST") return json(await captureEmail(env, await request.json() as never));
    if (url.pathname === "/api/inbound/whatsapp" && request.method === "POST") {
      try {
        await whatsappInbound();
        return json({ ok: true });
      } catch (error) {
        return json({ error: error instanceof Error ? error.message : "WhatsApp stub" }, 501);
      }
    }
    const pdfMatch = url.pathname.match(/^\/api\/estimates\/([^/]+)\/pdf$/);
    if (pdfMatch) {
      const pdf = await getEstimatePdf(env, pdfMatch[1]!);
      if (!pdf) return new Response("Estimate not found", { status: 404 });
      return new Response(pdf.bytes, { headers: { "Content-Type": "application/pdf" } });
    }
    return json({ error: "Not found" }, 404);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Request failed" }, 400);
  }
}

const port = Number(process.env.PORT || 8787);
createServer(async (req, res) => {
  const host = req.headers.host || `127.0.0.1:${port}`;
  const url = new URL(req.url || "/", `http://${host}`);
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/estimates/")) {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const request = new Request(url, {
      method: req.method,
      headers: req.headers as HeadersInit,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks),
    });
    const response = await handleApi(request);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
    return;
  }

  const file = url.pathname === "/" ? "/index.html" : url.pathname;
  try {
    const body = readFileSync(join(root, "public", file));
    res.writeHead(200, { "Content-Type": mime[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`Demo CRM listening on http://127.0.0.1:${port}`);
});
