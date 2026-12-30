(() => {
  const company = document.currentScript?.dataset.company || "our team";
  const safeCompany = String(company).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
  const root = document.createElement("div");
  root.innerHTML = `
    <button id="hb-chat-toggle" style="position:fixed;right:20px;bottom:20px;z-index:40;border:0;border-radius:999px;background:#24382e;color:#fff;padding:14px 18px;font:600 14px Outfit,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.18)">Chat with ${safeCompany}</button>
    <section id="hb-chat" hidden style="position:fixed;right:20px;bottom:78px;z-index:40;width:min(360px,calc(100vw - 32px));background:#fffdf9;border:1px solid #e4d8c6;border-radius:20px;overflow:hidden;font:14px Outfit,sans-serif;color:#1c1915">
      <header style="background:#24382e;color:#f6f1e8;padding:12px 14px">Project assistant</header>
      <form id="hb-identity" style="display:grid;gap:6px;padding:10px;border-bottom:1px solid #e4d8c6">
        <input id="hb-name" placeholder="Your name" style="border:1px solid #e4d8c6;border-radius:10px;padding:8px" />
        <input id="hb-email" placeholder="Email" style="border:1px solid #e4d8c6;border-radius:10px;padding:8px" />
        <button style="border:0;border-radius:10px;background:#c45c26;color:white;padding:8px">Start chat</button>
      </form>
      <div id="hb-log" style="height:240px;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:8px"></div>
      <form id="hb-form" style="display:flex;border-top:1px solid #e4d8c6">
        <input id="hb-input" placeholder="Kitchen in 78704…" style="flex:1;border:0;padding:12px;outline:none" />
        <button style="border:0;background:#c45c26;color:white;padding:0 14px">Send</button>
      </form>
    </section>
  `;
  document.body.appendChild(root);

  const panel = document.getElementById("hb-chat");
  const log = document.getElementById("hb-log");
  const toggle = document.getElementById("hb-chat-toggle");
  let leadId = null;
  let chatToken = null;

  function add(text, mine) {
    const bubble = document.createElement("div");
    bubble.textContent = text;
    bubble.style.cssText = `max-width:85%;padding:8px 10px;border-radius:12px;${mine ? "align-self:flex-end;background:#f3e6d8" : "align-self:flex-start;background:#eef3ef"}`;
    log.appendChild(bubble);
    log.scrollTop = log.scrollHeight;
  }

  toggle.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
  });

  document.getElementById("hb-identity").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (leadId) return;
    const response = await fetch("/api/public/chat/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: document.getElementById("hb-name").value,
        email: document.getElementById("hb-email").value,
      }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.leadId) {
      add(payload.error || "Could not start the chat.", false);
      return;
    }
    leadId = payload.leadId;
    chatToken = payload.chatToken;
    document.getElementById("hb-identity").style.display = "none";
    add(payload.reply, false);
  });

  document.getElementById("hb-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = document.getElementById("hb-input");
    const message = input.value.trim();
    if (!message || !leadId) return;
    add(message, true);
    input.value = "";
    const response = await fetch("/api/public/chat/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leadId, chatToken, message }),
    });
    const payload = await response.json();
    add(payload.reply || payload.error || "Something went wrong.", false);
  });
})();
