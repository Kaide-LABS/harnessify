"""The one scoring of the frozen order. python final.py dev|held"""
from bm import *; import trial; from t4 import best, nz; from t2 import top
part = sys.argv[1]; repos = {"dev": DEV, "held": HELD}[part]
def old(repo, qi, q, r, cs): rq = [x[0] for x in q["rq"]]; return {"A today's list, made longer": lambda N: product(r, rq, cs, N), "B ranks added": lambda N: cut(fused(r, rq), cs, N)}
def new(P, t, q): L, J, C = best(P, t, P.weight(pre=.25 if P.v == 1 else 1)); return {"C ranks added, five views, pieces as today": rrf(*L)} if P.v == 1 else {"D the same, pieces cut anew (the plan)": rrf(*L)}
h, n, p = evaluate(repos, old)
for v, many in ((1, None), (2, 2)):
    a, _, b = run(repos, v, new, many=many); h.update(a); p.update(b)
print(f"{part}: {n['all']} places of {len(p[next(iter(p))])} plain questions"); show(h, n, repos)
A, D = "A today's list, made longer", "D the same, pieces cut anew (the plan)"
for N in (50, 100): print(f"gain of D over A @{N}, middle 95% of questions drawn anew:", boot(p, A, D, N).round(1))
for (w, N) in ((A, 50), (D, 50), (D, 100)):
    ids = list(p[w, N]); x = np.array([p[w, N][i] for i in ids]); g = np.random.default_rng(2).integers(0, len(ids), (10000, len(ids))); s = 100 * x[g, 0].sum(1) / x[g, 1].sum(1); print(f"{w} @{N}: {100*x[:,0].sum()/x[:,1].sum():.1f}, middle 95%: {np.percentile(s,2.5):.0f} to {np.percentile(s,97.5):.0f}")
if part == "held":
    k = [r for r in repos if r != "livebook"]; m = sum(n[r] for r in k); print("without livebook:", {f"{w[0]}@{N}": round(100 * sum(h[w, N][r] for r in k) / m, 1) for w in (A, D) for N in (50, 100, 200)})
json.dump({f"{w[0]}@{N}": {i: v for i, v in d.items()} for (w, N), d in p.items()}, open(f"{W}/final-{part}.json", "w"))
