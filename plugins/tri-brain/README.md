# Tri-Brain

Claude is the main brain, and it gets independent second opinions where a mistake would hurt.

Tri-Brain gives Claude a live list of free AI models: Google Gemini, plus every free model on OpenRouter (NVIDIA, Qwen, Gemma and others; the list changes over time). For work where a mistake is costly or hard to spot, Tri-Brain picks 2 or 3 available models from different companies that fit the task. Claude checks their answers and builds the final result. Routine work and quick questions skip the assistants. Say "use Tri-Brain" to ask for them, or "no helpers" to skip them.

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
- `ask_models` — ask 2-3 different models the same question at once. Give a `task` (code, reasoning, facts, writing, long, general) and Tri-Brain picks available models from different companies, or name the models yourself.
- `review` — 2-3 models hunt for mistakes in code, a draft or a plan. Every finding must quote your material: findings with invented quotes are dropped, the rest get line numbers, and places flagged by several models come first. Claude still checks each one.
- `ask_model` — ask one chosen model.
- `list_models` — the free models available right now, what each is good at, and the free quota left today.
- `antigravity` — hand a bigger part of a task to Google's Antigravity agent, a second team that searches the web and runs code in its own Google-hosted sandbox. Claude reviews what it returns. It is slow (several minutes per task), so long tasks come back with a task ID that Claude uses to fetch the result. Uses your Gemini key; skipped in private mode.
- `check_setup` — test your keys and see how much free quota is left today. Ask Claude "check my Tri-Brain setup".

## Free limits
- OpenRouter free models: about 20 requests a minute and 50 a day in total (1,000 a day if you ever add $10 of credit).
- Gemini free tier: about 20 requests a day for Flash models and about 500 for Flash Lite models (see AI Studio → Rate Limit).
- If a chosen model is busy, out of quota or retired, another free model answers instead and the reply says which. If one provider's quota is used up, the other one answers. A stand-in is never a named model that another question in the same call is using, and if a repeat still happens the reply says it is not a separate opinion.
- Busy models are skipped for 10 minutes; used-up daily limits until they reset. Each model gets up to 60 seconds and each question 100 seconds in total. Once half of the models have answered, the slow ones get 30 more seconds.
- Only free models can be called: other model IDs are refused.

## Private mode
Turn on **Private mode** in the plugin settings (`/config` in Claude Code, or `TRI_BRAIN_PRIVATE=true` on your own server) when prompts must not be kept or trained on:
- Gemini is skipped, because Google may use free-tier prompts to improve its products and human reviewers may read them.
- OpenRouter is asked only for providers that do not store or train on prompts (`data_collection: deny`). Fewer free models answer.

Also, in OpenRouter **Settings → Privacy**, turn off the options that let free endpoints train on or publish your prompts. Even in private mode, never send passwords, keys or customer data.

## Data handling
- When assistants are used, Tri-Brain sends short, self-contained sub-questions about your task to the **Google Gemini API** (generativelanguage.googleapis.com) and the **OpenRouter API** (openrouter.ai), using your own API keys. OpenRouter passes them to the chosen model's provider. Their answers are returned to Claude.
- Text that contains a known key format (Google, OpenAI, Anthropic, OpenRouter, GitHub, AWS, Slack, Hugging Face, Stripe, Vercel Blob, private keys, a private Tri-Brain link) is refused before anything is sent. Ordinary passwords and personal data cannot be recognised automatically; Claude is told never to send them, so do not rely on the check alone.
- Tri-Brain has no server of its own and stores nothing. Google, OpenRouter and the model providers handle requests under their own policies. Free tiers may use your prompts to improve their services, so don't use the assistants for confidential work.
- Say "no helpers" or "just you" to keep a task inside Claude only.

## Author
marwan19-saber
