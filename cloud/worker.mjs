// Tri-Brain private online server (Vercel function): the same tools as the plugin's local
// helper, over MCP Streamable HTTP, for the Claude browser chat (as a custom connector).
// Only requests to /mcp/<ACCESS_TOKEN> are answered; everything else gets 404.
// The board page has its own address, made from the token: /mcp/<board id>?board. It opens only the page, asks for a
// passcode once per device, and cannot use the tools. In a browser, /mcp/<ACCESS_TOKEN>?board leads there.
// Secrets (set in the host, never in code): ACCESS_TOKEN, GEMINI_API_KEY, OPENROUTER_API_KEY.
// Optional: TRI_BRAIN_PRIVATE=true (private mode), RATE_LIMIT_PER_MINUTE (default 60).

import { createCore } from "../plugins/tri-brain/server/core.mjs";
import { boardPage, boardIcon, loginPage } from "./board-page.mjs";

let core; // one per server instance, so the model list cache survives between requests
// shortcut: counts per running instance, not globally; enough to stop a leaked link from draining quotas fast.
// The board page counts apart from the tools: someone who tries passcodes cannot use up what Claude needs.
const minutes = { tools: { from: 0, used: 0 }, page: { from: 0, used: 0 } };
function overLimit(limit, m) {
  const now = Date.now();
  if (now - m.from >= 60000) { m.from = now; m.used = 0; }
  return ++m.used > limit;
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
// The call says only that something is new; what it is comes from the board itself, with this device's own sign-in.
addEventListener("push", (e) => e.waitUntil((async () => {
  const open = await clients.matchAll({ type: "window", includeUncontrolled: true });
  if (open.some((c) => c.focused) && !/iPhone|iPad/.test(navigator.userAgent)) return; // Apple wants every call shown
  let title = "Tri-Brain", what = { body: "Something new is on your board.", tag: "tb" };
  try {
    const { messages } = await (await fetch("?board=data")).json(), m = messages.filter((x) => x.to === "user" && x.from !== "user").at(-1), byId = new Map(messages.map((x) => [x.at, x])), name = { claude: "Claude", openrouter: "OpenRouter", compare: "Three models", antigravity: "Antigravity app", "antigravity-agent": "Antigravity agent" }[m.from] || m.from;
    let root = m; while (byId.get(root.re)) root = byId.get(root.re);
    title = name + (root === m ? " wrote to you" : /^No answer/.test(m.text) ? " could not answer" : " answered"); what = { body: root.text.split("\\n")[0].slice(0, 160), tag: "tb-" + root.at, data: root.at };
  } catch {}
  await registration.showNotification(title, { ...what, icon: "?board=icon" });
})()));
addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window" }).then(async (all) => {
    if (!all.length) return clients.openWindow("?board" + (e.notification.data ? "#task-" + e.notification.data : ""));
    await all[0].focus();
    all[0].postMessage({ open: e.notification.data });
  }));
});
// "Share" in another app: what was shared waits on this device, and the board page puts it in the box for a new task.
addEventListener("fetch", (e) => {
  if (e.request.method !== "POST" || new URL(e.request.url).searchParams.get("board") !== "share") return;
  e.respondWith((async () => {
    try {
      const form = await e.request.formData(), box = await caches.open("tri-brain-share");
      for (const old of await box.keys()) await box.delete(old);
      await box.put("?shared=text", new Response([...new Set(["title", "text", "url"].map((k) => form.get(k)).filter((v) => typeof v === "string" && v.trim()))].join("\\n")));
      const files = form.getAll("files").filter((f) => f.size).slice(0, 5);
      for (const [i, f] of files.entries()) await box.put("?shared=" + i, new Response(f, { headers: { "content-type": f.type || "application/octet-stream", "x-name": encodeURIComponent(f.name || "shared") } }));
      return Response.redirect("?board#share", 303);
    } catch { return Response.redirect("?board#share-failed", 303); }
  })());
});
`;

// ---------- the door: a passcode, asked once per device ----------
const enc = new TextEncoder(), hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (text) => hex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
const random = (bytes) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
async function stretch(passcode, salt) {
  const key = await crypto.subtle.importKey("raw", enc.encode(passcode.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 300000 }, key, 256));
}
// One way only: the board's address says nothing about the token that Claude and Antigravity use.
async function boardId(token) {
  const key = await crypto.subtle.importKey("raw", enc.encode(token), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode("tri-brain board page"))).slice(0, 40);
}
const DEVICE_DAYS = 180, MAX_DEVICES = 20, MAX_TRIES = 5, REST = 15 * 60; // five wrong passcodes, then 15 minutes of rest
const answer = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { ...PRIVATE, "content-type": "application/json", ...headers } });
const lock = (nonce) => `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; font-src data:; img-src 'self' blob:; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
function htmlPage(make) {
  const nonce = crypto.randomUUID().replace(/-/g, "");
  return new Response(make(nonce), { headers: { ...PRIVATE, "content-type": "text/html; charset=utf-8", "content-security-policy": lock(nonce) } });
}
function deviceName(agent = "") {
  const system = [["iPhone", /iPhone/], ["iPad", /iPad/], ["Android", /Android/], ["Windows", /Windows/], ["Mac", /Mac OS X/], ["Linux", /Linux/]].find(([, re]) => re.test(agent))?.[0];
  const browser = [["Edge", /Edg/], ["Samsung Internet", /SamsungBrowser/], ["Firefox", /Firefox|FxiOS/], ["Chrome", /Chrome|CriOS/], ["Safari", /Safari/]].find(([, re]) => re.test(agent))?.[0];
  return [browser || "A browser", system && `on ${system}`].filter(Boolean).join(" ");
}
// Web Push without a library: an empty call, signed with this server's own key (RFC 8292). Nothing of the board passes through Google, Apple, Mozilla or Microsoft.
const PUSH_HOSTS = /^https:\/\/([\w-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)\//; // the server calls no other address
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const SIGN = { name: "ECDSA", namedCurve: "P-256" };
async function newPushState() {
  const pair = await crypto.subtle.generateKey(SIGN, true, ["sign", "verify"]);
  return { key: await crypto.subtle.exportKey("jwk", pair.privateKey), pub: b64url(await crypto.subtle.exportKey("raw", pair.publicKey)), subs: [] };
}
export async function callDevices(push, door) {
  try {
    const state = await push?.load(); if (!state?.subs.length) return;
    const known = new Set((await door.load())?.devices.map((d) => d.id)), key = await crypto.subtle.importKey("jwk", state.key, SIGN, false, ["sign"]), dead = new Set();
    await Promise.all(state.subs.map(async ({ device, endpoint }) => {
      if (!known.has(device)) return dead.add(endpoint); // signed out
      const text = [{ typ: "JWT", alg: "ES256" }, { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "https://github.com/marwan19-saber/tri-brain" }].map((x) => b64url(enc.encode(JSON.stringify(x)))).join(".");
      const signed = `${text}.${b64url(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(text)))}`;
      const r = await fetch(endpoint, { method: "POST", redirect: "error", signal: AbortSignal.timeout(10000), headers: { authorization: `vapid t=${signed}, k=${state.pub}`, ttl: "86400", urgency: "high" } }).catch(() => null);
      if (r && !r.ok) console.error("Tri-Brain alert not taken:", new URL(endpoint).hostname, r.status);
      if ([404, 410].includes(r?.status)) dead.add(endpoint);
    }));
    if (dead.size) { const now = await push.load(); await push.save({ ...now, subs: now.subs.filter((s) => !dead.has(s.endpoint)) }); }
  } catch (e) { console.error("Tri-Brain alerts:", e?.message); } // an alert never breaks an answer
}
const foreign = (request) => { const origin = request.headers.get("origin"); return origin && origin !== new URL(request.url).origin; };
let trying = 0; // guesses being checked right now in this instance, so a burst cannot outrun the count

async function doorView(request, view, board, door, push) {
  const { pathname } = new URL(request.url), cookieFor = (value, age) => ({ "set-cookie": `tribrain=${value}; Path=${pathname}; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax` });
  if (request.method === "GET" && ["manifest", "icon", "worker"].includes(view)) return boardView(request, view, board); // no secrets in them, and phones fetch them without the cookie
  if (view === "share") return new Response(null, { status: 303, headers: { ...PRIVATE, location: "?board#share-failed" } }); // only when the app's own worker did not catch it
  if (request.method === "POST" && foreign(request)) return answer({ error: "Not allowed from another site." }, 403);
  let state;
  try { state = await door.load(); } catch { return answer({ error: "The board storage did not answer. Try again in a minute." }, 502); }

  if (request.method === "POST" && view === "signin") {
    const { passcode } = await request.json().catch(() => ({})) || {};
    if (typeof passcode !== "string" || passcode.length > 200) return answer({ error: "Type your passcode." }, 400);
    const known = Boolean(state);
    try {
      if (known) {
        const tries = await door.tries();
        if (tries + trying >= MAX_TRIES) return answer({ error: "Too many wrong passcodes. Wait 15 minutes, then try again." }, 429);
        trying++;
        try {
          await door.setTries(tries + 1, REST);
          if (!sameSecret(await stretch(passcode, state.salt), state.hash)) return answer({ error: "That passcode is not right." }, 401);
          await door.setTries(0, 1);
        } finally { trying--; }
      } else {
        if (passcode.length < 6) return answer({ error: "Use at least 6 characters." }, 400);
        const salt = random(16);
        state = { salt, hash: await stretch(passcode, salt), devices: [] };
      }
      // Checking takes a moment: a sign-out or a reset in the meantime must not be undone, nor a passcode replaced that someone just chose.
      const now = await door.load();
      if (now ? now.hash !== state.hash : known) return answer({ error: "The passcode was just changed. Load this page again." }, 409);
      if (now) state = now;
      const id = random(8), secret = random(32), at = Date.now();
      state = { ...state, devices: [...state.devices.filter((d) => at - d.at < DEVICE_DAYS * 864e5), { id, hash: await sha(secret), name: deviceName(request.headers.get("user-agent") || ""), at }].slice(-MAX_DEVICES) };
      await door.save(state);
      return answer({ ok: true }, 200, cookieFor(`${id}.${secret}`, DEVICE_DAYS * 86400));
    } catch { return answer({ error: "The board storage did not answer. Try again in a minute." }, 502); }
  }

  const [id, secret] = (/(?:^|;\s*)tribrain=(\w+\.\w+)/.exec(request.headers.get("cookie") || "")?.[1] || ".").split(".");
  const me = state?.devices.find((d) => d.id === id && Date.now() - d.at < DEVICE_DAYS * 864e5);
  if (!me || !sameSecret(await sha(secret), me.hash)) {
    if (request.method === "GET" && !view) return htmlPage((nonce) => loginPage(nonce, state ? "enter" : "choose"));
    return answer({ error: "Sign in again." }, 401);
  }
  if (view === "devices") {
    if (request.method === "GET") return answer({ devices: state.devices.map((d) => ({ id: d.id, name: d.name, at: d.at, here: d.id === me.id })) });
    const { out } = await request.json().catch(() => ({})) || {};
    try { await door.save({ ...state, devices: state.devices.filter((d) => (out === "others" ? d.id === me.id : d.id !== out)) }); } catch { return answer({ error: "The board storage did not answer. Try again in a minute." }, 502); }
    return answer({ ok: true }, 200, out === me.id ? cookieFor("", 0) : {});
  }
  if (view === "push") {
    if (!push) return answer({ error: "This server cannot send alerts." }, 404);
    try {
      let now = await push.load();
      if (request.method === "GET") { if (!now) await push.save(now = await newPushState()); return answer({ key: now.pub }); }
      const { endpoint, on } = await request.json().catch(() => ({})) || {};
      if (!now || typeof endpoint !== "string" || endpoint.length > 1000 || !PUSH_HOSTS.test(endpoint)) return answer({ error: "This browser's alerts are not supported." }, 400);
      const rest = now.subs.filter((s) => s.endpoint !== endpoint && (!on || s.device !== me.id));
      await push.save({ ...now, subs: on ? [...rest, { device: me.id, endpoint }].slice(-MAX_DEVICES) : rest });
      return answer({ ok: true });
    } catch { return answer({ error: "The board storage did not answer. Try again in a minute." }, 502); }
  }
  return boardView(request, view, board);
}

// The token's own link in a browser: it leads to the board page, or with ?board=reset lets its owner choose a new passcode.
async function tokenDoor(request, view, door, token) {
  if (view === "reset" && request.method === "POST") {
    if (foreign(request)) return answer({ error: "Not allowed from another site." }, 403);
    try { await door.save(null); await door.setTries(0, 1); } catch { return answer({ error: "The board storage did not answer. Try again in a minute." }, 502); }
    return answer({ ok: true });
  }
  if (request.method !== "GET" || (view && view !== "reset")) return answer({ error: "The board has a new address. Open it again." }, 401);
  if (view === "reset") return htmlPage((nonce) => loginPage(nonce, "reset"));
  return new Response(null, { status: 302, headers: { ...PRIVATE, location: new URL(request.url).pathname.replace(token, await boardId(token)) + "?board" } });
}

async function boardView(request, view, board) {
  if (!board) return new Response("This server has no board. Connect a private Vercel Blob store to the project, then redeploy.", { status: 404, headers: PRIVATE });
  const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...PRIVATE, "content-type": "application/json" } });
  if (request.method === "POST") {
    // Other websites cannot use the person's open board: browsers always name the page a POST came from.
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return reply({ error: "Not allowed from another site." }, 403);
    try {
      if (view === "meter") return reply({ ok: await board.meter(await request.json()) });
      if (["delete", "pin"].includes(view)) { const { ids, on } = await request.json(); return reply({ ok: await (view === "delete" ? board.remove(ids) : board.pin(ids, on === true)) }); }
      if (view === "stop") return reply({ ok: await board.stop((await request.json()).id) });
      const { to, text, task, reply_to, image, verify } = await request.json();
      return reply({ ok: await board.post({ to, text, task, reply_to, image, verify }) });
    } catch (e) {
      return reply({ error: e.message }, 400);
    }
  }
  if (["data", "usage", "older"].includes(view)) {
    try {
      return reply(await (view === "data" ? board.data(50) : view === "older" ? board.older() : board.usage()));
    } catch (e) {
      return new Response(`The board storage did not answer: ${e.message}`, { status: 502, headers: PRIVATE });
    }
  }
  if (view === "picture") {
    const id = Number(new URL(request.url).searchParams.get("id"));
    const picture = Number.isSafeInteger(id) ? await board.picture(id).catch(() => null) : null;
    if (!picture) return new Response("Not found", { status: 404, headers: PRIVATE });
    return new Response(Uint8Array.from(atob(picture), (c) => c.charCodeAt(0)), { headers: { ...PRIVATE, "cache-control": "private, max-age=86400", "content-type": "image/jpeg" } });
  }
  // The board as an app: a manifest, its icon, and the small worker that phones need to show an alert.
  if (view === "manifest") {
    return new Response(JSON.stringify({
      id: "tri-brain", name: "Tri-Brain", short_name: "Tri-Brain", start_url: "?board", scope: new URL(request.url).pathname, display: "standalone", background_color: "#0e0a13", theme_color: "#0e0a13",
      icons: ["any", "maskable"].map((purpose) => ({ src: "?board=icon", sizes: "512x512", type: "image/png", purpose })),
      share_target: { action: "?board=share", method: "POST", enctype: "multipart/form-data", params: { title: "title", text: "text", url: "url", files: [{ name: "files", accept: ["image/*", "text/*", "application/json"] }] } },
    }), { headers: { ...PRIVATE, "content-type": "application/manifest+json" } });
  }
  if (view === "icon") return new Response(boardIcon(), { headers: { ...PRIVATE, "content-type": "image/png" } });
  if (view === "worker") return new Response(ALERTS, { headers: { ...PRIVATE, "content-type": "text/javascript" } });
  return htmlPage(boardPage);
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

