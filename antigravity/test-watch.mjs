// Self-check for the Antigravity board watcher: a mock board and a stand-in for agentapi.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const got = [];
let reply = "Nothing is waiting for antigravity.", asked = 0;
const board = createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    if (req.url.includes("?board")) { got.push([req.method, req.url, body]); return res.end(req.url.endsWith("=data") ? '{"messages":[]}' : "PAGE"); }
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
const agy = join(dir, "agy-stand-in.mjs"); // the form of Google's command, with a used-up week in the second group
writeFileSync(agy, `#!${process.execPath}\nif (process.argv.slice(2).join(" ") !== "usage --json") process.exit(2); console.log(${JSON.stringify(JSON.stringify({ status: "SUCCESS", command: { name: "usage", data: { groups: [
  { name: "Gemini Models", buckets: [{ id: "gemini-weekly", window: "weekly", remaining_fraction: 0.88, reset_time: "2026-12-30T08:00:00Z" }, { id: "gemini-5h", window: "5h", remaining_fraction: 1 }] },
  { name: "Claude and GPT models", buckets: [{ id: "3p-weekly", window: "weekly", remaining_fraction: 0, reset_time: "2026-12-29T08:00:00Z" }, { id: "3p-5h", window: "5h", remaining_fraction: 0.98, disabled: true }] }] } } }))})`, { mode: 0o755 });
const claude = join(dir, "claude-stand-in.mjs"); // Claude Code's stream, with a line before the report
writeFileSync(claude, `#!${process.execPath}\nif (!process.argv.includes("/usage")) process.exit(2); console.log('{"type":"system"}'); console.log(${JSON.stringify(JSON.stringify({ type: "assistant", usage_report: { session: {}, rate_limits: { limits: [
  { kind: "session", group: "session", percent: 42, resets_at: "2026-12-24T18:00:00Z" }, { kind: "weekly_all", group: "weekly", percent: 12.5, resets_at: null }, { kind: "weekly_scoped", group: "weekly", percent: 130, resets_at: null, scope: { model: { display_name: "Fable" } } }] } } }))})`, { mode: 0o755 });
const run = () => spawn(process.execPath, ["watch.mjs"], { cwd: join(dir, "sidecars/board-watch"), env: { ...process.env, ANTIGRAVITY_AGENTAPI_EXE: exe, ANTIGRAVITY_EXECUTABLE_DATA_DIR: join(dir, "data"), TRI_BRAIN_WATCH_MS: "50", TRI_BRAIN_WATCH_TEST: "1", TRI_BRAIN_AGY: agy, TRI_BRAIN_CLAUDE: claude, ANTIGRAVITY_SIDECAR_WEB_PORT: "18473", ANTIGRAVITY_SIDECAR_UI_TOKEN: "pane-token" } });
const chats = () => (existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []);
const rounds = async (n) => { const goal = asked + n; while (asked < goal) await new Promise((r) => setTimeout(r, 20)); await new Promise((r) => setTimeout(r, 200)); };
let out = "";
let p = run(); p.stdout.on("data", (d) => (out += d));
await rounds(2);
assert.equal(chats().length, 0, "an empty board opens no chat");
const told = (service) => got.filter(([, url]) => url.endsWith("=meter")).map(([, , b]) => JSON.parse(b)).find((x) => x.service === service);
assert.deepEqual(told("claude"), { service: "claude", windows: [{ name: "5 hours", left: 1 - 42 / 100, resetsAt: Date.parse("2026-12-24T18:00:00Z") }, { name: "week", left: 0.875, resetsAt: null }, { name: "week, Fable", left: 0, resetsAt: null }] });
assert.deepEqual(told("antigravity"), { service: "antigravity", windows: [
  { name: "Gemini, week", left: 0.88, resetsAt: Date.parse("2026-12-30T08:00:00Z") }, { name: "Gemini, 5 hours", left: 1, resetsAt: null },
  { name: "Claude and GPT, week", left: 0, resetsAt: Date.parse("2026-12-29T08:00:00Z") }, { name: "Claude and GPT, 5 hours", left: 0, resetsAt: Date.parse("2026-12-29T08:00:00Z") }] });
reply = "id: 111\nfrom: claude\nReview this\n\n---\n\nid: 222\nfrom: claude\nAnd this";
await rounds(4);
assert.equal(chats().length, 1, "one chat for everything that waits, and never a second one");
assert.deepEqual(chats()[0].slice(0, 4), ["agentapi", "new-conversation", "--model", "flash"]);
assert.match(chats()[0][4], /waiting_for "antigravity"/);
// the side pane: the page is open, data and posting need Antigravity's token, and the private link never reaches the pane
const pane = (q, o = {}) => fetch(`http://127.0.0.1:18473/${q}`, o), key = { "x-sidecar-token": "pane-token" };
const first = await pane("?token=pane-token");
assert.equal(await first.text(), "PAGE");
assert.doesNotMatch(JSON.stringify([...first.headers]), /secret-link/);
assert.equal((await pane("?board=data")).status, 401);
assert.equal((await pane("?board=usage")).status, 401);
assert.equal((await pane("?board=usage", { headers: key })).status, 200);
assert.equal((await pane("?board=post", { method: "POST", body: "{}" })).status, 401);
assert.deepEqual(await (await pane("?board=data", { headers: key })).json(), { messages: [] });
assert.equal((await pane("?board=post", { method: "POST", body: '{"to":"claude"}', headers: key })).status, 200);
assert.deepEqual(got.findLast(([, url]) => url.endsWith("=post")), ["POST", "/mcp/secret-link?board=post", '{"to":"claude"}']);
assert.equal((await pane("?board=other", { headers: key })).status, 404);
reply = null; await rounds(2); // the board is down: keep going
reply = "id: 333\nfrom: claude\nNew one"; await rounds(3);
assert.equal(chats().length, 2);
p.kill(); p = run(); await rounds(2); // a restart remembers what already has a chat
assert.equal(chats().length, 2);
// still unanswered long after its chat began (the app was closed): one more chat, never a third
p.kill(); process.env.TRI_BRAIN_WATCH_AGAIN_MS = "100"; p = run(); p.stdout.on("data", (d) => (out += d)); await rounds(6); assert.equal(chats().length, 3); await rounds(4); assert.equal(chats().length, 3);
delete process.env.TRI_BRAIN_WATCH_AGAIN_MS; p.kill(); const now = Date.now(); writeFileSync(join(dir, "data/started.json"), `[${now},333]`); reply = `id: ${now}\nfrom: user\nJust now`; p = run(); await rounds(2); assert.equal(chats().length, 3, "the older form of the file still counts");
reply = "id: 333\nfrom: user\nLong ago"; await rounds(3); assert.equal(chats().length, 4, "and its lost messages get their second chat"); reply = "Nothing is waiting for antigravity.";
const gone = new Promise((r) => p.on("exit", r));
const f = join(dir, "sidecars/board-watch/watch.mjs"); writeFileSync(f, readFileSync(f, "utf8") + "\n");
assert.equal(await gone, 0, "an updated file makes it exit, so Antigravity starts the new version");
board.closeAllConnections(); board.close();
assert.match(out, /could not check/);
assert.doesNotMatch(out, /secret-link/, "the private link is never logged");
console.log("all board watcher checks passed");
