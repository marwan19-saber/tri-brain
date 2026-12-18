# Tri-Brain benchmark

Does Tri-Brain make Claude's answers better, or only slower? Three tasks with known answers, run with and without Tri-Brain, scored by a script.

| Task | Measures | Known answer |
| --- | --- | --- |
| 1. Find the bugs | Code review: bugs found and false alarms | 7 planted bugs |
| 2. Write a function | Coding: correctness | 23 hidden tests |
| 3. Fact check | Accuracy on 10 statements | 10 true/false answers |

## How to run (about 30 minutes)
1. Open [PROMPTS.md](PROMPTS.md). Run each task twice, once without and once with Tri-Brain, each in a **new chat**, so 6 chats in total. Use the same Claude model for all 6.
2. Do not run it in Claude Code inside this folder: the answer keys are in `key/`.
3. Save each final answer in a text file and note the time each took.
4. Score each answer:
   ```
   python3 bench/score.py task1 t1-alone.txt
   python3 bench/score.py task1 t1-tribrain.txt
   python3 bench/score.py task2 t2-alone.txt
   ...
   ```
5. Fill in [RESULTS.md](RESULTS.md).

## Reading the result
Tri-Brain is worth its time on a task type if it finds at least 1 more bug, passes at least 2 more tests, or gets at least 1 more fact right, without more false alarms and in no more than 2x the time. One run per arm is a small sample: repeat a task if the two runs are close.
