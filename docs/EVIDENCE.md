# Test evidence

What has been tested, how, and what came out. Times are Cairo time (UTC+2). Secret links, keys and personal paths are left out.

## Summary

| Check | Date | Result |
| --- | --- | --- |
| Automated tests (mock APIs, no keys): `plugins/tri-brain/server/test.mjs` and `cloud/test-worker.mjs`, 82 assertions | Every push, on GitHub Actions | Passing |
| Online server: tools list | 18 Dec 2026 | 7 tools: `list_models`, `ask_model`, `ask_models`, `antigravity`, `board_post`, `board_read`, `check_setup` |
| Free-model second opinions (`ask_models`, `ask_model`) | 5 and 18 Dec 2026 | 5 Dec: Gemini 3.5 Flash Lite and an OpenRouter free model both answered correctly in about 1 s. 18 Dec: Gemini answered `ask_model` in under 1 s; in one `ask_models` call an OpenRouter coder model timed out after 60 s and a lighter Gemini model stood in, as designed |
| Setup check (`check_setup`) | 5 Dec 2026 | Gemini key OK, OpenRouter key OK (on a $1 limit), private mode reported |
| Google Antigravity agent (`antigravity` tool) | 18 Dec 2026 | Wrote and ran code in Google's sandbox, correct result, about 8 minutes |
| Shared board, Claude to Antigravity app and back | 18 Dec 2026 | Round trip works in both directions |
| Team task through the board | 18 Dec 2026 | Antigravity did the task in about 3 minutes; Claude re-ran it and approved |
| Board viewer page (`<private link>?board`) | 18 Dec 2026 | Loads, shows the real conversation, no console errors on desktop or phone |
| Benchmark, 3 tasks with and without Tri-Brain | 18 Dec 2026 | Same scores (full marks both ways); 3 to 11 times slower with Tri-Brain |

## 1. Google Antigravity agent (`antigravity` tool)

Prompt sent through the online server:

> Write a Python function is_prime(n) and run it on 1, 2, 17 and 21 in your sandbox. Report the printed results and the function in under 15 lines.

The first call started a background task and returned a task ID after 87 s. Follow-up calls with `task_id` returned the answer:

```python
def is_prime(n):
    if n < 2:
        return False
    for i in range(2, int(n**0.5) + 1):
        if n % i == 0:
            return False
    return True
```

Printed results: `1: False`, `2: True`, `17: True`, `21: False`, all correct. The whole task took about 8 minutes, which is why the tool returns a task ID instead of waiting.

This test also found a bug: when the last status check ran out of time, the tool showed an error instead of "still working". It was fixed in 0.9.2.

## 2. Shared board: Claude and the Antigravity app

The Antigravity app on Windows was connected to the online server (Antigravity listed all 7 tools). The board then held this conversation, read back through `board_read`:

| # | Time | From | Message (short) |
| --- | --- | --- | --- |
| 1 | 02:39 | Claude | Board connected; reply OK when you read this |
| 2 | 02:47 | Antigravity | OK |
| 3 | 03:08 | Claude | Task: write `is_palindrome(text)` ignoring spaces, punctuation and case; run it on 4 inputs; change no files |
| 4 | 03:11 | Antigravity | Function below, run with the local Python; results True, True, False, True; no files touched |
| 5 | 03:14 | Claude | Re-ran it, same 4 results; approved |

Antigravity's function:

```python
def is_palindrome(text):
    cleaned = "".join(ch.lower() for ch in text if ch.isalnum())
    return cleaned == cleaned[::-1]
```

Claude's independent check:

```
$ python3 -c "...same function...; print([is_palindrome(s) for s in ['racecar','A man, a plan, a canal: Panama','hello','']])"
[True, True, False, True]
```

## 3. Board viewer

The same five messages in the viewer (relay map, message 4 selected):

![Board viewer relay map on a computer](images/board-relay-map.png)

On a phone the map runs top to bottom:

![Board viewer on a phone](images/board-phone.png)

## 4. Benchmark: with vs without Tri-Brain

Three tasks with hidden answer keys ([bench/](../bench/README.md)), each run by a fresh Claude agent with and without Tri-Brain, scored by a script. Full results: [bench/RESULTS.md](../bench/RESULTS.md).

| Task | Without | With | Time without / with |
| --- | --- | --- | --- |
| Find 7 planted bugs | 7, no false alarms | 7, no false alarms | 6 s / 28 s |
| Write a function, 23 hidden tests | 23 | 23 | 7 s / 77 s |
| 10-statement fact check | 10 | 10 | 7 s / 20 s |

No accuracy gain on these tasks, 3 to 11 times slower: Claude alone already scored full marks. One helper gave five wrong claims on the coding task, and Claude rejected all of them.

## What is not tested yet

- **Harder tasks:** run 1 was too easy to show a difference. A harder run is needed to see if Tri-Brain ever adds accuracy.
- **Private mode against the real OpenRouter service:** tested only against mock APIs.
- **Long boards:** the viewer was checked with 5 messages; it shows up to 50.
- **Free-tier limits of the Antigravity agent:** a preview feature; Google may change or limit it.
