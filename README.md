# Tri-Brain plugin for Claude

Claude is the main brain. Gemini and a free OpenRouter model (NVIDIA Nemotron 3 Ultra by default) are its assistants.

On every real task (research, writing, code, planning, analysis), Claude plans the work, asks them for second opinions, reviews and ideas through their official APIs, checks their answers, and builds the final result. Quick questions skip the assistants. Say "no helpers" to skip them for a task.

**Free:** both assistants run on free API keys. No credit card needed.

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
- Node.js 18 or later (runs the bundled MCP server; no packages to install).
- Free API keys (at least one):
  - **Gemini API key**: https://aistudio.google.com/apikey
  - **OpenRouter API key**: https://openrouter.ai/keys
- Optional: change the models in the plugin settings. Defaults: `gemini-3.8-flash` and `nvidia/nemotron-3-ultra-550b-a55b:free`. On OpenRouter, models ending in `:free` cost nothing; other models (such as DeepSeek) are paid. If the chosen OpenRouter model is unavailable, Tri-Brain falls back to `openrouter/free`, which picks any free model.

## Free limits
- OpenRouter free models: about 20 requests a minute and 50 a day (1,000 a day if you ever add $10 of credit).
- Gemini free tier: about 20 requests a day for Flash models and about 500 for Flash Lite models (see AI Studio → Rate Limit).
- Tri-Brain asks only 1–3 questions per task. When a model is busy or out of free quota, Tri-Brain moves to the next one: your chosen Gemini model (3.8 Flash by default) → 3.5 Flash Lite → 3.1 Flash Lite → 3.6 Flash, and on OpenRouter any free model. Each request waits at most 30 seconds and each question at most 75 seconds in total. If nothing answers by then, Claude keeps working without that assistant.

## Tools
- `ask_gemini` — ask Gemini one self-contained question.
- `ask_openrouter` — ask the OpenRouter model one self-contained question.
- `ask_both` — ask both in parallel and compare.

## Data handling
- When the assistants are used, Tri-Brain sends short, self-contained sub-questions about your task to the **Google Gemini API** (generativelanguage.googleapis.com) and the **OpenRouter API** (openrouter.ai), using your own API keys. OpenRouter passes them to the model's provider. Their answers are returned to Claude.
- It never sends passwords, API keys, tokens, or private data you have not cleared for sharing.
- Tri-Brain has no server of its own and stores nothing. Google and OpenRouter (and the model provider) handle requests under their own policies. Free tiers may use your prompts to improve their services, so don't use the assistants for confidential work.
- Say "no helpers" or "just you" to keep a task inside Claude only.

## License
MIT
