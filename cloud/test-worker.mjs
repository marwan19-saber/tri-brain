// Self-check for the online server: runs the bundled Worker's fetch handler against mock APIs.
import { createServer } from "node:http";
import assert from "node:assert/strict";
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
const env = { ACCESS_TOKEN: TOKEN, GEMINI_API_KEY: "g", OPENROUTER_API_KEY: "o", GEMINI_BASE_URL: base, OPENROUTER_BASE_URL: base };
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
Object.assign(process.env, env);
const { default: vercel } = await import("./vercel/api/mcp/[token].mjs");
const vr = await vercel.fetch(new Request(`https://v.example/api/mcp/${TOKEN}`, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/list" }) }));
assert.equal((await vr.json()).result.tools.length, 6);
assert.equal((await vercel.fetch(new Request("https://v.example/api/mcp/wrong", { method: "POST", body: "{}" }))).status, 404);
assert.equal((await post(`/mcp/${TOKEN}`, Array(11).fill({ jsonrpc: "2.0", id: 1, method: "ping" }))).status, 400);
// late answers need waitUntil: the deployed package must bring it, with time to use it
const { readFileSync } = await import("node:fs");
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
const { vercelBoard, vercelUsage } = await import("./board-vercel.mjs");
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
mock.close();
console.log("all worker checks passed");
