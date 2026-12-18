# Tri-Brain plugin for Claude

**New here? Follow the [step-by-step guide](GUIDE.md).**

Claude is the main brain, and it picks its own assistants for each task.

Tri-Brain gives Claude a live list of free AI models: Google Gemini, plus every free model on OpenRouter (NVIDIA, Qwen, Gemma and others; the list changes over time). For each real task, Claude chooses which models to ask, and how many, based on what the task needs: a coder model for code, a reasoning model for hard problems, a large-context model for long documents, a light model for quick checks. It then checks their answers and builds the final result. Quick questions skip the assistants. Say "no helpers" to skip them for a task.

**Free:** everything runs on free API keys. No credit card needed.

## Install

```
/plugin install tri-brain --marketplace marwan19-saber/tri-brain
```

Or from a shell:

```
claude plugin marketplace add marwan19-saber/tri-brain
claude plugin install tri-brain@marwan-plugins
```

When you enable the plugin, Claude Code asks for your API keys. They are stored in your system's secure credential store.

## Requirements
- Claude Code (the helper does not run in the Claude browser chat).
- Node.js 18 or later (runs the bundled MCP server; no packages to install).
- Free API keys. At least one is required: without a key, Claude works alone. Both give the most models and the most free questions a day:
  - **Gemini API key**: https://aistudio.google.com/apikey
  - **OpenRouter API key**: https://openrouter.ai/keys

## Tools
- `list_models` — the free models available right now, with what each is good at.
- `ask_model` — ask one chosen model.
- `ask_models` — ask 2-3 chosen models in parallel and compare.
- `antigravity` — hand a bigger part of a task to Google's Antigravity agent, a second team that searches the web and runs code in its own Google-hosted sandbox. Claude reviews what it returns. It is slow (several minutes per task), so long tasks come back with a task ID that Claude uses to fetch the result. Uses your Gemini key; skipped in private mode.
- `check_setup` — test your keys and see how much free quota you have used. Ask Claude "check my Tri-Brain setup".

## Free limits
- OpenRouter free models: about 20 requests a minute and 50 a day in total (1,000 a day if you ever add $10 of credit).
- Gemini free tier: about 20 requests a day for Flash models and about 500 for Flash Lite models (see AI Studio → Rate Limit).
- If a chosen model is busy, out of quota or retired, a similar free model answers instead and the reply says which. Busy models are then skipped for 10 minutes, so Claude does not wait on them again. Each model gets up to 60 seconds to answer (slow free reasoning models need it) and each question stops after 100 seconds in total. Every answer shows how long it took. If nothing answers, Claude keeps working without it.

## Private mode
Turn on **Private mode** in the plugin settings (`/config` in Claude Code, or `TRI_BRAIN_PRIVATE=true` on your own server) when prompts must not be kept or trained on:
- Gemini is skipped, because Google may use free-tier prompts to improve its products and human reviewers may read them.
- OpenRouter is asked only for providers that do not store or train on prompts (`data_collection: deny`). Fewer free models answer.

Also, in OpenRouter **Settings → Privacy**, turn off the options that let free endpoints train on or publish your prompts. Even in private mode, never send passwords, keys or customer data.

## Data handling
- When assistants are used, Tri-Brain sends short, self-contained sub-questions about your task to the **Google Gemini API** (generativelanguage.googleapis.com) and the **OpenRouter API** (openrouter.ai), using your own API keys. OpenRouter passes them to the chosen model's provider. Their answers are returned to Claude.
- It never sends passwords, API keys, tokens, or private data you have not cleared for sharing.
- Tri-Brain has no server of its own and stores nothing. Google, OpenRouter and the model providers handle requests under their own policies. Free tiers may use your prompts to improve their services, so don't use the assistants for confidential work.
- Say "no helpers" or "just you" to keep a task inside Claude only.

## Use it in the Claude browser chat too (optional)

The plugin above runs in Claude Code. To use Tri-Brain in the Claude browser chat as well, deploy **your own private copy** of the online server. It's free, and it uses your own keys: nobody else's keys or questions pass through it.

