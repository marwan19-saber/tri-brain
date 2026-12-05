// Self-check: runs the MCP server against local mock Gemini and OpenRouter APIs.
// Usage: node server/test.mjs
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readFileSync, rmSync } from "node:fs";
import { dirname } from "node:path";

const seen = [];
const mock = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const json = body ? JSON.parse(body) : null;
    seen.push({ method: req.method, url: req.url, headers: req.headers, body: json });
    res.setHeader("content-type", "application/json");
    const u = req.url;
    if (u.includes("/models?pageSize=1")) return res.end(JSON.stringify({ models: [] }));
    if (u.endsWith("/key")) return res.end(JSON.stringify({ data: { label: "tri-brain", usage: 0, limit: 1, is_free_tier: true } }));
    if (u.endsWith("/user/tokens/verify")) return res.end(JSON.stringify({ result: { status: "active" } }));
    if (u.endsWith("/models") && req.method === "GET") {
      return res.end(JSON.stringify({ data: [
        { id: "qwen/qwen-coder:free", name: "Qwen Coder", context_length: 262144, description: "Coding model.", pricing: { prompt: "0", completion: "0" }, architecture: { input_modalities: ["text"], output_modalities: ["text"] } },
        { id: "nvidia/nemotron-ultra:free", name: "Nemotron Ultra", context_length: 1000000, description: "Reasoning model.", pricing: { prompt: "0", completion: "0" }, architecture: { input_modalities: ["text", "image"], output_modalities: ["text"] } },
        { id: "google/lyria:free", name: "Lyria", description: "Music.", pricing: { prompt: "0", completion: "0" }, architecture: { output_modalities: ["audio"] } },
        { id: "openai/gpt-paid", name: "Paid", description: "Paid.", pricing: { prompt: "0.000001", completion: "0.000002" } },
        { id: "openrouter/free", name: "Free router", pricing: { prompt: "0", completion: "0" } },
      ] }));
    }
    if (u.includes("/ai/run/@cf/black-forest-labs/flux-1-schnell")) {
      if (req.headers.authorization !== "Bearer cf-test") { res.statusCode = 401; return res.end(JSON.stringify({ errors: [{ message: "bad token" }] })); }
      return res.end(JSON.stringify({ success: true, result: { image: "/9j/" + Buffer.from("fake-jpeg").toString("base64") } }));
    }
    if (u.includes("/hang/")) return; // never answers
    if (u.includes(":generateContent")) {
      if (/gemini-3\.8-flash/.test(u) && u.startsWith("/busy")) { res.statusCode = 503; return res.end(JSON.stringify({ error: { message: "high demand" } })); }
      const model = u.match(/models\/([^:]+):/)[1];
      return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: `Canberra from ${model}` }] } }] }));
    }
    if (u.endsWith("/chat/completions")) {
      if (json.messages.at(-1).content === "fail") { res.statusCode = 401; return res.end(JSON.stringify({ error: { message: "bad key" } })); }
      const used = json.models[0] === "retired/model:free" ? "openrouter/free" : json.models[0] === "openrouter/free" ? "some/free-model:free" : json.models[0];
      return res.end(JSON.stringify({ model: used, choices: [{ message: { role: "assistant", content: `Canberra from ${used}` }, finish_reason: "stop" }] }));
    }
    res.statusCode = 404; res.end("{}");
  });
});
await new Promise((r) => mock.listen(0, r));
const base = `http://127.0.0.1:${mock.address().port}`;

