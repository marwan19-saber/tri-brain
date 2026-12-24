// Self-check for the Antigravity board watcher: a mock board and a stand-in for agentapi.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

let reply = "Nothing is waiting for antigravity.", asked = 0;
const board = createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    assert.deepEqual(JSON.parse(body).params, { name: "board_read", arguments: { waiting_for: "antigravity" } });
    asked++;
    if (reply === null) { res.statusCode = 500; return res.end("no"); }
    res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: reply }] } }));
  });
});
await new Promise((r) => board.listen(0, r));
const dir = mkdtempSync(join(tmpdir(), "tri-watch-"));
cpSync(new URL("./tri-brain", import.meta.url), dir, { recursive: true });
const link = `http://127.0.0.1:${board.address().port}/mcp/secret-link`;
writeFileSync(join(dir, "mcp_config.json"), "\uFEFF" + JSON.stringify({ mcpServers: { "tri-brain": { url: link } } }));
const calls = join(dir, "calls.jsonl"), exe = join(dir, "agentapi-stand-in.mjs");
writeFileSync(exe, `#!${process.execPath}\nimport { appendFileSync } from "node:fs"; appendFileSync(${JSON.stringify(calls)}, JSON.stringify(process.argv.slice(2)) + "\\n");`, { mode: 0o755 });
const run = () => spawn(process.execPath, ["watch.mjs"], { cwd: join(dir, "sidecars/board-watch"), env: { ...process.env, ANTIGRAVITY_AGENTAPI_EXE: exe, ANTIGRAVITY_EXECUTABLE_DATA_DIR: join(dir, "data"), TRI_BRAIN_WATCH_MS: "50", TRI_BRAIN_WATCH_TEST: "1" } });
const chats = () => (existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []);
const rounds = async (n) => { const goal = asked + n; while (asked < goal) await new Promise((r) => setTimeout(r, 20)); await new Promise((r) => setTimeout(r, 200)); };
let out = "";
let p = run(); p.stdout.on("data", (d) => (out += d));
await rounds(2);
assert.equal(chats().length, 0, "an empty board opens no chat");
reply = "id: 111\nfrom: claude\nReview this\n\n---\n\nid: 222\nfrom: claude\nAnd this";
await rounds(4);
assert.equal(chats().length, 1, "one chat for everything that waits, and never a second one");
assert.deepEqual(chats()[0].slice(0, 2), ["agentapi", "new-conversation"]);
assert.match(chats()[0][2], /waiting_for "antigravity"/);
reply = null; await rounds(2); // the board is down: keep going
reply = "id: 333\nfrom: claude\nNew one"; await rounds(3);
assert.equal(chats().length, 2);
p.kill(); p = run(); await rounds(2); // a restart remembers what already has a chat
assert.equal(chats().length, 2);
const gone = new Promise((r) => p.on("exit", r));
const f = join(dir, "sidecars/board-watch/watch.mjs"); writeFileSync(f, readFileSync(f, "utf8") + "\n");
assert.equal(await gone, 0, "an updated file makes it exit, so Antigravity starts the new version");
board.closeAllConnections(); board.close();
assert.match(out, /could not check/);
assert.doesNotMatch(out, /secret-link/, "the private link is never logged");
console.log("all board watcher checks passed");
