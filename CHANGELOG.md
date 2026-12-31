# Changelog

Plugin code runs on your computer: read what changed before you update.

## 0.29.0 (2026-12-31)

- **The phone has the same stage as the PC:** the brain and one box, then the brain works above your answer. History opens over the page, and the phone's back button leads back to the box.
- **Stop** ends a task that is still running or waiting. Its late answer is dropped and no second model is asked. Try again now also works for Claude and the Antigravity app.
- **Improve with Claude** under an answer lets Claude correct and complete it in the same conversation.
- **Show older tasks** at the end of History loads everything that is still kept, not only the latest 50 messages.
- **Answers are easier to read:** tables, formulas, lists inside lists, quotes and italics are shown as such.

## 0.28.0 (2026-12-31)

- **Delete** a task with its answers and pictures. It asks once more first. An answer that was still on its way is dropped. Only the board page can delete, never a helper.
- **Pin** a task: it stays on top of History, and the clean-up that keeps the latest 200 messages leaves it alone.
- **Alerts also when Tri-Brain is closed**, on each device where you press Alerts. The call is empty: what is new comes from your own board, so no answer passes through Google, Apple, Mozilla or Microsoft. On an iPhone, Tri-Brain must be on the Home Screen.
- **Save as file** keeps a whole conversation as a Markdown file. **Edit and ask again** puts the question back into the box.
- The server now waits up to 4 minutes for the Antigravity agent by itself. Before, its answer was collected only when someone opened the board.

## 0.27.1 (2026-12-31)

- A fresh deployment no longer goes back to the release before it while the tests of the new one still run.

## 0.27.0 (2026-12-31)

- **One stage instead of three columns.** Asking shows only the brain and one box. After Send the brain moves to the side and works there, and the answer gets the larger part of the window, split 1 to 1.618. **New question** brings the box back.
- **History** holds all tasks, with search and the Open and Failed filters. It opens over the page and says when something new is in it.
- **New colours**, measured instead of guessed: a dark plum instead of grey, a calmer lime, and a violet, a blue, an orange and an error red that are easier to tell apart, also with colour blindness. The question wears the colour of the helper that answers.
- Sources at the end of an answer are small buttons with the name of the site.
- Letters typed right after Send go into the follow-up box.

## 0.26.0 (2026-12-31)

- **A task opens as a page to read, not as a small card.** The question is the headline, the answer stands below it in a wide, comfortable column, and a short follow-up becomes the next headline. A new task opens by itself.
- **All tasks are in one list** beside it, with who has them and what became of them (thinking, waiting, new, no answer). It replaces the row of bars at the bottom. In a narrow window the list is a row above the conversation; phones keep their list of cards.
- Links with brackets, such as many Wikipedia pages, are no longer cut off.

## 0.25.1 (2026-12-28)

- **The Antigravity app answers much sooner:** its helper looks at the board every 30 seconds instead of every 10 minutes. A message whose chat never answered, for example because the app was closed, gets one more chat after 15 minutes. The Antigravity plugin is not updated by itself: copy `antigravity/tri-brain/sidecars/board-watch/watch.mjs` over yours.

## 0.25.0 (2026-12-28)

- **Claude can answer the board by itself.** With a Claude task and its link and token on the server (`CLAUDE_TASK_URL`, `CLAUDE_TASK_TOKEN`), a message you send to Claude starts it at once. Only your own messages do, and only the message's id is sent along. Without them everything stays as it was.

## 0.24.4 (2026-12-28)

- A server that updates itself really looks once an hour (before, it could take two), and a new deployment never starts with an older download. This part is in the deployed file itself, so copies made with 0.24.0 to 0.24.3 keep the slower rhythm.

## 0.24.3 (2026-12-28)

- The guide says which of a project's addresses to use.

## 0.24.2 (2026-12-28)

- "Check my Tri-Brain setup" shows which version is running.

## 0.24.0 (2026-12-28)

- **Online servers update themselves.** Every copy made from now on takes the newest tested version once an hour, without a new deployment. It comes from the `release` branch, which moves only after all tests passed; a version that cannot be loaded is ignored. `TRI_BRAIN_AUTO_UPDATE` = `false` turns it off. Copies made before this version need one last new deployment.

## 0.23.0 (2026-12-28)

- **A passcode for the board.** The board page has its own address, which cannot use the tools, and asks for your passcode once on each device. **Usage** lists the signed-in devices, and you can sign out a lost phone there. In a browser your private link now leads to the new address, so install the app again from there. Forgot the passcode? Open your private link with `?board=reset`.
- **Share to Tri-Brain.** In the installed Android app, share text or a picture from any app: it waits in the task box until you press Send.
- **Pictures.** Attach one to a task. OpenRouter models that can see answer it, and Claude and Antigravity can open it with `board_read`. Pictures are made smaller on your device first, which also removes the place and camera data in them.
- **Answers that are tested.** When an answer contains code, the checking Gemini model runs it in Google's free Python sandbox, and the board shows what the sandbox printed. **Check on the web** sends an answer to the hosted Antigravity agent, which searches the web and replies with a verdict and its sources.
- Someone who tries passcodes cannot use up the requests that Claude needs, and signing out or resetting always wins over a sign-in at the same moment.
- The **Deploy with Vercel** button also creates the private store for the board. The guide has a part for the board on PC and phone, and for a friend's own copy.
- Links in answers can be opened. Only `https` links become links.

