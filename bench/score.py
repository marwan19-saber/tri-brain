"""Score a benchmark answer. Usage: python3 bench/score.py task1|task2|task3 answer.txt"""
import json, pathlib, re, subprocess, sys, tempfile

here = pathlib.Path(__file__).parent
task, answer = sys.argv[1], pathlib.Path(sys.argv[2]).read_text(encoding="utf-8")

if task == "task1":
    key = json.loads((here / "key/task1_key.json").read_text())
    reported = {int(n) for n in re.findall(r"(?im)^\s*[-*]?\s*line\s+(\d+)", answer)}
    tol = key["tolerance_lines"]
    found = [b for b in key["bugs"] if any(abs(b["line"] - r) <= tol for r in reported)]
    false_pos = [r for r in reported if not any(abs(b["line"] - r) <= tol for b in key["bugs"])]
    print(f"task1: found {len(found)}/{len(key['bugs'])} bugs, {len(false_pos)} false alarms {sorted(false_pos)}")
    for b in key["bugs"]:
        print(("  found  " if b in found else "  MISSED ") + f"line {b['line']}: {b['what']}")
elif task == "task2":
    m = re.search(r"```(?:python)?\n(.*?)```", answer, re.S)
    code = m.group(1) if m else answer
    with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False) as f:
        f.write(code)
    r = subprocess.run([sys.executable, str(here / "key/task2_tests.py"), f.name], capture_output=True, text=True, timeout=30)
    print(r.stdout.strip() or "task2: the code did not run:\n" + r.stderr.strip()[-500:])
elif task == "task3":
    key = json.loads((here / "key/task3_key.json").read_text())["answers"]
    got = {n: v.upper() == "T" for n, v in re.findall(r"(\d+)\s*[:=.)-]?\s*([TF])\b", answer.split("ANSWERS", 1)[-1], re.I)}
    right = [n for n in key if n in got and got[n] == key[n]]
    print(f"task3: {len(right)}/{len(key)} correct; wrong or missing: {[n for n in key if n not in right]}")
else:
    sys.exit("first argument must be task1, task2 or task3")
