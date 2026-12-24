import time
from collections import OrderedDict

class TTLCache:
    def __init__(self, capacity, ttl):
        self.capacity = capacity
        self.ttl = ttl
        self.data = OrderedDict()

    def get(self, key):
        if key not in self.data:
            return None
        value, expires = self.data[key]
        if time.monotonic() > expires:
            return None
        self.data.move_to_end(key)
        return value

    def put(self, key, value):
        if len(self.data) >= self.capacity:
            self.data.popitem(last=False)
        self.data[key] = (value, time.monotonic() + self.ttl)

def merge_intervals(intervals):
    intervals.sort()
    out = [intervals[0]]
    for start, end in intervals[1:]:
        if start < out[-1][1]:
            out[-1] = (out[-1][0], end)
        else:
            out.append((start, end))
    return out
