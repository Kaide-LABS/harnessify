#!/usr/bin/env python3
"""Free: how often does the planned test decide wrongly? Spread of one session 0.14, of the effect from job to job 0.10 (logarithms; from floor_and_power.py)."""
import random, math, statistics as st
random.seed(7); W, I, N = .14, .10, 20000; T = {6: 2.015, 8: 1.895}
def arm(true, jobs, rep, s): return [math.log(1 - true) + random.gauss(0, I) + st.mean(random.gauss(0, W) for _ in range(rep)) - s[j] for j in range(jobs)]
def base(jobs, rep): return [st.mean(random.gauss(0, W) for _ in range(rep)) for _ in range(jobs)]
def first(true, line=.95):
    k = 0
    for _ in range(N):
        s = base(3, 1); k += min(st.mean(arm(true, 3, 1, s)), st.mean(arm(true, 3, 1, s))) > math.log(line)
    return k / N
def final(true, jobs):
    k = 0
    for _ in range(N):
        x = arm(true, jobs, 2, base(jobs, 2)); m = st.mean(x); k += m <= math.log(.90) and m + T[jobs] * st.stdev(x) / math.sqrt(jobs) < 0
    return k / N
print('| true saving of the arm | first look stops the test | passes the savings mark over 8 jobs (P) | over 6 jobs (G) |\n|---:|---:|---:|---:|')
for t in (-.10, 0, .05, .10, .15, .20, .25): print(f'| {100 * t:.0f} % | {100 * first(t):.0f} % | {100 * final(t, 8):.0f} % | {100 * final(t, 6):.0f} % |')
