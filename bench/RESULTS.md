# Benchmark results

## Run 1: 18 Dec 2026

Claude model: Claude Opus 5.5, every run a fresh agent with no tools except Tri-Brain in the "with" arm, no access to the answer keys. Tri-Brain version: 0.13.0. Answers are in [runs/2026-12-18](runs/2026-12-18), scored with `score.py`.

| Task | Without Tri-Brain | With Tri-Brain | Time without | Time with |
| --- | --- | --- | --- | --- |
| 1. Bugs found (of 7) / false alarms | 7 / 0 | 7 / 0 | 6 s | 28 s |
| 2. Hidden tests passed (of 23) | 23 | 23 | 7 s | 77 s |
| 3. Facts correct (of 10) | 10 | 10 | 7 s | 20 s |

Helpers used:
- Task 1: Gemini 3.5 Flash Lite and Nemotron 3.5 Super (OpenRouter free). Both agreed with Claude; no change.
- Task 2: Gemini 3.1 Flash Lite (3.5 was busy). OpenRouter timed out. The Gemini model claimed five inputs that the code handles correctly were bugs; Claude checked and rejected all five, so no change.
- Task 3: Gemini 3.5 Flash Lite and LFM 3 1.7B (OpenRouter free). Both agreed; no change.

**Verdict: no accuracy gain on these tasks, 3 to 11 times slower.** Claude alone already scored full marks, so the helpers had nothing to add (a ceiling effect: the tasks are too easy to show a difference). On task 2 a helper gave five wrong claims; Claude caught them, which shows the "Claude judges, helpers advise" rule matters.

**What this means for use:** for everyday, well-known coding and facts, work alone (`just you`) and save time and free quota. Tri-Brain can only show value on harder or more uncertain work. Run 2 should use harder tasks: subtler bugs (concurrency, off-by-one in edge paths), a longer spec with tricky cases, and recent or niche facts.
