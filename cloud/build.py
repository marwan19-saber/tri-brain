"""Bundle cloud/worker.mjs and the shared core into one file for upload: cloud/dist/worker.mjs."""
import pathlib, re
root = pathlib.Path(__file__).resolve().parent
core = (root / "../plugins/tri-brain/server/core.mjs").read_text()
worker = (root / "worker.mjs").read_text()
worker = re.sub(r'^import \{ createCore \} from "[^"]+";\n', "", worker, flags=re.M)
core = core.replace("export function createCore", "function createCore", 1)
(root / "dist").mkdir(exist_ok=True)
bundle = core + "\n" + worker
(root / "dist/worker.mjs").write_text(bundle)
# Vercel: same code; the fetch handler gets its secrets from process.env instead of a Worker env.
vercel = bundle.replace("export default {", "const worker = {", 1) + "\nexport default { fetch: (request) => worker.fetch(request, process.env) };\n"
(root / "dist/vercel/api/mcp").mkdir(parents=True, exist_ok=True)
(root / "dist/vercel/api/mcp/[token].mjs").write_text(vercel)
(root / "dist/vercel/package.json").write_text('{ "type": "module", "private": true }\n')
print("built", root / "dist/worker.mjs", "and", root / "dist/vercel")
