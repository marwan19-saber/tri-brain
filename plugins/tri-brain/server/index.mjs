#!/usr/bin/env node
// Tri-Brain MCP server (local): lets Claude pick its own assistants from free AI models
// (Google Gemini API free tier and OpenRouter free models) with the user's own keys.
// No dependencies: Node 18+ built-in fetch, MCP over stdio (newline-delimited JSON-RPC).

import { createInterface } from "node:readline";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createCore } from "./core.mjs";

// Generated images are also saved as files in the folder Claude Code runs in.
async function saveImage(name, b64, mimeType) {
  const dir = join(process.cwd(), "tri-brain-images");
  await mkdir(dir, { recursive: true });
  const file = join(dir, `${name}-${Date.now()}.${mimeType.split("/")[1].replace("jpeg", "jpg")}`);
  await writeFile(file, Buffer.from(b64, "base64"));
  return file;
}

const { handleMessage } = createCore(process.env, { saveImage });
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
