"""On pieces cut anew: links, several guesses at once, feedback, weights."""
from bm import *; from t2 import top
nz = lambda s: s / max(1e-9, s.max()); u = lambda ls: list(dict.fromkeys(x for l in ls for x in l["t"]))
def base(P, t, w): return [P.bm(t["q"]) * w, P.bm(u(t["words"])) * w, P.bm(u(t["names"])) * w]
def spread(P, order, w, n=20, kind="callee", most=5):
    s = np.zeros(P.n, np.float32)
    for i, x in enumerate(order[:n]):
        if kind == "callee":
            for r in P.refs[x]:
                d = P.defs.get(r, [])
                if 0 < len(d) <= most:
                    for y in d: s[y] = max(s[y], 1 / (i + 5) / len(d) ** .5) if y != x else s[y]
        elif kind == "caller" and P.sym[x]:
            b = P.back.get(P.sym[x], [])
            if 0 < len(b) <= 20 and len(P.defs[P.sym[x]]) <= most:
                for y in b: s[y] = max(s[y], 1 / (i + 5) / len(b) ** .5)
    return s * w
def ways(P, t, q):
    w = P.weight(); Q, G, N = base(P, t, w); L = [top(s).tolist() for s in (Q, G, N)]; b = rrf(*L); out = {"base: ranks of q, g, n": b}
    J = P.bm(list(dict.fromkeys(t["q"] + u(t["words"]) + u(t["names"])))) * w; Jl = top(J).tolist()
    out["+ one query of all"] = rrf(*L, Jl)
    F = np.zeros(len(P.paths), np.float32); np.maximum.at(F, P.file, J); fo = top(nz(F)[P.file] * J.max() * w + J).tolist()
    out["+ one query with file(max)"] = b2 = rrf(*L, fo)
    for k in ("callee", "caller"): out[f"base + {k}"] = rrf(*L, top(spread(P, b, w, kind=k)).tolist(), w=[1, 1, 1, .7])
    c = top(spread(P, b2, w)).tolist(); d = top(spread(P, b2, w, kind="caller")).tolist()
    out["file(max) + callee + caller"] = rrf(*L, fo, c, d, w=[1, 1, 1, 1, .5, .5])
    each = [x for x in P.bm(list(dict.fromkeys(t["q"] + u(t["words"]))), each=True)]
    out["+ words counted once each (cover)"] = rrf(*L, fo, top(sum(np.minimum(x, np.percentile(x[x > 0], 50)) for x in each) * w).tolist()) if each else b
    # feedback: the words that mark the best 10 pieces out
    v = defaultdict(float); inv = None
    others = TERMS[q["id"]]["runs"]
    if len([x for x in others if x]) == 3:
        ls = [top(s).tolist() for x in others if x for s in base(P, {"q": t["q"], **x}, w)[1:]]; J3 = P.bm(list(dict.fromkeys(t["q"] + [y for x in others for y in u(x["words"]) + u(x["names"])]))) * w
        F = np.zeros(len(P.paths), np.float32); np.maximum.at(F, P.file, J3)
        out["three guesses at once"] = rrf(*[L[0]] * 3, *ls, *[top(nz(F)[P.file] * J3.max() * w + J3).tolist()] * 3)
    else: out["three guesses at once"] = b2
    return out
if __name__ == "__main__":
    repos = {"dev": DEV, "held": HELD}.get(sys.argv[1]) or sys.argv[1].split(","); h, n, p = run(repos, 2, ways, many=2); show(h, n, repos)
    for a in list(dict.fromkeys(k[0] for k in h))[1:]: print(a, "against base @50, @100, 95%:", boot(p, "base: ranks of q, g, n", a, 50).round(1), boot(p, "base: ranks of q, g, n", a, 100).round(1))
