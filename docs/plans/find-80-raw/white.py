"""How much of what is sent is indentation and line numbers."""
from bm import *; from t4 import best
a = b = c = 0
for repo in DEV:
    P = Proj(repo, 2); raw = {}
    for l in open(f"{W}/dump/{repo}.v2.jsonl"): d = json.loads(l); raw[d["id"]] = d
    for q in questions(repo):
        if q["kind"] in DIRECT: continue
        r = next(x for x in TERMS[q["id"]]["runs"] if x)
        for i in P.cut(rrf(*best(P, {"q": TERMS[q["id"]]["q"], **r}, P.weight())[0]), 100, 700):
            for n, l in enumerate(raw[i]["x"].split("\n")): a += len(l) + 1; b += len(l) - len(l.lstrip()); c += len(str(raw[i]["s"] + n)) + 2
print(f"text {a}, of it indentation {100*b/(a+c):.0f}% and line numbers {100*c/(a+c):.0f}% of all characters sent")