function server(env) {
  const proc = spawn(process.execPath, [fileURLToPath(new URL("./index.mjs", import.meta.url))], {
    env: { ...process.env, TRI_BRAIN_RETRY_DELAY_MS: "10", OPENROUTER_BASE_URL: base, GEMINI_BASE_URL: base, GEMINI_API_KEY: "g-test", OPENROUTER_API_KEY: "or-test", CLOUDFLARE_ACCOUNT_ID: "acc1", CLOUDFLARE_API_TOKEN: "cf-test", CLOUDFLARE_API_BASE: base, ...env },
  });
  const pending = new Map();
  let buf = "", nextId = 1;
  proc.stdout.on("data", (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
      pending.get(m.id)?.(m); pending.delete(m.id);
    }
  });
  const rpc = (method, params) => new Promise((r) => { const id = nextId++; pending.set(id, r); proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
  const call = (name, args) => rpc("tools/call", { name, arguments: args });
  return { proc, rpc, call };
}

const s = server({});
const init = await s.rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
assert.equal(init.result.serverInfo.name, "tri-brain");
const list = await s.rpc("tools/list", {});
assert.deepEqual(list.result.tools.map((t) => t.name), ["list_models", "ask_model", "ask_models", "generate_image", "check_setup"]);

// list_models: Gemini list + only free text models from OpenRouter
const lm = (await s.call("list_models", {})).result.content[0].text;
assert.match(lm, /gemini-3\.5-flash-lite/);
assert.match(lm, /qwen\/qwen-coder:free \(Qwen Coder; 262K context\)/);
assert.match(lm, /nvidia\/nemotron-ultra:free \(Nemotron Ultra; 1000K context, reads images\)/);
assert.doesNotMatch(lm, /lyria|gpt-paid/);
assert.match(lm, /openrouter\/free/);
const listCalls = seen.filter((x) => x.method === "GET").length;
await s.call("list_models", {});
assert.equal(seen.filter((x) => x.method === "GET").length, listCalls, "model list is cached");

// ask_model routes by ID
const g = (await s.call("ask_model", { model: "gemini-3.5-flash-lite", prompt: "capital?" })).result.content[0].text;
assert.match(g, /^gemini-3\.5-flash-lite \[\d+s\]:\nCanberra from gemini-3\.5-flash-lite$/);
assert.equal(seen.at(-1).headers["x-goog-api-key"], "g-test");
const o = (await s.call("ask_model", { model: "qwen/qwen-coder:free", prompt: "capital?" })).result.content[0].text;
assert.match(o, /^qwen\/qwen-coder:free \[\d+s\]:\nCanberra from qwen\/qwen-coder:free$/);
assert.equal(seen.at(-1).headers.authorization, "Bearer or-test");
assert.deepEqual(seen.at(-1).body.models, ["qwen/qwen-coder:free", "openrouter/free"]);

// retired OpenRouter model: the reply says which model answered instead
const r = (await s.call("ask_model", { model: "retired/model:free", prompt: "q" })).result.content[0].text;
assert.match(r, /^openrouter\/free \(asked retired\/model:free; it was unavailable\)/);

// openrouter/free picks a model by design: label says so, not "unavailable"
const pick = (await s.call("ask_model", { model: "openrouter/free", prompt: "q" })).result.content[0].text;
assert.match(pick, /\(picked by openrouter\/free\) \[\d+s\]:/);
assert.doesNotMatch(pick, /unavailable/);

// ask_models in parallel; one failure does not sink the others
const both = (await s.call("ask_models", { models: ["gemini-3.6-flash", "nvidia/nemotron-ultra:free"], prompt: "capital?" })).result;
assert.equal(both.isError, undefined);
assert.match(both.content[0].text, /gemini-3\.6-flash \[\d+s\]:\nCanberra[\s\S]*---[\s\S]*nvidia\/nemotron-ultra:free \[\d+s\]:\nCanberra/);
const mixed = (await s.call("ask_models", { models: ["gemini-3.6-flash", "qwen/qwen-coder:free"], prompt: "fail" })).result;
assert.equal(mixed.isError, undefined);
assert.match(mixed.content[0].text, /qwen\/qwen-coder:free:\n\[error\] HTTP 401: bad key/);

// check_setup: all three services OK, no AI quota used
const cs = (await s.call("check_setup", {})).result.content[0].text;
assert.match(cs, /Gemini \(text assistants\): OK/);
assert.match(cs, /OpenRouter \(text assistants\): OK\. Key accepted \("tri-brain"\)\. Spent so far: \$0\.00 of a \$1 limit\. Free account/);
assert.match(cs, /Cloudflare \(images\): OK\. Token active/);

// retired OpenRouter model is remembered: the next call skips it and asks openrouter/free directly
await s.call("ask_model", { model: "retired/model:free", prompt: "q" });
assert.deepEqual(seen.at(-1).body.models, ["openrouter/free"]);

// generate_image: returns the image inline and saves it as a file locally
const img = (await s.call("generate_image", { prompt: "a retro football poster", filename: "my poster!" })).result;
assert.equal(img.content[0].type, "image");
assert.equal(img.content[0].mimeType, "image/jpeg");
assert.equal(seen.at(-1).url, "/accounts/acc1/ai/run/@cf/black-forest-labs/flux-1-schnell");
assert.equal(seen.at(-1).body.prompt, "a retro football poster");
const saved = img.content[1].text.match(/Saved to (.+\.jpg)$/)[1];
assert.match(saved, /tri-brain-images\/my-poster-\d+\.jpg$/);
assert.ok(readFileSync(saved).length > 0);
rmSync(dirname(saved), { recursive: true, force: true });
assert.equal((await s.call("generate_image", { prompt: "" })).result.isError, true);

// argument checks
assert.equal((await s.call("ask_model", { model: "x" })).result.isError, true);
assert.equal((await s.call("ask_model", { prompt: "x" })).result.isError, true);
assert.equal((await s.call("ask_models", { models: ["a"], prompt: "x" })).result.isError, true);
assert.equal((await s.call("ask_models", { models: ["a", "b", "c", "d"], prompt: "x" })).result.isError, true);
assert.equal((await s.rpc("tools/call", { name: "nope", arguments: {} })).error.code, -32602);
assert.equal((await s.rpc("bogus/method", {})).error.code, -32601);

// busy Gemini: falls straight to Flash Lite, no retry of the busy model
const b = server({ GEMINI_BASE_URL: base + "/busy" });
await b.rpc("initialize", {});
const before = seen.length;
const bt = (await b.call("ask_model", { model: "gemini-flash-latest", prompt: "q" })).result.content[0].text;
assert.match(bt, /^gemini-3\.5-flash-lite \(asked gemini-flash-latest; it was unavailable\)/);
assert.deepEqual(seen.slice(before).map((x) => x.url), ["/busy/models/gemini-3.8-flash:generateContent", "/busy/models/gemini-3.5-flash-lite:generateContent"]);
// 3.8 Flash is now remembered as busy: asking it again goes straight to Flash Lite, without waiting on 3.8
const before2 = seen.length;
await b.call("ask_model", { model: "gemini-3.8-flash", prompt: "q" });
assert.deepEqual(seen.slice(before2).map((x) => x.url), ["/busy/models/gemini-3.5-flash-lite:generateContent"]);
assert.match((await b.call("check_setup", {})).result.content[0].text, /Recently busy, skipped for a few minutes: gemini-3\.8-flash/);

// stuck model: the time budget ends the call instead of waiting forever
const h = server({ GEMINI_BASE_URL: base + "/hang", TRI_BRAIN_REQUEST_TIMEOUT_MS: "200", TRI_BRAIN_BUDGET_MS: "700" });
await h.rpc("initialize", {});
const t0 = Date.now();
const ht = (await h.call("ask_model", { model: "gemini-3.8-flash", prompt: "q" })).result;
assert.equal(ht.isError, true);
assert.ok(Date.now() - t0 < 3000, "budget enforced");

// missing keys are reported, not crashed on
const nk = server({ GEMINI_API_KEY: "${user_config.gemini_api_key}", OPENROUTER_API_KEY: "" });
await nk.rpc("initialize", {});
assert.match((await nk.call("ask_model", { model: "gemini-3.5-flash-lite", prompt: "q" })).result.content[0].text, /No Gemini API key/);
assert.match((await nk.call("ask_model", { model: "qwen/qwen-coder:free", prompt: "q" })).result.content[0].text, /No OpenRouter API key/);
const nkImg = server({ CLOUDFLARE_API_TOKEN: "" });
await nkImg.rpc("initialize", {});
assert.match((await nkImg.call("generate_image", { prompt: "x" })).result.content[0].text, /Image generation is not set up/);
nkImg.proc.kill();
assert.match((await nk.call("check_setup", {})).result.content[0].text, /Gemini \(text assistants\): not set up[\s\S]*OpenRouter \(text assistants\): not set up/);
assert.match((await nk.call("list_models", {})).result.content[0].text, /NOT AVAILABLE: no Gemini key set[\s\S]*NOT AVAILABLE: no OpenRouter key set/);

for (const p of [s, b, h, nk]) p.proc.kill();
mock.close();
console.log("all tri-brain server checks passed");