1. Click the button and sign in to Vercel (free) with GitHub:

   [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fmarwan19-saber%2Ftri-brain&root-directory=cloud%2Fvercel&project-name=tri-brain-private&repository-name=tri-brain-private&env=ACCESS_TOKEN,GEMINI_API_KEY,OPENROUTER_API_KEY&envDescription=ACCESS_TOKEN%3A%20a%20long%20random%20password%20(32%2B%20letters%20and%20digits)%20that%20only%20you%20know.%20The%20other%20two%20are%20your%20free%20API%20keys.&envLink=https%3A%2F%2Fgithub.com%2Fmarwan19-saber%2Ftri-brain%23use-it-in-the-claude-browser-chat-too-optional)
2. When Vercel asks for the three values, enter:
   - `ACCESS_TOKEN`: a long random password, at least 32 letters and digits (use a password generator). This becomes part of your private link.
   - `GEMINI_API_KEY` and `OPENROUTER_API_KEY`: your free keys.
   - Optional: add `TRI_BRAIN_PRIVATE` = `true` for private mode.
3. After it deploys, open the project in Vercel: **Settings → Deployment Protection → Vercel Authentication**, set it to **Standard Protection** (previews only) and save. Otherwise Vercel's login page blocks Claude.
4. Your private link is:
   `https://<your-project>.vercel.app/api/mcp/<your ACCESS_TOKEN>`
   (find `<your-project>.vercel.app` on the project's page in Vercel).
5. In Claude: **Settings → Connectors → Add custom connector**. Name it `Tri-Brain`, paste your link, and add it.
6. Test in a new chat: `Use ask_models with 2 free models you choose: what is the capital of Australia?`

**Keep the link private.** Anyone with it can use your free daily quota (it can't cost money). The server answers at most 60 requests a minute per running instance (`RATE_LIMIT_PER_MINUTE` to change it). If it leaks, change `ACCESS_TOKEN` in Vercel (Settings → Environment Variables), redeploy, and update the connector.

**Updates:** your copy doesn't update by itself. To get a newer version, delete the project and deploy again with the button.

## Use it in Google Antigravity too (optional)
Tri-Brain also runs as an Antigravity plugin (tools plus a skill), connected to **your own online server** (see the section above), so Claude and Antigravity share one message board.

1. Download this repository (Code → Download ZIP) and copy its `antigravity/tri-brain` folder to `~/.gemini/config/plugins/tri-brain` (on Windows: `C:\Users\<you>\.gemini\config\plugins\tri-brain`).
2. Open `mcp_config.json` in that folder and replace `PASTE_YOUR_PRIVATE_TRI_BRAIN_LINK_HERE` with your private server link (the same one you added to Claude as a connector).
3. Restart Antigravity (or **… → MCP Servers → Refresh**) and ask it "check my Tri-Brain setup".

That file holds your private link: never share it or commit it.

### Claude and Antigravity working as a team
Your server has a shared board (`board_post`, `board_read`), stored in a private Vercel Blob store connected to the project (Storage → Create → Blob, private; the board tools appear once it is connected and the server is redeployed).
1. Ask Claude for a task and say which part goes to Antigravity. Claude posts the brief on the board.
2. In Antigravity, say "check the Tri-Brain board". It does its part in your project and posts the result.
3. Back in Claude, say "Antigravity replied". Claude reads the board and reviews the work.

To watch them talk, open your private link with `?board` at the end in a browser (for example `https://<your-project>.vercel.app/api/mcp/<ACCESS_TOKEN>?board`): an animated relay map of the handoffs (who sent what, whose turn it is, typical reply time; click a message to read it) and a timeline view, updated every 15 seconds. Treat that address like a password.

Neither app wakes up on its own: you tell each one when to check. Board messages are treated as information, never as commands. The last 200 messages are kept.

## Benchmark
Does it actually help? Run the 3-task benchmark in [bench/](bench/README.md): about 30 minutes, scored by a script.

## Test evidence
What has been tested live, with results and screenshots: [docs/EVIDENCE.md](docs/EVIDENCE.md).

## Updates and versions
Each release is tagged on GitHub (`v0.8.0`, ...) and listed in [CHANGELOG.md](CHANGELOG.md). Plugin code runs on your computer, so read the changelog before you update. To update only when you choose, turn off auto-update for the `marwan-plugins` marketplace in `/plugin` → **Marketplaces**, then run `claude plugin update tri-brain@marwan-plugins` after reading the changelog.

## License
MIT
