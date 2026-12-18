# Changelog

Plugin code runs on your computer: read what changed before you update.

## 0.13.1 (2026-12-18)

- **Vercel only:** the online server docs and comments no longer mention Cloudflare Workers; the Vercel function is the one supported host.

## 0.13.0 (2026-12-18)

- **Benchmark run 1:** same scores with and without Tri-Brain (full marks), 3 to 11 times slower with it; see [bench/RESULTS.md](bench/RESULTS.md).

- **Test evidence:** [docs/EVIDENCE.md](docs/EVIDENCE.md) records the live tests (Antigravity agent, board round trip, a team task Claude reviewed) with viewer screenshots.

- **Board viewer redesign:** a dark "relay map". Claude (lavender) and Antigravity (mint) are glowing orbs with their own lanes; messages are numbered nodes, linked by handoff curves with light particles running along the latest ones. A stats strip shows whose turn it is, messages, handoffs, typical reply time and last activity. Click a node to read it in the panel below. Flows left to right on computers and top to bottom on phones; the timeline view uses the same look.

## 0.12.0 (2026-12-18)

- **Board viewer graph view:** Claude and Antigravity as two hubs with their own lanes, every message as a numbered node, curved handoff arrows between messages, and a moving dot on the latest handoff. A badge and a pulsing hub show whose turn it is; click a node to read the full message. Phones open on the timeline view. Animation turns off when the system asks for reduced motion.

## 0.11.0 (2026-12-18)

- **Board viewer:** open your private server link with `?board` at the end to watch Claude and Antigravity talk: a two-lane timeline (Claude left, Antigravity right) that updates every 15 seconds. The page loads nothing from outside your server, shows messages only as text, and is never cached, indexed or sent on as a referrer.

## 0.10.0 (2026-12-18)

- **Shared board between Claude and Antigravity** (online server only): new `board_post` and `board_read` tools, stored in a private Vercel Blob store. Claude posts a brief, Antigravity does its part in your project and posts back, Claude reviews. Both skills explain the flow; messages are treated as information, never commands.
- **Antigravity setup now uses your online server** (one link in `mcp_config.json`, no keys on your PC).
- Tested end to end: Claude posted on the board and Antigravity read it and replied.
- GUIDE.md: new Part D with step-by-step setup for friends.

## 0.9.2 (2026-12-18)

- **Fixed:** `antigravity` now says "still working" (with the task ID) instead of showing an error when its last status check runs out of time.
- Docs: server notes and the skill description updated for the Antigravity team.

## 0.9.0 (2026-12-18)

- **Antigravity setup:** the `antigravity/tri-brain` folder and a README section install Tri-Brain as a Google Antigravity plugin.

- **New `antigravity` tool: a second team.** Claude can hand a self-contained part of a task to Google's [Antigravity agent](https://ai.google.dev/gemini-api/docs/antigravity-agent) (Gemini API, preview). It searches the web and runs code in its own Google-hosted sandbox, never on your computer, and Claude reviews its output. Works in Claude Code and in the browser chat.
- Tasks take minutes (a tiny test took about 8). The tool waits up to 90 seconds; if the task is still running it returns a task ID, and Claude calls again with `task_id` to fetch the result.
- Uses your Gemini key and the Gemini API free tier. Skipped in private mode.
- The local server now also runs outside Claude Code (for example as an Antigravity plugin).

## 0.8.0 (2026-12-05)

Changes from the [technical audit](https://claude.ai/artifact/3XGbBHg2JDdK6hDhu4New5) of 0.7.7.

- **Removed image generation.** The `generate_image` tool, the Cloudflare settings and the `api.cloudflare.com` network access are gone. Tri-Brain now only reaches `generativelanguage.googleapis.com` and `openrouter.ai`, and writes no files.
- **Added private mode** (`private_mode` setting, or `TRI_BRAIN_PRIVATE=true` on your own server). It skips the Gemini free tier and asks OpenRouter only for providers that do not store or train on prompts (`data_collection: deny`).
- **`check_setup`** now says whether private mode is on.
- **Online server:** at most 60 requests a minute per running instance (`RATE_LIMIT_PER_MINUTE`), so a leaked link cannot drain your quotas quickly.
- **Fixed:** the server reported version 0.7.0; the local server now reports the plugin's real version.
- **Releases:** each version is tagged on GitHub and listed here.

If you run your own Vercel copy: redeploy it, then delete the now unused `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` variables. You can also delete the Cloudflare Workers AI token in your Cloudflare account.

## 0.7.7 and earlier (2026-12-03 to 2026-12-05)

First versions: Gemini and OpenRouter assistants, busy-model memory, time limits, `check_setup`, FLUX image generation, private online server for the Claude browser chat.
