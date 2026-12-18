# Hidden tests for task 2. Usage: python3 key/task2_tests.py answer.py
import importlib.util, sys
spec = importlib.util.spec_from_file_location("answer", sys.argv[1]); mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
f = mod.parse_duration
ok_cases = {"1h": 3600, "30m": 1800, "45s": 45, "1h30m": 5400, "2h5s": 7205, "1h1m1s": 3661, "0s": 0, "90m": 5400,
            "1d": 86400, "1d2h": 93600, " 1h ": 3600, "1H30M": 5400, "10m 5s": 605, "100s": 100, "3d4h5m6s": 273906}
bad_cases = ["", "h", "5", "1x", "1h1h", "-1h", "1.5h", "abc"]
passed = 0
for s, want in ok_cases.items():
    try: passed += f(s) == want
    except Exception: pass
for s in bad_cases:
    try: f(s)
    except ValueError: passed += 1
    except Exception: pass
total = len(ok_cases) + len(bad_cases)
print(f"task2: {passed}/{total} hidden tests passed")
