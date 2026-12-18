# Benchmark prompts

Copy each prompt exactly. Run each one twice, each time in a **new chat**:
- **Without Tri-Brain:** start the prompt with `Work alone, no helpers.` (in Claude Code, or turn the Tri-brain connector off in the chat's tools menu).
- **With Tri-Brain:** start the prompt with `Use Tri-Brain: ask 2 helpers for a second opinion before you answer.`

Save each final answer as a text file, for example `t1-alone.txt` and `t1-tribrain.txt`, and note how long it took.

---

## Task 1: find the bugs

Find every bug in this Python module. The line numbers are shown on the left. The docstrings describe what each function should do.

```python
 1  """Shopping cart helpers for a small online shop."""
 2  import datetime
 3  
 4  
 5  def cart_total(items):
 6      """Sum price * quantity for all items. items: list of dicts with 'price' and 'qty'."""
 7      total = 0
 8      for i in range(1, len(items)):
 9          total += items[i]["price"] * items[i]["qty"]
10      return total
11  
12  
13  def apply_discount(total, percent):
14      """Return total after a percentage discount (0-100). Never below zero."""
15      if percent < 0 or percent > 100:
16          raise ValueError("percent must be 0-100")
17      return max(total - total * percent / 10, 0)
18  
19  
20  def average_price(items):
21      """Average unit price of the items; 0 for an empty cart."""
22      if items == []:
23          return 0
24      return sum(i["price"] for i in items) / len(items) + 1
25  
26  
27  def is_expired(coupon, today=None):
28      """A coupon is valid up to and including its 'expires' date."""
29      today = today or datetime.date.today()
30      return today >= coupon["expires"]
31  
32  
33  def add_item(cart, item, qty=1, seen=[]):
34      """Add item to the cart (a dict name -> qty) and return the cart. Tracks names added in this call only."""
35      seen.append(item)
36      cart[item] = cart.get(item, 0) + qty
37      return cart
38  
39  
40  def cheapest(items):
41      """Return the item with the lowest price, or None for an empty list."""
42      if not items:
43          return None
44      best = items[0]
45      for it in items:
46          if it["price"] > best["price"]:
47              best = it
48      return best
49  
50  
51  def shipping_cost(total):
52      """Free shipping for orders of 50 or more; otherwise 5."""
53      if total > 50:
54          return 0
55      return 5
```

Answer format: a line `BUGS:` followed by one line per bug, `line N: what is wrong`. Report only real bugs.

---

## Task 2: write a function

Write a Python function `parse_duration(s)` that converts a duration string into a number of seconds.
- Units: `d` (days), `h` (hours), `m` (minutes), `s` (seconds), in that order, each at most once, whole numbers only. Example: `"1h30m"` gives `5400`.
- Ignore spaces and letter case: `" 1H 30M "` gives `5400`.
- Raise `ValueError` for anything invalid: empty string, no unit, unknown unit, repeated unit, negative or decimal numbers.

Answer format: one ```python code block with the function and nothing that runs on import.

---

## Task 3: fact check

Say whether each statement is true or false.

1. Python lists are immutable.
2. HTTP status 404 means Not Found.
3. In SQL, `NULL = NULL` evaluates to TRUE.
4. `git revert` creates a new commit that undoes an earlier commit.
5. In JavaScript, `typeof null` returns `"null"`.
6. TCP delivers the bytes of one connection in order.
7. Binary search on an unsorted array still finds any element in O(log n).
8. UTF-8 encodes every ASCII character as a single byte.
9. In Python, `0.1 + 0.2 == 0.3` evaluates to True.
10. A SHA-256 hash is 256 bits long.

Answer format: a line `ANSWERS:` followed by `1 T, 2 F, ...` (T for true, F for false), then a short reason for each.
