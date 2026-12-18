// Self-check for the online server: runs the bundled Worker's fetch handler against mock APIs.
import { createServer } from "node:http";
import assert from "node:assert/strict";
const mock = createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    res.setHeader("content-type", "application/json");
    if (req.url.endsWith("/models")) return res.end(JSON.stringify({ data: [{ id: "x/coder:free", name: "Coder", context_length: 1000, pricing: { prompt: "0", completion: "0" } }] }));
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
assert.deepEqual(tools.result.tools.map((t) => t.name), ["list_models", "ask_model", "ask_models", "antigravity", "check_setup"]);
const both = await (await post(`/mcp/${TOKEN}`, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "ask_models", arguments: { models: ["gemini-3.5-flash-lite", "x/coder:free"], prompt: "capital?" } } })).json();
assert.match(both.result.content[0].text, /gemini-3\.5-flash-lite \[\d+s\]:\nCanberra[\s\S]*x\/coder:free \[\d+s\]:\nCanberra/);
const bad = await post(`/mcp/${TOKEN}`, null);
assert.equal(bad.status, 400);
assert.equal((await bad.json()).error.code, -32600);
// Vercel build: same handler, secrets from process.env, path under /api.
Object.assign(process.env, env);
const { default: vercel } = await import("./vercel/api/mcp/[token].mjs");
const vr = await vercel.fetch(new Request(`https://v.example/api/mcp/${TOKEN}`, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/list" }) }));
assert.equal((await vr.json()).result.tools.length, 5);
assert.equal((await vercel.fetch(new Request("https://v.example/api/mcp/wrong", { method: "POST", body: "{}" }))).status, 404);
// rate limit: a leaked link cannot run unlimited requests
const limited = await worker.fetch(new Request(`https://w.example/mcp/${TOKEN}`, { method: "POST", body: "{}" }), { ...env, RATE_LIMIT_PER_MINUTE: "1" });
assert.equal(limited.status, 429);
// shared board: tools appear only with storage; post then read round-trips through it
const { createCore } = await import("../plugins/tri-brain/server/core.mjs");
const saved = [];
const boardCore = createCore(env, { board: { post: async (m) => saved.push(m), read: async (n) => saved.slice(-n) } });
const call = async (name, args) => (await boardCore.handleMessage({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).result;
assert.deepEqual(boardCore.TOOLS.map((t) => t.name), ["list_models", "ask_model", "ask_models", "antigravity", "board_post", "board_read", "check_setup"]);
assert.match((await call("board_read", {})).content[0].text, /board is empty/);
assert.match((await call("board_post", { from: "claude", text: "Antigravity: please test the parser." })).content[0].text, /for antigravity/);
assert.equal((await call("board_post", { from: "someone", text: "x" })).isError, true);
assert.match((await call("board_read", { limit: 5 })).content[0].text, /claude -> antigravity:\nAntigravity: please test the parser\./);
// board viewer: needs a board; page is private, nonce-locked, and its data comes from the board
const view = (q, extras) => worker.fetch(new Request(`https://w.example/mcp/${TOKEN}?${q}`), { ...env, RATE_LIMIT_PER_MINUTE: "1000" }, extras);
assert.equal((await view("board")).status, 404);
const page = await view("board", { board: { read: async () => saved } });
assert.equal(page.status, 200);
assert.equal(page.headers.get("cache-control"), "no-store");
assert.equal(page.headers.get("referrer-policy"), "no-referrer");
const html = await page.text(), nonce = page.headers.get("content-security-policy").match(/nonce-(\w+)/)[1];
assert.ok(html.includes(`<script nonce="${nonce}">`) && !/innerHTML/.test(html));
const data = await (await view("board=data", { board: { read: async () => saved } })).json();
assert.equal(data.messages[0].text, "Antigravity: please test the parser.");
assert.equal((await worker.fetch(new Request(`https://w.example/mcp/wrong?board`), env)).status, 404);
mock.close();
console.log("all worker checks passed");
