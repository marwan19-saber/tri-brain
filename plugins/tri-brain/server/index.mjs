#!/usr/bin/env node
// Tri-Brain MCP server: lets Claude consult Gemini and ChatGPT through their
// official APIs (Google Gemini API, OpenAI Responses API) with the user's keys.
// No dependencies: Node 18+ built-in fetch, MCP over stdio (newline-delimited JSON-RPC).

import { createInterface } from "node:readline";

const PROTOCOL_VERSION = "2025-06-18";
const TIMEOUT_MS = Number(process.env.TRI_BRAIN_TIMEOUT_MS || 120000);
const MAX_PROMPT_CHARS = 100000;

const cfg = {
  openaiKey: clean(process.env.OPENAI_API_KEY),
  geminiKey: clean(process.env.GEMINI_API_KEY),
  openaiModel: clean(process.env.OPENAI_MODEL) || "chat-latest",
  geminiModel: clean(process.env.GEMINI_MODEL) || "gemini-flash-latest",
  openaiBase: (clean(process.env.OPENAI_BASE_URL) || "https://api.openai.com/v1").replace(/\/+$/, ""),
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
    name: "ask_chatgpt",
    description: "Ask OpenAI's ChatGPT model (official OpenAI API) a self-contained question and get its answer as text.",
    inputSchema: promptSchema,
  },
  {
    name: "ask_both",
    description: "Ask Gemini and ChatGPT the same question in parallel and get both answers to compare.",
    inputSchema: promptSchema,
  },
];

async function postJson(url, headers, body) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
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
      throw new Error(`HTTP ${res.status}: ${msg}`);
    }
    if (!data) throw new Error("The API returned a response that is not JSON.");
    return data;
  } catch (e) {
    if (e.name === "AbortError") throw new Error(`No answer within ${TIMEOUT_MS / 1000} seconds.`);
    throw e;
  } finally {
    clearTimeout(t);
  }
}

async function askGemini(prompt) {
  if (!cfg.geminiKey) throw new Error("No Gemini API key set. Add it in the Tri-Brain plugin settings (get one at https://aistudio.google.com/apikey).");
  const url = `${cfg.geminiBase}/models/${encodeURIComponent(cfg.geminiModel)}:generateContent`;
  const data = await postJson(url, { "x-goog-api-key": cfg.geminiKey }, {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
  });
  const cand = data.candidates?.[0];
  const text = (cand?.content?.parts || []).map((p) => p.text || "").join("").trim();
  if (!text) throw new Error(`Gemini returned no text (finishReason: ${cand?.finishReason || data.promptFeedback?.blockReason || "unknown"}).`);
  return text;
}

async function askChatGPT(prompt) {
  if (!cfg.openaiKey) throw new Error("No OpenAI API key set. Add it in the Tri-Brain plugin settings (get one at https://platform.openai.com/api-keys).");
  const data = await postJson(`${cfg.openaiBase}/responses`, { authorization: `Bearer ${cfg.openaiKey}` }, {
    model: cfg.openaiModel,
    instructions: SYSTEM,
    input: prompt,
  });
  let text = typeof data.output_text === "string" ? data.output_text : "";
  if (!text) {
    for (const item of data.output || []) {
      for (const c of item.content || []) if (c.type === "output_text" && c.text) text += c.text;
    }
  }
  text = text.trim();
  if (!text) throw new Error(`ChatGPT returned no text (status: ${data.status || "unknown"}).`);
  return text;
}

async function callTool(name, args) {
  const prompt = typeof args?.prompt === "string" ? args.prompt.trim() : "";
  if (!prompt) return toolError("The 'prompt' argument is required.");
  if (prompt.length > MAX_PROMPT_CHARS) return toolError(`The prompt is longer than ${MAX_PROMPT_CHARS} characters.`);
  try {
    if (name === "ask_gemini") return toolText(`Gemini (${cfg.geminiModel}):\n${await askGemini(prompt)}`);
    if (name === "ask_chatgpt") return toolText(`ChatGPT (${cfg.openaiModel}):\n${await askChatGPT(prompt)}`);
    if (name === "ask_both") {
      const [g, c] = await Promise.allSettled([askGemini(prompt), askChatGPT(prompt)]);
      const part = (label, model, r) =>
        `${label} (${model}):\n${r.status === "fulfilled" ? r.value : "[error] " + r.reason.message}`;
      const text = `${part("Gemini", cfg.geminiModel, g)}\n\n---\n\n${part("ChatGPT", cfg.openaiModel, c)}`;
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
          serverInfo: { name: "tri-brain", version: "0.3.0" },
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
