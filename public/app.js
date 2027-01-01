const state = {
  view: "pipeline",
  data: null,
  prices: [],
  openLeadId: null,
};

const titles = {
  pipeline: "Pipeline",
  today: "Today’s calls",
  estimate: "Free estimate",
  inbox: "Capture desk",
  settings: "Settings",
};

const sheetNo = {
  pipeline: "A-101",
  today: "A-102",
  estimate: "A-103",
  inbox: "A-104",
  settings: "A-105",
};

const VIEW_ORDER = ["pipeline", "today", "estimate", "inbox", "settings"];

const stageLabel = {
  new: "New",
  qualified: "Qualified",
  estimate_sent: "Estimate sent",
  visit_booked: "Visit booked",
  won: "Won",
  lost: "Lost",
};

const money = (cents) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format((cents || 0) / 100);
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function pretty(value, money = false) {
  let t = String(value ?? "").trim();
  if (!t) return "";
  t = t.replace(/^(\d+k?)_(\d+k?)$/i, (_, lo, hi) => { if (/k$/i.test(hi) && !/k$/i.test(lo)) lo += "k"; return money ? `$${lo}–$${hi}` : `${lo}–${hi}`; });
  t = t.replace(/^(\d+k?)_plus$/i, (_, n) => (money ? `$${n}+` : `${n}+`)).replace(/^under_(\d+k?)$/i, (_, n) => (money ? `Under $${n}` : `Under ${n}`));
  t = t.replace(/^(\d+)_(\d+)_([a-z]+)$/i, "$1–$2 $3").replaceAll("_", " ");
  return t[0].toUpperCase() + t.slice(1);
}

const ICONS = {
  external: '<path d="M13.5 5.5h5v5"/><path d="m18.5 5.5-8 8"/><path d="M16.5 14v4.5h-11v-11H10"/>',
  theme: '<circle cx="12" cy="12" r="7.5"/><path d="M12 4.5v15a7.5 7.5 0 0 0 0-15z" fill="currentColor" stroke="none"/>',
  reset: '<path d="M5 12a7 7 0 1 0 2.1-5"/><path d="M5 4.5V8h3.5"/>',
  close: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 4.5 3.5 19h17z"/><path d="M12 10v4"/>',
  phone: '<path d="M7.2 4.5h2.6l1.4 3.8-1.9 1.3a9 9 0 0 0 5.1 5.1l1.3-1.9 3.8 1.4v2.6a1.8 1.8 0 0 1-2 1.8A14.5 14.5 0 0 1 5.4 6.5a1.8 1.8 0 0 1 1.8-2z"/>',
  doc: '<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4"/><path d="M10 13h5M10 16.5h5"/>',
  send: '<path d="M4 12h12"/><path d="m12 6 6 6-6 6"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13"/><path d="m4 7 8 6 8-6"/>',
  board: '<rect x="3.5" y="4.5" width="5" height="15" rx="1.5"/><rect x="9.5" y="4.5" width="5" height="10" rx="1.5"/><rect x="15.5" y="4.5" width="5" height="12.5" rx="1.5"/>',
  ruler: '<path d="M4 15.5 15.5 4 20 8.5 8.5 20z"/><path d="m8 11.5 2 2M10.5 9l1.5 1.5M13 6.5l2 2"/>',
  inbox: '<path d="M4 13.5 6.5 5.5h11l2.5 8v5H4z"/><path d="M4 13.5h4.5l1 2h5l1-2H20"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6"/>',
  bolt: '<path d="M13 3.5 6 13.5h5l-1 7 7-10h-5z"/>',
};

function icon(name, attrs = "") {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" ${attrs}>${ICONS[name] || ""}</svg>`;
}

function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((slot) => { slot.outerHTML = icon(slot.dataset.icon); });
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

function safeHttpUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    return "";
  }
  return "";
}

/* ---------- Network + feedback ---------- */
let inflight = 0;
function progress(on) {
  const bar = document.getElementById("progress");
  inflight = Math.max(0, inflight + (on ? 1 : -1));
  bar.classList.toggle("is-busy", inflight > 0);
  bar.classList.toggle("is-done", inflight === 0);
}

