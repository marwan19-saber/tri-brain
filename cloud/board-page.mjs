// The board viewer: one self-contained page, served at <private link>?board.
// A relay map of the Claude, Antigravity and OpenRouter handoffs (graph) plus a plain timeline.
// No external fonts or scripts; messages are inserted as text, never as HTML.
export function boardPage(nonce) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="color-scheme" content="dark">
<title>Tri-Brain board</title>
<style nonce="${nonce}">
  :root {
    --night: #151b3a;
    --deep: #0f1430;
    --panel: #1d2550;
    --line: #34407a;
    --text: #e8ecff;
    --quiet: #9aa6d6;
    --claude: #b8a6ff;
    --ag: #5ee6c8;
    --or: #ffb870;
    --display: "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif;
    --sans: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }
  * { box-sizing: border-box; }
  html { background: var(--deep); }
  body {
    margin: 0; color: var(--text); font: 16px/1.55 var(--sans); min-height: 100vh;
    background:
      radial-gradient(circle at 1px 1px, rgba(154, 166, 214, 0.13) 1px, transparent 1.5px) 0 0 / 26px 26px,
      radial-gradient(ellipse at 20% -10%, #26306a 0%, var(--night) 45%, var(--deep) 100%);
  }
  .wrap { max-width: 1240px; margin: 0 auto; padding: 0 24px; }
  header { padding: 34px 0 18px; display: flex; flex-wrap: wrap; gap: 16px 28px; align-items: center; justify-content: space-between; }
  h1 { font: 600 2.3rem/1.1 var(--display); margin: 0; }
  h1 small { display: block; font: 15px/1.4 var(--sans); color: var(--quiet); margin-top: 6px; }
  .controls { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
  button { font: inherit; font-size: 0.92rem; color: var(--text); background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 7px 14px; cursor: pointer; white-space: nowrap; }
  button:hover { border-color: var(--quiet); }
  button:focus-visible, .node:focus-visible { outline: 3px solid var(--ag); outline-offset: 3px; }
  .node:focus:not(:focus-visible) { outline: none; }
  .views { display: inline-flex; border: 1px solid var(--line); border-radius: 9px; padding: 3px; background: var(--deep); }
  .views button { border: 0; background: transparent; color: var(--quiet); padding: 6px 14px; }
  .views button[aria-pressed="true"] { background: var(--panel); color: var(--text); }
  .live { display: inline-flex; align-items: center; gap: 8px; color: var(--quiet); font-size: 0.9rem; }
  .live::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--ag); }
  .live.paused::before { background: var(--line); }

  .stats { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 1px; background: var(--line); border: 1px solid var(--line); border-radius: 12px; overflow: hidden; margin-bottom: 22px; }
  .stat { background: var(--night); padding: 12px 16px; }
  .stat b { display: block; font: 600 1.35rem/1.2 var(--display); }
  .stat span { color: var(--quiet); font-size: 0.85rem; }
  .stat.turn-claude b { color: var(--claude); }
  .stat.turn-antigravity b { color: var(--ag); }
  .stat.turn-openrouter b { color: var(--or); }

  .stage { background: rgba(15, 20, 48, 0.55); border: 1px solid var(--line); border-radius: 16px; overflow-x: auto; overflow-y: hidden; scroll-behavior: smooth; }
  svg { display: block; }
  .lane { stroke-width: 1.5; stroke-dasharray: 3 9; stroke-linecap: round; opacity: 0.55; }
  .orb-core { stroke-width: 2; }
  .orb-halo { opacity: 0.18; }
  .orb text { font: 600 15px var(--display); fill: var(--text); text-anchor: middle; }
  .orb .count { font: 12px var(--sans); fill: var(--quiet); }
  .edge { fill: none; stroke-width: 2; opacity: 0.35; }
  .edge.recent { opacity: 0.9; }
  .node { cursor: pointer; }
  .node circle.dot { stroke-width: 2.5; fill: var(--deep); }
  .node.claude circle.dot { stroke: var(--claude); }
  .node.antigravity circle.dot { stroke: var(--ag); }
  .node.openrouter circle.dot { stroke: var(--or); }
  .node.selected circle.dot { stroke-width: 4; }
  .node.claude.selected circle.dot { fill: #2c2660; }
  .node.antigravity.selected circle.dot { fill: #143f45; }
  .node.openrouter.selected circle.dot { fill: #4a3420; }
  .node .num { font: 700 14px var(--sans); fill: var(--text); text-anchor: middle; }
  .node .when { font: 12px var(--sans); fill: var(--quiet); }
  .node .snip { font: 13px var(--sans); fill: var(--text); }
  .node .ring { fill: none; stroke-width: 2; opacity: 0; transform-box: fill-box; transform-origin: center; }

  .detail { margin-top: 22px; background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 20px 24px 22px; border-left: 5px solid var(--line); }
  .detail.claude { border-left-color: var(--claude); }
  .detail.antigravity { border-left-color: var(--ag); }
  .detail.openrouter { border-left-color: var(--or); }
  .detail h2 { font: 600 1.3rem/1.3 var(--display); margin: 0; }
  .detail .meta { color: var(--quiet); font-size: 0.88rem; margin: 4px 0 14px; }
  .text { white-space: pre-wrap; overflow-wrap: anywhere; max-width: 78ch; }

  ol { list-style: none; margin: 0 auto; padding: 0; max-width: 820px; }
  li { margin: 0 0 14px; background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 14px 18px 16px; border-left: 5px solid; }
  li.claude { border-left-color: var(--claude); margin-right: 60px; }
  li.antigravity { border-left-color: var(--ag); margin-left: 60px; }
  li.openrouter { border-left-color: var(--or); margin-left: 60px; }
  .meta-row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; font-size: 0.86rem; color: var(--quiet); margin-bottom: 6px; }
  .who { font-weight: 600; }
  .claude .who { color: var(--claude); }
  .antigravity .who { color: var(--ag); }
  .openrouter .who { color: var(--or); }
  .clipped .text { max-height: 15em; overflow: hidden; -webkit-mask-image: linear-gradient(#000 70%, transparent); mask-image: linear-gradient(#000 70%, transparent); }
  .more { margin-top: 8px; padding: 4px 10px; font-size: 0.85rem; }
  .empty { padding: 70px 24px; text-align: center; color: var(--quiet); }
  .empty strong { display: block; font: 600 1.4rem/1.3 var(--display); color: var(--text); margin-bottom: 6px; }
  footer { color: var(--quiet); font-size: 0.85rem; padding: 26px 0 40px; }
  [hidden] { display: none !important; }

  @media (max-width: 860px) {
    .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .stat:first-child { grid-column: span 2; }
  }
  @media (max-width: 640px) {
    .wrap { padding: 0 14px; }
    h1 { font-size: 1.9rem; }
    li.claude { margin-right: 18px; }
    li.antigravity, li.openrouter { margin-left: 18px; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .live:not(.paused)::before { animation: blink 2s ease-in-out infinite; }
    @keyframes blink { 50% { opacity: 0.3; } }
    .orb.waiting .orb-halo { animation: breathe 2.4s ease-in-out infinite; }
    @keyframes breathe { 50% { opacity: 0.42; } }
    .node.latest .ring { animation: ping 2.2s ease-out infinite; }
    @keyframes ping { 0% { opacity: 0.8; transform: scale(1); } 100% { opacity: 0; transform: scale(2.2); } }
    .node circle.dot { transform-box: fill-box; transform-origin: center; }
    .node.new circle.dot { animation: pop 0.7s ease-out; }
    @keyframes pop { from { transform: scale(0.3); } to { transform: scale(1); } }
  }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>Tri-Brain board<small>Claude, Antigravity and OpenRouter, passing work back and forth</small></h1>
    <div class="controls">
      <span class="views" role="group" aria-label="View">
        <button id="v-graph" type="button" aria-pressed="true">Relay map</button>
        <button id="v-time" type="button" aria-pressed="false">Timeline</button>
      </span>
      <button id="refresh" type="button">Refresh</button>
      <button id="auto" type="button" aria-pressed="true">Pause updates</button>
      <span id="live" class="live" aria-live="polite">Connecting</span>
    </div>
  </header>

  <section class="stats" aria-label="Summary">
    <div class="stat" id="s-turn"><b>…</b><span>Whose turn</span></div>
    <div class="stat"><b id="s-total">0</b><span>Messages</span></div>
    <div class="stat"><b id="s-hand">0</b><span>Handoffs</span></div>
    <div class="stat"><b id="s-reply">–</b><span>Typical reply time</span></div>
    <div class="stat"><b id="s-last">–</b><span>Last activity</span></div>
  </section>

  <main>
    <div id="graph">
      <div class="stage" id="stage"><svg id="svg" role="img" aria-label="Relay map of messages between Claude, Antigravity and OpenRouter"></svg></div>
      <section class="detail" id="detail" aria-live="polite"></section>
    </div>
    <ol id="timeline" aria-label="Messages, oldest first" hidden></ol>
  </main>
  <footer>Updates every 15 seconds. This address works like a password: keep it private.</footer>
</div>
<script nonce="${nonce}">
(() => {
  const $ = (id) => document.getElementById(id);
  const NS = "http://www.w3.org/2000/svg";
  const names = { claude: "Claude", antigravity: "Antigravity", "antigravity-agent": "Antigravity agent", openrouter: "OpenRouter", all: "everyone" };
  const color = { claude: "var(--claude)", antigravity: "var(--ag)", openrouter: "var(--or)" };
  const lanes = Object.keys(color);
  const laneOf = (who) => (who === "openrouter" ? who : String(who).startsWith("antigravity") ? "antigravity" : "claude");
  const side = (m) => laneOf(m.from);
  const full = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
  const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const narrow = matchMedia("(max-width: 640px)");
  let msgs = [], seen = new Set(), selected = -1, auto = true, timer, view = "graph";

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const sv = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  const keyOf = (m) => m.at + m.from + m.text.length;
  const ago = (t) => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? "just now" : s < 3600 ? Math.round(s / 60) + " min ago" : s < 86400 ? Math.round(s / 3600) + " h ago" : Math.round(s / 86400) + " d ago"; };
  const span = (ms) => { const m = Math.round(ms / 60000); return m < 1 ? "under 1 min" : m < 60 ? m + " min" : Math.round(m / 60) + " h"; };
  const short = (text, n) => { const t = text.replace(/\\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };

  function stats() {
    const last = msgs[msgs.length - 1];
    const turn = $("s-turn");
    turn.className = "stat" + (last && last.to !== "all" ? " turn-" + laneOf(last.to) : "");
    turn.firstElementChild.textContent = !last ? "Claude" : last.to === "all" ? "Either" : names[last.to];
    $("s-total").textContent = msgs.length;
    const gaps = [];
    msgs.forEach((m, i) => { if (i && side(m) !== side(msgs[i - 1])) gaps.push(m.at - msgs[i - 1].at); });
    $("s-hand").textContent = gaps.length;
    gaps.sort((a, b) => a - b);
    $("s-reply").textContent = gaps.length ? span(gaps[Math.floor(gaps.length / 2)]) : "–";
    $("s-last").textContent = last ? ago(last.at) : "–";
  }

  function detail(i) {
    selected = i;
    const d = $("detail"), m = msgs[i];
    d.replaceChildren();
    if (!m) { d.className = "detail"; d.append(el("h2", null, "Nothing here yet"), el("p", "meta", "Ask Claude to post a brief for Antigravity or OpenRouter. It shows up on this map as soon as it is posted.")); return; }
    d.className = "detail " + side(m);
    d.append(el("h2", null, "Message " + (i + 1) + ": " + (names[m.from] || m.from) + " to " + (names[m.to] || m.to)), el("p", "meta", full.format(new Date(m.at))), el("div", "text", m.text));
    document.querySelectorAll(".node").forEach((n) => n.classList.toggle("selected", Number(n.dataset.i) === i));
  }

  // Positions: wide screens flow left to right with one lane per agent; phones flow top to bottom.
  function layout() {
    const vertical = narrow.matches, n = msgs.length, step = vertical ? 96 : 150;
    if (vertical) {
      const W = Math.min(document.documentElement.clientWidth - 30, 420), lane = { claude: W * 0.17, antigravity: W * 0.5, openrouter: W * 0.83 };
      return { vertical, W, H: 170 + Math.max(n, 1) * step, orb: (w) => [lane[w], 62], at: (i, w) => [lane[w], 170 + i * step] };
    }
    const lane = { claude: 140, antigravity: 320, openrouter: 500 };
    return { vertical, W: Math.max(1100, 250 + n * step + 120), H: 610, orb: (w) => [90, lane[w]], at: (i, w) => [250 + i * step, lane[w]] };
  }

  function drawGraph(fresh) {
    const svg = $("svg"), L = layout(), last = msgs[msgs.length - 1];
    svg.setAttribute("viewBox", "0 0 " + L.W + " " + L.H);
    svg.setAttribute("width", L.W); svg.setAttribute("height", L.H);
    svg.replaceChildren();
    const defs = sv("defs");
    const glow = sv("filter", { id: "glow", x: "-50%", y: "-50%", width: "200%", height: "200%" });
    glow.append(sv("feGaussianBlur", { stdDeviation: 7, result: "b" }));
    const merge = sv("feMerge"); merge.append(sv("feMergeNode", { in: "b" }), sv("feMergeNode", { in: "SourceGraphic" }));
    glow.append(merge); defs.append(glow); svg.append(defs);

    for (const w of lanes) {
      const [ox, oy] = L.orb(w);
      svg.append(L.vertical ? sv("line", { class: "lane", x1: ox, y1: oy + 40, x2: ox, y2: L.H - 20, stroke: color[w] }) : sv("line", { class: "lane", x1: ox + 56, y1: oy, x2: L.W - 30, y2: oy, stroke: color[w] }));
    }
    // handoff edges, each message linked to the next; particles run along the latest few
    msgs.forEach((m, i) => {
      if (!i) return;
      const [x1, y1] = L.at(i - 1, side(msgs[i - 1])), [x2, y2] = L.at(i, side(m));
      const d = L.vertical
        ? "M" + x1 + " " + y1 + " C" + x1 + " " + (y1 + 50) + " " + x2 + " " + (y2 - 50) + " " + x2 + " " + y2
        : "M" + x1 + " " + y1 + " C" + (x1 + 70) + " " + y1 + " " + (x2 - 70) + " " + y2 + " " + x2 + " " + y2;
      const recent = i >= msgs.length - 4;
      svg.append(sv("path", { id: "e" + i, d, class: "edge" + (recent ? " recent" : ""), stroke: color[side(m)] }));
      if (recent && !reduced) {
        for (const delay of i === msgs.length - 1 ? [0, 0.9] : [0]) {
          const p = sv("circle", { r: i === msgs.length - 1 ? 4.5 : 3, fill: color[side(m)], filter: "url(#glow)" });
          const mo = sv("animateMotion", { dur: "1.8s", begin: delay + "s", repeatCount: "indefinite" });
          mo.append(sv("mpath", { href: "#e" + i })); p.append(mo); svg.append(p);
        }
      }
    });
    // the agents; the one whose turn it is breathes
    for (const w of lanes) {
      const [ox, oy] = L.orb(w), g = sv("g", { class: "orb" + (last && last.to !== "all" && laneOf(last.to) === w ? " waiting" : "") });
      g.append(sv("circle", { class: "orb-halo", cx: ox, cy: oy, r: L.vertical ? 50 : 62, fill: color[w], filter: "url(#glow)" }));
      g.append(sv("circle", { class: "orb-core", cx: ox, cy: oy, r: L.vertical ? 40 : 50, fill: "var(--deep)", stroke: color[w] }));
      g.append(sv("text", { x: ox, y: oy + 5 }, L.vertical ? { claude: "Claude", antigravity: "Antigr.", openrouter: "OpenR." }[w] : names[w]));
      const n = msgs.filter((m) => side(m) === w).length;
      g.append(sv("text", { class: "count", x: ox, y: L.vertical ? oy + 60 : oy + 76 }, n + " sent"));
      svg.append(g);
    }
    // message nodes, numbered in posting order, with a short preview
    msgs.forEach((m, i) => {
      const w = side(m), [x, y] = L.at(i, w), isLast = i === msgs.length - 1;
      const g = sv("g", { class: "node " + w + (fresh.has(i) ? " new" : "") + (isLast ? " latest" : ""), tabindex: 0, role: "button", "data-i": i, "aria-label": "Message " + (i + 1) + " from " + (names[m.from] || m.from) + ": " + short(m.text, 80) });
      g.append(sv("circle", { class: "ring", cx: x, cy: y, r: 22, stroke: color[w] }));
      g.append(sv("circle", { class: "dot", cx: x, cy: y, r: 22 }));
      g.append(sv("text", { class: "num", x, y: y + 5 }, String(i + 1)));
      if (L.vertical) {
        // phones: just the time, on the inner side of the node so it never runs off screen
        const tx = w === "openrouter" ? x - 30 : x + 30, anchor = w === "openrouter" ? "end" : "start";
        g.append(sv("text", { class: "when", x: tx, y: y - 26, "text-anchor": anchor }, clock.format(new Date(m.at))));
      } else {
        const ty = w === "claude" ? y - 56 : y + 44;
        g.append(sv("text", { class: "when", x, y: ty, "text-anchor": "middle" }, clock.format(new Date(m.at))));
        g.append(sv("text", { class: "snip", x, y: ty + 17, "text-anchor": "middle" }, short(m.text, 20)));
      }
      g.addEventListener("click", () => detail(i));
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); detail(i); } });
      svg.append(g);
    });
    if (!msgs.length) svg.append(sv("text", { x: L.W / 2, y: L.vertical ? L.H - 40 : L.H / 2 + 5, fill: "var(--quiet)", "text-anchor": "middle" }, "No messages yet"));
    detail(selected >= 0 && selected < msgs.length ? selected : msgs.length - 1);
    if (fresh.size || !seen.size) $("stage").scrollLeft = $("stage").scrollWidth;
  }

  function drawTimeline() {
    const list = $("timeline");
    if (!msgs.length) {
      const box = el("div", "empty"); box.append(el("strong", null, "Nothing here yet"), el("span", null, "Ask Claude to post a brief for Antigravity."));
      return list.replaceChildren(box);
    }
    list.replaceChildren(...msgs.map((m, i) => {
      const li = el("li", side(m)), meta = el("div", "meta-row"), who = el("span");
      who.append(el("span", "who", (i + 1) + ". " + (names[m.from] || m.from)), document.createTextNode(" to " + (names[m.to] || m.to)));
      const when = el("time", null, full.format(new Date(m.at))); when.dateTime = new Date(m.at).toISOString();
      meta.append(who, when);
      li.append(meta, el("div", "text", m.text));
      if (m.text.length > 900) {
        li.classList.add("clipped");
        const more = el("button", "more", "Show all"); more.type = "button";
        more.onclick = () => { const open = li.classList.toggle("clipped"); more.textContent = open ? "Show all" : "Show less"; };
        li.append(more);
      }
      return li;
    }));
  }

  function render() {
    const fresh = new Set();
    if (seen.size) msgs.forEach((m, i) => { if (!seen.has(keyOf(m))) fresh.add(i); });
    stats();
    $("graph").hidden = view !== "graph";
    $("timeline").hidden = view !== "time";
    $("v-graph").setAttribute("aria-pressed", String(view === "graph"));
    $("v-time").setAttribute("aria-pressed", String(view === "time"));
    if (view === "graph") drawGraph(fresh); else drawTimeline();
    msgs.forEach((m) => seen.add(keyOf(m)));
  }

  async function load() {
    try {
      const r = await fetch(location.pathname + "?board=data", { cache: "no-store" });
      if (r.status === 429) { $("live").textContent = "Busy, retrying soon"; return; }
      if (!r.ok) throw new Error((await r.text()) || r.statusText);
      msgs = (await r.json()).messages;
      render();
      $("live").textContent = auto ? "Live, updated " + clock.format(new Date()) : "Paused";
    } catch (e) {
      $("live").textContent = "Could not load the board: " + (e.message || e);
    }
  }

  function schedule() { clearInterval(timer); if (auto) timer = setInterval(load, 15000); }
  $("v-graph").onclick = () => { view = "graph"; render(); };
  $("v-time").onclick = () => { view = "time"; render(); };
  $("refresh").onclick = load;
  $("auto").onclick = () => {
    auto = !auto;
    $("auto").textContent = auto ? "Pause updates" : "Resume updates";
    $("auto").setAttribute("aria-pressed", String(auto));
    $("live").classList.toggle("paused", !auto);
    $("live").textContent = auto ? "Live" : "Paused";
    schedule(); if (auto) load();
  };
  narrow.addEventListener("change", () => { if (view === "graph") render(); });
  load(); schedule();
})();
</script>
</body>
</html>`;
}
