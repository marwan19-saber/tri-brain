// Self-check: runs the MCP server against local mock Gemini and OpenRouter APIs.
// Usage: node server/test.mjs
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

// A real reply from gemini-3.5-flash-lite to the review prompt (24 Dec 2026), and a messy one with an invented quote.
const reviewA = readFileSync(new URL("./fixtures/review-reply.json", import.meta.url), "utf8");
const material = readFileSync(new URL("./fixtures/review-material.py", import.meta.url), "utf8");
const reviewB = 'Sure [here]:\n```json\n[{"quote":"intervals.sort( )","problem":"Changes the input","severity":"high"},{"quote":"self.data.clear()","problem":"Invented"}]\n```\nDone.';
const seen = [];
let agPolls = 0;
let quotaGone = false;
const mock = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const json = body ? JSON.parse(body) : null;
    seen.push({ method: req.method, url: req.url, headers: req.headers, body: json });
    res.setHeader("content-type", "application/json");
    const u = req.url;
    if (u.endsWith("/models?pageSize=1")) return res.end(JSON.stringify({ models: [] }));
    if (u.includes("/models?pageSize=1000")) {
      const gen = ["generateContent"];
      return res.end(JSON.stringify({ models: u.startsWith("/newer") ? [
        { name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: gen }, { name: "models/gemini-9.1-flash", supportedGenerationMethods: gen },
        { name: "models/gemini-9.1-pro", supportedGenerationMethods: gen }, { name: "models/gemini-9.1-flash-image", supportedGenerationMethods: gen },
      ] : [] }));
    }
    if (u.endsWith("/key")) return res.end(JSON.stringify({ data: { label: "tri-brain", usage: 0, limit: 1, is_free_tier: true, free_model_daily_requests: { used: 19, limit: 50, remaining: 31 } } }));
    if (u.endsWith("/models") && req.method === "GET") {
      return res.end(JSON.stringify({ data: [
        { id: "qwen/qwen-coder:free", name: "Qwen Coder", context_length: 262144, description: "Coding model.", pricing: { prompt: "0", completion: "0" }, architecture: { input_modalities: ["text"], output_modalities: ["text"] } },
        { id: "nvidia/nemotron-ultra:free", name: "Nemotron Ultra", context_length: 1000000, description: "Reasoning model.", pricing: { prompt: "0", completion: "0" }, architecture: { input_modalities: ["text", "image"], output_modalities: ["text"] } },
        { id: "acme/big-reasoner:free", name: "Big", context_length: 128000, description: "A 300B reasoning model." },
        { id: "nvidia/nemotron-mid-30b:free", name: "Mid", context_length: 256000, description: "A 30B model." },
        { id: "tiny/mini-1b:free", name: "Mini", context_length: 32000, description: "A 1B model." },
        { id: "scaledown/toolcall:free", name: "Toolcall", description: "Only returns tool calls." },
        { id: "~qwen/qwen-latest:free", name: "Alias", description: "Redirects." },
        { id: "google/lyria:free", name: "Lyria", description: "Music.", pricing: { prompt: "0", completion: "0" }, architecture: { output_modalities: ["audio"] } },
        { id: "openai/gpt-paid", name: "Paid", description: "Paid.", pricing: { prompt: "0.000001", completion: "0.000002" } },
        { id: "openrouter/free", name: "Free router", pricing: { prompt: "0", completion: "0" } },
      ] }));
    }
    if (u.includes("/hang/")) return; // never answers
    if (u.endsWith("/interactions") && req.method === "POST") {
      return res.end(JSON.stringify({ id: "task-1", status: "in_progress" }));
    }
    if (u.includes("/interactions/task-1")) {
      agPolls++;
      return res.end(JSON.stringify(agPolls < 2 ? { id: "task-1", status: "in_progress" } : { id: "task-1", status: "completed", output_text: "Antigravity result" }));
    }
    if (u.includes(":generateContent")) {
      if (/gemini-3\.8-flash/.test(u) && u.startsWith("/busy")) { res.statusCode = 503; return res.end(JSON.stringify({ error: { message: "high demand" } })); }
      const model = u.match(/models\/([^:]+):/)[1];
      if (json.contents[0].parts[0].text === "same") return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Canberra!" }] } }] }));
      if (u.startsWith("/spent")) {
        res.statusCode = 429;
        return res.end(JSON.stringify({ error: { message: "quota", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } }));
      }
      if (/MATERIAL/.test(json.contents[0].parts[0].text)) return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: reviewA }] } }] }));
      return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: `Canberra from ${model}` }] } }] }));
    }
    if (u.endsWith("/chat/completions")) {
      if (json.messages.at(-1).content === "fail") { res.statusCode = 401; return res.end(JSON.stringify({ error: { message: "bad key" } })); }
      if (quotaGone) {
        res.statusCode = 429; res.setHeader("x-ratelimit-reset", String(Date.now() + 3600000));
        return res.end(JSON.stringify({ error: { code: 429, message: "Rate limit exceeded: free-models-per-day" } }));
      }
      if (json.messages.at(-1).content === "slow" && json.models[0] === "acme/big-reasoner:free") return; // never answers
      if (json.messages.at(-1).content === "same") return res.end(JSON.stringify({ model: json.models[0], choices: [{ message: { content: "canberra" } }] }));
      if (json.messages.at(-1).content === "err200") return res.end(JSON.stringify({ error: { code: 502, message: "upstream broke" } }));
      if (/MATERIAL/.test(json.messages.at(-1).content)) return res.end(JSON.stringify({ model: json.models[0], choices: [{ message: { content: reviewB }, finish_reason: "stop" }] }));
      const used = json.models[0] === "retired/model:free" ? json.models[1] : json.models[0] === "openrouter/free" ? "some/free-model:free" : json.models[0];
      return res.end(JSON.stringify({ model: used, choices: [{ message: { role: "assistant", content: `Canberra from ${used}` }, finish_reason: "stop" }] }));
    }
    res.statusCode = 404; res.end("{}");
  });
});
await new Promise((r) => mock.listen(0, r));
const base = `http://127.0.0.1:${mock.address().port}`;