async function api(path, options) {
  progress(true);
  try {
    const response = await fetch(path, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Request failed");
    return payload;
  } finally {
    progress(false);
  }
}

function setStatus(text) {
  document.getElementById("status").textContent = text;
}

function toast(text, kind = "ok") {
  const root = document.getElementById("toasts");
  const el = document.createElement("div");
  el.className = `toast ${kind === "error" ? "error" : ""}`;
  el.setAttribute("role", kind === "error" ? "alert" : "status");
  el.innerHTML = `${icon(kind === "error" ? "alert" : "check")}<span>${escapeHtml(text)}</span>`;
  root.appendChild(el);
  window.setTimeout(() => {
    el.classList.add("out");
    window.setTimeout(() => el.remove(), 220);
  }, 3400);
}

function report(text, kind = "ok") {
  setStatus(text);
  toast(text, kind);
}

async function busy(button, task) {
  if (!button) return task();
  const original = button.innerHTML;
  button.classList.add("is-busy");
  button.setAttribute("aria-busy", "true");
  button.innerHTML = `<span class="spin" aria-hidden="true"></span>${escapeHtml(button.textContent.trim())}`;
  try {
    return await task();
  } finally {
    button.classList.remove("is-busy");
    button.removeAttribute("aria-busy");
    button.innerHTML = original;
  }
}

async function load() {
  state.data = await api("/api/dashboard");
  state.prices = (await api("/api/prices")).items;
  render();
  setStatus(`${state.data.metrics.leads} leads in the sample shop`);
}

/* ---------- Number roll ---------- */
function roll(root) {
  root.querySelectorAll("[data-roll]").forEach((el) => {
    const target = Number(el.dataset.roll);
    const format = el.dataset.format;
    const show = (v) => (format === "money" ? money(v) : `${Math.round(v)}${el.dataset.suffix || ""}`);
    if (reduceMotion || !Number.isFinite(target)) { el.textContent = show(target); return; }
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / 900);
      el.textContent = show(target * (1 - Math.pow(1 - t, 4)));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/* ---------- Shared bits ---------- */
function scoreTag(score) {
  const band = score === "hot" || score === "warm" || score === "cold" ? score : "";
  if (!band) return `<span class="tag">Unscored</span>`;
  return `<span class="tag ${band}"><i></i>${escapeHtml(band)}</span>`;
}

function sheetHead(view, title, lede, actions = "") {
  return `
    <div class="sheet-head">
      <div>
        <p class="callout">${escapeHtml(state.data?.settings?.company_name || "Hearth & Beam")}</p>
        <h1>${escapeHtml(title)}</h1>
        ${lede ? `<p>${lede}</p>` : ""}
      </div>
      ${actions ? `<div class="actions">${actions}</div>` : ""}
    </div>`;
}

function renderMetrics() {
  const m = state.data.metrics;
  return `
    <section class="beam" aria-label="Pipeline numbers">
      <span class="ticks" aria-hidden="true"></span>
      <div class="beam-cell"><span class="callout">Leads</span><span class="val" data-roll="${m.leads}">${m.leads}</span><span class="note">in the shop right now</span></div>
      <div class="beam-cell"><span class="callout">Qualified</span><span class="val" data-roll="${m.qualificationRate}" data-suffix="%">${m.qualificationRate}%</span><span class="note">scored and past “new”</span></div>
      <div class="beam-cell"><span class="callout">Estimates sent</span><span class="val" data-roll="${m.estimatesSent}">${m.estimatesSent}</span><span class="note">PDFs emailed</span></div>
      <div class="beam-cell key"><span class="callout">Open pipeline</span><span class="val" data-roll="${(m.pipelineValueCents || 0)}" data-format="money">${money(m.pipelineValueCents)}</span><span class="note">not yet won or lost</span></div>
      <div class="beam-cell"><span class="callout">Win rate</span><span class="val" data-roll="${m.winRate}" data-suffix="%">${m.winRate}%</span><span class="note">of closed jobs</span></div>
    </section>`;
}

/* ---------- A-101 Pipeline ---------- */
function dimension(label) {
  return `
    <div class="dim" aria-hidden="true">
      <svg viewBox="0 0 200 16" preserveAspectRatio="none">
        <line x1="0.5" y1="2" x2="0.5" y2="14" /><line x1="199.5" y1="2" x2="199.5" y2="14" />
        <line class="run" x1="0" y1="8" x2="200" y2="8" />
      </svg>
      <span class="label">${escapeHtml(label)}</span>
    </div>`;
}

function renderPipeline() {
  const columns = state.data.stages.map((stage) => {
    const leads = state.data.leads.filter((lead) => lead.stage === stage);
    const total = leads.reduce((sum, lead) => sum + (lead.estimated_value_cents || 0), 0);
    return `
      <section class="col" data-stage="${escapeHtml(stage)}" aria-label="${escapeHtml(stageLabel[stage] || stage)}, ${leads.length} leads">
        <header class="col-head">
          <div class="row"><h2>${escapeHtml(stageLabel[stage] || stage)}</h2><span class="count">${String(leads.length).padStart(2, "0")}</span></div>
          ${dimension(money(total))}
        </header>
        <div class="col-body">
          ${leads.map((lead) => `
            <button data-lead="${escapeHtml(lead.id)}" draggable="true" class="card lead-card ${escapeHtml(lead.score || "")}">
              <span class="top"><span class="who">${escapeHtml(lead.name)}</span>${scoreTag(lead.score)}</span>
              <span class="what">${escapeHtml(lead.project_type || "Project TBD")} · ${escapeHtml(lead.city || lead.zip || "City TBD")}</span>
              <span class="money"><span>${escapeHtml(money(lead.estimated_value_cents))}</span><span class="src">${escapeHtml(lead.source || "")}</span></span>
            </button>
          `).join("") || `<div class="col-empty">${emptyFrame()}<span>No jobs here.<br>Drag a card in.</span></div>`}
        </div>
      </section>`;
  }).join("");
  return `
    ${sheetHead("pipeline", "Pipeline", "Every job from first message to signed contract. Drag a card to move it to the next stage, or open it to see the whole conversation.", `<a class="btn" href="/site.html" target="_blank" rel="noopener">${icon("external")}Website form</a><button class="btn btn-hivis" data-goto="today">${icon("phone")}Today’s calls</button>`)}
    ${renderMetrics()}
    <div class="board" id="board">${columns}</div>`;
}

function emptyFrame() {
  return `<svg viewBox="0 0 40 32" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 14v16h28V14" stroke-dasharray="3 3"/><path d="M3 16 20 3l17 13" stroke-dasharray="3 3"/></svg>`;
}

/* ---------- A-102 Today ---------- */
function renderToday() {
  const items = state.data.digest;
  return `
    ${sheetHead("today", "Today’s calls", "Who to call first, and why. The list is rebuilt every morning from new messages, hot scores and follow-ups that came due.", `<button id="run-digest" class="btn btn-hivis">${icon("mail")}Send digest</button>`)}
    <section class="panel">
      <div class="panel-h"><h2>Call sheet</h2><span class="callout">${items.length} ${items.length === 1 ? "call" : "calls"} queued</span></div>
      <div class="calls">
        ${items.map((item, i) => `
          <button data-lead="${escapeHtml(item.leadId)}" class="call lead-card">
            <span class="n">${String(i + 1).padStart(2, "0")}</span>
            <span><span class="who" style="display:block">${escapeHtml(item.name)}</span><span class="why" style="display:block">${escapeHtml(item.reason)}</span></span>
            <span class="phone">${escapeHtml(item.phone || "No phone")}</span>
          </button>
        `).join("") || `<div class="panel-b"><div class="col-empty" style="padding:40px 10px">${emptyFrame()}<span>No calls queued. New leads and due follow-ups land here.</span></div></div>`}
      </div>
    </section>`;
}

/* ---------- A-103 Estimate ---------- */
function renderEstimate() {
  const leads = state.data.leads.filter((lead) => lead.stage !== "lost");
  const options = leads.map((lead) => `<option value="${escapeHtml(lead.id)}">${escapeHtml(lead.name)} · ${escapeHtml(lead.project_type || "Project")}</option>`).join("");
  const lines = state.prices.map((item) => `
    <label class="line-item">
      <span><span class="nm">${escapeHtml(item.name)}</span><span class="meta" style="display:block">${escapeHtml(item.projectType)} · ${escapeHtml(money(item.unitPriceCents))} / ${escapeHtml(item.unit)}</span></span>
      <input data-price="${escapeHtml(item.id)}" data-unit="${escapeHtml(item.unitPriceCents)}" type="number" min="0" step="0.1" value="0" inputmode="decimal" class="input" aria-label="Quantity of ${escapeHtml(item.name)}" />
    </label>
  `).join("");
  return `
    ${sheetHead("estimate", "Free estimate", "Pick the client, enter quantities from the site visit and send a branded PDF. Waste and tax are applied from the price book when the PDF is built.")}
    <form id="estimate-form" class="split" novalidate>
      <div class="panel">
        <div class="panel-h"><h2>Client &amp; scope</h2></div>
        <div class="panel-b stack">
          <label class="field">Client<select name="leadId" class="select">${options}</select></label>
          <label class="field">Scope<textarea name="scope" rows="6" class="textarea" placeholder="Demo existing cabinets, new shaker uppers and lowers, quartz top, tile backsplash…"></textarea></label>
          <label class="field">Photo notes<input name="photos" class="input" placeholder="Optional, e.g. kitchen-before.jpg" /></label>
          <button class="btn btn-hivis btn-lg" type="submit">${icon("doc")}Generate and email PDF</button>
          <p id="estimate-status" class="muted" style="min-height:22px"></p>
        </div>
      </div>
      <div class="panel">
        <div class="panel-h"><h2>Line items</h2><span class="callout">Price book · ${state.prices.length} items</span></div>
        <div class="lines">${lines}</div>
        <div class="total-bar"><span class="callout">List price, before waste &amp; tax</span><span class="val" id="est-total">$0</span></div>
      </div>
    </form>`;
}

/* ---------- A-104 Capture desk ---------- */
function renderInbox() {
  return `
    ${sheetHead("inbox", "Capture desk", "Every channel lands in the same pipeline. Paste an email to watch it get parsed and scored, or fire the follow-up job by hand.")}
    <div class="split">
      <form id="email-form" class="panel" novalidate>
        <div class="panel-h"><h2>Inbound email</h2><span class="callout">Simulated</span></div>
        <div class="panel-b stack">
          <label class="field">From<input name="from" value="Ava Chen <ava.chen@example.com>" class="input" /></label>
          <label class="field">Subject<input name="subject" value="Kitchen remodel in 78704" class="input" /></label>
          <label class="field">Message<textarea name="text" rows="6" class="textarea">We own the house. Budget is about $45k and we want to start ASAP. Phone (512) 555-0101.</textarea></label>
          <div><button class="btn btn-hivis" type="submit">${icon("bolt")}Parse into CRM</button></div>
          <p id="email-status" class="muted" style="min-height:22px"></p>
        </div>
      </form>
      <div class="stack">
        <section class="panel">
          <div class="panel-h"><h2>Jobs &amp; channels</h2></div>
          <div class="panel-b stack">
            <p class="muted">Follow-ups run on the hourly cron, or you can fire them here for the demo. WhatsApp stays a stub until a provider is connected.</p>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              <button id="run-followups" class="btn btn-hivis">${icon("send")}Run follow-ups now</button>
              <button id="try-whatsapp" class="btn">Try WhatsApp stub</button>
            </div>
            <pre id="job-status" class="console" aria-live="polite">$ ready</pre>
          </div>
        </section>
        <section class="panel">
          <div class="panel-h"><h2>Outbound mail</h2><span class="callout">Last 6</span></div>
          <div id="email-log"><div class="panel-b"><div class="sk" style="height:46px"></div><div class="sk" style="height:46px;margin-top:8px"></div></div></div>
        </section>
      </div>
    </div>`;
}

async function loadEmailLog() {
  const box = document.getElementById("email-log");
  if (!box) return;
  try {
    const payload = await api("/api/email-log");
    box.innerHTML = payload.messages.slice(0, 6).map((msg) => `
      <div class="mail-row">
        <span class="s">${escapeHtml(msg.subject)}</span>
        <span class="m">${escapeHtml(msg.to_addr)} · ${escapeHtml(msg.provider)}</span>
      </div>
    `).join("") || `<div class="panel-b muted">No outbound mail logged yet. Send an estimate or run follow-ups.</div>`;
  } catch (error) {
    box.innerHTML = `<div class="panel-b"><div class="error-card">${escapeHtml(error.message)}</div></div>`;
  }
}

/* ---------- A-105 Settings ---------- */
function renderSettings() {
  const s = state.data.settings;
  const fields = [
    ["company_name", "Company"],
    ["company_phone", "Phone"],
    ["company_email", "Company email"],
    ["owner_email", "Owner email"],
    ["booking_url", "Booking URL"],
    ["followup_days", "Follow-up days JSON"],
    ["tax_rate", "Tax rate"],
    ["service_area", "Service area"],
  ];
  return `
    ${sheetHead("settings", "Settings", "Title block for every estimate, email and follow-up the agent sends.")}
    <form id="settings-form" class="panel" novalidate>
      <div class="panel-h"><h2>Company</h2><span class="callout">${fields.length} fields</span></div>
      <div class="panel-b">
        <div class="settings-grid">
          ${fields.map(([key, label]) => `
            <label class="field"><span class="callout">${escapeHtml(label)}</span>
              <input name="${escapeHtml(key)}" value="${escapeHtml(s[key] || "")}" class="input ${key === "followup_days" || key === "tax_rate" ? "mono" : ""}" />
            </label>`).join("")}
        </div>
        <div style="display:flex;align-items:center;gap:12px;margin-top:18px">
          <button class="btn btn-hivis" type="submit">${icon("check")}Save settings</button>
          <p id="settings-status" class="muted"></p>
        </div>
      </div>
    </form>`;
}

/* ---------- Render ---------- */
function updateChrome() {
  document.getElementById("view-title").textContent = titles[state.view];
  document.title = `${titles[state.view]} · Hearth & Beam`;
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    const on = btn.dataset.view === state.view;
    btn.classList.toggle("is-active", on);
    if (on) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });
  if (!state.data) return;
  const s = state.data.settings || {};
  if (s.company_name) document.getElementById("company-name").textContent = s.company_name.replace(/ Remodeling$/i, "");
  if (s.service_area) document.getElementById("tb-area").textContent = s.service_area;
  const badge = document.querySelector('[data-badge="today"]');
  if (badge) {
    const n = state.data.digest.length;
    badge.textContent = String(n);
    badge.hidden = !n;
  }
}

function render(animate = true) {
  updateChrome();
  const view = document.getElementById("view");
  const renderers = { pipeline: renderPipeline, today: renderToday, estimate: renderEstimate, inbox: renderInbox, settings: renderSettings };
  view.innerHTML = renderers[state.view]();
  if (animate) {
    view.classList.remove("enter");
    void view.offsetWidth;
    view.classList.add("enter");
  }
  roll(view);
  if (state.view === "inbox") loadEmailLog();
  if (state.view === "pipeline") bindDrag();
  if (state.view === "estimate") updateEstimateTotal();
}

function go(view) {
  if (!titles[view]) return;
  state.view = view;
  if (state.data) render();
  else updateChrome();
  window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
}

function updateEstimateTotal() {
  const out = document.getElementById("est-total");
  if (!out) return;
  let total = 0;
  document.querySelectorAll("#estimate-form [data-price]").forEach((input) => {
    const qty = Number(input.value) || 0;
    total += qty * Number(input.dataset.unit || 0);
    input.closest(".line-item")?.classList.toggle("has-qty", qty > 0);
  });
  out.textContent = money(total);
}

/* ---------- Drag between stages ---------- */
function bindDrag() {
  const board = document.getElementById("board");
  if (!board) return;
  let dragId = null;
  board.querySelectorAll(".card[draggable]").forEach((card) => {
    card.addEventListener("dragstart", (event) => {
      dragId = card.dataset.lead;
      card.classList.add("is-dragging");
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", dragId);
    });
    card.addEventListener("dragend", () => {
      card.classList.remove("is-dragging");
      board.querySelectorAll(".col").forEach((col) => col.classList.remove("is-target"));
    });
  });
  board.querySelectorAll(".col").forEach((col) => {
    col.addEventListener("dragover", (event) => {
      if (!dragId) return;
      event.preventDefault();
      col.classList.add("is-target");
    });
    col.addEventListener("dragleave", (event) => {
      if (!col.contains(event.relatedTarget)) col.classList.remove("is-target");
    });
    col.addEventListener("drop", async (event) => {
      event.preventDefault();
      col.classList.remove("is-target");
      const id = dragId || event.dataTransfer.getData("text/plain");
      dragId = null;
      const lead = state.data.leads.find((item) => item.id === id);
      const stage = col.dataset.stage;
      if (!lead || lead.stage === stage) return;
      const previous = lead.stage;
      lead.stage = stage;
      render(false);
      try {
        await api(`/api/leads/${encodeURIComponent(id)}/stage`, { method: "POST", body: JSON.stringify({ stage }) });
        await load();
        toast(`${lead.name} moved to ${stageLabel[stage] || stage}.`);
      } catch (error) {
        lead.stage = previous;
        render(false);
        report(error.message, "error");
      }
    });
  });
}

/* ---------- Lead drawer ---------- */
let lastFocus = null;

function closeDrawer() {
  state.openLeadId = null;
  document.getElementById("drawer").classList.remove("open");
  document.getElementById("scrim").classList.remove("open");
  lastFocus?.focus?.();
}

async function openLead(id) {
  const drawer = document.getElementById("drawer");
  if (!drawer.classList.contains("open")) lastFocus = document.activeElement;
  let detail;
  try {
    detail = await api(`/api/leads/${encodeURIComponent(id)}`);
  } catch (error) {
    report(error.message, "error");
    return;
  }
  state.openLeadId = id;
  const lead = detail.lead;
  const booking = safeHttpUrl(lead.booking_url);
  const stages = state.data.stages;
  const currentIdx = stages.indexOf(lead.stage);
  drawer.innerHTML = `
    <div class="drawer-h">
      <div>
        <p class="callout">Lead · ${escapeHtml(lead.source)}</p>
        <h2 id="drawer-title">${escapeHtml(lead.name)}</h2>
        <p class="muted" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:2px 16px">${lead.email ? `<a class="mono" href="mailto:${escapeHtml(lead.email)}">${escapeHtml(lead.email)}</a>` : "No email"} ${lead.phone ? `<a class="mono" href="tel:${escapeHtml(lead.phone)}">${escapeHtml(lead.phone)}</a>` : "No phone"}</p>
      </div>
      <button class="btn btn-quiet btn-icon" id="close-drawer" aria-label="Close">${icon("close")}</button>
    </div>
    <div class="drawer-b">
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">${scoreTag(lead.score)}<span class="tag">${escapeHtml(stageLabel[lead.stage] || lead.stage)}</span></div>
      <p>${escapeHtml(lead.score_rationale || "Not scored yet.")}</p>
      <div>
        <p class="callout" style="margin-bottom:8px">Stage</p>
        <div class="stage-rail" role="group" aria-label="Move to stage">
          ${stages.map((stage, i) => `<button type="button" data-stage-set="${escapeHtml(stage)}" class="${stage === lead.stage ? "current" : i < currentIdx && lead.stage !== "lost" ? "done" : ""} ${stage === "lost" ? "lost" : ""}" aria-pressed="${stage === lead.stage}">${escapeHtml(stageLabel[stage] || stage)}</button>`).join("")}
        </div>
      </div>
      <dl class="specs">
        <div><dt class="callout">Project</dt><dd>${escapeHtml(lead.project_type || "—")}</dd></div>
        <div><dt class="callout">Budget</dt><dd>${escapeHtml(pretty(lead.budget_range, true) || "—")}</dd></div>
        <div><dt class="callout">Timeline</dt><dd>${escapeHtml(pretty(lead.timeline) || "—")}</dd></div>
        <div><dt class="callout">Location</dt><dd>${escapeHtml([lead.city, lead.zip].filter(Boolean).join(" ") || "—")}</dd></div>
      </dl>
      ${lead.scope ? `<p>${escapeHtml(lead.scope)}</p>` : ""}
      ${booking ? `<p class="muted">Booking: <a class="mono" style="text-decoration:underline" href="${escapeHtml(booking)}" target="_blank" rel="noreferrer">${escapeHtml(booking)}</a></p>` : ""}
      <div>
        <p class="callout" style="margin-bottom:8px">Conversation · ${detail.messages.length}</p>
        <div class="convo">
          ${detail.messages.map((msg) => `
            <div class="bubble ${msg.direction === "inbound" ? "in" : "out"}"><span class="callout">${escapeHtml(msg.direction)} · ${escapeHtml(msg.channel)}</span><span class="body">${escapeHtml(msg.body)}</span></div>`).join("") || `<p class="muted">No messages yet.</p>`}
        </div>
      </div>
      <div>
        <p class="callout" style="margin-bottom:8px">Estimates</p>
        <div class="stack" style="gap:6px">
          ${detail.estimates.map((est) => `<a class="est-row" href="/api/estimates/${encodeURIComponent(est.id)}/pdf" target="_blank" rel="noreferrer"><span style="display:flex;gap:10px;align-items:center">${icon("doc", 'width="16" height="16"')}<span class="mono">${escapeHtml(est.number)}</span></span><span class="mono">${escapeHtml(money(est.total_cents))}</span></a>`).join("") || `<p class="muted">None yet. Build one in Free estimate.</p>`}
        </div>
      </div>
    </div>`;
  drawer.classList.add("open");
  document.getElementById("scrim").classList.add("open");
  document.getElementById("close-drawer").onclick = closeDrawer;
  drawer.querySelectorAll("[data-stage-set]").forEach((button) => {
    button.onclick = async () => {
      if (button.dataset.stageSet === lead.stage) return;
      try {
        await api(`/api/leads/${encodeURIComponent(id)}/stage`, { method: "POST", body: JSON.stringify({ stage: button.dataset.stageSet }) });
        await load();
        await openLead(id);
        toast(`Moved to ${stageLabel[button.dataset.stageSet] || button.dataset.stageSet}.`);
      } catch (error) {
        report(error.message, "error");
      }
    };
  });
  window.setTimeout(() => document.getElementById("close-drawer")?.focus(), 60);
}

/* ---------- Events ---------- */
hydrateIcons();
document.getElementById("tb-date").textContent = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => go(btn.dataset.view));
});

