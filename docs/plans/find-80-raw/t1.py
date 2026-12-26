from trial import *
_c = {}
def sims(m, repo, qi, extra=None):
    e = _c.setdefault((m, repo), load_emb(m, repo))
    return None if e is None else e[0] @ e[1][qi]
def ways(models):
    def f(repo, qi, q, r, cs):
        rq = [x[0] for x in q["rq"]]; L = chunks(repo); ids = np.array([c["id"] for c in L])
        pen = np.array([(0.35 if c["t"] else 1) * (0.3 if not c["c"] else 1) for c in L])
        out = {"product, larger": lambda N: product(r, rq, cs, N), "ranks added (names, question, words)": lambda N: cut(fused(r, rq), cs, N)}
        for m in models:
            s = sims(m, repo, qi)
            if s is None: continue
            s = np.where(s > 0, s * pen, s); d = [int(x) for x in ids[np.argsort(-s)[:1000]]]
            out[f"{m} alone"] = lambda N, d=d: cut(d, cs, N)
            out[f"{m} + ranks"] = lambda N, d=d: cut(fused(r, rq, [d]), cs, N)
        return out
    return f
repos = {"dev": DEV, "held": HELD}.get(sys.argv[1]) or sys.argv[1].split(",")
hit, n, per = evaluate(repos, ways(sys.argv[2:])); show(hit, n, repos)
