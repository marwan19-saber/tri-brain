// The board viewer: one self-contained page, served at <private link>?board.
// Two views of the same messages: an animated handoff graph and a two-lane timeline.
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
  header { max-width: 1100px; margin: 0 auto; padding: 36px 24px 8px; display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: end; justify-content: space-between; }
  h1 { font: 600 2.4rem/1.1 var(--display); margin: 0; letter-spacing: -0.01em; }
  .summary { margin: 8px 0 0; color: var(--quiet); font-size: 0.95rem; }
  .turn { display: inline-block; margin-left: 10px; padding: 2px 10px; border-radius: 999px; color: #fff; font-weight: 600; font-size: 0.85rem; }
  .turn.claude { background: var(--claude); }
  .turn.antigravity { background: var(--ag); }
  .controls { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; font-size: 0.9rem; color: var(--quiet); }
  .views { display: inline-flex; border: 1px solid var(--spine); border-radius: 7px; overflow: hidden; }
  .views button { border: 0; border-radius: 0; }
  .views button[aria-pressed="true"] { background: var(--ink); color: var(--paper); }
  button { font: inherit; color: var(--ink); background: var(--paper); border: 1px solid var(--spine); border-radius: 6px; padding: 6px 12px; cursor: pointer; white-space: nowrap; }
  button:hover { border-color: var(--ink); }
  button:focus-visible, .node:focus-visible { outline: 3px solid var(--claude); outline-offset: 2px; }
  .node:focus:not(:focus-visible) { outline: none; }
  main { max-width: 1100px; margin: 0 auto; padding: 20px 24px 64px; position: relative; }
  [hidden] { display: none !important; }

  /* graph view */
  .graph-wrap { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 24px; align-items: start; }
  svg { width: 100%; height: auto; display: block; overflow: visible; }
  .lane { stroke-width: 2; stroke-dasharray: 2 7; stroke-linecap: round; }
  .hub-ring { fill: none; stroke-width: 2; opacity: 0; transform-box: fill-box; transform-origin: center; }
  .hub text { font: 600 18px var(--display); fill: var(--ink); text-anchor: middle; }
  .hub .count { font: 13px var(--text); fill: var(--quiet); }
  .edge { fill: none; stroke: var(--spine); stroke-width: 2; }
  .edge.last { stroke-width: 2.5; stroke-dasharray: 8 8; }
  .edge.to-claude.last { stroke: var(--claude); }
  .edge.to-antigravity.last { stroke: var(--ag); }
  .node { cursor: pointer; }
  .node rect { fill: var(--paper); stroke-width: 2; }
  .node.claude rect { stroke: var(--claude); }
  .node.antigravity rect { stroke: var(--ag); }
  .node.selected rect { stroke-width: 4; }
  .node:hover rect { filter: brightness(0.97); }
  .node .step { font: 600 13px var(--text); fill: #fff; text-anchor: middle; }
  .node.claude .badge { fill: var(--claude); }
  .node.antigravity .badge { fill: var(--ag); }
  .node .when { font: 12px var(--text); fill: var(--quiet); }
  .node .line { font: 14px var(--text); fill: var(--ink); }
  .spark.to-claude { fill: var(--claude); }
  .spark.to-antigravity { fill: var(--ag); }
  aside { position: sticky; top: 16px; background: var(--paper); border-radius: 10px; padding: 16px 18px; border-top: 4px solid var(--spine); max-height: calc(100vh - 32px); overflow: auto; }
  aside.claude { border-color: var(--claude); }
  aside.antigravity { border-color: var(--ag); }
  aside h2 { font: 600 1.15rem/1.3 var(--display); margin: 0 0 4px; }
  aside .meta { font-size: 0.85rem; color: var(--quiet); margin: 0 0 10px; }

  /* timeline view: one vertical line, each message hangs off it on its sender's side */
  ol { list-style: none; margin: 0 auto; padding: 0; position: relative; max-width: 980px; }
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
  .meta-row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; font-size: 0.85rem; color: var(--quiet); margin-bottom: 8px; }
  .meta-row > span, .meta-row time { white-space: nowrap; }
  .who { font-weight: 600; }
  .claude .who { color: var(--claude); }
  .antigravity .who { color: var(--ag); }
  .text { white-space: pre-wrap; overflow-wrap: anywhere; max-width: 70ch; }
  .clipped .text { max-height: 16em; overflow: hidden; -webkit-mask-image: linear-gradient(#000 70%, transparent); mask-image: linear-gradient(#000 70%, transparent); }
  .more { margin-top: 8px; padding: 4px 10px; font-size: 0.85rem; }
  .note { max-width: 46ch; margin: 48px auto; text-align: center; color: var(--quiet); }
  .note strong { display: block; font: 600 1.3rem/1.3 var(--display); color: var(--ink); margin-bottom: 6px; }

  @media (max-width: 900px) {
    .graph-wrap { grid-template-columns: 1fr; }
    aside { position: static; max-height: none; }
  }
  @media (max-width: 680px) {
    header { padding-top: 26px; }
    h1 { font-size: 1.9rem; }
    ol::before { left: 7px; }
    li, li.claude, li.antigravity { width: auto; margin-left: 30px; margin-right: 0; }
    li.claude::after, li.antigravity::after { left: -23px; right: auto; width: 23px; }
    li.claude::before, li.antigravity::before { left: -30px; right: auto; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .edge.last { animation: flow 1.2s linear infinite; }
    @keyframes flow { to { stroke-dashoffset: -16; } }
    .hub.waiting .hub-ring { animation: ping 2.2s ease-out infinite; }
    @keyframes ping { 0% { opacity: 0.7; transform: scale(1); } 100% { opacity: 0; transform: scale(1.6); } }
    .node.new rect, li.new article { animation: arrive 0.8s ease-out; }
    @keyframes arrive { from { opacity: 0; } to { opacity: 1; } }
  }
</style>
</head>
<body>
<header>
  <div>
    <h1>Tri-Brain board</h1>
    <p class="summary"><span id="summary">Loading…</span><span id="turn" class="turn" hidden></span></p>
  </div>
  <div class="controls">
    <span class="views" role="group" aria-label="View">
      <button id="v-graph" type="button" aria-pressed="true">Graph</button>
      <button id="v-time" type="button" aria-pressed="false">Timeline</button>
    </span>
    <span id="status" aria-live="polite"></span>
    <button id="refresh" type="button">Refresh</button>
    <button id="auto" type="button" aria-pressed="true">Pause updates</button>
  </div>
</header>
<main>
  <div id="graph" class="graph-wrap">
    <svg id="svg" role="img" aria-label="Handoffs between Claude and Antigravity"></svg>
    <aside id="detail" aria-live="polite"></aside>
  </div>
  <ol id="timeline" aria-label="Messages, oldest first" hidden></ol>
</main>
<script nonce="${nonce}">
(() => {
  const $ = (id) => document.getElementById(id);
  const SVG = "http://www.w3.org/2000/svg";
  const names = { claude: "Claude", antigravity: "Antigravity", all: "both" };
  const side = (m) => (m.from === "antigravity" ? "antigravity" : "claude");
  const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
  const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let msgs = [], seen = new Set(), selected = -1, auto = true, timer;
  let view = matchMedia("(max-width: 680px)").matches ? "time" : "graph";

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const sv = (tag, attrs = {}, text) => { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  const keyOf = (m) => m.at + m.from + m.text.length;

  // wrap a message preview into at most two short lines for a graph node
  function preview(text, width = 34) {
    const words = text.replace(/\\s+/g, " ").trim().split(" ");
    const lines = [""];
    for (const w of words) {
      const cur = lines[lines.length - 1];
      if ((cur + " " + w).trim().length <= width) lines[lines.length - 1] = (cur + " " + w).trim();
      else if (lines.length < 2) lines.push(w.slice(0, width));
      else { lines[1] = lines[1].slice(0, width - 1) + "…"; break; }
    }
    return lines;
  }

  function header() {
    const c = msgs.filter((m) => side(m) === "claude").length, a = msgs.length - c;
    $("summary").textContent = msgs.length ? c + " from Claude, " + a + " from Antigravity" : "No messages yet";
    const turn = $("turn"), last = msgs[msgs.length - 1];
    if (last && last.to !== "all") {
      turn.hidden = false; turn.className = "turn " + last.to;
      turn.textContent = names[last.to] + "'s turn";
    } else turn.hidden = true;
  }

  function showDetail(i) {
    selected = i;
    const d = $("detail"), m = msgs[i];
    d.replaceChildren();
    if (!m) {
      d.className = "";
      d.append(el("h2", null, "No messages yet"), el("p", "meta", "Ask Claude to post a brief for Antigravity, and it will show up here."));
      return;
    }
    d.className = side(m);
    d.append(el("h2", null, "Message " + (i + 1) + ": " + names[side(m)] + " to " + (names[m.to] || m.to)), el("p", "meta", fmt.format(new Date(m.at))), el("div", "text", m.text));
    document.querySelectorAll(".node").forEach((n) => n.classList.toggle("selected", Number(n.dataset.i) === i));
  }

  function drawGraph(fresh) {
    const svg = $("svg"), W = 760, X = { claude: 200, antigravity: 560 }, top = 60, gap = 124, first = 196;
    const H = msgs.length ? first + (msgs.length - 1) * gap + 80 : 200;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.replaceChildren();
    const last = msgs[msgs.length - 1];
    for (const who of ["claude", "antigravity"]) {
      svg.append(sv("line", { class: "lane", x1: X[who], y1: top + 72, x2: X[who], y2: H - 20, stroke: who === "claude" ? "var(--claude)" : "var(--ag)" }));
    }
    // handoff arrows: each message leads to the next one
    msgs.forEach((m, i) => {
      if (i === 0) return;
      const p = msgs[i - 1], x1 = X[side(p)], y1 = first + (i - 1) * gap + 39, x2 = X[side(m)], y2 = first + i * gap - 39;
      const d = "M" + x1 + " " + y1 + " C" + x1 + " " + (y1 + 46) + " " + x2 + " " + (y2 - 46) + " " + x2 + " " + y2;
      const isLast = i === msgs.length - 1;
      svg.append(sv("path", { d, class: "edge to-" + side(m) + (isLast ? " last" : ""), id: isLast ? "last-edge" : "edge-" + i }));
      if (isLast && !reduced) {
        const dot = sv("circle", { class: "spark to-" + side(m), r: 5 });
        const mo = sv("animateMotion", { dur: "1.8s", repeatCount: "indefinite" });
        mo.append(sv("mpath", { href: "#last-edge" }));
        dot.append(mo);
        svg.append(dot);
      }
    });
    // the two agents; the one whose turn it is pulses
    for (const who of ["claude", "antigravity"]) {
      const color = who === "claude" ? "var(--claude)" : "var(--ag)";
      const g = sv("g", { class: "hub" + (last && last.to === who ? " waiting" : "") });
      const pill = { x: X[who] - 80, y: top - 28, width: 160, height: 56, rx: 28 };
      g.append(sv("rect", { ...pill, class: "hub-ring", stroke: color }));
      g.append(sv("rect", { ...pill, fill: who === "claude" ? "var(--claude-wash)" : "var(--ag-wash)", stroke: color, "stroke-width": 3 }));
      g.append(sv("text", { x: X[who], y: top + 6 }, names[who]));
      const n = msgs.filter((m) => side(m) === who).length;
      g.append(sv("text", { class: "count", x: X[who], y: top + 56 }, n + (n === 1 ? " message" : " messages")));
      svg.append(g);
    }
    // message nodes, numbered in the order they were posted
    msgs.forEach((m, i) => {
      const s = side(m), cx = X[s], cy = first + i * gap, w = 320, h = 78, x0 = cx - w / 2;
      const g = sv("g", { class: "node " + s + (fresh.has(i) ? " new" : ""), tabindex: 0, role: "button", "data-i": i, "aria-label": "Message " + (i + 1) + " from " + names[s] });
      g.append(sv("rect", { x: x0, y: cy - h / 2, width: w, height: h, rx: 10 }));
      g.append(sv("circle", { class: "badge", cx: x0 + 24, cy: cy - 16, r: 13 }));
      g.append(sv("text", { class: "step", x: x0 + 24, y: cy - 12 }, String(i + 1)));
      g.append(sv("text", { class: "when", x: x0 + 46, y: cy - 12 }, time.format(new Date(m.at)) + ", to " + (names[m.to] || m.to)));
      preview(m.text).forEach((line, k) => g.append(sv("text", { class: "line", x: x0 + 14, y: cy + 12 + k * 18 }, line)));
      g.addEventListener("click", () => showDetail(i));
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showDetail(i); } });
      svg.append(g);
    });
    showDetail(selected >= 0 && selected < msgs.length ? selected : msgs.length - 1);
  }

  function drawTimeline(fresh) {
    const list = $("timeline");
    if (!msgs.length) {
      const box = el("div", "note");
      box.append(el("strong", null, "No messages yet"), el("span", null, "Ask Claude to post a brief for Antigravity, and it will show up here."));
      return list.replaceChildren(box);
    }
    list.replaceChildren(...msgs.map((m, i) => {
      const li = el("li", side(m) + (fresh.has(i) ? " new" : ""));
      const art = el("article"), meta = el("div", "meta-row");
      const who = el("span");
      who.append(el("span", "who", names[side(m)]), document.createTextNode(" to " + (names[m.to] || m.to)));
      const when = el("time", null, fmt.format(new Date(m.at)));
      when.dateTime = new Date(m.at).toISOString();
      meta.append(who, when);
      art.append(meta, el("div", "text", m.text));
      if (m.text.length > 900) {
        art.classList.add("clipped");
        const more = el("button", "more", "Show all");
        more.type = "button";
        more.onclick = () => { const open = art.classList.toggle("clipped"); more.textContent = open ? "Show all" : "Show less"; };
        art.append(more);
      }
      li.append(art);
      return li;
    }));
  }

  function render() {
    const fresh = new Set();
    if (seen.size) msgs.forEach((m, i) => { if (!seen.has(keyOf(m))) fresh.add(i); });
    msgs.forEach((m) => seen.add(keyOf(m)));
    header();
    $("graph").hidden = view !== "graph";
    $("timeline").hidden = view !== "time";
    $("v-graph").setAttribute("aria-pressed", String(view === "graph"));
    $("v-time").setAttribute("aria-pressed", String(view === "time"));
    if (view === "graph") drawGraph(fresh); else drawTimeline(fresh);
  }

  async function load() {
    try {
      const r = await fetch(location.pathname + "?board=data", { cache: "no-store" });
      if (r.status === 429) { $("status").textContent = "Too many requests, trying again soon"; return; }
      if (!r.ok) throw new Error((await r.text()) || r.statusText);
      msgs = (await r.json()).messages;
      render();
      $("status").textContent = "Updated " + time.format(new Date());
    } catch (e) {
      $("status").textContent = "Could not load the board: " + (e.message || e);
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
    schedule();
    if (auto) load();
  };
  load();
  schedule();
})();
</script>
</body>
</html>`;
}
