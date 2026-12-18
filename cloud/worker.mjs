// Tri-Brain private online server (Vercel function or Cloudflare Worker): the same tools as the plugin's local
// helper, over MCP Streamable HTTP, for the Claude browser chat (as a custom connector).
// Only requests to /mcp/<ACCESS_TOKEN> are answered; everything else gets 404.
// Secrets (set in the host, never in code): ACCESS_TOKEN, GEMINI_API_KEY, OPENROUTER_API_KEY.
// Optional: TRI_BRAIN_PRIVATE=true (private mode), RATE_LIMIT_PER_MINUTE (default 60).

import { createCore } from "../plugins/tri-brain/server/core.mjs";

let core; // one per Worker instance, so the model list cache survives between requests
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
    if (request.method === "DELETE") return new Response(null, { status: 204 });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: { allow: "POST, DELETE" } });

    let body;
    try { body = await request.json(); } catch {
      return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
    }
    if (!body || typeof body !== "object") {
      return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } }, 400);
    }
    core ??= createCore(env, { version: "cloud", ...extras });
    if (Array.isArray(body)) {
      const out = (await Promise.all(body.map((m) => core.handleMessage(m)))).filter(Boolean);
      return out.length ? json(out) : new Response(null, { status: 202 });
    }
    const res = await core.handleMessage(body);
    return res ? json(res) : new Response(null, { status: 202 });
  },
};
