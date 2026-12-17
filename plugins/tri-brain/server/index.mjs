#!/usr/bin/env node
// Tri-Brain MCP server (local): lets Claude pick its own assistants from free AI models
// (Google Gemini API free tier and OpenRouter free models) with the user's own keys.
// No dependencies: Node 18+ built-in fetch, MCP over stdio (newline-delimited JSON-RPC).

import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";
import { createCore } from "./core.mjs";

let version = "dev"; // copies outside Claude Code (e.g. Antigravity) may not ship the Claude manifest
try { ({ version } = JSON.parse(readFileSync(new URL("../.claude-plugin/plugin.json", import.meta.url), "utf8"))); } catch {}
const { handleMessage } = createCore(process.env, { version });
const send = (msg) => process.stdout.write(JSON.stringify(msg) + "\n");

const rl = createInterface({ input: process.stdin });
rl.on("line", async (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch {
    return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
  }
  const res = await handleMessage(msg);
  if (res) send(res);
});
