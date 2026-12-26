"""What the scout made of its list in the stored runs (new version): found given listed, and precision by how much of the answer was on the list."""
from common import *
import re
qs = {q["id"]: q for f in ("q1", "q2") for q in json.load(open(f"{W}/{f}.json"))["queries"]}
lines = {}
def L(repo, p):
    if (repo, p) not in lines: lines[repo, p] = open(f"{W}/repos/{repo}/{p}", encoding="utf8", errors="replace").read().split("\n")
    return lines[repo, p]
def prec(q, rs):
    good = al = 0; seen = set()
    for p, s, t in rs:
        for n in range(s, t + 1):
            if (p, n) in seen: continue
            seen.add((p, n)); x = L(q["repo"], p); k = ((len(x[n-1]) if n <= len(x) else 0) + 1) / 4; al += k
            if any(e["path"] == p and e["startLine"] - 10 <= n <= e["endLine"] + 10 for e in q["expect"]): good += k
    return good, al
B = defaultdict(lambda: [0] * 7); npick = defaultdict(list)
for i in (1, 2, 3):
    for l in open(f"{W}/raw/new-{i}.jsonl"):
        r = json.loads(l); q = qs[r["id"]]; rs = [(x["path"], x["start"], x["end"]) for x in r["ranges"]]; g, a = prec(q, rs); E = q["expect"]
        ls = [(x["path"], x["start"], x["end"]) for x in r["list"]]; li = sum(found(e, ls) for e in E); fo = sum(found(e, rs) for e in E); both = sum(found(e, ls) and found(e, rs) for e in E)
        d = q["kind"] in DIRECT
        k = "direct" if d else "plain: all places listed" if li == len(E) else "plain: some listed" if li else "plain: none listed"
        for key in (k,) + (() if d else ("plain", "plain without livebook") if q["repo"] != "livebook" else ("plain",)) + ("all",):
            b = B[key]; b[0] += 1; b[1] += len(E); b[2] += li; b[3] += fo; b[4] += both; b[5] += g; b[6] += a; npick[key].append(len(rs))
print("set 2, three runs: question-runs | places | listed | found | found of the listed % | precision % | tokens shown for a question | ranges")
for k, b in B.items(): print(f"{k:26} {b[0]:4} {b[1]:4} {b[2]:4} {b[3]:4} {100*b[4]/max(1,b[2]):6.1f} {100*b[5]/max(1,b[6]):6.1f} {b[6]/b[0]:7.0f} {st.mean(npick[k]):5.1f}")
rs = [json.loads(l) for l in open(f"{W}/raw/runs.jsonl")]; rs = [r for r in rs if r["v"] == "new" and r["of"]]
print("set 1, one run, plain:", "listed", sum(r["listed"] for r in rs), "found", sum(r["found"] for r in rs), "of", sum(r["of"] for r in rs), "precision", round(100 * sum(r["good"] for r in rs) / sum(r["all"] for r in rs), 1))
for nme, f in (("all listed", lambda r: r["listed"] == r["of"]), ("not all listed", lambda r: r["listed"] < r["of"])):
    z = [r for r in rs if f(r)]; print("  ", nme, len(z), "questions, precision", round(100 * sum(r["good"] for r in z) / sum(r["all"] for r in z), 1), "found", sum(r["found"] for r in z), "of listed", sum(r["listed"] for r in z))
