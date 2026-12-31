// Self-check for the online server: runs the bundled Worker's fetch handler against mock APIs.
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const readText = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const mock = createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    res.setHeader("content-type", "application/json");
    if (req.url.endsWith("/models")) return res.end(JSON.stringify({ data: [{ id: "x/coder:free", name: "Coder", context_length: 1000, pricing: { prompt: "0", completion: "0" } }] }));
    if (req.url.endsWith("/key")) return res.end(JSON.stringify({ data: { label: "secret-label", usage: 0.5, limit: 1, free_model_daily_requests: { used: 9, limit: 50, remaining: 41 } } }));
    if (req.url.includes(":generateContent")) return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Canberra" }] } }] }));
    res.end(JSON.stringify({ model: "x/coder:free", choices: [{ message: { content: "Canberra" } }] }));
  });
});
await new Promise((r) => mock.listen(0, r));
const base = `http://127.0.0.1:${mock.address().port}`;
const { default: worker } = await import("./dist/worker.mjs");
const TOKEN = "a".repeat(40);
const env = { ACCESS_TOKEN: TOKEN, GEMINI_API_KEY: "g", OPENROUTER_API_KEY: "o", GEMINI_BASE_URL: base, OPENROUTER_BASE_URL: base, TRI_BRAIN_AGENT_POLL_MS: "0" };
const post = (path, body) => worker.fetch(new Request("https://w.example" + path, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }), env);

assert.equal((await post("/mcp/wrong", {})).status, 404);
assert.equal((await post("/", {})).status, 404);
assert.equal((await post(`/mcp/${TOKEN}/x`, {})).status, 404);
assert.equal((await worker.fetch(new Request(`https://w.example/mcp/${TOKEN}`), env)).status, 405);
assert.equal((await worker.fetch(new Request(`https://w.example/mcp/${TOKEN}`, { method: "POST", body: "x" }), { ...env, ACCESS_TOKEN: "short" })).status, 404);

