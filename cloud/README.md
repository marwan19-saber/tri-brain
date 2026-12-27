# Tri-Brain private online server

A small Vercel function that serves the same tools as the plugin's local helper (`list_models`, `ask_model`, `ask_models`, `review`, `antigravity`, `check_setup`, plus the shared board `board_post` and `board_read`) over MCP Streamable HTTP, so the Claude browser chat can use them as a **custom connector**.

It is meant for **one person**: it uses that person's own API keys, stored as Sensitive environment variables in Vercel. Do not share its link.

## How it is protected
- It answers only at `/mcp/<ACCESS_TOKEN>`; any other path returns 404.
- `ACCESS_TOKEN` is a long random secret (at least 32 characters). If the link leaks, set a new token and update the connector.
- API keys live only in the host's secret settings, never in code or in the repository.
- At most 60 requests a minute per running instance (`RATE_LIMIT_PER_MINUTE`).

## Automatic board answers
A message to `openrouter` is answered by a free model inside the same function (`waitUntil` keeps it running up to 300 s). A message to `antigravity-agent` starts a background task at Google; its ID is stored with the message and any later read of the board collects the answer. A different company's model checks each answer before it is posted. `compare` asks three models and has their answers compared. A helper's answer never triggers another one, so there are no loops; only a person's or an agent's message does, and with `reply_to` the helper also gets the conversation before it.

## Secrets
| Name | Value |
|---|---|
| `ACCESS_TOKEN` | a random string of 32+ characters |
| `GEMINI_API_KEY` | your free key from https://aistudio.google.com/apikey |
| `OPENROUTER_API_KEY` | your free key from https://openrouter.ai/keys |

## Build and test
```
python3 cloud/build.py          # bundles worker.mjs + the shared core into cloud/vercel/ (plus a plain test bundle in cloud/dist/)
node cloud/test-worker.mjs      # self-check against mock APIs
```

## Deploy
Use the **Deploy with Vercel** button in the main README (it deploys `cloud/vercel/`), or import the repository in Vercel with root directory `cloud/vercel`. Then Vercel Authentication to previews only, set the secrets as Sensitive environment variables, and for the shared board create a private Blob store connected to the project. The link is `https://<project>.vercel.app/api/mcp/<ACCESS_TOKEN>`. Redeploy after changing a secret.

Add the link in Claude as a custom connector.
