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
    if (req.url.startsWith("/hang/") && req.url.includes("gemini-3.8-flash")) {
      return; // never answers
    } else if (req.url.startsWith("/chain") && /gemini-3\.(8|6)-flash:generateContent/.test(req.url)) {
      res.statusCode = req.url.includes("3.8") ? 503 : 429; return res.end(JSON.stringify({ error: { message: "busy or quota" } }));
    } else if (req.url.includes("busy-model:generateContent")) {
      res.statusCode = 503; return res.end(JSON.stringify({ error: { message: "high demand" } }));
    } else if (req.url.includes(":generateContent")) {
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
  env: { ...process.env, TRI_BRAIN_RETRY_DELAY_MS: "10", OPENROUTER_API_KEY: "or-test", GEMINI_API_KEY: "g-test", OPENROUTER_MODEL: "${user_config.openrouter_model}",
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
assert.match(g.result.content[0].text, /gemini-3\.8-flash[\s\S]*Canberra \(gemini\)/); // unset placeholder falls back to default
const gReq = seen.at(-1);
assert.equal(gReq.headers["x-goog-api-key"], "g-test");
assert.equal(gReq.url, "/models/gemini-3.8-flash:generateContent");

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

// Busy Gemini model: retried, then falls back to the lite model.
const proc2 = spawn(process.execPath, [fileURLToPath(new URL("./index.mjs", import.meta.url))], {
  env: { ...process.env, TRI_BRAIN_RETRY_DELAY_MS: "10", GEMINI_API_KEY: "g-test", GEMINI_MODEL: "busy-model", GEMINI_BASE_URL: base },
});
const out2 = await new Promise((resolve) => {
  let b = ""; proc2.stdout.on("data", (d) => { b += d; const lines = b.split("\n").filter(Boolean); if (lines.length >= 2) resolve(JSON.parse(lines[1])); });
  proc2.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) + "\n");
  proc2.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "ask_gemini", arguments: { prompt: "q" } } }) + "\n");
});
assert.match(out2.result.content[0].text, /gemini-3\.5-flash-lite[\s\S]*Canberra \(gemini\)/);
assert.equal(seen.filter((s) => s.url.includes("busy-model")).length, 1); // no retry, straight to next model

// 3.8 Flash busy (503) and 3.6 Flash out of quota (429): 3.5 Flash Lite answers; 429 is not retried.
const proc3 = spawn(process.execPath, [fileURLToPath(new URL("./index.mjs", import.meta.url))], {
  env: { ...process.env, TRI_BRAIN_RETRY_DELAY_MS: "10", GEMINI_API_KEY: "g-test", GEMINI_BASE_URL: base + "/chain" },
});
const out3 = await new Promise((resolve) => {
  let b = ""; proc3.stdout.on("data", (d) => { b += d; const lines = b.split("\n").filter(Boolean); if (lines.length >= 2) resolve(JSON.parse(lines[1])); });
  proc3.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) + "\n");
  proc3.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "ask_gemini", arguments: { prompt: "q" } } }) + "\n");
});
assert.match(out3.result.content[0].text, /gemini-3\.5-flash-lite[\s\S]*Canberra \(gemini\)/);
assert.equal(seen.filter((s) => s.url === "/chain/models/gemini-3.8-flash:generateContent").length, 1); // busy: not retried
assert.equal(seen.filter((s) => s.url === "/chain/models/gemini-3.6-flash:generateContent").length, 0); // Lite answered first

// 3.8 Flash hangs: per-request timeout moves on to 3.6 Flash quickly.
const proc4 = spawn(process.execPath, [fileURLToPath(new URL("./index.mjs", import.meta.url))], {
  env: { ...process.env, TRI_BRAIN_RETRY_DELAY_MS: "10", TRI_BRAIN_REQUEST_TIMEOUT_MS: "300", GEMINI_API_KEY: "g-test", GEMINI_BASE_URL: base + "/hang" },
});
const t0 = Date.now();
const out4 = await new Promise((resolve) => {
  let b = ""; proc4.stdout.on("data", (d) => { b += d; const lines = b.split("\n").filter(Boolean); if (lines.length >= 2) resolve(JSON.parse(lines[1])); });
  proc4.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) + "\n");
  proc4.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "ask_gemini", arguments: { prompt: "q" } } }) + "\n");
});
assert.match(out4.result.content[0].text, /gemini-3\.5-flash-lite[\s\S]*Canberra \(gemini\)/);
assert.ok(Date.now() - t0 < 3000, "hang handled quickly");

// Everything hangs: the total budget ends the call with an error instead of waiting forever.
const proc5 = spawn(process.execPath, [fileURLToPath(new URL("./index.mjs", import.meta.url))], {
  env: { ...process.env, TRI_BRAIN_REQUEST_TIMEOUT_MS: "300", TRI_BRAIN_BUDGET_MS: "800", GEMINI_API_KEY: "g-test", GEMINI_MODEL: "gemini-3.8-flash", GEMINI_BASE_URL: base + "/hang" },
});
const t1 = Date.now();
const out5 = await new Promise((resolve) => {
  let b = ""; proc5.stdout.on("data", (d) => { b += d; const lines = b.split("\n").filter(Boolean); if (lines.length >= 2) resolve(JSON.parse(lines[1])); });
  proc5.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) + "\n");
  proc5.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "ask_gemini", arguments: { prompt: "q" } } }) + "\n");
});
assert.ok(Date.now() - t1 < 3000, "budget enforced");
assert.ok(out5.result.isError || /Canberra/.test(out5.result.content[0].text));

// Saved setting "gemini-flash-latest" (old default) maps to 3.8 Flash, so the busy model is tried once.
const proc6 = spawn(process.execPath, [fileURLToPath(new URL("./index.mjs", import.meta.url))], {
  env: { ...process.env, GEMINI_API_KEY: "g-test", GEMINI_MODEL: "gemini-flash-latest", GEMINI_BASE_URL: base + "/chain6" },
});
const before = seen.length;
const out6 = await new Promise((resolve) => {
  let b = ""; proc6.stdout.on("data", (d) => { b += d; const lines = b.split("\n").filter(Boolean); if (lines.length >= 2) resolve(JSON.parse(lines[1])); });
  proc6.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) + "\n");
  proc6.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "ask_gemini", arguments: { prompt: "q" } } }) + "\n");
});
assert.match(out6.result.content[0].text, /gemini-3\.5-flash-lite[\s\S]*Canberra/);
assert.deepEqual(seen.slice(before).map((s) => s.url), ["/chain6/models/gemini-3.8-flash:generateContent", "/chain6/models/gemini-3.5-flash-lite:generateContent"]);

proc.kill(); proc2.kill(); proc3.kill(); proc4.kill(); proc5.kill(); proc6.kill(); mock.close();
console.log("all tri-brain server checks passed");
