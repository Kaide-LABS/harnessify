import json, os, math, statistics as st
from collections import defaultdict
W = os.environ.get("WORK", "work")
DEV = ["actual", "fd", "lobsters", "medplum", "ntfy", "kanboard"]; HELD = ["sqlite-utils", "miniflux", "jsoup", "fineract", "livebook", "atuin"]
DIRECT = {"exact-name", "callers"}
def chunks(repo, _c={}):
    if repo not in _c: _c[repo] = [json.loads(l) for l in open(f"{W}/dump/{repo}.chunks.jsonl")]
    return _c[repo]
def questions(repo, _c={}):
    if repo not in _c: _c[repo] = json.load(open(f"{W}/dump/{repo}.q.json"))
    return _c[repo]
def found(e, rs):
    """the rule of bench/score.ts: at least half the lines of the needed place are shown"""
    ls = set()
    for p, s, t in rs:
        if p == e["path"]: ls.update(range(max(s, e["startLine"]), min(t, e["endLine"]) + 1))
    return 2 * len(ls) >= e["endLine"] - e["startLine"] + 1
def cost(c): return sum(len(l) + 8 for l in c["x"].split("\n")) + len(c["p"]) + 40
def pct(a, b): return f"{100*a/max(b,1e-9):.0f}"
def interleave(*ls):
    out, seen = [], set()
    for i in range(max((len(l) for l in ls), default=0)):
        for l in ls:
            if i < len(l) and l[i] not in seen: seen.add(l[i]); out.append(l[i])
    return out
def rrf(*ls, k=60, w=None):
    s = defaultdict(float)
    for j, l in enumerate(ls):
        for i, x in enumerate(l): s[x] += (w[j] if w else 1) / (k + i + 1)
    return sorted(s, key=lambda x: -s[x])
