// Tri-Brain private online server (Vercel function): the same tools as the plugin's local
// helper, over MCP Streamable HTTP, for the Claude browser chat (as a custom connector).
// Only requests to /mcp/<ACCESS_TOKEN> are answered; everything else gets 404.
// GET /mcp/<ACCESS_TOKEN>?board opens the board viewer (when the server has a board).
// Secrets (set in the host, never in code): ACCESS_TOKEN, GEMINI_API_KEY, OPENROUTER_API_KEY.
// Optional: TRI_BRAIN_PRIVATE=true (private mode), RATE_LIMIT_PER_MINUTE (default 60).

import { createCore } from "../plugins/tri-brain/server/core.mjs";
import { boardPage, boardIcon } from "./board-page.mjs";

let core; // one per server instance, so the model list cache survives between requests
// shortcut: counts per running instance, not globally; enough to stop a leaked link from draining quotas fast.
let windowStart = 0, used = 0;
function overLimit(limit) {
  const now = Date.now();
  if (now - windowStart >= 60000) { windowStart = now; used = 0; }
  return ++used > limit;
}

function sameSecret(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// The secret link is in the URL, so the viewer is never cached, indexed or sent on as a referrer.
const PRIVATE = { "cache-control": "no-store", "referrer-policy": "no-referrer", "x-robots-tag": "noindex", "x-content-type-options": "nosniff" };

const ALERTS = `addEventListener("install", () => skipWaiting());
addEventListener("activate", (e) => e.waitUntil(clients.claim()));
addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window" }).then(async (all) => {
    if (!all.length) return clients.openWindow("?board");
    await all[0].focus();
    all[0].postMessage({ open: e.notification.data });
  }));
});
`;

async function boardView(request, view, board) {
  if (!board) return new Response("This server has no board. Connect a private Vercel Blob store to the project, then redeploy.", { status: 404, headers: PRIVATE });
  const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...PRIVATE, "content-type": "application/json" } });
  if (request.method === "POST") {
    // Other websites cannot use the person's open board: browsers always name the page a POST came from.
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return reply({ error: "Not allowed from another site." }, 403);
    try {
      if (view === "meter") return reply({ ok: await board.meter(await request.json()) });
      const { to, text, task, reply_to } = await request.json();
      return reply({ ok: await board.post({ to, text, task, reply_to }) });
    } catch (e) {
      return reply({ error: e.message }, 400);
    }
  }
  if (view === "data" || view === "usage") {
    try {
      return reply(await (view === "data" ? board.data(50) : board.usage()));
    } catch (e) {
      return new Response(`The board storage did not answer: ${e.message}`, { status: 502, headers: PRIVATE });
    }
  }
  // The board as an app: a manifest, its icon, and the small worker that phones need to show an alert.
  if (view === "manifest") {
    return new Response(JSON.stringify({
      id: "tri-brain-board", name: "Tri-Brain", short_name: "Tri-Brain", start_url: "?board", scope: new URL(request.url).pathname, display: "standalone", background_color: "#030712", theme_color: "#030712",
      icons: ["any", "maskable"].map((purpose) => ({ src: "?board=icon", sizes: "512x512", type: "image/png", purpose })),
    }), { headers: { ...PRIVATE, "content-type": "application/manifest+json" } });
  }
  if (view === "icon") return new Response(boardIcon(), { headers: { ...PRIVATE, "content-type": "image/png" } });
  if (view === "worker") return new Response(ALERTS, { headers: { ...PRIVATE, "content-type": "text/javascript" } });
  const nonce = crypto.randomUUID().replace(/-/g, "");
  return new Response(boardPage(nonce), {
    headers: {
      ...PRIVATE,
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; font-src data:; img-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    },
  });
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

export default {
  async fetch(request, env, extras = {}) {
    const parts = new URL(request.url).pathname.split("/").filter(Boolean);
    if (parts[0] === "api") parts.shift(); // Vercel serves functions under /api
    const [prefix, token, ...rest] = parts;
    if (prefix !== "mcp" || rest.length || !env.ACCESS_TOKEN || env.ACCESS_TOKEN.length < 32 || !sameSecret(token || "", env.ACCESS_TOKEN)) {
      return new Response("Not found", { status: 404 });
    }
    if (overLimit(Number(env.RATE_LIMIT_PER_MINUTE) || 60)) {
      return new Response("Too many requests", { status: 429, headers: { "retry-after": "60" } });
    }
    core ??= createCore(env, { version: "cloud", ...extras });
    const view = new URL(request.url).searchParams.get("board");
    // Reading through the core also collects finished automatic answers, so an open viewer shows them by itself.
    if (view !== null && (request.method === "GET" || (request.method === "POST" && ["post", "meter"].includes(view)))) return boardView(request, view, core.board);
    if (request.method === "DELETE") return new Response(null, { status: 204 });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: { allow: "POST, DELETE" } });

    let body;
    try { body = await request.json(); } catch {
      return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
    }
    if (!body || typeof body !== "object") {
      return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } }, 400);
    }
    if (Array.isArray(body)) {
      // The rate limit counts HTTP requests, so one request may not smuggle in many questions.
      if (body.length > 10) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "At most 10 messages per batch" } }, 400);
      const out = (await Promise.all(body.map((m) => core.handleMessage(m)))).filter(Boolean);
      return out.length ? json(out) : new Response(null, { status: 202 });
    }
    const res = await core.handleMessage(body);
    return res ? json(res) : new Response(null, { status: 202 });
  },
};
