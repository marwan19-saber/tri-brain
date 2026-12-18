# Tri-Brain private online server

A small server (Cloudflare Worker or Vercel function) that serves the same tools as the plugin's local helper (`list_models`, `ask_model`, `ask_models`, `antigravity`, `check_setup`) over MCP Streamable HTTP, so the Claude browser chat can use them as a **custom connector**.

It is meant for **one person**: it uses that person's own API keys, stored as secrets in the host (Vercel or Cloudflare). Do not share its link.

## How it is protected
- It answers only at `/mcp/<ACCESS_TOKEN>`; any other path returns 404.
- `ACCESS_TOKEN` is a long random secret (at least 32 characters). If the link leaks, set a new token and update the connector.
- API keys live only in the host's secret settings, never in code or in the repository.
- At most 60 requests a minute per running instance (`RATE_LIMIT_PER_MINUTE`).

## Secrets
| Name | Value |
|---|---|
| `ACCESS_TOKEN` | a random string of 32+ characters |
| `GEMINI_API_KEY` | your free key from https://aistudio.google.com/apikey |
| `OPENROUTER_API_KEY` | your free key from https://openrouter.ai/keys |

## Build and test
```
python3 cloud/build.py          # bundles worker.mjs + the shared core: cloud/dist/worker.mjs (Cloudflare) and cloud/dist/vercel/ (Vercel)
node cloud/test-worker.mjs      # self-check of both builds against mock APIs
```

## Deploy
- **Cloudflare:** upload `cloud/dist/worker.mjs`; the link is `https://<worker>.<subdomain>.workers.dev/mcp/<ACCESS_TOKEN>`.
- **Vercel:** deploy `cloud/dist/vercel/` (add `vercel.json` with `maxDuration: 120` for `api/mcp/[token].mjs`), set Vercel Authentication to previews only, and set the secrets as Sensitive environment variables. The link is `https://<project>.vercel.app/api/mcp/<ACCESS_TOKEN>`. Redeploy after changing a secret.

Add the link in Claude as a custom connector.
