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
import { allowRequest, safePdfName } from "../src/security";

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

function json(data: unknown, status = 200, publicRoute = false): Response {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (publicRoute) headers["Access-Control-Allow-Origin"] = "*";
  return new Response(JSON.stringify(data), { status, headers });
}

function limited(ip: string, bucket: string, limit: number): boolean {
  return allowRequest(`${bucket}:${ip}`, limit, 10 * 60 * 1000);
}

async function readBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > 32_000) throw new Error("Request is too large.");
  return text ? JSON.parse(text) : {};
}

async function handleApi(request: Request, ip: string): Promise<Response> {
  const url = new URL(request.url);
  const publicRoute = url.pathname.startsWith("/api/public/");
  try {
    if (request.method === "OPTIONS") {
      if (!publicRoute) return new Response(null, { status: 204 });
      return new Response(null, {
        status: 204,
        headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "POST, OPTIONS" },
      });
    }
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
      const body = await readBody(request) as { stage: string };
      return json({ lead: await updateStage(env, stageMatch[1]!, body.stage) });
    }
    if (url.pathname === "/api/estimates" && request.method === "POST") return json(await createEstimate(env, await readBody(request) as never));
    if (url.pathname === "/api/settings" && request.method === "POST") return json({ settings: await saveSettings(env, await readBody(request) as Record<string, string>) });
    if (url.pathname === "/api/demo/reset" && request.method === "POST") {
      await resetDemo(env);
      return json({ ok: true });
    }
    if (url.pathname === "/api/demo/email" && request.method === "POST") {
      if (!limited(ip, "demo-email", 20)) return json({ error: "Too many requests. Try again shortly." }, 429);
      return json(await captureEmail(env, await readBody(request) as never));
    }
    if (url.pathname === "/api/jobs/follow-ups" && request.method === "POST") return json(await runFollowUps(env));
    if (url.pathname === "/api/jobs/digest" && request.method === "POST") return json(await runDailyDigest(env));
    if (url.pathname === "/api/public/form" && request.method === "POST") {
      if (!limited(ip, "form", 12)) return json({ error: "Too many requests. Try again shortly." }, 429, true);
      return json(await captureForm(env, await readBody(request) as never), 200, true);
    }
    if (url.pathname === "/api/public/chat/start" && request.method === "POST") {
      if (!limited(ip, "chat-start", 12)) return json({ error: "Too many requests. Try again shortly." }, 429, true);
      return json(await startChat(env, await readBody(request) as never), 200, true);
    }
    if (url.pathname === "/api/public/chat/message" && request.method === "POST") {
      if (!limited(ip, "chat-message", 40)) return json({ error: "Too many requests. Try again shortly." }, 429, true);
      const body = await readBody(request) as { leadId: string; chatToken: string; message: string };
      return json(await chatTurn(env, body.leadId, body.message, body.chatToken), 200, true);
    }
    if (url.pathname === "/api/inbound/email" && request.method === "POST") {
      const secret = process.env.INBOUND_EMAIL_SECRET;
      if (!secret || request.headers.get("x-inbound-secret") !== secret) return json({ error: "Unauthorized" }, 401);
      if (!limited(ip, "inbound-email", 30)) return json({ error: "Too many requests. Try again shortly." }, 429);
      return json(await captureEmail(env, await readBody(request) as never));
    }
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
      return new Response(pdf.bytes, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${safePdfName(pdf.number)}.pdf"`,
        },
      });
    }
    return json({ error: "Not found" }, 404);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Request failed" }, 400, publicRoute);
  }
}

const port = Number(process.env.PORT || 8787);
createServer(async (req, res) => {
  const host = req.headers.host || `127.0.0.1:${port}`;
  const url = new URL(req.url || "/", `http://${host}`);
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/estimates/")) {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      const buffer = chunk as Buffer;
      size += buffer.length;
      if (size > 32_000) {
        res.writeHead(413, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Request is too large." }));
        return;
      }
      chunks.push(buffer);
    }
    const request = new Request(url, {
      method: req.method,
      headers: req.headers as HeadersInit,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks),
    });
    const response = await handleApi(request, req.socket.remoteAddress || "local");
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
