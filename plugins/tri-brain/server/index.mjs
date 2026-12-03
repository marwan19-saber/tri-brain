#!/usr/bin/env node
// Tri-Brain MCP server: lets Claude consult Gemini (official Gemini API) and a second
// model through OpenRouter's official API (free models by default) with the user's keys.
// No dependencies: Node 18+ built-in fetch, MCP over stdio (newline-delimited JSON-RPC).

import { createInterface } from "node:readline";

const PROTOCOL_VERSION = "2025-06-18";
// Each request may take up to REQUEST_TIMEOUT_MS; one tool call (all retries and fallbacks together)
// stops after BUDGET_MS so Claude is never left waiting on a stuck free model.
const REQUEST_TIMEOUT_MS = Number(process.env.TRI_BRAIN_REQUEST_TIMEOUT_MS || 30000);
const BUDGET_MS = Number(process.env.TRI_BRAIN_BUDGET_MS || 75000);
const MAX_PROMPT_CHARS = 100000;

const cfg = {
  openrouterKey: clean(process.env.OPENROUTER_API_KEY),
  geminiKey: clean(process.env.GEMINI_API_KEY),
  openrouterModel: clean(process.env.OPENROUTER_MODEL) || "nvidia/nemotron-3-ultra-550b-a55b:free",
  geminiModel: clean(process.env.GEMINI_MODEL) || "gemini-3.8-flash",
  openrouterBase: (clean(process.env.OPENROUTER_BASE_URL) || "https://openrouter.ai/api/v1").replace(/\/+$/, ""),
  geminiBase: (clean(process.env.GEMINI_BASE_URL) || "https://generativelanguage.googleapis.com/v1beta").replace(/\/+$/, ""),
};

// An unset ${user_config.X} may arrive literally; treat it as empty.
function clean(v) {
  if (!v) return "";
  v = String(v).trim();
  return v.startsWith("${") ? "" : v;
}

const SYSTEM =
  "You are an assistant helping Claude, the lead AI, with one sub-task. " +
  "Answer directly and concisely. Say when you are unsure.";

const promptSchema = {
  type: "object",
  properties: {
    prompt: {
      type: "string",
      description:
        "A self-contained question or sub-task. The assistant has none of the conversation's context. Never include passwords, API keys or private data the user has not cleared for sharing.",
    },
  },
  required: ["prompt"],
};

const TOOLS = [
  {
    name: "ask_gemini",
    description: "Ask Google Gemini (official Gemini API) a self-contained question and get its answer as text.",
    inputSchema: promptSchema,
  },
  {
    name: "ask_openrouter",
    description: "Ask a second AI model through OpenRouter (free model by default; falls back to any free model) a self-contained question and get its answer as text.",
    inputSchema: promptSchema,
  },
  {
    name: "ask_both",
    description: "Ask Gemini and the OpenRouter model the same question in parallel and get both answers to compare.",
    inputSchema: promptSchema,
  },
];

const RETRY_STATUS = new Set([429, 500, 502, 503, 504, 408]); // 408: our own timeout
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RETRY_DELAY_MS = Number(process.env.TRI_BRAIN_RETRY_DELAY_MS || 2000);

// Busy or rate-limited servers usually recover within seconds: retry twice with backoff.
async function postJsonRetry(url, headers, body, deadline, retries = 2) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await postJson(url, headers, body, deadline);
    } catch (e) {
      // 429 on a free tier is usually a used-up quota: retrying the same model does not help.
      if (attempt >= retries || !RETRY_STATUS.has(e.status) || e.status === 429) throw e;
      const wait = RETRY_DELAY_MS * (attempt + 1);
      if (Date.now() + wait >= deadline) throw e;
      await sleep(wait);
    }
  }
}

async function postJson(url, headers, body, deadline) {
  const left = deadline - Date.now();
  if (left <= 0) throw Object.assign(new Error(`Gave up after ${BUDGET_MS / 1000} seconds.`), { status: 408 });
  const limit = Math.min(REQUEST_TIMEOUT_MS, left);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), limit);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = null; }
    if (!res.ok) {
      const msg = data?.error?.message || text.slice(0, 300) || res.statusText;
      throw Object.assign(new Error(`HTTP ${res.status}: ${msg}`), { status: res.status });
    }
    if (!data) throw new Error("The API returned a response that is not JSON.");
    return data;
  } catch (e) {
    if (e.name === "AbortError") throw Object.assign(new Error(`No answer within ${Math.round(limit / 1000)} seconds.`), { status: 408 });
    throw e;
  } finally {
    clearTimeout(t);
  }
}

// Free-tier Gemini models, tried in order when the chosen one is busy or its daily quota is used up.
// Flash Lite comes right after the chosen model: ~500 free requests a day and far less often busy
// than Flash (~20 a day). Aliases of the same model are tried only once.
const GEMINI_FALLBACKS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash", "gemini-3.8-flash"];
const GEMINI_ALIASES = { "gemini-flash-latest": "gemini-3.8-flash", "gemini-flash-lite-latest": "gemini-3.5-flash-lite" };