document.getElementById("scrim").addEventListener("click", closeDrawer);

document.getElementById("theme-toggle").addEventListener("click", () => {
  const root = document.documentElement;
  const next = root.dataset.theme === "light" ? "dark" : "light";
  root.dataset.theme = next;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "light" ? "#f5f7fa" : "#0a1320");
  try { localStorage.setItem("hb-theme", next); } catch {}
});

document.getElementById("reset-demo").addEventListener("click", (event) => busy(event.currentTarget, async () => {
  try {
    await api("/api/demo/reset", { method: "POST", body: "{}" });
    await load();
    toast("Sample shop restored.");
  } catch (error) {
    report(error.message, "error");
  }
}));

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.getElementById("drawer").classList.contains("open")) {
    closeDrawer();
    return;
  }
  const typing = /input|textarea|select/i.test(document.activeElement?.tagName || "");
  if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
  const n = Number(event.key);
  if (n >= 1 && n <= VIEW_ORDER.length) go(VIEW_ORDER[n - 1]);
});

document.getElementById("view").addEventListener("input", (event) => {
  if (event.target.matches("[data-price]")) updateEstimateTotal();
});

document.getElementById("view").addEventListener("click", async (event) => {
  const goto = event.target.closest("[data-goto]");
  if (goto) { go(goto.dataset.goto); return; }
  const card = event.target.closest("[data-lead]");
  if (card) { await openLead(card.dataset.lead); return; }
  const button = event.target.closest("button");
  if (!button) return;
  if (button.id === "run-digest") {
    await busy(button, async () => {
      try {
        const result = await api("/api/jobs/digest", { method: "POST", body: "{}" });
        await load();
        report(result.items.length ? `Digest ready: ${result.items.length} call(s) for today.` : "Digest sent. No calls queued.");
      } catch (error) {
        report(error.message, "error");
      }
    });
  }
  if (button.id === "run-followups") {
    await busy(button, async () => {
      try {
        const result = await api("/api/jobs/follow-ups", { method: "POST", body: "{}" });
        await load();
        const status = document.getElementById("job-status");
        if (status) status.textContent = `$ follow-ups\n→ sent ${result.sent} follow-up(s)`;
        report(`Sent ${result.sent} follow-up(s).`);
      } catch (error) {
        report(error.message, "error");
      }
    });
  }
  if (button.id === "try-whatsapp") {
    await busy(button, async () => {
      const response = await fetch("/api/inbound/whatsapp", { method: "POST" });
      const payload = await response.json();
      const status = document.getElementById("job-status");
      if (status) status.textContent = `$ whatsapp\n→ ${payload.error || "ok"}`;
    });
  }
});

