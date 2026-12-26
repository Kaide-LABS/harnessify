"""Needed places (development projects) not in the first 100 x 1,400 characters of the best plain order: terms shared, ranks, first answers."""
from bm import *; from t4 import best
rows = []
for repo in sys.argv[1].split(","):
    P = Proj(repo, 2)
    for q in questions(repo):
        if q["kind"] in DIRECT: continue
        for ri, r in enumerate(TERMS[q["id"]]["runs"]):
            if r is None: continue
            t = {"q": TERMS[q["id"]]["q"], **r}; w = P.weight(); L, J, C = best(P, t, w); o = rrf(*L); pos = {x: i + 1 for i, x in enumerate(o)}; ids = P.cut(o, 200, 700); l = [P.pos[i] for i in ids]; fs = list(dict.fromkeys(P.pos[i][0] for i in o))
            for e in q["expect"]:
                if found(e, l): continue
                ov = [i for i, (p, s, x) in enumerate(P.pos) if p == e["path"] and s <= e["endLine"] and x >= e["startLine"]]
                body = {t for i in ov for t in P.M["w"].getrow(i).tocsr().indices} ; share = lambda ts: [x for x in ts if P.voc.get(x) in body]
                print(q["id"], "run", ri, f"{e['path']}:{e['startLine']}-{e['endLine']}", "| ranks", [pos.get(i) for i in ov], "names", [P.sym[i] for i in ov], "| file", fs.index(e["path"]) + 1 if e["path"] in fs else None, "| shares: question", share(t["q"]), "guesses", share([y for x in t["words"] for y in x["t"]]), "names", share([y for x in t["names"] for y in x["t"]]))
