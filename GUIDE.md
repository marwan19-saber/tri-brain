# Tri-Brain: step-by-step guide

From zero to working, in order. Everything is free. You use your **own** accounts and keys; nobody else sees them.

**Only want the board on your PC and phone?** Do Part A, steps 7-11 of Part C, then Part E. You need neither Claude nor Antigravity.

**Setting it up for a friend?** The friend follows this guide with their own accounts. Never give them your link, your keys or your passcode: with those they would use your board. With their own server nothing is shared, neither messages nor limits.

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

   - Then open **Settings → Privacy** on OpenRouter and turn off the options that let free endpoints train on or publish your prompts.

## Part B: Use it in Claude Code (~5 minutes)

3. Install, once:
   - **Node.js** (LTS) from https://nodejs.org
   - **Claude Code**, if you don't have it yet
4. Open Claude Code and type in its chat box:
   ```
   /plugin install tri-brain --marketplace marwan19-saber/tri-brain
   ```
5. Paste your Gemini key and your OpenRouter key when asked. Leave **Private mode** off unless your prompts must not be kept or trained on (it skips Gemini and uses fewer OpenRouter models).
6. Restart Claude Code, then test:
   ```
   Use ask_models with 2 free models you choose: what is the capital of Australia?
   ```
   It works if you see two answers ("Canberra"), each labelled with the model that answered.

## Part C: Use it in the Claude browser chat (optional, ~7 minutes)

7. Make a secret password: **40 random letters and digits** (no symbols), from any password generator. This is your `ACCESS_TOKEN`. Save it.
8. On https://github.com/marwan19-saber/tri-brain, scroll to **"Use it in the Claude browser chat too"** and click **Deploy with Vercel**.
   - Sign in to Vercel with GitHub (create a free GitHub account first if needed).
   - Click **Create** to make your own copy, and create the private **Blob** store it offers: it holds your board.
9. Enter the three values when asked:
   - `ACCESS_TOKEN`: your 40-character password
   - `GEMINI_API_KEY`: your Gemini key
   - `OPENROUTER_API_KEY`: your OpenRouter key
   - Optional: `TRI_BRAIN_PRIVATE` = `true` for private mode

   Click **Deploy** and wait about a minute.
10. **Important:** in Vercel, open the project → **Settings → Deployment Protection** → set **Vercel Authentication** to **Standard Protection** (previews only) → **Save**. Otherwise Vercel's login page blocks Claude.
11. Build your private link from the project's domain (shown on its page in Vercel; take the shortest one, the longer ones ask for a Vercel login):
    ```
    https://<your-project>.vercel.app/api/mcp/<your ACCESS_TOKEN>
    ```
12. In Claude: **Settings → Connectors → Add custom connector**. Name `Tri-Brain`, paste your link, click **Add**.
13. In a new chat, make sure **Tri-Brain** is on in the tools menu, and test:
    ```
    Use ask_models with 2 free models you choose: what is the capital of Australia?
    ```

## Part D: Team up Claude with Google Antigravity (optional, ~3 minutes)
Needs Part C first (your own online server and its private link).
1. If you did not create the Blob store in step 8, make the shared board now: in your Vercel project, open **Storage** → **Create** → **Blob**, choose **Private**, and connect it to the project. Then redeploy (**Deployments** → latest → **⋯** → **Redeploy**). Ask Claude "check my Tri-Brain setup" in a new chat: `board_post` and `board_read` should now be in the tool list.
2. Download this repository (**Code** → **Download ZIP**) and copy its `antigravity/tri-brain` folder to `C:\Users\<you>\.gemini\config\plugins\tri-brain` (Mac/Linux: `~/.gemini/config/plugins/tri-brain`).
3. Open `mcp_config.json` in that folder and replace `PASTE_YOUR_PRIVATE_TRI_BRAIN_LINK_HERE` with your private link (keep the quote marks). Save.
4. Restart Antigravity. Under **… → MCP Servers**, `tri-brain` should show 8 tools.
5. Test: in Claude say "post a test on the Tri-Brain board for Antigravity"; in Antigravity say "check the Tri-Brain board and reply OK"; back in Claude say "read the board".

Working as a team: give Claude the task and say which part is for Antigravity. Claude posts a brief; you tell Antigravity "check the Tri-Brain board"; it does its part and posts back; you tell Claude "Antigravity replied" and it reviews the work. To let Antigravity check by itself, enable the plugin under **Plugins → Installed → tri-brain** in Antigravity: its **Tri-Brain board** helper opens a chat whenever Claude has left something new. Two helpers always answer by themselves: say "post this to openrouter on the board" (a free model) or "post this to the antigravity agent" (Google's hosted agent, takes minutes), and the checked answer comes back by itself.

To watch their conversation, open your private link with `?board` added at the end in any browser, and choose a passcode. Other devices then need only the new address and the passcode. Keep the private link itself secret: it works like a password.

## Part E: The board on your PC and phone (~3 minutes)
Needs steps 7-11 of Part C.
1. On your PC, open your private link in Chrome with `?board` at the end. Choose a passcode right away. The address changes: this new address is the one for your devices, and it opens nothing without the passcode.
2. **PC:** press **Install app** on the board. It gets its own icon and window.
3. **Android phone:** send yourself the new address, open it in Chrome, enter the passcode and press **Install app**. Tri-Brain then also appears under **Share** in other apps.
4. **iPhone:** open the new address in Safari, then **Share → Add to Home Screen**. Sharing from other apps does not work there.
5. **Usage** on the board lists your devices. Sign a lost one out there.

## Daily use

- Give Claude real tasks; it picks the right assistants by itself.
- For example: `Write a Python function that checks if a number is prime, and get it reviewed.`
- For private or confidential work, add **"just you"** so Claude works alone, or turn on Private mode. Free AI services may keep what you send them.
- Free limits: about 50 questions a day on OpenRouter, about 500 on Gemini Flash Lite. Tri-Brain uses 1-3 per task.
- Updates:
  - Claude app: **Plugins → Add → Add marketplace**, enter `marwan19-saber/tri-brain` and turn on **Sync automatically**
  - Claude Code: read [CHANGELOG.md](CHANGELOG.md), then `claude plugin update tri-brain@marwan-plugins`
  - Your online server and the board: by themselves, within about an hour (made before 0.24.0: redo Part C once).

## If something does not work

Ask Claude: **"check my Tri-Brain setup"**. It tests each key and tells you which one is missing or wrong, and how much free quota you have used. It uses none of your AI quota.

## Safety

- Never share your keys or your private link with anyone.
- If your link leaks: in Vercel, **Settings → Environment Variables** → change `ACCESS_TOKEN` → redeploy → update the link in your Claude connector, then delete the older deployments, which still answer to the old link. The worst a leak can do is use up your free daily questions; it can't cost money.
- If a key leaks: delete it on the Gemini or OpenRouter site, make a new one, and paste the new one into the plugin settings (and Vercel, if you use Part C).
