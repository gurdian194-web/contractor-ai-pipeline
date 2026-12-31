(() => {
  const company = document.currentScript?.dataset.company || "our team";
  const safeCompany = String(company).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));

  // The widget carries its own styles so it looks the same on any host page.
  const css = `
#hb-chat-toggle{position:fixed;right:20px;bottom:20px;z-index:45;display:inline-flex;align-items:center;gap:10px;height:52px;padding:0 20px 0 16px;border:1px solid #ff5b1f;background:#ff5b1f;color:#160700;font:600 14px "IBM Plex Sans",system-ui,sans-serif;border-radius:3px;cursor:pointer;box-shadow:0 18px 40px -16px rgba(255,91,31,.6);transition:transform 140ms cubic-bezier(.22,1,.36,1),background 150ms ease}
#hb-chat-toggle:hover{background:#ff7a45}
#hb-chat-toggle:active{transform:scale(.97)}
#hb-chat-toggle:focus-visible{outline:2px solid #fff;outline-offset:3px}
#hb-chat-toggle svg{width:18px;height:18px}
#hb-chat-toggle .hb-dot{width:8px;height:8px;background:#160700;border-radius:99px;animation:hbPulse 2.2s ease-out infinite}
#hb-chat{position:fixed;right:20px;bottom:84px;z-index:45;width:min(380px,calc(100vw - 24px));max-height:min(600px,calc(100dvh - 110px));display:flex;flex-direction:column;background:#0f1b2b;color:#eaf1f8;border:1px solid rgba(170,205,255,.22);font:14px/1.45 "IBM Plex Sans",system-ui,sans-serif;box-shadow:0 40px 100px -30px rgba(0,0,0,.8);transform-origin:100% 100%;animation:hbOpen 320ms cubic-bezier(.22,1,.36,1) both}
#hb-chat[hidden]{display:none}
#hb-chat *{box-sizing:border-box}
#hb-chat .hb-head{display:flex;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid rgba(170,205,255,.14)}
#hb-chat .hb-t{font:800 21px/1 "Big Shoulders Display",system-ui,sans-serif;text-transform:uppercase;letter-spacing:.02em}
#hb-chat .hb-s{display:flex;align-items:center;gap:6px;font:10.5px "IBM Plex Mono",monospace;letter-spacing:.08em;text-transform:uppercase;color:#8397ad;margin-top:4px}
#hb-chat .hb-s i{width:6px;height:6px;border-radius:99px;background:#3ddc97}
#hb-chat .hb-x{margin-left:auto;width:32px;height:32px;display:grid;place-items:center;border:0;background:transparent;color:#b9c7d6;cursor:pointer}
#hb-chat .hb-x:hover{color:#fff}
#hb-chat .hb-x svg{width:16px;height:16px}
#hb-identity{display:grid;gap:8px;padding:14px 16px;border-bottom:1px solid rgba(170,205,255,.14)}
#hb-identity p{margin:0 0 2px;color:#b9c7d6;font-size:13px}
#hb-chat input{width:100%;border:1px solid rgba(170,205,255,.22);background:#0a1320;color:#eaf1f8;padding:10px 12px;font:inherit;border-radius:3px}
#hb-chat input::placeholder{color:#566b82}
#hb-chat input:focus{outline:none;border-color:#ff5b1f;box-shadow:0 0 0 3px rgba(255,91,31,.18)}
#hb-identity button{height:42px;border:0;background:#ff5b1f;color:#160700;font:600 14px "IBM Plex Sans",system-ui,sans-serif;border-radius:3px;cursor:pointer}
#hb-identity button:hover{background:#ff7a45}
#hb-identity button[disabled]{opacity:.55}
#hb-log{flex:1;min-height:210px;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:8px}
#hb-log .hb-msg{max-width:86%;padding:9px 12px;font-size:13.5px;white-space:pre-wrap;animation:hbMsg 260ms cubic-bezier(.22,1,.36,1) both}
#hb-log .hb-bot{align-self:flex-start;background:#15243a}
#hb-log .hb-me{align-self:flex-end;background:rgba(255,91,31,.16)}
#hb-log .hb-err{align-self:flex-start;background:rgba(255,90,95,.13);color:#ffb4b6}
#hb-log .hb-typing{align-self:flex-start;display:inline-flex;gap:4px;padding:12px;background:#15243a}
#hb-log .hb-typing i{width:6px;height:6px;border-radius:99px;background:#8397ad;animation:hbDot 1s ease-in-out infinite}
#hb-log .hb-typing i:nth-child(2){animation-delay:150ms}
#hb-log .hb-typing i:nth-child(3){animation-delay:300ms}
#hb-log .hb-empty{margin:auto;text-align:center;color:#566b82;font-size:12.5px;max-width:28ch}
#hb-form{display:flex;border-top:1px solid rgba(170,205,255,.14)}
#hb-form input{border:0;border-radius:0;background:transparent;padding:14px 16px}
#hb-form input:focus{box-shadow:none}
#hb-form button{width:54px;flex:none;display:grid;place-items:center;border:0;background:#ff5b1f;color:#160700;cursor:pointer}
#hb-form button[disabled]{opacity:.4;cursor:default}
#hb-form svg{width:18px;height:18px}
@keyframes hbPulse{0%{box-shadow:0 0 0 0 rgba(22,7,0,.5)}70%,100%{box-shadow:0 0 0 7px rgba(22,7,0,0)}}
@keyframes hbOpen{from{opacity:0;transform:translateY(10px) scale(.97)}}
@keyframes hbMsg{from{opacity:0;transform:translateY(6px)}}
@keyframes hbDot{0%,100%{opacity:.3;transform:translateY(0)}50%{opacity:1;transform:translateY(-3px)}}
@media (max-width:640px){#hb-chat{right:12px;left:12px;width:auto;bottom:76px}#hb-chat-toggle{right:12px;bottom:12px}}
@media (prefers-reduced-motion:reduce){#hb-chat,#hb-log .hb-msg,#hb-chat-toggle .hb-dot,#hb-log .hb-typing i{animation:none}}
`;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true">${d}</svg>`;

  const root = document.createElement("div");
  root.innerHTML = `
    <button id="hb-chat-toggle" type="button" aria-expanded="false" aria-controls="hb-chat"><span class="hb-dot"></span>Chat with ${safeCompany}</button>
    <section id="hb-chat" hidden role="dialog" aria-label="Project assistant">
      <div class="hb-head">
        <div>
          <div class="hb-t">Project assistant</div>
          <div class="hb-s"><i></i>${safeCompany} · project questions</div>
        </div>
        <button class="hb-x" type="button" aria-label="Close chat">${svg('<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>')}</button>
      </div>
      <form id="hb-identity">
        <p>Two details first, so the crew can follow up.</p>
        <input id="hb-name" placeholder="Your name" autocomplete="name" aria-label="Your name" />
        <input id="hb-email" type="email" placeholder="Email" autocomplete="email" aria-label="Email" />
        <button type="submit">Start chat</button>
      </form>
      <div id="hb-log" aria-live="polite"><p class="hb-empty">Ask about kitchens, baths, additions, timelines or a free site visit.</p></div>
      <form id="hb-form">
        <input id="hb-input" placeholder="Kitchen in 78704…" aria-label="Message" autocomplete="off" />
        <button type="submit" aria-label="Send">${svg('<path d="M4 12h12"/><path d="m12 6 6 6-6 6"/>')}</button>
      </form>
    </section>
  `;
  document.body.appendChild(root);

  const panel = document.getElementById("hb-chat");
  const log = document.getElementById("hb-log");
  const toggle = document.getElementById("hb-chat-toggle");
  const sendButton = document.querySelector("#hb-form button");
  let leadId = null;
  let chatToken = null;

  function add(text, mine, kind) {
    log.querySelector(".hb-empty")?.remove();
    const bubble = document.createElement("div");
    bubble.textContent = text;
    bubble.className = `hb-msg ${kind === "error" ? "hb-err" : mine ? "hb-me" : "hb-bot"}`;
    log.appendChild(bubble);
    log.scrollTop = log.scrollHeight;
  }

  function typing(on) {
    log.querySelector(".hb-typing")?.remove();
    if (!on) return;
    const dots = document.createElement("div");
    dots.className = "hb-typing";
    dots.setAttribute("aria-label", "Assistant is typing");
    dots.innerHTML = "<i></i><i></i><i></i>";
    log.appendChild(dots);
    log.scrollTop = log.scrollHeight;
  }

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) (leadId ? document.getElementById("hb-input") : document.getElementById("hb-name")).focus();
  }

  toggle.addEventListener("click", () => setOpen(panel.hidden));
  panel.querySelector(".hb-x").addEventListener("click", () => { setOpen(false); toggle.focus(); });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) { setOpen(false); toggle.focus(); }
  });

  document.getElementById("hb-identity").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (leadId) return;
    const startButton = event.target.querySelector("button");
    startButton.disabled = true;
    typing(true);
    try {
      const response = await fetch("/api/public/chat/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: document.getElementById("hb-name").value,
          email: document.getElementById("hb-email").value,
        }),
      });
      const payload = await response.json();
      typing(false);
      if (!response.ok || !payload.leadId) {
        add(payload.error || "Could not start the chat.", false, "error");
        return;
      }
      leadId = payload.leadId;
      chatToken = payload.chatToken;
      document.getElementById("hb-identity").style.display = "none";
      add(payload.reply, false);
      document.getElementById("hb-input").focus();
    } catch {
      typing(false);
      add("Could not start the chat.", false, "error");
    } finally {
      startButton.disabled = false;
    }
  });

  document.getElementById("hb-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = document.getElementById("hb-input");
    const message = input.value.trim();
    if (!message || !leadId) return;
    add(message, true);
    input.value = "";
    sendButton.disabled = true;
    typing(true);
    try {
      const response = await fetch("/api/public/chat/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId, chatToken, message }),
      });
      const payload = await response.json();
      typing(false);
      if (payload.reply) add(payload.reply, false);
      else add(payload.error || "Something went wrong.", false, "error");
    } catch {
      typing(false);
      add("Something went wrong.", false, "error");
    } finally {
      sendButton.disabled = false;
    }
  });
})();
