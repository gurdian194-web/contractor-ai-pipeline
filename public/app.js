const state = {
  view: "pipeline",
  data: null,
  prices: [],
};

const titles = {
  pipeline: "Pipeline",
  today: "Today’s calls",
  estimate: "Free estimate",
  inbox: "Capture desk",
  settings: "Settings",
};

const stageLabel = {
  new: "New",
  qualified: "Qualified",
  estimate_sent: "Estimate sent",
  visit_booked: "Visit booked",
  won: "Won",
  lost: "Lost",
};

const money = (cents) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format((cents || 0) / 100);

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

async function api(path, options) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Request failed");
  return payload;
}

function setStatus(text) {
  document.getElementById("status").textContent = text;
}

async function load() {
  state.data = await api("/api/dashboard");
  state.prices = (await api("/api/prices")).items;
  render();
  setStatus(`${state.data.metrics.leads} leads in the sample shop`);
}

function renderMetrics() {
  const m = state.data.metrics;
  const cards = [
    ["Leads", m.leads],
    ["Qualified", `${m.qualificationRate}%`],
    ["Estimates sent", m.estimatesSent],
    ["Pipeline", money(m.pipelineValueCents)],
    ["Win rate", `${m.winRate}%`],
  ];
  document.getElementById("metrics").innerHTML = cards.map(([label, value]) => `
    <article class="rounded-2xl border border-[#e4d8c6] bg-[#fffdf9] p-4">
      <p class="text-xs uppercase tracking-[0.16em] text-[#8a6a52]">${escapeHtml(label)}</p>
      <p class="font-display mt-2 text-3xl">${escapeHtml(value)}</p>
    </article>
  `).join("");
}

function scoreChip(score) {
  if (!score) return `<span class="rounded-full bg-[#efe7db] px-2 py-0.5 text-xs">Unscored</span>`;
  const band = score === "hot" || score === "warm" || score === "cold" ? score : "";
  if (!band) return `<span class="rounded-full bg-[#efe7db] px-2 py-0.5 text-xs">Unscored</span>`;
  const tone = band === "hot" ? "bg-[#f4d2c2] text-[#8a3414]" : band === "warm" ? "bg-[#f3e6c4] text-[#7a5a12]" : "bg-[#e4ebe6] text-[#2d4a3a]";
  return `<span class="rounded-full px-2 py-0.5 text-xs capitalize ${tone}">${escapeHtml(band)}</span>`;
}

function renderPipeline() {
  const columns = state.data.stages.map((stage) => {
    const leads = state.data.leads.filter((lead) => lead.stage === stage);
    return `
      <section class="min-w-[168px] flex-1 rounded-2xl bg-[#efe6d8] p-3">
        <header class="mb-3 flex items-center justify-between">
          <h3 class="text-sm font-semibold">${escapeHtml(stageLabel[stage] || stage)}</h3>
          <span class="text-xs text-[#6d6256]">${leads.length}</span>
        </header>
        <div class="space-y-2">
          ${leads.map((lead) => `
            <button data-lead="${escapeHtml(lead.id)}" class="lead-card w-full rounded-xl bg-white p-3 text-left shadow-sm">
              <div class="flex items-start justify-between gap-2">
                <p class="font-medium">${escapeHtml(lead.name)}</p>
                ${scoreChip(lead.score)}
              </div>
              <p class="mt-1 text-xs text-[#6d6256]">${escapeHtml(lead.project_type || "Project TBD")} · ${escapeHtml(lead.city || lead.zip || "City TBD")}</p>
              <p class="mt-2 text-sm">${escapeHtml(money(lead.estimated_value_cents))}</p>
            </button>
          `).join("") || `<p class="text-xs text-[#8a7d70]">No jobs here.</p>`}
        </div>
      </section>
    `;
  }).join("");
  document.getElementById("view").innerHTML = `<div class="flex gap-3 overflow-x-auto pb-4">${columns}</div>`;
}

function renderToday() {
  const items = state.data.digest;
  document.getElementById("view").innerHTML = `
    <div class="rounded-3xl border border-[#e4d8c6] bg-[#fffdf9] p-5">
      <div class="mb-4 flex items-center justify-between">
        <h3 class="font-display text-2xl">Who to call</h3>
        <button id="run-digest" class="rounded-xl bg-[#24382e] px-3 py-2 text-sm text-white">Send digest</button>
      </div>
      <div class="space-y-3">
        ${items.map((item) => `
          <button data-lead="${escapeHtml(item.leadId)}" class="lead-card flex w-full items-start justify-between rounded-2xl bg-[#f6f1e8] p-4 text-left">
            <span>
              <span class="block font-medium">${escapeHtml(item.name)}</span>
              <span class="text-sm text-[#5c534a]">${escapeHtml(item.reason)}</span>
            </span>
            <span class="text-sm">${escapeHtml(item.phone || "No phone")}</span>
          </button>
        `).join("") || `<p>No calls queued.</p>`}
      </div>
    </div>
  `;
}

