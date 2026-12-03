# Tri-Brain private online server

A Cloudflare Worker that serves the same tools as the plugin's local helper (`list_models`, `ask_model`, `ask_models`) over MCP Streamable HTTP, so the Claude browser chat can use them as a **custom connector**.

It is meant for **one person**: it uses that person's own API keys, stored as Cloudflare secrets. Do not share its link.

## How it is protected
- It answers only at `/mcp/<ACCESS_TOKEN>`; any other path returns 404.
- `ACCESS_TOKEN` is a long random secret (at least 32 characters). If the link leaks, set a new token and update the connector.
- API keys live only in Cloudflare secrets, never in code or in the repository.

## Secrets
| Name | Value |
|---|---|
| `ACCESS_TOKEN` | a random string of 32+ characters |
| `GEMINI_API_KEY` | your free key from https://aistudio.google.com/apikey |
| `OPENROUTER_API_KEY` | your free key from https://openrouter.ai/keys |

## Build and test
```
python3 cloud/build.py          # bundles worker.mjs + the shared core into cloud/dist/worker.mjs
node cloud/test-worker.mjs      # self-check against mock APIs
```

Then add `https://<worker>.<subdomain>.workers.dev/mcp/<ACCESS_TOKEN>` in Claude as a custom connector.
