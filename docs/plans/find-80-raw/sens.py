"""Does the best plain order hang on its settings? Development projects only. Also: without the scout's first answer, and with a vector in its place."""
from bm import *; from t4 import best, vec; from t2 import top; from t3 import base, nz, u
def ways(P, t, q):
    out = {}; w = P.weight(); L, J, C = best(P, t, w); out["best plain"] = rrf(*L)
    for k in (10, 30, 120): out[f"k={k}"] = rrf(*L, k=k)
    for i, n in enumerate(("question", "guesses", "names", "file", "cover")): out[f"without {n}"] = rrf(*[l for j, l in enumerate(L) if j != i]); out[f"{n} twice"] = rrf(*L, L[i])
    for a in ("test", "prose", "imports"):
        for z in ((.2, .6) if a != "imports" else (.03, .5)): out[f"{a} weight {z}"] = rrf(*best(P, t, P.weight(**{a: z}))[0])
    e = {"q": t["q"], "words": [], "names": []}; L0, _, _ = best(P, e, w); L0 = [x for x in L0 if x]; out["no first call"] = rrf(*L0)
    v = vec(P, "minilm8", P.repo, [x["id"] for x in questions(P.repo)].index(q["id"]))
    if v is not None: d = top(v * w).tolist(); out["no first call + minilm8"] = rrf(*L0, d, d)
    return out
if __name__ == "__main__":
    repos = sys.argv[1].split(","); h, n, p = run(repos, 2, ways, many=2); show(h, n, repos)
