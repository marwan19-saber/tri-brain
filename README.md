# Tri-Brain plugin for Claude

Claude is the main brain. Gemini and ChatGPT are its assistants.

On every real task (research, writing, code, planning, analysis), Claude plans the work, sends sub-jobs to Gemini and ChatGPT in new Chrome tabs, checks their answers, and builds the final result. Quick questions skip the assistants. Say "no helpers" to skip them for a task.

## Install (Claude Code)

```
claude plugin marketplace add marwan19-saber/tri-brain
claude plugin install tri-brain@marwan-plugins
```

## Requirements
- Claude in Chrome extension, connected.
- Signed in to https://gemini.google.com and https://chatgpt.com in Chrome.
- No API keys and no extra cost: it uses your own accounts. Free plans have message limits.

## Data handling
- When the assistants are used, Tri-Brain sends short, self-contained sub-questions about your task to **chatgpt.com** (OpenAI) and **gemini.google.com** (Google), typed into those sites in your own Chrome under your own accounts. Their answers are read back into Claude.
- It never sends passwords, API keys, tokens, or private data you have not cleared for sharing.
- Tri-Brain has no server of its own and stores nothing. The chats it creates stay in your ChatGPT and Gemini history, under OpenAI's and Google's own data policies.
- Say "no helpers" or "just you" to keep a task inside Claude only.

## License
MIT