function renderEstimate() {
  const leads = state.data.leads.filter((lead) => lead.stage !== "lost");
  const options = leads.map((lead) => `<option value="${escapeHtml(lead.id)}">${escapeHtml(lead.name)} · ${escapeHtml(lead.project_type || "Project")}</option>`).join("");
  const lines = state.prices.map((item) => `
    <label class="grid grid-cols-[1fr_90px] items-center gap-3 rounded-xl bg-[#f6f1e8] px-3 py-2 text-sm">
      <span>${escapeHtml(item.name)}<span class="block text-xs text-[#6d6256]">${escapeHtml(item.projectType)} · ${escapeHtml(money(item.unitPriceCents))} / ${escapeHtml(item.unit)}</span></span>
      <input data-price="${escapeHtml(item.id)}" type="number" min="0" step="0.1" value="0" class="rounded-lg border border-[#e4d8c6] px-2 py-1" />
    </label>
  `).join("");
  document.getElementById("view").innerHTML = `
    <form id="estimate-form" class="grid gap-4 lg:grid-cols-[280px_1fr]">
      <div class="rounded-3xl border border-[#e4d8c6] bg-white p-5">
        <label class="block text-sm">Client<select name="leadId" class="mt-1 w-full rounded-xl border border-[#e4d8c6] px-3 py-2">${options}</select></label>
        <label class="mt-3 block text-sm">Scope<textarea name="scope" rows="5" class="mt-1 w-full rounded-xl border border-[#e4d8c6] px-3 py-2"></textarea></label>
        <label class="mt-3 block text-sm">Photo notes<input name="photos" class="mt-1 w-full rounded-xl border border-[#e4d8c6] px-3 py-2" placeholder="Optional, e.g. kitchen-before.jpg" /></label>
        <button class="mt-4 w-full rounded-xl bg-[#c45c26] px-4 py-3 text-white">Generate and email PDF</button>
        <p id="estimate-status" class="mt-3 text-sm"></p>
      </div>
      <div class="rounded-3xl border border-[#e4d8c6] bg-white p-5">
        <h3 class="font-display text-2xl">Line items</h3>
        <p class="mb-3 text-sm text-[#6d6256]">Enter quantities. Waste is applied from the price book.</p>
        <div class="grid gap-2 md:grid-cols-2">${lines}</div>
      </div>
    </form>
  `;
}

function renderInbox() {
  document.getElementById("view").innerHTML = `
    <div class="grid gap-4 lg:grid-cols-2">
      <form id="email-form" class="rounded-3xl border border-[#e4d8c6] bg-white p-5">
        <h3 class="font-display text-2xl">Simulate inbound email</h3>
        <label class="mt-3 block text-sm">From<input name="from" value="Ava Chen <ava.chen@example.com>" class="mt-1 w-full rounded-xl border border-[#e4d8c6] px-3 py-2" /></label>
        <label class="mt-3 block text-sm">Subject<input name="subject" value="Kitchen remodel in 78704" class="mt-1 w-full rounded-xl border border-[#e4d8c6] px-3 py-2" /></label>
        <label class="mt-3 block text-sm">Message<textarea name="text" rows="5" class="mt-1 w-full rounded-xl border border-[#e4d8c6] px-3 py-2">We own the house. Budget is about $45k and we want to start ASAP. Phone (512) 555-0101.</textarea></label>
        <button class="mt-4 rounded-xl bg-[#24382e] px-4 py-2 text-white">Parse into CRM</button>
        <p id="email-status" class="mt-3 text-sm"></p>
      </form>
      <div class="rounded-3xl border border-[#e4d8c6] bg-white p-5">
        <h3 class="font-display text-2xl">Jobs and channels</h3>
        <p class="mt-2 text-sm text-[#5c534a]">Follow-ups run on the hourly cron, or you can fire them here for the demo. WhatsApp stays a stub until a provider is connected.</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <button id="run-followups" class="rounded-xl bg-[#c45c26] px-4 py-2 text-white">Run follow-ups now</button>
          <button id="try-whatsapp" class="rounded-xl border border-[#d9cbb8] px-4 py-2">Try WhatsApp stub</button>
        </div>
        <pre id="job-status" class="mt-4 whitespace-pre-wrap text-sm text-[#3f5c4c]"></pre>
        <div id="email-log" class="mt-4 space-y-2 text-sm"></div>
      </div>
    </div>
  `;
  loadEmailLog();
}