function server(env) {
  const proc = spawn(process.execPath, [fileURLToPath(new URL("./index.mjs", import.meta.url))], {
    env: { ...process.env, TRI_BRAIN_RETRY_DELAY_MS: "10", OPENROUTER_BASE_URL: base, GEMINI_BASE_URL: base, GEMINI_API_KEY: "g-test", OPENROUTER_API_KEY: "or-test", ...env },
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
const pluginVersion = JSON.parse(readFileSync(new URL("../.claude-plugin/plugin.json", import.meta.url), "utf8")).version;
assert.equal(init.result.serverInfo.version, pluginVersion, "server reports the plugin version");
const list = await s.rpc("tools/list", {});
assert.deepEqual(list.result.tools.map((t) => t.name), ["list_models", "ask_model", "ask_models", "review", "antigravity", "check_setup"]);

// list_models: Gemini list + only free text models from OpenRouter
const lm = (await s.call("list_models", {})).result.content[0].text;
assert.match(lm, /gemini-3\.5-flash-lite/);
assert.match(lm, /qwen\/qwen-coder:free \(262K context, code\)/);
assert.match(lm, /nvidia\/nemotron-ultra:free \(1000K context, reasoning, long\)/);
assert.doesNotMatch(lm, /lyria|gpt-paid|toolcall|qwen-latest/);
assert.match(lm, /openrouter\/free/);
assert.match(lm, /31 of 50 free requests left today/);
const listCalls = seen.filter((x) => x.url.includes("/models")).length;
await s.call("list_models", {});
assert.equal(seen.filter((x) => x.url.includes("/models")).length, listCalls, "model list is cached");

// ask_model routes by ID
const g = (await s.call("ask_model", { model: "gemini-3.5-flash-lite", prompt: "capital?" })).result.content[0].text;
assert.match(g, /^gemini-3\.5-flash-lite \[\d+s\]:\nCanberra from gemini-3\.5-flash-lite$/);
assert.equal(seen.at(-1).headers["x-goog-api-key"], "g-test");
const o = (await s.call("ask_model", { model: "qwen/qwen-coder:free", prompt: "capital?" })).result.content[0].text;
assert.match(o, /^qwen\/qwen-coder:free \[\d+s\]:\nCanberra from qwen\/qwen-coder:free$/);
assert.equal(seen.at(-1).headers.authorization, "Bearer or-test");
assert.deepEqual(seen.at(-1).body.models, ["qwen/qwen-coder:free", "acme/big-reasoner:free", "nvidia/nemotron-ultra:free"], "named stand-ins, never a random or tiny model first");

// retired OpenRouter model: the reply says which model answered instead
const r = (await s.call("ask_model", { model: "retired/model:free", prompt: "q" })).result.content[0].text;
assert.match(r, /^acme\/big-reasoner:free \(asked retired\/model:free; it was unavailable\)/);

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

// the same answer from two models is shown once, with both names
assert.match((await s.call("ask_models", { models: ["gemini-3.6-flash", "nvidia/nemotron-ultra:free"], prompt: "same" })).result.content[0].text, /^gemini-3\.6-flash \[\d+s\], nvidia\/nemotron-ultra:free \[\d+s\] gave the same answer:\nCanberra!?$/);

// tool texts are loaded into every chat: keep them small (about 4 characters a token)
assert.ok(JSON.stringify(list.result.tools).length < 4400, `tool texts: ${JSON.stringify(list.result.tools).length} characters`);

// check_setup: both services OK, no AI quota used
const cs = (await s.call("check_setup", {})).result.content[0].text;
assert.match(cs, /Gemini \(text assistants\): OK/);
assert.match(cs, /OpenRouter \(text assistants\): OK\. Key accepted\. Spent so far: \$0\.00 of a \$1 limit\. 31 of 50 free requests left today/);
assert.match(cs, /Private mode: off/);
assert.equal(seen.at(-1).body?.provider, undefined, "no provider filter outside private mode");

// retired OpenRouter model is remembered: the next call goes straight to a named stand-in
await s.call("ask_model", { model: "retired/model:free", prompt: "q" });
assert.equal(seen.at(-1).body.models[0], "acme/big-reasoner:free");
assert.ok(!seen.at(-1).body.models.includes("retired/model:free"));

// argument checks
assert.equal((await s.call("ask_model", { model: "x" })).result.isError, true);
assert.equal((await s.call("ask_model", { prompt: "x" })).result.isError, true);
assert.match((await s.call("ask_model", { model: "openai/gpt-paid", prompt: "x" })).result.content[0].text, /not a free model ID/);
assert.match((await s.call("ask_model", { model: "gemini-9.1-pro", prompt: "x" })).result.content[0].text, /not a free model ID/);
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
assert.match((await b.call("check_setup", {})).result.content[0].text, /Recently busy or out of quota, skipped for now: gemini-3\.8-flash/);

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
assert.match((await nk.call("check_setup", {})).result.content[0].text, /Gemini \(text assistants\): not set up[\s\S]*OpenRouter \(text assistants\): not set up/);
assert.match((await nk.call("list_models", {})).result.content[0].text, /NOT AVAILABLE: no Gemini key set[\s\S]*NOT AVAILABLE: no OpenRouter key set/);

// antigravity: starts a background task in Google's sandbox and polls until it completes
const ag = server({ TRI_BRAIN_ANTIGRAVITY_POLL_MS: "10" });
await ag.rpc("initialize", {});
const agOut = (await ag.call("antigravity", { prompt: "Research X" })).result.content[0].text;
assert.match(agOut, /^antigravity \(antigravity-preview-09-2026\) \[\d+s\]:\nAntigravity result/);
const agReq = seen.find((r) => r.url.endsWith("/interactions"));
assert.equal(agReq.body.background, true);
assert.equal(agReq.body.environment, "remote");
assert.equal(agReq.headers["x-goog-api-key"], "g-test");
// still running past the wait: returns the task id, and a later call with task_id fetches the result
agPolls = -100;
const slow = server({ TRI_BRAIN_ANTIGRAVITY_POLL_MS: "10", TRI_BRAIN_ANTIGRAVITY_WAIT_MS: "500" });
await slow.rpc("initialize", {});
assert.match((await slow.call("antigravity", { prompt: "Long task" })).result.content[0].text, /still working on task task-1.*task_id "task-1"/s);
agPolls = 5;
assert.match((await slow.call("antigravity", { task_id: "task-1" })).result.content[0].text, /Antigravity result/);
assert.equal((await slow.call("antigravity", {})).result.isError, true);
ag.proc.kill(); slow.proc.kill();

// private mode: Gemini free tier is skipped, OpenRouter only routes to providers that do not collect data
const pv = server({ TRI_BRAIN_PRIVATE: "true" });
await pv.rpc("initialize", {});
assert.match((await pv.call("ask_model", { model: "gemini-3.5-flash-lite", prompt: "q" })).result.content[0].text, /Private mode is on/);
await pv.call("ask_model", { model: "qwen/qwen-coder:free", prompt: "q" });
assert.deepEqual(seen.at(-1).body.provider, { data_collection: "deny" });
assert.match((await pv.call("list_models", {})).result.content[0].text, /NOT AVAILABLE: private mode is on/);
assert.match((await pv.call("check_setup", {})).result.content[0].text, /Private mode: ON/);
assert.match((await pv.call("antigravity", { prompt: "q" })).result.content[0].text, /Private mode is on/);

const text = async (srv, name, args) => (await srv.call(name, args)).result.content[0].text;
const names = (out) => out.split("\n\n---\n\n").map((x) => x.split(/[ \n]/)[0]);

// a round never counts one model twice: busy 3.8 Flash may not fall back to the Flash Lite another question is using
const d1 = server({ GEMINI_BASE_URL: base + "/busy" });
await d1.rpc("initialize", {});
assert.deepEqual(names(await text(d1, "ask_models", { models: ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"], prompt: "q" })), ["gemini-3.1-flash-lite", "gemini-3.6-flash", "gemini-3.5-flash-lite"]);
// the same for OpenRouter: each question gets its own stand-ins
const from = seen.length;
await text(d1, "ask_models", { models: ["retired/model:free", "qwen/qwen-coder:free", "nvidia/nemotron-ultra:free"], prompt: "q" });
const chains = seen.slice(from).filter((x) => x.url.endsWith("/chat/completions")).flatMap((x) => x.body.models);
assert.equal(new Set(chains).size, chains.length, "no model is in two chains");
// a very small model stands in only after every bigger one, even when it is the only new company
const from2 = seen.length;
await text(d1, "ask_models", { models: ["nvidia/nemotron-ultra:free", "acme/big-reasoner:free", "qwen/qwen-coder:free"], prompt: "q" });
assert.deepEqual(seen.slice(from2).find((x) => x.body?.model === "nvidia/nemotron-ultra:free").body.models, ["nvidia/nemotron-ultra:free", "nvidia/nemotron-mid-30b:free", "tiny/mini-1b:free"]);
// openrouter/free can still pick a model twice: then the reply says so
assert.match(await text(d1, "ask_models", { models: ["openrouter/free", "some/free-model:free"], prompt: "q" }), /not a separate opinion/);

// task: Tri-Brain picks fitting models from different companies, without list_models
const tk = server({});
await tk.rpc("initialize", {});
assert.deepEqual(names(await text(tk, "ask_models", { task: "code", count: 3, prompt: "q" })), ["gemini-3.8-flash", "qwen/qwen-coder:free", "acme/big-reasoner:free"]);
assert.deepEqual(names(await text(tk, "ask_models", { task: "facts", prompt: "q" }))[0], "gemini-3.5-flash-lite");
assert.deepEqual(names(await text(tk, "ask_models", { task: "long", count: 3, prompt: "q" }))[1], "nvidia/nemotron-ultra:free");

// new Gemini Flash models appear by themselves; Pro and image models do not
const nw = server({ GEMINI_BASE_URL: base + "/newer" });
await nw.rpc("initialize", {});
const nwList = await text(nw, "list_models", {});
assert.match(nwList, /gemini-9\.1-flash:/);
assert.doesNotMatch(nwList, /gemini-9\.1-pro|flash-image|gemini-3\.8/);

// used-up quota: the other provider answers, and the empty one is not asked again
quotaGone = true;
const q1 = server({});
await q1.rpc("initialize", {});
assert.match(await text(q1, "ask_model", { model: "qwen/qwen-coder:free", prompt: "q" }), /^gemini-3\.5-flash-lite \(asked qwen/);
const chatCalls = () => seen.filter((x) => x.url.endsWith("/chat/completions")).length;
const spent = chatCalls();
assert.match(await text(q1, "ask_model", { model: "nvidia/nemotron-ultra:free", prompt: "q" }), /^gemini-3\.5-flash-lite/);
assert.equal(chatCalls(), spent, "no more OpenRouter calls until its limit resets");
quotaGone = false;
const q2 = server({ GEMINI_BASE_URL: base + "/spent", TRI_BRAIN_COOLDOWN_MS: "1" });
await q2.rpc("initialize", {});
assert.match(await text(q2, "ask_model", { model: "gemini-3.8-flash", prompt: "q" }), /^acme\/big-reasoner:free \(asked gemini-3\.8-flash/);
await new Promise((r) => setTimeout(r, 20));
assert.match(await text(q2, "check_setup", {}), /out of quota[^\n]*gemini-3\.8-flash/, "a daily limit outlasts the short cooldown");

// a failure inside an HTTP 200 reply is seen as a failure, with its message
const e2 = server({ GEMINI_API_KEY: "" });
await e2.rpc("initialize", {});
assert.match(await text(e2, "ask_model", { model: "qwen/qwen-coder:free", prompt: "err200" }), /upstream broke/);

// one stuck model does not hold up the answers that are in
const st = server({ TRI_BRAIN_STRAGGLER_MS: "150" });
await st.rpc("initialize", {});
const t1 = Date.now();
const stOut = await text(st, "ask_models", { models: ["gemini-3.5-flash-lite", "acme/big-reasoner:free"], prompt: "slow" });
assert.match(stOut, /Canberra from gemini-3\.5-flash-lite[\s\S]*acme\/big-reasoner:free:\n\[error\] too slow/);
assert.ok(Date.now() - t1 < 3000);

// review: keeps findings that quote the material, merges by line, drops invented quotes
const rv = await text(tk, "review", { material, goal: "TTL cache and interval merge", task: "code" });
assert.match(rv, /1\. Line 25 \(2 models\): `intervals\.sort\(\)`/);
assert.match(rv, /Line 28: `if start < out/);
assert.match(rv, /Dropped 1 finding that quoted text/);
assert.doesNotMatch(rv, /Invented/);
assert.equal((await tk.call("review", { goal: "x" })).result.isError, true);

// secrets never leave; ordinary code does
const sentBefore = seen.length;
for (const secret of ["AIza" + "a1".repeat(18), "sk-or-v1-" + "ab12".repeat(8), "ghp_" + "a1".repeat(18), "-----BEGIN RSA PRIVATE KEY-----", "https://x.vercel.app/api/mcp/" + "a1".repeat(20)]) {
  assert.match(await text(tk, "ask_model", { model: "gemini-3.5-flash-lite", prompt: `use ${secret}` }), /^Not sent: /);
  assert.match(await text(tk, "review", { material: secret, goal: "g" }), /^Not sent: /);
  assert.match(await text(tk, "antigravity", { prompt: secret }), /^Not sent: /);
}
assert.equal(seen.length, sentBefore);
assert.match(await text(tk, "ask_model", { model: "gemini-3.5-flash-lite", prompt: "task-runner-with-a-long-kebab-name os.environ['API_KEY']" }), /Canberra/);

// protocol version: echo a known one, otherwise offer the newest
assert.equal((await tk.rpc("initialize", { protocolVersion: "2025-03-26" })).result.protocolVersion, "2025-03-26");
assert.equal((await tk.rpc("initialize", { protocolVersion: "1999-01-01" })).result.protocolVersion, "2025-11-25");

for (const p of [d1, tk, nw, q1, q2, e2, st]) p.proc.kill();
for (const p of [s, b, h, nk, pv]) p.proc.kill();
mock.closeAllConnections();
mock.close();
console.log("all tri-brain server checks passed");