const init = await (await post(`/mcp/${TOKEN}`, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } })).json();
assert.equal(init.result.serverInfo.name, "tri-brain");
assert.equal((await post(`/mcp/${TOKEN}`, { jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);
const tools = await (await post(`/mcp/${TOKEN}`, { jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
assert.deepEqual(tools.result.tools.map((t) => t.name), ["list_models", "ask_model", "ask_models", "review", "antigravity", "check_setup"]);
const both = await (await post(`/mcp/${TOKEN}`, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "ask_models", arguments: { models: ["gemini-3.5-flash-lite", "x/coder:free"], prompt: "capital?" } } })).json();
assert.match(both.result.content[0].text, /gemini-3\.5-flash-lite \[\d+s\], x\/coder:free \[\d+s\] gave the same answer:\nCanberra/);
const bad = await post(`/mcp/${TOKEN}`, null);
assert.equal(bad.status, 400);
assert.equal((await bad.json()).error.code, -32600);
// Vercel build: same handler, secrets from process.env, path under /api.
Object.assign(process.env, env, { TRI_BRAIN_AUTO_UPDATE: "false" });
const { default: vercel } = await import("./vercel/api/mcp/[token].mjs");
const vr = await vercel.fetch(new Request(`https://v.example/api/mcp/${TOKEN}`, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/list" }) }));
assert.equal((await vr.json()).result.tools.length, 6);
assert.equal((await vercel.fetch(new Request("https://v.example/api/mcp/wrong", { method: "POST", body: "{}" }))).status, 404);
assert.equal((await post(`/mcp/${TOKEN}`, Array(11).fill({ jsonrpc: "2.0", id: 1, method: "ping" }))).status, 400);
// a copy updates itself: the newest tested version runs, and whatever is wrong with it, the one before goes on
{
  const own = readText("./vercel/server.mjs"), was = globalThis.fetch, errors = console.error; let gives = null, asked = 0; console.error = () => {};
  delete process.env.TRI_BRAIN_AUTO_UPDATE;
  globalThis.fetch = async (u, o) => { if (!String(u).startsWith("https://raw.githubusercontent.com/marwan19-saber/tri-brain/release/")) return was(u, o); asked++; return gives(); };
  const said = async (n, give) => { gives = give; const { default: copy } = await import(`./vercel/api/mcp/[token].mjs?${n}`); const r = await copy.fetch(new Request(`https://v.example/api/mcp/${TOKEN}`, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }) })); return [(await r.json()).result.serverInfo.version, copy]; };
  const VERSION = JSON.parse(readText("../plugins/tri-brain/.claude-plugin/plugin.json")).version, newer = own.replace(`version: "${VERSION}"`, 'version: "99.10.0"'); assert.notEqual(newer, own);
  const [now, copy] = await said(1, () => new Response(newer)); assert.equal(now, "99.10.0"); await copy.fetch(new Request("https://v.example/api/mcp/x")); assert.equal(asked, 1, "looks once an hour, not at every request");
  for (const [n, give] of [() => new Response(own.replace(`version: "${VERSION}"`, 'version: "0.9.0"')), () => new Response("rate limited", { status: 429 }), () => new Response("<html>not code</html>"), () => { throw new TypeError("no connection"); }, () => new Response(newer.replace("export function start(", "syntax error here (\nexport function start(")), () => new Response("// GENERATED by cloud/build.py\nexport function start() { throw new Error('broken'); }")].entries()) assert.equal((await said(10 + n, give))[0], VERSION, `bad update ${n}`);
  process.env.TRI_BRAIN_AUTO_UPDATE = "false"; asked = 0; assert.equal((await said(20, () => new Response(newer)))[0], VERSION); assert.equal(asked, 0, "off means off");
  globalThis.fetch = was; console.error = errors;
}
// late answers need waitUntil: the deployed package must bring it, with time to use it
const built = (f) => JSON.parse(readFileSync(new URL(`./vercel/${f}`, import.meta.url), "utf8"));
assert.ok(built("package.json").dependencies["@vercel/functions"]);
assert.equal(built("vercel.json").functions["api/mcp/[token].mjs"].maxDuration, 300);
// rate limit: a leaked link cannot run unlimited requests
const limited = await worker.fetch(new Request(`https://w.example/mcp/${TOKEN}`, { method: "POST", body: "{}" }), { ...env, RATE_LIMIT_PER_MINUTE: "1" });
assert.equal(limited.status, 429);
// shared board: tools appear only with storage; post then read round-trips through it
const { createCore } = await import("../plugins/tri-brain/server/core.mjs");
const saved = [];
const boardCore = createCore(env, { board: { post: async (m) => saved.push(m), read: async (n) => saved.slice(-n) } });
const call = async (name, args) => (await boardCore.handleMessage({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).result;
assert.deepEqual(boardCore.TOOLS.map((t) => t.name), ["list_models", "ask_model", "ask_models", "review", "antigravity", "board_post", "board_read", "check_setup"]);
assert.match((await call("board_read", {})).content[0].text, /board is empty/);
assert.match((await call("board_post", { from: "claude", text: "Antigravity: please test the parser." })).content[0].text, /for antigravity/);
assert.equal((await call("board_post", { from: "someone", text: "x" })).isError, true);
saved.push({ at: 5, from: "antigravity", to: "claude", text: "long ".repeat(400) });
const short = (await call("board_read", {})).content[0].text;
assert.ok(short.length < 1200 && /1400 more characters/.test(short), "lists shorten long messages");
assert.equal((await call("board_read", { id: 5 })).content[0].text.length, 2000 + "antigravity -> claude:\n".length);
assert.equal((await call("board_read", { id: 6 })).isError, true);
saved.pop();
assert.match((await call("board_read", { limit: 5 })).content[0].text, /claude -> antigravity:\nAntigravity: please test the parser\./);
// automatic answers: OpenRouter replies by itself, checked by another company's model
const agent = { polls: 0 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url).includes("/interactions")) return realFetch(url, init);
  const done = init.method === "GET" && ++agent.polls > 1;
  return new Response(JSON.stringify(done ? { id: "t1", status: "completed", output_text: "Researched." } : { id: "t1", status: "in_progress" }));
};
const auto = [];
const slowBoard = { post: async (m) => { auto.push(m); }, read: async (n) => auto.slice(-n) };
const autoCore = (e = {}) => createCore({ ...env, ...e }, { board: slowBoard });
const on = async (c, name, args) => (await c.handleMessage({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).result;
const a1 = autoCore();
const direct = (await on(a1, "board_post", { from: "claude", to: "openrouter", text: "Capital of Australia?" })).content[0].text;
assert.match(direct, /Canberra[\s\S]*Answered by x\/coder:free[\s\S]*Automatic check by gemini-3\.5-flash-lite/);
assert.deepEqual(auto.map((m) => [m.from, m.to]), [["claude", "openrouter"], ["openrouter", "claude"]]);
assert.equal(auto[1].re, auto[0].at);
// the hosted agent: first read finds it working, a later one collects one reply even with two readers
await wait(3);
await on(a1, "board_post", { from: "antigravity", to: "antigravity-agent", text: "Research X" });
assert.match((await on(a1, "board_read", {})).content[0].text, /antigravity-agent is still working/);
await Promise.all([a1.board.data(50), a1.board.data(50)]);
const replies = auto.filter((m) => m.from === "antigravity-agent");
assert.equal(replies.length, 1);
assert.equal(replies[0].to, "antigravity");
assert.match(replies[0].text, /^Researched\.[\s\S]*Automatic check by x\/coder:free/, "Google's answer is checked by another company");
assert.doesNotMatch((await on(a1, "board_read", {})).content[0].text, /still working/);
// work that was cut off gets an honest reply instead of waiting for ever; other messages trigger nothing
auto.length = 0;
auto.push({ at: Date.now() - 7 * 60000, from: "claude", to: "openrouter", text: "lost" });
assert.match((await on(a1, "board_read", {})).content[0].text, /openrouter -> claude:\nNo answer: the work was interrupted/);
const count = auto.length;
await on(a1, "board_post", { from: "claude", to: "all", text: "note" });
assert.equal(auto.length, count + 1);
// not possible: posing as a helper, unknown recipients, secrets, the hosted agent in private mode
assert.equal((await on(a1, "board_post", { from: "openrouter", text: "x" })).isError, true);
assert.equal((await on(a1, "board_post", { from: "claude", to: "bob", text: "x" })).isError, true);
assert.equal((await on(a1, "board_post", { from: "claude", to: "openrouter", text: "ghp_" + "a1".repeat(18) })).isError, true);
assert.equal((await on(autoCore({ TRI_BRAIN_PRIVATE: "true" }), "board_post", { from: "claude", to: "antigravity-agent", text: "x" })).isError, true);
assert.equal(auto.length, count + 1);
// waiting_for: only recent, unanswered messages to that agent, each with its id
auto.length = 0;
const now = Date.now();
auto.push({ at: now - 48 * 3600e3, from: "claude", to: "antigravity", text: "dropped long ago" }, { at: now - 5000, from: "claude", to: "antigravity", text: "first" },
  { at: now - 4000, from: "claude", to: "antigravity", text: "second" }, { at: now - 3000, from: "antigravity", to: "claude", re: now - 5000, text: "first done, part 1" },
  { at: now - 2500, from: "antigravity", to: "claude", re: now - 5000, text: "first done, part 2" }, { at: now - 2000, from: "openrouter", to: "antigravity", re: 1, text: "an answer, not a task" });
const waits = async (who) => (await on(a1, "board_read", { waiting_for: who })).content[0].text;
assert.equal(await waits("antigravity"), `id: ${now - 4000}\nfrom: claude\nsecond`);
assert.match((await on(a1, "board_read", { limit: 10 })).content[0].text, /part 1[\s\S]*part 2/);
await on(a1, "board_post", { from: "antigravity", to: "claude", reply_to: now - 4000, text: "second done" });
assert.equal(auto.at(-1).re, now - 4000);
assert.equal(await waits("antigravity"), "Nothing is waiting for antigravity.");
assert.equal((await on(a1, "board_read", { waiting_for: "openrouter" })).isError, true);
globalThis.fetch = realFetch;
// board page: needs a board; the page is private, nonce-locked, and its data comes from the board
const fresh = async (n) => (await import(`./dist/worker.mjs?${n}`)).default; // each copy has its own core, like a new server instance
const envPage = { ...env, RATE_LIMIT_PER_MINUTE: "1000" };
const url = (q) => `https://w.example/mcp/${TOKEN}?${q}`;
assert.equal((await (await fresh(1)).fetch(new Request(url("board")), envPage)).status, 404);
const kept = [{ at: Date.now() - 1000, from: "claude", to: "antigravity", text: "Test the parser." }], bg = [];
const site = await fresh(2), extras = { board: { post: async (m) => { kept.push(m); }, read: async (n) => kept.slice(-n) }, background: async (w) => { bg.push(w); } };
const page = await site.fetch(new Request(url("board")), envPage, extras);
assert.equal(page.status, 200);
assert.equal(page.headers.get("cache-control"), "no-store");
assert.equal(page.headers.get("referrer-policy"), "no-referrer");
const html = await page.text(), nonce = page.headers.get("content-security-policy").match(/nonce-(\w+)/)[1];
assert.ok(html.includes(`<script nonce="${nonce}">`) && !/__NONCE__|innerHTML|outerHTML|insertAdjacentHTML/.test(html));
const data = async () => (await site.fetch(new Request(url("board=data")), envPage, extras)).json();
assert.equal((await data()).messages[0].text, "Test the parser.");
// the person can post from the page: it returns at once, and the checked answer arrives by itself
const send = (body, headers = {}) => site.fetch(new Request(url("board=post"), { method: "POST", body: JSON.stringify(body), headers }), envPage, extras);
assert.equal((await send({ to: "openrouter", text: "Capital of Australia?", from: "claude" }, { origin: "https://w.example" })).status, 200);
assert.equal(kept.at(-1).from, "user", "the page cannot sign as an AI");
await Promise.all(bg);
const last = (await data()).messages.at(-1);
assert.deepEqual([last.from, last.to, last.re], ["openrouter", "user", kept.at(-2).at]);
assert.match(last.text, /Canberra[\s\S]*Automatic check by/);
// not possible: another website using the open board, empty or secret text, the wrong link
const n = kept.length;
assert.equal((await send({ to: "openrouter", text: "x" }, { origin: "https://evil.example" })).status, 403);
assert.equal((await send({ to: "openrouter", text: " " })).status, 400);
assert.equal((await send({ to: "nobody", text: "x" })).status, 400);
assert.match((await (await send({ to: "openrouter", text: "ghp_" + "a1".repeat(18) })).json()).error, /^Not sent/);
assert.equal(kept.length, n);
assert.equal((await site.fetch(new Request("https://w.example/mcp/wrong?board"), envPage, extras)).status, 404);
// the app files: only behind the private link, and the page may load them
for (const [view, type] of [["manifest", "application/manifest+json"], ["icon", "image/png"], ["worker", "text/javascript"]]) assert.equal((await site.fetch(new Request(url(`board=${view}`)), envPage, extras)).headers.get("content-type"), type);
const app = await (await site.fetch(new Request(url("board=manifest")), envPage, extras)).json();
assert.deepEqual([app.start_url, app.scope], ["?board", `/mcp/${TOKEN}`]);
assert.equal((await site.fetch(new Request("https://w.example/mcp/wrong?board=manifest"), envPage, extras)).status, 404);
// conversations, comparisons and reliable models, with models that can fail
{
  const asked = [], talk = []; let down = [], different = true;
  const list = ["a/one-100b", "b/two-100b", "c/three-100b"].map((id) => ({ id: id + ":free", name: id, description: "100B", context_length: 1000 }));
  globalThis.fetch = async (u, init) => {
    u = String(u); const body = init?.body ? JSON.parse(init.body) : null, out = (x, status = 200) => new Response(JSON.stringify(x), { status });
    if (u.endsWith("/models")) return out({ data: list });
    if (u.endsWith("/key")) return out({ data: {} });
    if (u.includes("/models?")) return out({ models: [] });
    if (u.includes(":generateContent")) { const text = body.contents[0].parts[0].text; asked.push(["gemini", text]); return out({ candidates: [{ content: { parts: [{ text: /List only where/.test(text) ? "- one says `41`, gemini says `42`" : /MATERIAL/.test(text) ? "[]" : "It is 42." }] } }] }); }
    const text = body.messages[1].content, up = body.models.filter((m) => !down.includes(m)); asked.push([body.models[0], text]);
    return up.length ? out({ model: up[0], choices: [{ message: { content: different ? `It is 41, says ${up[0]}.` : "It is 42" } }] }) : out({ error: { message: "busy" } }, 503);
  };
  const make = (extra = {}, e = env) => createCore(e, { board: { post: async (m) => { talk.push(m); }, read: async (k) => talk.slice(-k) }, background: async (w) => w, ...extra });
  const c = make(), tell = async (to, text, reply_to, core = c) => { await wait(3); await core.board.post({ to, text, reply_to }); return talk.at(-1); };
  const first = await tell("openrouter", "Life?"), second = await (asked.length = 0, tell("openrouter", "Shorter", first.at));
  assert.match(asked[0][1], /^Conversation so far:\n\nMESSAGE \(user\):\nLife\?\n\nANSWER \(openrouter\):\nIt is 41[^\n]*\n\nEND OF CONVERSATION\. Answer this new message:\nShorter$/, "the answer goes along, without its check");
  assert.equal(talk.at(-2).text, "Shorter", "the board keeps only what the person wrote");
  assert.equal(second.re, talk.at(-2).at);
  await assert.rejects(c.board.post({ to: "openrouter", text: "x", reply_to: 5 }), /too old/);
  // a second try leaves the failed one out
  talk.push({ at: Date.now() + 1, from: "user", to: "openrouter", text: "Why?", re: second.at }, { at: Date.now() + 2, from: "openrouter", to: "user", text: "No answer: busy", re: Date.now() + 1 });
  talk.at(-1).re = talk.at(-2).at; asked.length = 0;
  await wait(5); await tell("openrouter", "Why?", talk.at(-1).at);
  assert.doesNotMatch(asked[0][1], /No answer/); assert.equal(asked[0][1].match(/Why\?/g).length, 1);
  // a very long conversation is cut, not refused
  talk.push({ at: Date.now() + 9, from: "openrouter", to: "user", text: "z".repeat(19000), re: 1 }); asked.length = 0;
  await wait(12); await tell("openrouter", "More", talk.at(-1).at); assert.ok(asked[0][1].length < 12300);
  // the person's follow-up reaches the Antigravity app
  talk.length = 0; talk.push({ at: Date.now() - 50, from: "antigravity", to: "user", text: "done" });
  await tell("antigravity", "Now the tests", talk[0].at);
  assert.match((await on(c, "board_read", { waiting_for: "antigravity" })).content[0].text, /follow-up to id: \d+\nNow the tests/);
  // comparison: three models, the differences first; the same answer costs no fourth question
  asked.length = 0; const versus = await tell("compare", "Life?");
  assert.equal(versus.from, "compare");
  assert.match(versus.text, /^### Where they differ\n\n- one says `41`, gemini says `42`\n\nCompared by gemini[\s\S]*### Answer from gemini[\s\S]*### Answer from \w\/[\s\S]*### Answer from \w\//);
  assert.equal(asked.length, 4);
  different = false; const alike = make({}, { ...env, GEMINI_API_KEY: "" }); asked.length = 0;
  assert.match((await tell("compare", "Life?", undefined, alike)).text, /All gave the same answer/); assert.equal(asked.length, 3);
  down = list.map((m) => m.id); assert.match((await tell("compare", "Life?", undefined, make({}, { ...env, GEMINI_API_KEY: "" }))).text, /^No answer: /);
  assert.equal((await on(c, "board_post", { from: "claude", to: "compare", text: "x" })).isError, true, "Claude has ask_models for this");
  // a model that kept failing this week is asked last, and one that OpenRouter had to skip is counted as failed
  down = []; const tally = [], week = { count: (...a) => tally.push(a.slice(0, 3)), read: async () => ({ days: { "2020-01-01": { "openrouter c/three-100b": [0, 99, 0] }, [new Date().toISOString().slice(0, 10)]: { "openrouter a/one-100b": [0, 6, 0], "openrouter b/two-100b": [9, 1, 0] } } }) };
  asked.length = 0; await tell("openrouter", "Hi", undefined, make({ usage: week })); assert.equal(asked[0][0], "c/three-100b:free");
  down = ["a/one-100b:free"]; await tell("openrouter", "Hi", undefined, make({ usage: { ...week, read: async () => ({ days: {} }) } }));
  assert.ok(tally.some((x) => x.join() === "openrouter,a/one-100b,false"));
  globalThis.fetch = realFetch;
}
// the door: the board page has its own address, and opens only with the passcode
{
  const kept2 = { state: null, tries: 0 }; let dead = false;
  const door = { load: async () => { if (dead) throw new Error("down"); return structuredClone(kept2.state); }, save: async (v) => { kept2.state = structuredClone(v); }, tries: async () => kept2.tries, setTries: async (n) => { kept2.tries = n; } };
  const said = [{ at: 1, from: "claude", to: "antigravity", text: "a private thing" }], shots = new Map();
  const more = { board: { post: async (m) => { said.push(m); }, read: async (k) => said.slice(-k), putPicture: async (id, b) => { shots.set(id, b); }, picture: async (id) => shots.get(id) ?? null }, background: async (w) => w, door };
  const at = await fresh(5), browser = { "sec-fetch-site": "none", "user-agent": "Mozilla/5.0 (Linux; Android 16) Chrome/150.0" };
  const go = (link, q, o = {}) => at.fetch(new Request(`https://w.example/mcp/${link}${q}`, { ...o, headers: { ...browser, ...o.headers } }), envPage, more);
  const lead = await go(TOKEN, "?board"); assert.equal(lead.status, 302);
  const link = lead.headers.get("location").match(/^\/mcp\/(\w{40})\?board$/)[1]; assert.notEqual(link, TOKEN);
  const put = (q, body, headers = {}, to = link) => go(to, q, { method: "POST", body: JSON.stringify(body), headers });
  // the page's address has no tools, and nothing of the board without signing in
  for (const m of ["tools/list", "initialize"]) assert.equal((await put("", { jsonrpc: "2.0", id: 1, method: m })).status, 404);
  assert.equal((await go(link, "")).status, 404); assert.equal((await go(link, "", { method: "DELETE" })).status, 404); assert.equal((await go(link, "?board", { method: "PUT" })).status, 404);
  const closed = async (headers = {}) => { for (const [q, o] of [["?board=data"], ["?board=usage"], ["?board=devices"], ["?board=picture&id=1"], ["?board=post", { method: "POST", body: '{"to":"claude","text":"x"}' }], ["?board=meter", { method: "POST", body: "{}" }], ["?board=devices", { method: "POST", body: '{"out":"others"}' }], ["?board=nonsense"], ["?board=push"], ["?board=older"], ["?board=stop", { method: "POST", body: '{"id":1}' }], ["?board=push", { method: "POST", body: "{}" }], ["?board=delete", { method: "POST", body: '{"ids":[1]}' }], ["?board=pin", { method: "POST", body: '{"ids":[1],"on":true}' }]]) { const r = await go(link, q, { ...o, headers }), t = await r.text(); assert.equal(r.status, 401, q); assert.doesNotMatch(t, /private thing/); } };
  await closed(); let html2 = await (await go(link, "?board")).text(); assert.match(html2, /data-mode="choose"/); assert.doesNotMatch(html2, /private thing|__NONCE__|__MODE__/);
  assert.equal((await go(link, "?board=manifest")).status, 200); assert.equal((await go(link, "?board=share", { method: "POST", body: "x" })).headers.get("location"), "?board#share-failed");
  // a store that does not answer never looks like "choose a passcode"
  dead = true; assert.equal((await go(link, "?board")).status, 502); assert.equal((await put("?board=signin", { passcode: "attacker1" })).status, 502); dead = false;
  assert.equal((await put("?board=signin", { passcode: "short" })).status, 400); assert.equal((await put("?board=signin", { passcode: "correct horse" }, { origin: "https://evil.example" })).status, 403); assert.equal(kept2.state, null);
  const first = await put("?board=signin", { passcode: "correct horse" }), set = first.headers.get("set-cookie"); assert.equal(first.status, 200);
  for (const part of ["HttpOnly", "Secure", "SameSite=Lax", `Path=/mcp/${link}`]) assert.ok(set.includes(part), part);
  const cookie = set.split(";")[0], secret = cookie.split(".")[1]; assert.doesNotMatch(JSON.stringify(kept2.state), new RegExp(`correct horse|${secret}`), "neither passcode nor device secret is stored");
  const mine = { cookie }; assert.match(await (await go(link, "?board=data", { headers: mine })).text(), /private thing/); assert.match(await (await go(link, "?board", { headers: mine })).text(), /id="wall"/);
  assert.equal((await put("?board=post", { to: "claude", text: "hi" }, { ...mine, origin: "https://evil.example" })).status, 403);
  await closed({ cookie: cookie.slice(0, -1) + (cookie.endsWith("0") ? "1" : "0") }); await closed({ cookie: "tribrain=x.y" }); await closed({ cookie: cookie.split(".")[0] + "." });
  // a second device, seen in the list and put out again
  const second = (await put("?board=signin", { passcode: "correct horse" }, { "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/150 Edg/150" })).headers.get("set-cookie").split(";")[0];
  let list = (await (await go(link, "?board=devices", { headers: mine })).json()).devices; assert.deepEqual(list.map((d) => [d.name, d.here]), [["Chrome on Android", true], ["Edge on Windows", false]]); assert.ok(!JSON.stringify(list).includes("hash"));
  assert.equal((await put("?board=devices", { out: list[1].id }, mine)).status, 200); await closed({ cookie: second });
  // guessing: five wrong tries, even all at once, then a rest; a signed-in device goes on
  const guesses = await Promise.all(Array.from({ length: 12 }, (_, i) => put("?board=signin", { passcode: "guess number " + i }))); assert.ok(guesses.filter((r) => r.status === 401).length <= 5); assert.ok(guesses.some((r) => r.status === 429));
  kept2.tries = 5; assert.equal((await put("?board=signin", { passcode: "correct horse" })).status, 429); assert.equal((await go(link, "?board=data", { headers: mine })).status, 200);
  // a sign-out during a sign-in stays, and a reset during a sign-in is not undone
  { kept2.tries = 0; const slow = put("?board=signin", { passcode: "correct horse" }); await wait(15); const before = structuredClone(kept2.state); kept2.state.devices = kept2.state.devices.filter((d) => d.name !== "Chrome on Android"); assert.equal((await slow).status, 200); assert.equal(kept2.state.devices.length, 1, "only the new one"); kept2.state = before; kept2.tries = 0;
    const late = put("?board=signin", { passcode: "correct horse" }); await wait(15); const old = kept2.state; kept2.state = null; assert.equal((await late).status, 409); assert.equal(kept2.state, null); kept2.state = old; kept2.tries = 0; }
  // the owner's own link: no board data for a browser, tools for Claude, the page for the Antigravity helper, and a reset
  assert.equal((await go(TOKEN, "?board=data")).status, 401); assert.equal((await put("", { jsonrpc: "2.0", id: 1, method: "tools/list" }, {}, TOKEN)).status, 200);
  const helper = (q) => at.fetch(new Request(`https://w.example/mcp/${TOKEN}${q}`), envPage, more); assert.match(await (await helper("?board=data")).text(), /private thing/); assert.match(await (await helper("?board")).text(), /id="wall"/);
  assert.match(await (await go(TOKEN, "?board=reset")).text(), /data-mode="reset"/); assert.ok(kept2.state, "looking at the page resets nothing"); assert.equal((await put("?board=reset", {}, { origin: "https://evil.example" }, TOKEN)).status, 403); assert.equal((await put("?board=reset", {})).status, 401);
  assert.equal((await put("?board=reset", {}, {}, TOKEN)).status, 200); await closed(mine); assert.match(await (await go(link, "?board")).text(), /data-mode="choose"/);

  // pictures: stored beside the message, shown only to a signed-in device, seen by models that can see and by Claude
  const again = (await put("?board=signin", { passcode: "correct horse" })).headers.get("set-cookie").split(";")[0], me = { cookie: again }, jpeg = "/9j/4AAQSkZJRg==", asked = [];
  globalThis.fetch = async (u, init) => {
    u = String(u); const body = init?.body ? JSON.parse(init.body) : null, out = (x) => new Response(JSON.stringify(x)); if (body) asked.push([u, body]);
    if (u.endsWith("/models")) return out({ data: [{ id: "a/blind-200b:free", name: "x" }, { id: "b/sees-100b:free", name: "y", architecture: { input_modalities: ["text", "image"] } }] });
    if (u.endsWith("/key")) return out({ data: {} }); if (u.includes("/models?")) return out({ models: [] });
    if (u.includes("/interactions")) return out({ id: "v1", status: "in_progress" });
    if (u.includes(":generateContent")) return out({ candidates: [{ content: { parts: body.tools ? [{ executableCode: { code: "print(1)" } }, { codeExecutionResult: { outcome: "OUTCOME_OK", output: "PASS f(1): 1 = 1\n" } }, { text: "[]" }] : [{ text: "[]" }] } }] });
    return out({ model: body.models[0], choices: [{ message: { content: code ? "```python\ndef f(x): return x\n```" : "A red cup." } }] });
  };
  let code = false; const tell2 = async (body) => { await wait(3); const r = await put("?board=post", body, me); await wait(20); return [r.status, await r.json()]; };
  assert.equal((await tell2({ to: "openrouter", text: "What is this?", image: jpeg }))[0], 200);
  const chat = () => asked.filter(([u]) => u.endsWith("/chat/completions")).at(-1)[1]; assert.deepEqual(chat().models, ["b/sees-100b:free"]); assert.equal(chat().messages[1].content[1].image_url.url, "data:image/jpeg;base64," + jpeg);
  assert.equal(asked.find(([u]) => u.includes(":generateContent"))[1].contents[0].parts[1].inlineData.data, jpeg, "the checker sees it too");
  const shot = said.at(-2); assert.equal(shot.img, true); assert.ok(!JSON.stringify(said).includes(jpeg)); assert.equal((await go(link, `?board=picture&id=${shot.at}`)).status, 401);
  const got = await go(link, `?board=picture&id=${shot.at}`, { headers: me }); assert.equal(got.headers.get("content-type"), "image/jpeg"); assert.equal((await got.arrayBuffer()).byteLength, 10); assert.equal((await go(link, "?board=picture&id=../x", { headers: me })).status, 404);
  await tell2({ to: "openrouter", text: "Which colour?", reply_to: said.at(-1).at }); assert.equal(chat().messages[1].content.length, 2, "a follow-up still sees the picture");
  for (const image of ["<svg>", "iVBORw0KGgo=", "/9j/" + "A".repeat(2000001), 5]) assert.equal((await tell2({ to: "openrouter", text: "x", image }))[0], 400); assert.equal((await tell2({ to: "antigravity-agent", text: "x", image: jpeg }))[0], 400);
  await tell2({ to: "claude", text: "Look", image: jpeg }); const forClaude = said.at(-1).at, tool = async (args) => (await (await put("", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "board_read", arguments: args } }, {}, TOKEN)).json()).result.content;
  assert.match((await tool({ waiting_for: "claude" }))[0].text, /Look\n\[a picture is attached/); assert.deepEqual((await tool({ id: forClaude }))[1], { type: "image", data: jpeg, mimeType: "image/jpeg" });
  // code in an answer is run by the checker, and what the sandbox printed is quoted
  code = true; await tell2({ to: "openrouter", text: "Write f" }); assert.match(said.at(-1).text, /No mistakes found[^\n]*\n\nTest run in Google's Python sandbox, finished:\n```\nPASS f\(1\): 1 = 1\n```$/);
  code = false; asked.length = 0; await tell2({ to: "openrouter", text: "Hi" }); assert.ok(asked.every(([, b]) => !b.tools)); assert.doesNotMatch(said.at(-1).text, /Test run/); assert.ok(!JSON.stringify(asked).includes("google_search"), "a paid search is never asked for");
  // check on the web: the hosted agent gets the conversation and the instructions, the board a short title
  const target = said.at(-1).at; assert.equal((await tell2({ to: "antigravity-agent", verify: true, reply_to: target }))[0], 200); assert.equal(said.at(-1).text, "Check this on the web"); assert.match(asked.at(-1)[1].input, /Verdict: correct[\s\S]*ANSWER \(openrouter\):\nA red cup/);
  assert.equal((await tell2({ to: "antigravity-agent", verify: true }))[0], 400); assert.equal((await tell2({ to: "openrouter", verify: true, reply_to: target }))[0], 400);
  globalThis.fetch = realFetch;
}
// a message from the person to Claude starts the owner's Claude task; nothing else does, and the token goes only to Anthropic
{
  const fired = [], talk = []; let status = 200; const was = globalThis.fetch;
  globalThis.fetch = async (u, o) => { if (!String(u).includes("anthropic") && !String(u).includes("evil")) return new Response('{"data":[]}'); fired.push([String(u), o]); return new Response(JSON.stringify(status === 200 ? { type: "routine_fire" } : { error: { message: "bad token" } }), { status }); };
  const url = "https://api.anthropic.com/v1/claude_code/routines/trig_1/fire", make = (e) => createCore({ ...env, CLAUDE_TASK_URL: url, CLAUDE_TASK_TOKEN: "secret-token", ...e }, { board: { post: async (m) => { talk.push(m); }, read: async (k) => talk.slice(-k) }, background: async (w) => w });
  const c = make(); await c.board.post({ to: "claude", text: "a private question" }); assert.equal(fired.length, 1); assert.equal(fired[0][0], url); assert.equal(fired[0][1].headers.authorization, "Bearer secret-token"); assert.equal(fired[0][1].body, JSON.stringify({ text: `Board message id: ${talk[0].at}` }), "only the id travels");
  assert.equal((await c.board.data(50)).wakes, true); assert.doesNotMatch(JSON.stringify(await c.board.data(50)), /secret-token|routines/);
  await wait(3); await on(c, "board_post", { from: "antigravity", to: "claude", text: "done" }); await c.board.post({ to: "antigravity", text: "x" }); assert.equal(fired.length, 1, "AIs do not wake Claude");
  status = 401; await wait(3); await c.board.post({ to: "claude", text: "again" }); await wait(20); assert.match(talk.at(-1).text, /^No answer: Claude could not be started \(HTTP 401/); assert.deepEqual([talk.at(-1).from, talk.at(-1).to], ["claude", "user"]);
  for (const bad of ["https://evil.example/v1/claude_code/routines/x/fire", "https://api.anthropic.com.evil.example/v1/claude_code/routines/x/fire", "http://api.anthropic.com/v1/claude_code/routines/x/fire", ""]) { fired.length = 0; const d = make({ CLAUDE_TASK_URL: bad }); await wait(3); await d.board.post({ to: "claude", text: "x" }); assert.equal(fired.length, 0, bad); assert.equal((await d.board.data(50)).wakes, false); }
  globalThis.fetch = was;
}
// usage page: the numbers OpenRouter reports, and the counts of the requests that passed through
const seen = [], counting = { count: (...a) => seen.push(a.slice(0, 3)), read: async () => ({ since: 1, days: {}, utc: "2026-12-24", pacific: "2026-12-24" }) };
const site2 = await fresh(3), withUsage = { ...extras, usage: counting };
const usagePage = async () => (await site2.fetch(new Request(url("board=usage")), envPage, withUsage)).json();
let numbers = await usagePage();
assert.deepEqual([numbers.openrouter.used, numbers.openrouter.limit, numbers.openrouter.left, numbers.openrouter.spent], [9, 50, 41, 0.5]);
assert.ok(numbers.openrouter.resetsAt > Date.now() && numbers.gemini.resetsAt > Date.now() && numbers.gemini.resetsAt - Date.now() <= 864e5);
assert.doesNotMatch(JSON.stringify(numbers), /secret-label/, "the key's label can hold a part of the key");
await site2.fetch(new Request(url(""), { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "ask_models", arguments: { models: ["gemini-3.5-flash-lite", "x/coder:free"], prompt: "capital?" } } }) }), envPage, withUsage);
assert.deepEqual(seen.sort(), [["gemini", "gemini-3.5-flash-lite", true], ["openrouter", "x/coder", true]]);

// plan limits reported from outside: only the known services, only well-formed numbers, only from the page itself or the helper
const told = []; counting.meter = async (...a) => { told.push(a); };
const report = (body, headers = {}) => site2.fetch(new Request(url("board=meter"), { method: "POST", body: JSON.stringify(body), headers }), envPage, withUsage);
assert.equal((await report({ service: "claude", windows: [{ name: "week", left: 0.4, resetsAt: 5, extra: "dropped" }] })).status, 200);
assert.deepEqual([told[0][0], told[0][1].windows], ["claude", [{ name: "week", left: 0.4, resetsAt: 5 }]]);
for (const bad of [{ service: "x", windows: [] }, { service: "claude", windows: [{ name: "week", left: 40 }] }, { service: "claude", windows: [{ name: "", left: 1 }] }, { service: "claude", windows: Array(9).fill({ name: "w", left: 1 }) }]) assert.equal((await report(bad)).status, 400);
assert.equal((await report({ service: "claude", windows: [] }, { origin: "https://evil.example" })).status, 403);
assert.equal(told.length, 1);

// board storage: reads come from the cache, a new message is seen at once, and counts survive a lost cache
const { vercelBoard, vercelUsage, vercelDoor } = await import("./board-vercel.mjs");
const files = new Map(), calls = { put: 0, list: 0, get: 0 };
let broken = false;
const blob = {
  put: async (name, body, o) => { calls.put++; files.set(o.addRandomSuffix ? `${name}-${calls.put}` : name, body); },
  list: async ({ prefix }) => { calls.list++; await wait(5); return { blobs: [...files.keys()].filter((k) => k.startsWith(prefix)).map((k) => ({ pathname: k, url: k })) }; },
  get: async (name) => { calls.get++; if (broken) throw new Error("storage is down"); return files.has(name) ? { stream: new Response(files.get(name)).body } : null; },
  del: async (names) => names.forEach((k) => files.delete(k)),
};
const memory = () => { const m = new Map(); return { get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), set: async (k, v) => void m.set(k, JSON.stringify(v)) }; };
const envBlob = { BLOB_READ_WRITE_TOKEN: "t" }, shared = memory();
const meter = vercelUsage(envBlob, { blob, cache: shared }), store = vercelBoard(envBlob, meter, { blob, cache: shared }), other = vercelBoard(envBlob, meter, { blob, cache: shared });
assert.equal(vercelBoard({}, meter, { blob, cache: shared }), null);
const say = (at, text) => ({ at, from: "claude", to: "antigravity", text });
await store.post(say(1000, "one")); await store.post(say(2000, "two"));
for (let i = 0; i < 20; i++) assert.deepEqual((await store.read(50)).map((m) => m.text), ["one", "two"]);
assert.deepEqual([calls.list, calls.put], [1, 2], "twenty reads list the store once");
assert.deepEqual((await store.read(1)).map((m) => m.text), ["two"]);
await other.post(say(3000, "three")); // another server instance
assert.equal((await store.read(50)).at(-1).text, "three");
const [, during] = await Promise.all([store.post(say(4000, "four")), wait(0).then(() => other.read(50))]); // a list that overlaps a new message
assert.ok(during.length >= 3);
assert.equal((await other.read(50)).at(-1).text, "four", "an overlapping list is never kept as the current one");
for (let i = 0; i < 205; i++) files.set(`board/0000-${String(i).padStart(3, "0")}`, JSON.stringify(say(i, "old")));
await store.post(say(5000, "five")); assert.equal((await store.read(50)).length, 50);
assert.equal([...files.keys()].filter((k) => k.startsWith("board/")).length, 200, "the oldest are deleted");
meter.count("gemini", "g", true, 100); meter.count("gemini", "g", false, 9); await meter.flush();
let state = await meter.read();
assert.deepEqual(state.days[state.pacific]["gemini g"], [1, 1, 100]);
assert.ok(state.days[state.utc]["storage write"][0] >= calls.list + calls.put - 1);
await meter.meter("claude", { at: 7, windows: [] }); assert.equal((await meter.read()).meters.claude.at, 7);
const later = vercelUsage(envBlob, { blob, cache: memory() }); // the cache forgot: the copy in the store carries on
later.count("gemini", "g", true, 50); state = await later.read();
assert.ok(state.days[state.pacific]["gemini g"][0] >= 2);
broken = true;
const lost = vercelUsage(envBlob, { blob, cache: memory() }), copyBefore = files.get("usage/counts.json");
lost.count("gemini", "g", true, 1); await lost.flush(); await assert.rejects(lost.read());
assert.equal(files.get("usage/counts.json"), copyBefore, "a store that does not answer is never overwritten with empty counts");
broken = false; assert.ok((await lost.read()).days, "and the waiting counts are added later");
// the door's storage: the cache is only a copy, "none" comes only from the store itself, a failure throws
{
  const cache = memory(), a = vercelDoor(envBlob, meter, { blob, cache }), b2 = vercelDoor(envBlob, meter, { blob, cache: memory() });
  assert.equal(vercelDoor({}, meter, { blob, cache }), null); assert.equal(await a.load(), null); await a.save({ salt: "s", hash: "h", devices: [] }); assert.equal((await b2.load()).hash, "h", "it survives a lost cache");
  broken = true; await assert.rejects(vercelDoor(envBlob, meter, { blob, cache: memory() }).load()); broken = false;
  // a picture goes when its message goes
  const old = 1; await store.putPicture(old, "/9j/4AAQSkZJRg=="); assert.ok(files.has(`picture/${old}.jpg`)); files.set("board/1970-01-01T00-00-00-001Z-user.json", JSON.stringify(say(old, "old picture")));
  for (const k of [...files.keys()].filter((k) => k.startsWith("board/0000"))) { files.set(k.replace("0000", "2021"), files.get(k)); files.delete(k); } // so that it is the oldest
  await store.post(say(6000, "six")); await store.read(50); assert.ok(!files.has(`picture/${old}.jpg`)); await store.putPicture(7000, "/9j/4AAQSkZJRg=="); assert.equal(await other.picture(8000), null);
}
// delete and pin: a pinned conversation outlives the clean-up and is always read, a deleted one goes with its picture, and its late answer is dropped
{
  files.clear(); const cache = memory(), s = vercelBoard(envBlob, meter, { blob, cache }), at = (i) => Date.UTC(2026, 0, 1) + i * 1000, user = (i, x = {}) => ({ at: at(i), from: "user", to: "openrouter", text: "m" + i, ...x });
  for (let i = 0; i < 3; i++) await s.post(user(i)); await s.putPicture(at(1), "/9j/4AAQSkZJRg==");
  await s.read(50); await s.pin([at(0)], true); await s.read(50); assert.deepEqual(s.pins(), [at(0)]);
  await s.post(user(3, { re: at(0) })); await s.read(50); assert.deepEqual(s.pins(), [at(0), at(3)], "a new message in a pinned conversation is pinned too");
  for (let i = 10; i < 230; i++) files.set(`board/${new Date(at(i)).toISOString().replace(/[:.]/g, "-")}-user.json-x`, JSON.stringify(user(i)));
  await s.post(user(300)); let msgs = await s.read(50); assert.equal(msgs.length, 52); assert.deepEqual(msgs.slice(0, 2).map((m) => m.text), ["m0", "m3"]); assert.equal((await s.read(5)).length, 5);
  assert.ok([...files.keys()].some((k) => k.includes("2026-01-01T00-00-00-000Z"))); assert.ok(![...files.keys()].some((k) => k.includes("2026-01-01T00-00-01-000Z")), "the unpinned old one is gone");
  await s.pin([at(0), at(3)], false); assert.equal((await s.read(50)).length, 50); assert.deepEqual(s.pins(), []);
  await s.post(user(301)); await s.putPicture(at(301), "/9j/4AAQSkZJRg=="); await s.pin([at(301)], true); await s.remove([at(301)]); msgs = await s.read(50);
  assert.ok(!msgs.some((m) => m.at === at(301)) && !files.has(`picture/${at(301)}.jpg`) && !s.pins().length); assert.ok(await s.gone(at(301)));
  broken = true; await assert.rejects(s.pin([at(300)], true)); await s.post(user(302)); await assert.rejects(s.read(50)); assert.equal([...files.keys()].filter((k) => k.startsWith("board/")).length > 150, true); broken = false; // no pins file to be had: nothing is deleted
  const c = createCore(env, { board: s }); for (const ids of [undefined, [], ["x"], Array(101).fill(1)]) await assert.rejects(c.board.remove(ids)); await assert.rejects(c.board.pin([1.5], true));
  const refused = await c.handleMessage({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "board_post", arguments: { from: "claude", to: "user", text: "late", reply_to: at(301) } } }); assert.match(refused.result.content[0].text, /stopped or deleted that task/);
  // stop: the task ends at once, the late answer is dropped, and it cannot be stopped twice; older messages come only when asked for
  assert.equal(s.more(), true); const olderOnes = (await c.board.older()).messages; assert.ok(olderOnes.length > 150 && olderOnes.length > (await s.read(50)).length); assert.equal((await c.board.data(50)).more, true);
  let finish; const slowFetch = globalThis.fetch, asked = []; globalThis.fetch = async (u, o) => { if (/chat\/completions|generateContent/.test(u)) { asked.push(u); await new Promise((r) => { finish = r; }); } return slowFetch(u, o); };
  await c.board.post({ to: "openrouter", text: "stop me" }); while (!finish) await wait(5); const q = (await s.read(50)).at(-1); assert.equal(await c.board.stop(q.at), "Stopped."); finish(); await wait(80); globalThis.fetch = slowFetch;
  const after = (await s.read(50)).filter((m) => m.re === q.at); assert.deepEqual(after.map((m) => m.text), ["No answer: You stopped this."]); assert.equal(asked.length, 1, "the second model is not asked"); await assert.rejects(c.board.stop(q.at)); await assert.rejects(c.board.stop(5));
  assert.ok(!c.TOOLS.some((t) => /delete|pin/.test(t.name)), "no tool deletes or pins");
}
// alerts with the board closed: an empty call, signed with the server's key, only to push services and only for signed-in devices
{
  const keep = { state: null }, box = { load: async () => structuredClone(keep.state), save: async (v) => { keep.state = structuredClone(v); } }, doorNow = { state: null }, door = { load: async () => structuredClone(doorNow.state), save: async (v) => { doorNow.state = structuredClone(v); }, tries: async () => 0, setTries: async () => {} };
  const at = await import("./dist/worker.mjs?6"), said = [], more = { board: { post: async (m) => { said.push(m); }, read: async (k) => said.slice(-k) }, background: async (w) => w, door, push: box, notify: () => at.callDevices(box, door) };
  const lead = await at.default.fetch(new Request(`https://w.example/mcp/${TOKEN}?board`, { headers: { "sec-fetch-site": "none" } }), envPage, more), link = lead.headers.get("location").split("?")[0];
  const go = (q, body, headers = {}) => at.default.fetch(new Request(`https://w.example${link}?board=${q}`, { method: body ? "POST" : "GET", body: body && JSON.stringify(body), headers }), envPage, more);
  const cookie = { cookie: (await go("signin", { passcode: "correct horse" })).headers.get("set-cookie").split(";")[0] };
  const { key } = await (await go("push", null, cookie)).json(); assert.equal(Buffer.from(key, "base64url").length, 65); assert.equal((await (await go("push", null, cookie)).json()).key, key, "one key for good");
  const good = "https://fcm.googleapis.com/fcm/send/abc", dead = "https://updates.push.services.mozilla.com/wpush/v2/x";
  for (const endpoint of ["http://fcm.googleapis.com/x", "https://evil.example/x", "https://fcm.googleapis.com.evil.example/x", "https://evil.example/fcm.googleapis.com/", "https://169.254.169.254/", 5]) assert.equal((await go("push", { endpoint, on: true }, cookie)).status, 400, String(endpoint));
  assert.equal((await go("push", { endpoint: good, on: true }, { ...cookie, origin: "https://evil.example" })).status, 403);
  assert.equal((await go("push", { endpoint: good, on: true }, cookie)).status, 200); keep.state.subs.push({ device: keep.state.subs[0].device, endpoint: dead }, { device: "gone", endpoint: good + "2" });
  const was = globalThis.fetch, calls = []; globalThis.fetch = async (u, o) => { if (!/fcm|mozilla/.test(u)) return was(u, o); calls.push([u, o]); return new Response("", { status: u === dead ? 410 : 201 }); };
  await at.default.fetch(new Request(`https://w.example/mcp/${TOKEN}`, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "board_post", arguments: { from: "claude", to: "user", text: "secret answer" } } }) }), envPage, more);
  globalThis.fetch = was; assert.deepEqual(calls.map((c) => c[0]).sort(), [good, dead].sort()); assert.ok(calls.every(([, o]) => o.body === undefined) && !JSON.stringify(calls).includes("secret answer"));
  const [, jwt, k] = calls.find((c) => c[0] === good)[1].headers.authorization.match(/^vapid t=(.+), k=(.+)$/), [h, p, sig] = jwt.split("."); assert.equal(k, key);
  const pub = await crypto.subtle.importKey("raw", Buffer.from(key, "base64url"), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]); assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, Buffer.from(sig, "base64url"), Buffer.from(`${h}.${p}`)));
  const claims = JSON.parse(Buffer.from(p, "base64url")); assert.equal(claims.aud, "https://fcm.googleapis.com"); assert.ok(claims.exp * 1000 < Date.now() + 24 * 3600e3);
  assert.deepEqual(keep.state.subs.map((s) => s.endpoint), [good], "addresses that are gone, and signed-out devices, are forgotten");
  assert.equal((await go("push", { endpoint: good, on: false }, cookie)).status, 200); assert.equal(keep.state.subs.length, 0);
}
mock.close();
console.log("all worker checks passed");