async function loadEmailLog() {
  const box = document.getElementById("email-log");
  if (!box) return;
  const payload = await api("/api/email-log");
  box.innerHTML = payload.messages.slice(0, 6).map((msg) => `
    <div class="rounded-xl bg-[#f6f1e8] p-3">
      <p class="font-medium">${escapeHtml(msg.subject)}</p>
      <p class="text-xs text-[#6d6256]">${escapeHtml(msg.to_addr)} · ${escapeHtml(msg.provider)}</p>
    </div>
  `).join("") || `<p class="text-[#6d6256]">No outbound mail logged yet.</p>`;
}

function renderSettings() {
  const s = state.data.settings;
  document.getElementById("view").innerHTML = `
    <form id="settings-form" class="max-w-2xl rounded-3xl border border-[#e4d8c6] bg-white p-5">
      ${[
        ["company_name", "Company"],
        ["company_phone", "Phone"],
        ["company_email", "Company email"],
        ["owner_email", "Owner email"],
        ["booking_url", "Booking URL"],
        ["followup_days", "Follow-up days JSON"],
        ["tax_rate", "Tax rate"],
        ["service_area", "Service area"],
      ].map(([key, label]) => `
        <label class="mt-3 block text-sm">${escapeHtml(label)}
          <input name="${escapeHtml(key)}" value="${escapeHtml(s[key] || "")}" class="mt-1 w-full rounded-xl border border-[#e4d8c6] px-3 py-2" />
        </label>
      `).join("")}
      <button class="mt-4 rounded-xl bg-[#24382e] px-4 py-2 text-white">Save settings</button>
      <p id="settings-status" class="mt-3 text-sm"></p>
    </form>
  `;
}

function render() {
  document.getElementById("view-title").textContent = titles[state.view];
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("bg-[#345445]", btn.dataset.view === state.view);
  });
  renderMetrics();
  if (state.view === "pipeline") renderPipeline();
  if (state.view === "today") renderToday();
  if (state.view === "estimate") renderEstimate();
  if (state.view === "inbox") renderInbox();
  if (state.view === "settings") renderSettings();
}

async function openLead(id) {
  const detail = await api(`/api/leads/${encodeURIComponent(id)}`);
  const lead = detail.lead;
  const drawer = document.getElementById("drawer");
  const booking = safeHttpUrl(lead.booking_url);
  drawer.classList.remove("hidden");
  drawer.innerHTML = `
    <div class="flex items-start justify-between gap-3">
      <div>
        <p class="text-xs uppercase tracking-[0.16em] text-[#8a6a52]">${escapeHtml(lead.source)}</p>
        <h3 class="font-display text-3xl">${escapeHtml(lead.name)}</h3>
        <p class="text-sm text-[#6d6256]">${escapeHtml(lead.email || "No email")} · ${escapeHtml(lead.phone || "No phone")}</p>
      </div>
      <button id="close-drawer" class="rounded-full border px-3 py-1 text-sm">Close</button>
    </div>
    <div class="mt-4 flex flex-wrap gap-2">${scoreChip(lead.score)}<span class="rounded-full bg-[#efe7db] px-2 py-0.5 text-xs">${escapeHtml(stageLabel[lead.stage] || lead.stage)}</span></div>
    <p class="mt-3 text-sm">${escapeHtml(lead.score_rationale || "Not scored yet.")}</p>
    <dl class="mt-4 grid grid-cols-2 gap-2 text-sm">
      <div><dt class="text-[#8a6a52]">Project</dt><dd>${escapeHtml(lead.project_type || "—")}</dd></div>
      <div><dt class="text-[#8a6a52]">Budget</dt><dd>${escapeHtml(lead.budget_range || "—")}</dd></div>
      <div><dt class="text-[#8a6a52]">Timeline</dt><dd>${escapeHtml(lead.timeline || "—")}</dd></div>
      <div><dt class="text-[#8a6a52]">Location</dt><dd>${escapeHtml([lead.city, lead.zip].filter(Boolean).join(" ") || "—")}</dd></div>
    </dl>
    <p class="mt-3 text-sm">${escapeHtml(lead.scope || "")}</p>
    ${booking ? `<p class="mt-3 text-sm">Booking: <a class="underline" href="${escapeHtml(booking)}" target="_blank" rel="noreferrer">${escapeHtml(booking)}</a></p>` : ""}
    <label class="mt-4 block text-sm">Stage
      <select id="stage-select" class="mt-1 w-full rounded-xl border border-[#e4d8c6] px-3 py-2">
        ${state.data.stages.map((stage) => `<option value="${escapeHtml(stage)}" ${stage === lead.stage ? "selected" : ""}>${escapeHtml(stageLabel[stage] || stage)}</option>`).join("")}
      </select>
    </label>
    <h4 class="mt-6 font-display text-xl">Conversation</h4>
    <div class="mt-2 space-y-2">
      ${detail.messages.map((msg) => `
        <div class="rounded-xl ${msg.direction === "inbound" ? "bg-[#f6f1e8]" : "bg-[#e7efe9]"} p-3 text-sm">
          <p class="text-xs uppercase tracking-wide text-[#8a6a52]">${escapeHtml(msg.direction)} · ${escapeHtml(msg.channel)}</p>
          <p class="mt-1 whitespace-pre-wrap">${escapeHtml(msg.body)}</p>
        </div>
      `).join("")}
    </div>
    <h4 class="mt-6 font-display text-xl">Estimates</h4>
    <div class="mt-2 space-y-2 text-sm">
      ${detail.estimates.map((est) => `<a class="block underline" href="/api/estimates/${encodeURIComponent(est.id)}/pdf" target="_blank">${escapeHtml(est.number)} · ${escapeHtml(money(est.total_cents))}</a>`).join("") || "<p>None yet.</p>"}
    </div>
  `;
  document.getElementById("close-drawer").onclick = () => drawer.classList.add("hidden");
  document.getElementById("stage-select").onchange = async (event) => {
    await api(`/api/leads/${encodeURIComponent(id)}/stage`, { method: "POST", body: JSON.stringify({ stage: event.target.value }) });
    await load();
    await openLead(id);
  };
}

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.view = btn.dataset.view;
    render();
  });
});

