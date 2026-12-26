#!/usr/bin/env python3
"""Free: how often does the 8 dollar look (SPEC section 3) decide wrongly? Six jobs, one session for each job and way.
  python3 look_errors.py     Spread of one session: 0.137 (logarithm of the cost, all 18 pairs of the first test)."""
import math, random, statistics as st
random.seed(1); W = 0.137; N = 20000
print('| true saving differs from job to job by | mark | nothing saved | 5 % | 10 % | 15 % | 20 % | 25 % |\n|---|---|' + '---:|' * 6)
for i in (.05, .10, .17):
    for mark in (.85, .90):
        p = [sum(st.mean(math.log(1 - s) + random.gauss(0, i) + random.gauss(0, W * 2 ** .5) for _ in range(6)) <= math.log(mark) for _ in range(N)) / N for s in (0, .05, .10, .15, .20, .25)]
        print(f'| {i:.0%} | {mark} | ' + ' | '.join(f'{x:.0%}' for x in p) + ' |')
