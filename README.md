# Tri-Brain plugin for Claude

Claude is the main brain. Gemini and ChatGPT are its assistants.

On every real task (research, writing, code, planning, analysis), Claude plans the work, asks Gemini and ChatGPT for second opinions, reviews and ideas through their official APIs, checks their answers, and builds the final result. Quick questions skip the assistants. Say "no helpers" to skip them for a task.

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
- At least one API key:
  - **Gemini API key** from https://aistudio.google.com/apikey (has a free tier).
  - **OpenAI API key** from https://platform.openai.com/api-keys (paid, billed separately from a ChatGPT subscription).
- Optional: change the models in the plugin settings. Defaults: `gemini-flash-latest` and `chat-latest`.

## Tools
- `ask_gemini` — ask Gemini one self-contained question.
- `ask_chatgpt` — ask ChatGPT one self-contained question.
- `ask_both` — ask both in parallel and compare.

## Data handling
- When the assistants are used, Tri-Brain sends short, self-contained sub-questions about your task to the **OpenAI API** (api.openai.com) and the **Google Gemini API** (generativelanguage.googleapis.com), using your own API keys. Their answers are returned to Claude.
- It never sends passwords, API keys, tokens, or private data you have not cleared for sharing.
- Tri-Brain has no server of its own and stores nothing. OpenAI and Google handle the requests under their own API data policies.
- Say "no helpers" or "just you" to keep a task inside Claude only.

## License
MIT
