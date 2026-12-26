"""Plain questions. (1) Why a place is not in the first 200 of today's list. (2) Right file, then its best pieces. (3) The reckoning. First fitting reason counts; mean of the stored runs."""
from bm import *; from t4 import best; from t2 import top; from t3 import spread
R = defaultdict(lambda: defaultdict(float)); tot = defaultdict(float); F2 = defaultdict(float); nplaces = 0; ex = defaultdict(set); setD = defaultdict(float)
for repo in DEV + HELD:
    P = Proj(repo, 2); old = Proj(repo, 1); cs = {c["id"]: c for c in chunks(repo)}; ids1 = [c["id"] for c in chunks(repo)]; at = {x: i for i, x in enumerate(ids1)}; part = "dev" if repo in DEV else "held"; big = "set 1" if repo in ("fd","sqlite-utils","jsoup","miniflux","lobsters","actual") else "set 2"
    csr = (old.M["w"] + old.M["wy"] + old.M["wp"]).tocsr(); fidx = defaultdict(list)
    for i, f in enumerate(P.file): fidx[P.paths[f]].append(i)
    for q in questions(repo):
        if q["kind"] in DIRECT: continue
        rr = [r for r in q["runs"] if not r.get("none")]; nplaces += len(q["expect"]); setD[big, "n"] += len(q["expect"])
        for r, tr in zip(rr, [x for x in TERMS[q["id"]]["runs"] if x]):
            z = 1 / len(rr); rq = [x[0] for x in q["rq"]]; l = product(r, rq, cs, 200); pl = [(cs[i]["p"], cs[i]["s"], cs[i]["e"]) for i in l]; files = {p for p, _, _ in pl}
            t = {"q": TERMS[q["id"]]["q"], **tr}; terms = {old.voc[x] for x in t["q"] + [y for w in t["words"] + t["names"] for y in w["t"]] if x in old.voc}
            LL, J, C = best(P, t, P.weight()); o = rrf(*LL); fr = {f: i for i, f in enumerate(dict.fromkeys(P.pos[i][0] for i in o))}; rank = {x: i for i, x in enumerate(o)}
            link = set(np.nonzero(spread(old, [at[i] for i in l[:50]], np.ones(old.n), n=50))[0]) | set(np.nonzero(spread(old, [at[i] for i in l[:50]], np.ones(old.n), n=50, kind="caller"))[0])
            for N in (50, 100, 200): ids = P.cut(o, N * 2, 700); setD[big, N] += z * sum(found(e, [P.pos[i] for i in ids]) for e in q["expect"])
            for e in q["expect"]:
                for nf in (5, 10, 20, 40):
                    if fr.get(e["path"], 9999) < nf:
                        F2[f"file in best {nf}"] += z
                        inner = sorted(fidx[e["path"]], key=lambda i: rank.get(i, 1e9))
                        for m in (3, 6, 12): F2[f"files {nf}, best {m} pieces of each"] += z * found(e, [P.pos[i] for i in inner[:m]])
                if found(e, pl): continue
                tot[part] += z; ov = [i for i, c in enumerate(chunks(repo)) if c["p"] == e["path"] and c["s"] <= e["endLine"] and c["e"] >= e["startLine"]]
                has = {x for i in ov for x in csr[i].indices} & terms; pre = any(old.k[i] == "preamble" or (old.k[i] == "window" and not old.sym[i]) for i in ov)
                k = "not indexed" if not ov else "language: names guessed while Elixir was not read" if repo == "livebook" else "no word shared, but one call away from the first 50" if not has and set(ov) & link else "no word shared with question, guesses or names" if not has else "piece badly cut: head of a file or a nameless part, words are there" if pre else "words shared, one call away, ranked too low" if set(ov) & link else f"only {'1 or 2 words' if len(has) < 3 else '3 words or more'} shared, ranked too low"
                R[k][part] += z; R[k]["file listed"] += z * (e["path"] in files); ex[k].add(q["id"]); R[k]["lines"] += z * (e["endLine"] - e["startLine"] + 1)
print("places", nplaces, "| not in the first 200 of today's list:", dict((k, round(v, 1)) for k, v in tot.items()))
for k, v in sorted(R.items(), key=lambda x: -x[1]["dev"] - x[1]["held"]): print(f"  {k:75} dev {v['dev']:5.1f} held {v['held']:5.1f} | right file listed {v['file listed']:5.1f} | mean lines {v['lines'] / (v['dev'] + v['held']):3.0f} | {' '.join(sorted(ex[k]))}")
print("\nright file, then its best pieces (order of the plan):"); [print(f"  {k:36} {100*v/nplaces:5.1f}%") for k, v in F2.items()]
print("\nlisted, plan's order:", {f"{k[0]} @{k[1]}": round(100 * v / setD[k[0], 'n'], 1) for k, v in setD.items() if k[1] != "n"})
