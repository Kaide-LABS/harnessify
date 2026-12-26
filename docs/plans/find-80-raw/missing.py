"""Development projects: every needed place that the fused order does not hold in its first 100, with its piece, ranks and guesses."""
from trial import *
for repo in sys.argv[1].split(","):
    cs = {c["id"]: c for c in chunks(repo)}
    for q in questions(repo):
        if q["kind"] in DIRECT: continue
        for r in q["runs"][:3]:
            rq = [x[0] for x in q["rq"]]; o = fused(r, rq); pos = {x: i for i, x in enumerate(o)}
            fr = list(dict.fromkeys(cs[i]["p"] for i in o)); l = [(cs[i]["p"], cs[i]["s"], cs[i]["e"]) for i in cut(o, cs, 100)]
            miss = [e for e in q["expect"] if not found(e, l)]
            if not miss: continue
            print(f"\n## {q['id']} {q['q']}\n names {r['names']}\n words {r['words']}")
            for e in miss:
                over = [c for c in chunks(repo) if c["p"] == e["path"] and c["s"] <= e["endLine"] and c["e"] >= e["startLine"]]
                print(f"  {e['path']}:{e['startLine']}-{e['endLine']} ({e.get('why','')}) file rank {fr.index(e['path'])+1 if e['path'] in fr else None}")
                for c in over: print(f"     piece {c['s']}-{c['e']} {c['y']} kind {c['k']} cost {cost(c)} rank {pos.get(c['id'])}")
            break