export default {
  async fetch(request, env, { door = null, push = null, ...extras } = {}) {
    const parts = new URL(request.url).pathname.split("/").filter(Boolean);
    if (parts[0] === "api") parts.shift(); // Vercel serves functions under /api
    const [prefix, token, ...rest] = parts;
    if (prefix !== "mcp" || rest.length || !env.ACCESS_TOKEN || env.ACCESS_TOKEN.length < 32) return new Response("Not found", { status: 404 });
    const owner = sameSecret(token || "", env.ACCESS_TOKEN);
    if (!owner && !(door && sameSecret(token || "", await boardId(env.ACCESS_TOKEN)))) {
      return new Response("Not found", { status: 404 });
    }
    if (overLimit(Number(env.RATE_LIMIT_PER_MINUTE) || 60, owner ? minutes.tools : minutes.page)) {
      return new Response("Too many requests", { status: 429, headers: { "retry-after": "60" } });
    }
    core ??= createCore(env, { version: "cloud", ...extras });
    const view = new URL(request.url).searchParams.get("board");
    if (!owner) return view === null || !["GET", "POST"].includes(request.method) ? new Response("Not found", { status: 404 }) : doorView(request, view, core.board, door, push); // this address has no tools
    // Browsers say where a request comes from. The board helper on the owner's computer does not, and goes on with the token.
    if (view !== null && door && request.headers.has("sec-fetch-site")) return tokenDoor(request, view, door, env.ACCESS_TOKEN);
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