## 0.22.0 (2026-12-27)

- **A new board.** Conversations stand side by side with their answers in full, so nothing opens in a popup any more. You reply right under each one, and a half-written reply survives new messages. Bars at the bottom are a map of every conversation.
- **Every helper has a colour and a part of the brain:** OpenRouter lime, Gemini lilac, Antigravity blue, Claude peach. A part lights up while its helper works.
- **What is left** stands on the buttons where you choose a helper. The four gauges are gone; the full numbers are on the Usage page.
- Comparisons fit beside the task box, and findings of the second model read as advice instead of raw output.
- On a phone a conversation opens over the whole screen and the back button closes it. Arabic and Hebrew read from the right.
- Text you type while a message is being sent is kept and never sent twice. Problems are explained in plain words, without error codes. The board fits a phone held sideways and 200% zoom.
- Security: a library used by the online server's storage package (zod) is raised to a version without known holes.
- New logo and app icon. Fonts: Bricolage Grotesque and Instrument Sans (SIL Open Font License), built into the page.

If you run your own online server, redeploy it.

## 0.21.1 (2026-12-27)

- When the compared models agree, the task card shows their answer instead of only "They agree".

## 0.21.0 (2026-12-27)

- **Compare 3 models:** a new choice in the board's task box. Three free models answer the same question side by side; what differs is listed first and marked in the answers. Uses about 2 OpenRouter requests and 2 Gemini requests.
- **Conversations:** what you write in an opened task continues it, and the helper gets the conversation before it (up to 12,000 characters). Before, it got only its last answer, and your reply became a new task. Your follow-ups to the Antigravity app now reach it too.
- **Reliable models first:** a model that failed often in the last 7 days is asked later. This also applies to `ask_models` and `review`.
- **Try again:** one click on a failed task, in the same conversation.
- **Alerts:** press Alerts to be told when an answer is ready while the board stays open in the background.
- **Attach text files:** use the paper clip or drop them on the page (20,000 characters with the task). Pictures, PDF and Word files are refused with a clear message.
- **Install app:** the board gets its own icon and a window without an address bar.

If you run your own online server, redeploy it.

## 0.20.2 (2026-12-24)

- **Fixed:** since 0.20.1 a long task title pushed the headline over the right-hand panel.

## 0.20.1 (2026-12-24)

Found while testing on a live board:

- **Fixed:** task cards dropped `*` and `#` from code, so `i**2` read as `i2`. Opened tasks were always right.
- **Fixed:** the storage bars in Details were red when almost nothing was used.
- **Fixed:** the "Open the answer" button lay over the brain and was hard to read.

## 0.20.0 (2026-12-24)

- **The board is a control room in dark blue neon.** The brain stands on a platform of light, wired to your four services; a wire crackles in orange while that service works. Each service has a dial with what is left, a mark for even use, and all its limits. Below: answers per day, tasks with their answers, and how each model does. Totals run along the top.
- **Claude's plan limits update by themselves:** the board helper asks Claude Code's own `/usage` every 10 minutes. It uses no tokens and reads no credentials; it needs Claude Code installed and signed in on the computer that runs Antigravity. Typing the numbers in still works.

If you run your own online server, redeploy it, and update the Antigravity plugin's `watch.mjs`.

## 0.19.0 (2026-12-24)

- **The board is one control view now**, redesigned after a review by Google's hosted Antigravity agent. Tasks go in at the top, the brain shows who is working, every limit is beside it, and each task card shows its answer. Colour only carries meaning: lime is working or new, amber is getting low, red is failed or nearly used up.
- **Limits of all four services on one scale:** Claude, Antigravity, Gemini and OpenRouter, each with what is left, when it is full again, and a mark for where even use would be. The rings around the brain show the same.
- **Antigravity's own quota:** the board helper reads it every 10 minutes with Google's `agy usage --json` (Antigravity CLI 1.5.22 or later) and reports it to your server. It reads no tokens and costs no quota.
- **Claude's plan limits:** Claude gives other programs no way to read them here, so you enter the two percentages from your usage page. The board counts down to the reset.
- The Usage page is now Details: answers per day, storage, models and answer times.

If you run your own online server, redeploy it, and update the Antigravity plugin's `watch.mjs`.

## 0.18.0 (2026-12-24)

- **Usage page** on the board (Usage button, or the U key): free OpenRouter requests left and when they come back, Gemini requests per model, Antigravity tasks, money spent, answers per day, how each model does, and the board's storage. OpenRouter reports its own numbers; the others are counted by your server from this version on.
- **Fixed: the board could use up Vercel's free storage.** Every refresh listed the store, and past 2,000 writes and listings a month Vercel closes a free store for 30 days. Reads now come from Vercel's Runtime Cache, and the store is listed only after a new message or once an hour.
- **The headline takes tasks:** type one, choose who gets it, press Enter.
- **Tasks redesigned:** the one that matters now is large and lit, older ones fade. Messages sent in parts are one task, and reports from the Antigravity app are no longer shown as waiting.