document.getElementById("reset-demo").addEventListener("click", async () => {
  await api("/api/demo/reset", { method: "POST", body: "{}" });
  await load();
});

document.getElementById("view").addEventListener("click", async (event) => {
  const card = event.target.closest("[data-lead]");
  if (card) await openLead(card.dataset.lead);
  if (event.target.id === "run-digest") {
    const result = await api("/api/jobs/digest", { method: "POST", body: "{}" });
    await load();
    setStatus(result.items.length ? `Digest ready: ${result.items.length} call(s) for today.` : "Digest sent. No calls queued.");
  }
  if (event.target.id === "run-followups") {
    const result = await api("/api/jobs/follow-ups", { method: "POST", body: "{}" });
    await load();
    await loadEmailLog();
    const status = document.getElementById("job-status");
    if (status) status.textContent = `Sent ${result.sent} follow-up(s).`;
    setStatus(`Sent ${result.sent} follow-up(s).`);
  }
  if (event.target.id === "try-whatsapp") {
    const response = await fetch("/api/inbound/whatsapp", { method: "POST" });
    const payload = await response.json();
    document.getElementById("job-status").textContent = payload.error;
  }
});

document.getElementById("view").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (event.target.id === "estimate-form") {
    const form = event.target;
    const lines = [...form.querySelectorAll("[data-price]")]
      .map((input) => ({ priceItemId: input.dataset.price, quantity: Number(input.value) }))
      .filter((line) => line.quantity > 0);
    const photos = form.photos.value ? [form.photos.value] : [];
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
      link.className = "underline";
      link.href = `/api/estimates/${encodeURIComponent(result.id)}/pdf`;
      link.target = "_blank";
      link.rel = "noreferrer";
      link.textContent = "Open PDF";
      status.appendChild(link);
    }
    setStatus(`Estimate ${result.number} emailed and logged.`);
  }
  if (event.target.id === "email-form") {
    const data = Object.fromEntries(new FormData(event.target).entries());
    const result = await api("/api/demo/email", { method: "POST", body: JSON.stringify(data) });
    await load();
    const status = document.getElementById("email-status");
    if (status) status.textContent = `Captured ${result.lead.name} as ${result.lead.score || "unscored"}.`;
    setStatus(`Captured ${result.lead.name} from email.`);
  }
  if (event.target.id === "settings-form") {
    const data = Object.fromEntries(new FormData(event.target).entries());
    await api("/api/settings", { method: "POST", body: JSON.stringify(data) });
    document.getElementById("settings-status").textContent = "Saved.";
    await load();
  }
});

load().catch((error) => setStatus(error.message));