document.getElementById("view").addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = event.target.querySelector("[type=submit]");
  if (event.target.id === "estimate-form") {
    const form = event.target;
    const lines = [...form.querySelectorAll("[data-price]")]
      .map((input) => ({ priceItemId: input.dataset.price, quantity: Number(input.value) }))
      .filter((line) => line.quantity > 0);
    const photos = form.photos.value ? [form.photos.value] : [];
    await busy(submit, async () => {
      try {
        const result = await api("/api/estimates", {
          method: "POST",
          body: JSON.stringify({ leadId: form.leadId.value, scope: form.scope.value, lines, photos }),
        });
        const leadId = form.leadId.value;
        await load();
        const select = document.querySelector("#estimate-form select[name=leadId]");
        if (select) select.value = leadId;
        const status = document.getElementById("estimate-status");
        if (status) {
          status.textContent = `Sent ${result.number}. `;
          const link = document.createElement("a");
          link.style.textDecoration = "underline";
          link.href = `/api/estimates/${encodeURIComponent(result.id)}/pdf`;
          link.target = "_blank";
          link.rel = "noreferrer";
          link.textContent = "Open PDF";
          status.appendChild(link);
        }
        report(`Estimate ${result.number} emailed and logged.`);
      } catch (error) {
        report(error.message, "error");
      }
    });
  }
  if (event.target.id === "email-form") {
    const data = Object.fromEntries(new FormData(event.target).entries());
    await busy(submit, async () => {
      try {
        const result = await api("/api/demo/email", { method: "POST", body: JSON.stringify(data) });
        await load();
        const status = document.getElementById("email-status");
        if (status) status.textContent = `Captured ${result.lead.name} as ${result.lead.score || "unscored"}.`;
        report(`Captured ${result.lead.name} from email.`);
      } catch (error) {
        report(error.message, "error");
      }
    });
  }
  if (event.target.id === "settings-form") {
    const data = Object.fromEntries(new FormData(event.target).entries());
    await busy(submit, async () => {
      try {
        await api("/api/settings", { method: "POST", body: JSON.stringify(data) });
        await load();
        const status = document.getElementById("settings-status");
        if (status) status.textContent = "Saved.";
        toast("Settings saved.");
      } catch (error) {
        report(error.message, "error");
      }
    });
  }
});

updateChrome();
load().catch((error) => {
  setStatus(error.message);
  document.getElementById("view").innerHTML = `
    <div class="error-card" role="alert">
      <p class="callout" style="color:var(--danger)">Couldn't load the pipeline</p>
      <p>${escapeHtml(error.message)}</p>
      <button class="btn" onclick="location.reload()">${icon("reset")}Try again</button>
    </div>`;
});
