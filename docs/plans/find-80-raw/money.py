"""What a longer list costs: price of the second call against the characters sent, from the stored runs of set 2 (list rebuilt from the project)."""
from common import *
X, Y, T = [], [], []; A = []
for i in (1, 2, 3):
    for l in open(f"{W}/raw/new-{i}.jsonl"):
        r = json.loads(l); c = [c for c in r["calls"] if c["kind"] == "picks" and c["priced"]]
        A += [(x["usd"], x["ms"]) for x in r["calls"] if x["kind"] == "names"]
        if len(c) != 1: continue
        n = 0
        for x in r["list"]:
            t = open(f"{W}/repos/{r['repo']}/{x['path']}", encoding="utf8", errors="replace").read().split("\n")[x["start"]-1:x["end"]]; n += sum(len(s) + 6 for s in t)
        X.append(n); Y.append(c[0]["usd"]); T.append(c[0]["ms"])
import numpy as np
b, a = np.polyfit(X, Y, 1); d, c = np.polyfit(X, T, 1); print(f"second call: {len(X)} calls, {np.mean(X):.0f} characters, {100*np.mean(Y):.3f} cent, {np.mean(T)/1000:.1f} s; slope {1e4*b*100:.4f} cent and {1e4*d/1000:.2f} s for 10,000 characters, r of price {np.corrcoef(X,Y)[0,1]:.2f}, of time {np.corrcoef(X,T)[0,1]:.2f}; range {min(X)} to {max(X)}")
print(f"first call: {100*np.mean([x[0] for x in A]):.3f} cent, {np.mean([x[1] for x in A])/1000:.1f} s"); [print(f"  list of {n:,} characters: second call {100*(a+b*n):.2f} cent, {(c+d*n)/1000:.1f} s (straight line; beyond the measured range)") for n in (70000, 140000, 280000)]
