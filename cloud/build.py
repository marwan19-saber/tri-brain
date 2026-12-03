"""Bundle cloud/worker.mjs and the shared core into one file for upload: cloud/dist/worker.mjs."""
import pathlib, re
root = pathlib.Path(__file__).resolve().parent
core = (root / "../plugins/tri-brain/server/core.mjs").read_text()
worker = (root / "worker.mjs").read_text()
worker = re.sub(r'^import \{ createCore \} from "[^"]+";\n', "", worker, flags=re.M)
core = core.replace("export function createCore", "function createCore", 1)
(root / "dist").mkdir(exist_ok=True)
(root / "dist/worker.mjs").write_text(core + "\n" + worker)
print("built", root / "dist/worker.mjs")
