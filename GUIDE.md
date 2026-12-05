# Tri-Brain: step-by-step guide

From zero to working, in order. Everything is free. You use your **own** accounts and keys; nobody else sees them.

## Part A: Get the free keys (once, ~3 minutes)

1. **Gemini key**
   - Open https://aistudio.google.com/apikey and sign in with Google.
   - Click **Create API key** and copy it somewhere safe for now (for example Notepad).
2. **OpenRouter key**
   - Open https://openrouter.ai/keys and sign in with Google.
   - Click **New key**:
     - **Name:** `tri-brain`
     - **Expiration:** 1 year (a leaked or forgotten key stops working by itself; renew it once a year)
     - **Credit limit:** Custom, `1` (Tri-Brain only uses free models, which cost $0; the limit just caps spending at $1 if you ever add credit and the key leaks)
   - Click **Create**, then **Copy key to clipboard** right away: it is shown only once.

3. **Optional: free image generation (Cloudflare)**
   - Sign up free at https://dash.cloudflare.com (no card needed).
   - **Account ID:** on the dashboard home page, in the right-hand column (or the URL: `dash.cloudflare.com/<account ID>/...`). Copy it.
   - **API token:** open https://dash.cloudflare.com/profile/api-tokens → **Create Token** → use the **Workers AI** template → **Continue to summary** → **Create Token**. Copy it right away: it is shown only once. This token can only run AI models, nothing else in your account.
   - The free allowance is about 200 images a day, resetting at midnight UTC.

## Part B: Use it in Claude Code (~5 minutes)

3. Install, once:
   - **Node.js** (LTS) from https://nodejs.org
   - **Claude Code**, if you don't have it yet
4. Open Claude Code and type in its chat box:
   ```
   /plugin install tri-brain --marketplace marwan19-saber/tri-brain
   ```
5. Paste your Gemini key and your OpenRouter key when asked, and, if you set up images, your Cloudflare account ID and token.
6. Restart Claude Code, then test:
   ```
   Use ask_models with 2 free models you choose: what is the capital of Australia?
   ```
   It works if you see two answers ("Canberra"), each labelled with the model that answered.

## Part C: Use it in the Claude browser chat (optional, ~7 minutes)

7. Make a secret password: **40 random letters and digits** (no symbols), from any password generator. This is your `ACCESS_TOKEN`. Save it.
8. On https://github.com/marwan19-saber/tri-brain, scroll to **"Use it in the Claude browser chat too"** and click **Deploy with Vercel**.
   - Sign in to Vercel with GitHub (create a free GitHub account first if needed).
   - Click **Create** to make your own copy.
9. Enter the three values when asked:
   - `ACCESS_TOKEN`: your 40-character password
   - `GEMINI_API_KEY`: your Gemini key
   - `OPENROUTER_API_KEY`: your OpenRouter key
   - `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`: from step 3 (type `none` in both to skip images)

   Click **Deploy** and wait about a minute.
10. **Important:** in Vercel, open the project → **Settings → Deployment Protection** → set **Vercel Authentication** to **Standard Protection** (previews only) → **Save**. Otherwise Vercel's login page blocks Claude.
11. Build your private link from the project's domain (shown on its page in Vercel):
    ```
    https://<your-project>.vercel.app/api/mcp/<your ACCESS_TOKEN>
    ```
12. In Claude: **Settings → Connectors → Add custom connector**. Name `Tri-Brain`, paste your link, click **Add**.
13. In a new chat, make sure **Tri-Brain** is on in the tools menu, and test:
    ```
    Use ask_models with 2 free models you choose: what is the capital of Australia?
    ```

## Daily use

- Give Claude real tasks; it picks the right assistants by itself. Ask for an image ("make a retro poster of ...") and it generates one; in Claude Code the file is saved in a `tri-brain-images` folder.
- Images are for original scenes and characters: no realistic pictures of real people, and no real logos or copyrighted characters.
- For example: `Write a Python function that checks if a number is prime, and get it reviewed.`
- For private or confidential work, add **"just you"** so Claude works alone. Free AI services may keep what you send them.
- Free limits: about 50 questions a day on OpenRouter, about 500 on Gemini Flash Lite. Tri-Brain uses 1-3 per task.
- Updates:
  - Claude Code: `claude plugin update tri-brain@marwan-plugins`
  - Browser chat: delete your Vercel project and redo Part C.

## If something does not work

Ask Claude: **"check my Tri-Brain setup"**. It tests each key and tells you which one is missing or wrong, and how much free quota you have used. It uses none of your AI quota.

## Safety

- Never share your keys or your private link with anyone.
- If your link leaks: in Vercel, **Settings → Environment Variables** → change `ACCESS_TOKEN` → redeploy → update the link in your Claude connector. The worst a leak can do is use up your free daily questions; it can't cost money.
- If a key leaks: delete it on the Gemini or OpenRouter site, make a new one, and paste the new one into the plugin settings (and Vercel, if you use Part C).
