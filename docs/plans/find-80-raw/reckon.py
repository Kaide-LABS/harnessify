"""Places listed with and without arguable ones; questions with everything listed; what that means for the places found and the precision."""
from bm import *; from t4 import best
# (question, number of the place from 0). Set 1: named by FIND_MISSES.md. Set 2: differences noted in key-check.md (first line) and my own reading of question and reason (second line).
ARG = {("sq-n03",1),("js-n04",1),("ac-n04",0),("ac-n04",2),("fd-n05",3),("lb-n05",3),
  ("kanboard-n01",2),("atuin-n03",1),("livebook-n04",2),("fineract-n03",0),("fineract-n03",3),
  ("kanboard-n03",1),("kanboard-n03",3),("atuin-n01",3),("medplum-n05",3),("fineract-n05",1),("ntfy-n02",0)}
T = defaultdict(lambda: defaultdict(float)); DIR = {"set 1": (13, 11, 10), "set 2": (19, 18, 17)}
for repo in DEV + HELD:
    P = Proj(repo, 2); cs = {c["id"]: c for c in chunks(repo)}; s = "set 1" if repo in ("fd","sqlite-utils","jsoup","miniflux","lobsters","actual") else "set 2"; part = "dev" if repo in DEV else "held"
    for q in questions(repo):
        if q["kind"] in DIRECT: continue
        rr = [r for r in q["runs"] if not r.get("none")]; z = 1 / len(rr)
        for r, tr in zip(rr, [x for x in TERMS[q["id"]]["runs"] if x]):
            o = rrf(*best(P, {"q": TERMS[q["id"]]["q"], **tr}, P.weight())[0]); rq = [x[0] for x in q["rq"]]
            for w, l in [(f"plan @{N}", [P.pos[i] for i in P.cut(o, 2 * N, 700)]) for N in (50, 75, 100, 200)] + [("today @50", [(cs[i]["p"], cs[i]["s"], cs[i]["e"]) for i in product(r, rq, cs, 50)])]:
                f = [found(e, l) for e in q["expect"]]
                for k in (s, part, "all"):
                    t = T[k, w]; t["n"] += z * len(f); t["l"] += z * sum(f); t["q"] += z; t["full"] += z * all(f); t["first"] += z * f[0]; t["some"] += z * any(f)
                    c = [x for i, x in enumerate(f) if (q["id"], i) not in ARG]; t["n2"] += z * len(c); t["l2"] += z * sum(c)
for (k, w), t in T.items(): print(f"{k:6} {w:10} listed {100*t['l']/t['n']:5.1f}% | without {t['n']-t['n2']:.0f} arguable places {100*t['l2']/t['n2']:5.1f}% | questions with all places listed {100*t['full']/t['q']:3.0f}%, with at least one {100*t['some']/t['q']:3.0f}%, with the first one {100*t['first']/t['q']:3.0f}%")
print("\nReckoning, all questions of a set: listed x share chosen (set 1 92%, set 2 95%) + direct questions with the tight answer")
tot = defaultdict(float)
for s, c in (("set 1", .92), ("set 2", .95)):
    d, a, b = DIR[s]
    for w in ("today @50", "plan @50", "plan @75", "plan @100", "plan @200"):
        t = T[s, w]; f = t["l"] * c + (a if "today" in w else b); tot[w] += f; print(f"  {s} {w:10} {100*f/(t['n']+d):.0f}% of {t['n']+d:.0f} places; if the choice falls to 85%: {100*(t['l']*.85+b)/(t['n']+d):.0f}%")
print({w: round(100 * f / 206) for w, f in tot.items()})
