// Self-check: runs the MCP server against local mock Gemini/OpenRouter APIs.
// Usage: node server/test.mjs
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const seen = [];
const mock = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    seen.push({ url: req.url, headers: req.headers, body: JSON.parse(body) });
    res.setHeader("content-type", "application/json");
    if (req.url.includes(":generateContent")) {
      res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Canberra (gemini)" }] } }] }));
    } else if (req.url.endsWith("/chat/completions")) {
      if (JSON.parse(body).messages.at(-1).content === "fail") { res.statusCode = 401; return res.end(JSON.stringify({ error: { message: "bad key" } })); }
      res.end(JSON.stringify({ model: "nvidia/nemotron-3-ultra-550b-a55b:free", choices: [{ message: { role: "assistant", content: "Canberra (openrouter)" }, finish_reason: "stop" }] }));
    } else { res.statusCode = 404; res.end("{}"); }
  });
});
await new Promise((r) => mock.listen(0, r));
const base = `http://127.0.0.1:${mock.address().port}`;

const proc = spawn(process.execPath, [fileURLToPath(new URL("./index.mjs", import.meta.url))], {
  env: { ...process.env, OPENROUTER_API_KEY: "or-test", GEMINI_API_KEY: "g-test", OPENROUTER_MODEL: "${user_config.openrouter_model}",
    GEMINI_MODEL: "${user_config.gemini_model}", OPENROUTER_BASE_URL: base, GEMINI_BASE_URL: base },
});
const pending = new Map();
let buf = "";
proc.stdout.on("data", (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
    pending.get(m.id)?.(m); pending.delete(m.id);
  }
});
let nextId = 1;
const rpc = (method, params) => new Promise((r) => { const id = nextId++; pending.set(id, r); proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });

const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
assert.equal(init.result.serverInfo.name, "tri-brain");
proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

const list = await rpc("tools/list", {});
assert.deepEqual(list.result.tools.map((t) => t.name), ["ask_gemini", "ask_openrouter", "ask_both"]);

const g = await rpc("tools/call", { name: "ask_gemini", arguments: { prompt: "capital?" } });
assert.match(g.result.content[0].text, /gemini-flash-latest[\s\S]*Canberra \(gemini\)/); // unset placeholder falls back to default
const gReq = seen.at(-1);
assert.equal(gReq.headers["x-goog-api-key"], "g-test");
assert.equal(gReq.url, "/models/gemini-flash-latest:generateContent");

const c = await rpc("tools/call", { name: "ask_openrouter", arguments: { prompt: "capital?" } });
assert.match(c.result.content[0].text, /nemotron-3-ultra-550b-a55b:free[\s\S]*Canberra \(openrouter\)/);
assert.equal(seen.at(-1).headers.authorization, "Bearer or-test");
assert.equal(seen.at(-1).body.model, "nvidia/nemotron-3-ultra-550b-a55b:free"); // unset placeholder falls back to default
assert.deepEqual(seen.at(-1).body.models, ["nvidia/nemotron-3-ultra-550b-a55b:free", "openrouter/free"]);
assert.equal(seen.at(-1).body.messages.at(-1).content, "capital?");

const both = await rpc("tools/call", { name: "ask_both", arguments: { prompt: "fail" } });
assert.equal(both.result.isError, undefined); // one side failed, one worked
assert.match(both.result.content[0].text, /Canberra \(gemini\)[\s\S]*\[error\] HTTP 401: bad key/);

const empty = await rpc("tools/call", { name: "ask_gemini", arguments: {} });
assert.equal(empty.result.isError, true);

const unknown = await rpc("tools/call", { name: "nope", arguments: { prompt: "x" } });
assert.equal(unknown.error.code, -32602);

const missing = await rpc("bogus/method", {});
assert.equal(missing.error.code, -32601);

proc.kill(); mock.close();
console.log("all tri-brain server checks passed");