// Returns { text, model }. Falls back through GEMINI_FALLBACKS when a model is busy, out of quota or missing.
async function askGemini(prompt, deadline) {
  if (!cfg.geminiKey) throw new Error("No Gemini API key set. Add it in the Tri-Brain plugin settings (get one at https://aistudio.google.com/apikey).");
  const first = GEMINI_ALIASES[cfg.geminiModel] || cfg.geminiModel;
  const models = [...new Set([first, ...GEMINI_FALLBACKS])];
  let lastErr;
  for (const model of models) {
    if (Date.now() >= deadline) break;
    try {
      const url = `${cfg.geminiBase}/models/${encodeURIComponent(model)}:generateContent`;
      const data = await postJsonRetry(url, { "x-goog-api-key": cfg.geminiKey }, {
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
      }, deadline, 0); // a busy free model rarely recovers in seconds: go straight to the next one
      const cand = data.candidates?.[0];
      const text = (cand?.content?.parts || []).map((p) => p.text || "").join("").trim();
      if (!text) throw new Error(`Gemini returned no text (finishReason: ${cand?.finishReason || data.promptFeedback?.blockReason || "unknown"}).`);
      return { text, model };
    } catch (e) {
      lastErr = e;
      if (!RETRY_STATUS.has(e.status) && e.status !== 404) throw e; // only fall back when busy or model missing
    }
  }
  throw lastErr || Object.assign(new Error(`Gave up after ${BUDGET_MS / 1000} seconds.`), { status: 408 });
}

// Returns { text, model } so the caller can show which model actually answered.
async function askOpenRouter(prompt, deadline) {
  if (!cfg.openrouterKey) throw new Error("No OpenRouter API key set. Add it in the Tri-Brain plugin settings (free at https://openrouter.ai/keys).");
  // Fallback keeps working when a free model is retired or busy: OpenRouter tries the list in order.
  const models = [...new Set([cfg.openrouterModel, "openrouter/free"])];
  const data = await postJsonRetry(`${cfg.openrouterBase}/chat/completions`, {
    authorization: `Bearer ${cfg.openrouterKey}`,
    "HTTP-Referer": "https://github.com/marwan19-saber/tri-brain",
    "X-Title": "Tri-Brain",
  }, {
    model: models[0],
    models,
    messages: [{ role: "system", content: SYSTEM }, { role: "user", content: prompt }],
  }, deadline);
  const choice = data.choices?.[0];
  let text = choice?.message?.content;
  if (Array.isArray(text)) text = text.map((p) => p.text || "").join("");
  text = (text || "").trim();
  if (!text) throw new Error(`The OpenRouter model returned no text (finish_reason: ${choice?.finish_reason || "unknown"}).`);
  return { text, model: data.model || models[0] };
}

async function callTool(name, args) {
  const prompt = typeof args?.prompt === "string" ? args.prompt.trim() : "";
  if (!prompt) return toolError("The 'prompt' argument is required.");
  if (prompt.length > MAX_PROMPT_CHARS) return toolError(`The prompt is longer than ${MAX_PROMPT_CHARS} characters.`);
  const deadline = Date.now() + BUDGET_MS;
  try {
    if (name === "ask_gemini") { const r = await askGemini(prompt, deadline); return toolText(`Gemini (${r.model}):\n${r.text}`); }
    if (name === "ask_openrouter") { const r = await askOpenRouter(prompt, deadline); return toolText(`OpenRouter (${r.model}):\n${r.text}`); }
    if (name === "ask_both") {
      const [g, c] = await Promise.allSettled([askGemini(prompt, deadline), askOpenRouter(prompt, deadline)]);
      const gText = g.status === "fulfilled"
        ? `Gemini (${g.value.model}):\n${g.value.text}`
        : `Gemini (${cfg.geminiModel}):\n[error] ${g.reason.message}`;
      const cText = c.status === "fulfilled"
        ? `OpenRouter (${c.value.model}):\n${c.value.text}`
        : `OpenRouter (${cfg.openrouterModel}):\n[error] ${c.reason.message}`;
      const text = `${gText}\n\n---\n\n${cText}`;
      return g.status === "rejected" && c.status === "rejected" ? toolError(text) : toolText(text);
    }
    return null;
  } catch (e) {
    return toolError(e.message);
  }
}

const toolText = (text) => ({ content: [{ type: "text", text }] });
const toolError = (text) => ({ content: [{ type: "text", text }], isError: true });

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

async function handle(msg) {
  const { id, method, params } = msg;
  const isRequest = id !== undefined && id !== null;
  try {
    switch (method) {
      case "initialize":
        return send({ jsonrpc: "2.0", id, result: {
          protocolVersion: params?.protocolVersion || PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: "tri-brain", version: "0.6.2" },
        } });
      case "ping":
        return send({ jsonrpc: "2.0", id, result: {} });
      case "tools/list":
        return send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
      case "tools/call": {
        const result = await callTool(params?.name, params?.arguments);
        if (!result) return send({ jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown tool: ${params?.name}` } });
        return send({ jsonrpc: "2.0", id, result });
      }
      default:
        if (isRequest) send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (e) {
    if (isRequest) send({ jsonrpc: "2.0", id, error: { code: -32603, message: e.message } });
  }
}

const rl = createInterface({ input: process.stdin });
rl.on("line", (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch {
    return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
  }
  handle(msg);
});