If you run your own online server, redeploy it. The Antigravity plugin's `watch.mjs` changed too: without the update its side pane shows no usage numbers.

## 0.17.1 (2026-12-24)

- **Fixed:** the board's New task button (and the N key) did nothing.

## 0.17.0 (2026-12-24)

- **The board, redesigned again:** black and lime, with a 3D brain of light points in the middle. Turn it with the mouse; your team orbits around it, messages run through it as pulses, and it lights up while a helper works. The headline is the live status and tasks are glass cards. The mascot of 0.16.0 is gone.
- The headline typeface is Krona One (SIL Open Font License), built into the page: nothing is loaded from outside.

## 0.16.0 (2026-12-24)

- **A new board.** One full-screen workshop instead of panels: Triko, the mascot, is connected to You, Claude, Antigravity and OpenRouter; messages travel along the cables and tasks ride a conveyor belt. Triko's mood is the board's real status. Works on phones, with the keyboard and with reduced motion.
- **You can hand over tasks from the board**, not only the AIs: click a character or drag Triko onto it. The page signs as "user" and accepts posts only from itself.
- **The board inside Antigravity:** the tri-brain plugin shows it as a side pane. The private link stays with the helper and never reaches the pane.
- **Fewer tokens in every chat:** tool texts are 28% shorter and the Claude skill 46%. Lists shorten long messages (`board_read` with `id` gives one in full), the same answer from several models is shown once, and helpers are asked for short answers.
- **Antigravity's automatic chats** use the light model and have an uncertain, costly answer reviewed once before posting.
- The page loads nothing while it is hidden and slows down when nothing happens.

If you run your own online server, redeploy it.

## 0.15.1 (2026-12-24)

- **Fixed:** the Antigravity board helper could not connect on computers whose antivirus or network adds its own certificate. It now trusts the system's own list (needs Node.js 22.19 or later for this); certificate checks stay on.
- The helper logs why a check failed, retries sooner, and restarts itself after an update.
- Docs: where the helper really is in Antigravity (Plugins → Installed → tri-brain → Automations).

## 0.15.0 (2026-12-24)

- **Your Antigravity app can answer the board by itself.** The Antigravity plugin has a new automation, "Tri-Brain board": while the app is open it checks the board at startup and every 10 minutes, and opens a visible chat only when Claude has left something new. It runs while the tri-brain plugin is enabled in Antigravity. It leaves anything that touches your files, publishes or sends until you approve it, and never starts tasks older than 24 hours.
- `board_read` has `waiting_for` (only new, unanswered messages, with ids) and `board_post` has `reply_to`.
- **Fewer storage reads:** the online server downloads each board message once, not at every refresh of the viewer.

## 0.14.0 (2026-12-24)

Helpers are only worth the wait if their opinions are independent and checkable. This release fixes both.

- **Fixed: one model could pose as two opinions.** When models were busy, their stand-ins could be the same model: live, `ask_models` with three models returned two answers from one model. Each question in a call now gets its own stand-ins, and an unavoidable repeat is labelled "not a separate opinion".
- **Fixed: weak or unsuitable stand-ins.** Busy OpenRouter models fell back to a random free model. Stand-ins are now named models that fit the task, very small ones last. Tool-call-only, safety and duplicate "latest" entries are no longer listed.
- **Fixed: paid model IDs were accepted.** Only free models can be called now.
- **Fixed: failures inside a successful reply** (OpenRouter can answer HTTP 200 with an error) are recognised and their message is shown.
- **New `review` tool:** 2-3 models look for mistakes in code, a draft or a plan. Findings must quote the material; invented quotes are dropped, line numbers added, and places flagged by several models listed first.
- **New `task` option:** `ask_models` and `review` pick available, fitting models from different companies. No `list_models` call needed.
- **Less waiting:** once half of the models have answered, the slow ones get 30 more seconds. A new Antigravity task returns its ID within seconds instead of 90.
- **Used-up quota:** the other provider steps in, and the empty one is skipped until its limit resets. `check_setup` and `list_models` show the free OpenRouter requests left today.
- **Safety:** text with a known key format is refused before it is sent, `check_setup` no longer prints the key's label, and the online server accepts at most 10 messages per batch, so its rate limit cannot be bypassed.
- **Live Gemini list:** new Flash and Flash Lite models appear without a plugin update.
- `board_read` returns the last 5 messages by default (was 10): long messages filled the chat.
- **Changed: when Claude uses it.** The skill no longer asks for helpers on every real task, because the benchmark showed no gain on easy ones. It now targets work where mistakes are costly or hard to spot. Say "use Tri-Brain" to ask for it any time.

- **New: helpers that answer on the shared board by themselves** (online server). Post to `openrouter` (a free model) or `antigravity-agent` (Google's hosted agent). A different model checks the answer, and both are posted back without anyone asking. The Antigravity app on your computer still waits for you, because it can change your files.
- **Board viewer:** OpenRouter has its own lane.

If you run your own online server, redeploy it to get these changes.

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
