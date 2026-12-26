from bm import *
def top(s, k=1500): i = np.argpartition(-s, min(k, len(s)-1))[:k]; i = i[s[i] > 0]; return i[np.argsort(-s[i], kind="stable")]
def ways(P, t, q):
    w = P.weight(pre=.25 if P.v == 1 else 1); u = lambda ls: list(dict.fromkeys(x for l in ls for x in l["t"]))
    Q, G, N = P.bm(t["q"]) * w, P.bm(u(t["words"])) * w, P.bm(u(t["names"])) * w
    D = np.zeros(P.n, np.float32)
    for j, x in enumerate(t["names"]):
        d = P.defs.get(x["key"], [])
        for i in d[:20]: D[i] = max(D[i], (1 - .05 * j) * w[i] / max(1, len(d)) ** .5)
    def r(*ls, k=60, ws=None): return rrf(*[top(s).tolist() for s in ls], k=k, w=ws)
    nz = lambda s: s / max(1e-9, s.max()); 
    def filed(S, share, how="max"):
        F = np.zeros(len(P.paths), np.float32); np.maximum.at(F, P.file, S) if how == "max" else np.add.at(F, P.file, S ** 2)
        F = F if how == "max" else np.sqrt(F); return S + share * nz(F)[P.file] * S.max() * w * (S > 0 if share < 0 else 1)
    A = nz(Q) + nz(G) + nz(N) + D
    return {"ranks: q,g,n": r(Q, G, N), "ranks: q,g,n,def": r(Q, G, N, D), "sum": top(A), "one query": top(P.bm(list(dict.fromkeys(t["q"] + u(t["words"]) + u(t["names"])))) * w + 0),
      **{f"sum + file(max) {s}": top(filed(A, s)) for s in (.25, .5, 1.)}, **{f"sum + file(all) {s}": top(filed(A, s, "sum")) for s in (.25, .5, 1.)}}
if __name__ == "__main__":
    repos = {"dev": DEV, "held": HELD}.get(sys.argv[1]) or sys.argv[1].split(",")
    for v, many in ((1, None), (2, None), (2, 2)):
        print(f"\npieces {'as today' if v == 1 else 'cut anew'}{', twice as many small ones in the same characters' if many else ''}"); h, n, p = run(repos, v, ways, many=many); show(h, n, repos)
