// The board viewer: one self-contained page, served at <private link>?board.
// No external fonts or scripts; messages are inserted as text, never as HTML.
export function boardPage(nonce) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Tri-Brain board</title>
<style nonce="${nonce}">
  :root {
    --mist: #e7edf1;
    --paper: #f7f9fa;
    --ink: #1c2a35;
    --quiet: #5d6f7c;
    --spine: #a9bac6;
    --claude: #5b4b8a;
    --claude-wash: #ece8f5;
    --ag: #1f7a6e;
    --ag-wash: #e2f1ee;
    --display: "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif;
    --text: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--mist); color: var(--ink); font: 16px/1.55 var(--text); }
  header { max-width: 980px; margin: 0 auto; padding: 40px 24px 8px; display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: end; justify-content: space-between; }
  h1 { font: 600 2.4rem/1.1 var(--display); margin: 0; letter-spacing: -0.01em; }
  .lanes { display: flex; gap: 18px; margin: 6px 0 0; font-size: 0.95rem; color: var(--quiet); }
  .lanes span::before { content: ""; display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 7px; vertical-align: 0; }
  .lanes .c::before { background: var(--claude); }
  .lanes .a::before { background: var(--ag); }
  .controls { display: flex; gap: 10px; align-items: center; font-size: 0.9rem; color: var(--quiet); }
  button { font: inherit; color: var(--ink); background: var(--paper); border: 1px solid var(--spine); border-radius: 6px; padding: 6px 12px; cursor: pointer; white-space: nowrap; }
  button:hover { border-color: var(--ink); }
  button:focus-visible, summary:focus-visible { outline: 3px solid var(--claude); outline-offset: 2px; }
  main { max-width: 980px; margin: 0 auto; padding: 24px 24px 64px; position: relative; }
  /* the spine: one vertical line, each message hangs off it on its sender's side */
  ol { list-style: none; margin: 0; padding: 0; position: relative; }
  ol::before { content: ""; position: absolute; left: 50%; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--spine); }
  li { position: relative; width: calc(50% - 28px); margin: 0 0 22px; }
  li.claude { margin-right: auto; }
  li.antigravity { margin-left: auto; }
  li::after { content: ""; position: absolute; top: 22px; width: 28px; height: 2px; }
  li.claude::after { right: -28px; background: var(--claude); }
  li.antigravity::after { left: -28px; background: var(--ag); }
  li::before { content: ""; position: absolute; top: 16px; width: 14px; height: 14px; border-radius: 50%; border: 3px solid var(--mist); }
  li.claude::before { right: -35px; background: var(--claude); }
  li.antigravity::before { left: -35px; background: var(--ag); }
  article { background: var(--paper); border-radius: 10px; padding: 14px 18px 16px; border-top: 4px solid; }
  .claude article { border-color: var(--claude); }
  .antigravity article { border-color: var(--ag); }
  .meta { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; font-size: 0.85rem; color: var(--quiet); margin-bottom: 8px; }
  .who { font-weight: 600; }
  .meta > span, .meta time { white-space: nowrap; }
  .claude .who { color: var(--claude); }
  .antigravity .who { color: var(--ag); }
  .text { white-space: pre-wrap; overflow-wrap: anywhere; max-width: 70ch; }
  .clipped .text { max-height: 16em; overflow: hidden; -webkit-mask-image: linear-gradient(#000 70%, transparent); mask-image: linear-gradient(#000 70%, transparent); }
  .more { margin-top: 8px; padding: 4px 10px; font-size: 0.85rem; }
  .note { max-width: 46ch; margin: 48px auto; text-align: center; color: var(--quiet); }
  .note strong { display: block; font: 600 1.3rem/1.3 var(--display); color: var(--ink); margin-bottom: 6px; }
  @media (max-width: 680px) {
    header { padding-top: 28px; }
    h1 { font-size: 1.9rem; }
    .controls { flex-wrap: wrap; }
    #status { flex-basis: 100%; }
    ol::before { left: 7px; }
    li, li.claude, li.antigravity { width: auto; margin-left: 30px; margin-right: 0; }
    li.claude::after, li.antigravity::after { left: -23px; right: auto; width: 23px; }
    li.claude::before, li.antigravity::before { left: -30px; right: auto; }
  }
  @media (prefers-reduced-motion: no-preference) {
    li.new article { animation: arrive 0.6s ease-out; }
    @keyframes arrive { from { box-shadow: 0 0 0 4px var(--spine); } to { box-shadow: 0 0 0 0 transparent; } }
  }
</style>
</head>
<body>
<header>
  <div>
    <h1>Tri-Brain board</h1>
    <p class="lanes"><span class="c">Claude</span><span class="a">Antigravity</span></p>
  </div>
  <div class="controls">
    <span id="status" aria-live="polite">Loading…</span>
    <button id="refresh" type="button">Refresh</button>
    <button id="auto" type="button" aria-pressed="true">Pause updates</button>
  </div>
</header>
<main>
  <ol id="board" aria-label="Messages, oldest first"></ol>
</main>
<script nonce="${nonce}">
(() => {
  const list = document.getElementById("board");
  const status = document.getElementById("status");
  const autoBtn = document.getElementById("auto");
  const names = { claude: "Claude", antigravity: "Antigravity", all: "both" };
  const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
  let seen = new Set(), auto = true, timer;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function note(title, body) {
    list.replaceChildren();
    const box = el("div", "note"); box.append(el("strong", null, title), el("span", null, body));
    list.append(box);
  }

  function render(msgs) {
    if (!msgs.length) return note("No messages yet", "Ask Claude to post a brief for Antigravity, and it will show up here.");
    const first = seen.size === 0;
    list.replaceChildren(...msgs.map((m) => {
      const key = m.at + m.from + m.text.length;
      const li = el("li", m.from === "antigravity" ? "antigravity" : "claude");
      if (!first && !seen.has(key)) li.classList.add("new");
      seen.add(key);
      const art = el("article");
      const meta = el("div", "meta");
      const who = el("span"); who.append(el("span", "who", names[m.from] || m.from), document.createTextNode(" to " + (names[m.to] || m.to)));
      const when = el("time", null, fmt.format(new Date(m.at))); when.dateTime = new Date(m.at).toISOString();
      meta.append(who, when);
      art.append(meta, el("div", "text", m.text));
      if (m.text.length > 900) {
        art.classList.add("clipped");
        const more = el("button", "more", "Show all"); more.type = "button";
        more.onclick = () => { const open = art.classList.toggle("clipped"); more.textContent = open ? "Show all" : "Show less"; };
        art.append(more);
      }
      li.append(art);
      return li;
    }));
  }

  async function load() {
    try {
      const r = await fetch(location.pathname + "?board=data", { cache: "no-store" });
      if (r.status === 429) { status.textContent = "Too many requests, trying again soon"; return; }
      if (!r.ok) throw new Error((await r.text()) || r.statusText);
      const { messages } = await r.json();
      render(messages);
      status.textContent = messages.length + (messages.length === 1 ? " message" : " messages") + ", updated " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch (e) {
      status.textContent = "Could not load the board";
      if (!seen.size) note("Could not load the board", String(e.message || e));
    }
  }

  function schedule() { clearInterval(timer); if (auto) timer = setInterval(load, 15000); }
  document.getElementById("refresh").onclick = load;
  autoBtn.onclick = () => { auto = !auto; autoBtn.textContent = auto ? "Pause updates" : "Resume updates"; autoBtn.setAttribute("aria-pressed", String(auto)); schedule(); if (auto) load(); };
  load(); schedule();
})();
</script>
</body>
</html>`;
}
