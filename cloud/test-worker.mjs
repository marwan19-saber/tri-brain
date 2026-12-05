// Self-check for the online server: runs the bundled Worker's fetch handler against mock APIs.
import { createServer } from "node:http";
import assert from "node:assert/strict";
const mock = createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    res.setHeader("content-type", "application/json");
    if (req.url.includes("/ai/run/")) return res.end(JSON.stringify({ result: { image: "/9j/AAAA" } }));
    if (req.url.endsWith("/models")) return res.end(JSON.stringify({ data: [{ id: "x/coder:free", name: "Coder", context_length: 1000, pricing: { prompt: "0", completion: "0" } }] }));
    if (req.url.includes(":generateContent")) return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Canberra" }] } }] }));
    res.end(JSON.stringify({ model: "x/coder:free", choices: [{ message: { content: "Canberra" } }] }));
  });
});
await new Promise((r) => mock.listen(0, r));
const base = `http://127.0.0.1:${mock.address().port}`;
const { default: worker } = await import("./dist/worker.mjs");
const TOKEN = "a".repeat(40);
const env = { ACCESS_TOKEN: TOKEN, GEMINI_API_KEY: "g", OPENROUTER_API_KEY: "o", GEMINI_BASE_URL: base, OPENROUTER_BASE_URL: base, CLOUDFLARE_ACCOUNT_ID: "a", CLOUDFLARE_API_TOKEN: "t", CLOUDFLARE_API_BASE: base };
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
assert.deepEqual(tools.result.tools.map((t) => t.name), ["list_models", "ask_model", "ask_models", "generate_image", "check_setup"]);
const img = await (await post(`/mcp/${TOKEN}`, { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "generate_image", arguments: { prompt: "a poster" } } })).json();
assert.equal(img.result.content[0].type, "image");
assert.doesNotMatch(img.result.content[1].text, /Saved to/); // online server returns the image only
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
mock.close();
console.log("all worker checks passed");
