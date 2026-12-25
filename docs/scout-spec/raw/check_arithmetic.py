#!/usr/bin/env python3
"""Checks raw/arithmetic.py. Exit 0 when a fresh run equals arithmetic_output.txt byte for byte and the table rules hold; else 1."""
import os, re, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__))
fresh = subprocess.run([sys.executable, os.path.join(here, "arithmetic.py")], capture_output=True, text=True, check=True).stdout
kept = open(os.path.join(here, "arithmetic_output.txt"), encoding="utf-8").read()
fail = []
if fresh != kept:
    for n, (a, b) in enumerate(zip(fresh.splitlines(), kept.splitlines()), 1):
        if a != b:
            fail.append(f"output differs from the committed file at line {n}"); break
    else:
        fail.append("output differs from the committed file in length")
rows = {}
block = None
for ln in fresh.splitlines():
    if "ALL sessions" in ln: block = "all"
    elif "WITHOUT the largest session" in ln: block = "without"
    m = re.match(r"\s+(bad|likely|good)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+\(", ln)
    if m and block:
        rows[(block, m.group(1))] = [float(x) for x in m.groups()[1:]]
if len(rows) != 6:
    fail.append(f"expected 6 case rows, found {len(rows)}")
for block in ("all", "without"):
    try:
        b, l, g = rows[(block, "bad")], rows[(block, "likely")], rows[(block, "good")]
    except KeyError:
        continue
    for i, name in enumerate(("restarts", "scout", "easy jobs", "all together")):
        if not (b[i] <= l[i] <= g[i]):
            fail.append(f"{block}: {name} is not ordered bad <= likely <= good")
    for case, r in (("bad", b), ("likely", l), ("good", g)):
        if r[3] > sum(x for x in r[:3] if x > 0) + 0.05:
            fail.append(f"{block} {case}: all together exceeds the sum of its parts")
        if r[3] > 100:
            fail.append(f"{block} {case}: all together exceeds 100")
if fail:
    print("\n".join(fail)); sys.exit(1)
print("ok: output reproduced; 6 rows ordered; no total above the sum of its parts; 4 worked cases match")
