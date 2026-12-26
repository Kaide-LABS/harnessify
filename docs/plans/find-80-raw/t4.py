"""On top of the best plain order: words of the commits that touched a file, word pairs of the project, vectors of a local model."""
from bm import *; from t2 import top; from t3 import base, nz, u
import subprocess, functools
@functools.lru_cache(None)
def history(repo):
    """file -> count of the words of the commits that touched it (commits of at most 30 files)"""
    f = f"{W}/hist/{repo}.log"; 
    if not os.path.exists(f): return None
    js = 'const {tokenize}=await import(process.argv[1]);const {readFileSync}=await import("node:fs");const o=Object.create(null);for(const c of readFileSync(process.argv[2],"utf8").split("\\u0001").slice(1)){const [m,f]=c.split("\\u0002");const fs=(f??"").trim().split("\\n").filter(Boolean);if(fs.length>30||!fs.length)continue;const t=[...new Set(tokenize(m.split("\\n").filter(l=>!/^(co-authored|signed-off)/i.test(l)).join(" ").slice(0,1500)))];for(const p of fs)for(const x of t){(o[p]??=Object.create(null))[x]=(o[p][x]??0)+1}}console.log(JSON.stringify(o))'
    return json.loads(subprocess.run(["node", "--no-warnings", "--input-type=module", "-e", js, f"{W}/base/src/tokenize.ts", f], capture_output=True, text=True, check=True).stdout)
def histscore(P, terms):
    H = history(P.repo)
    if H is None: return None
    df = defaultdict(int)
    for d in H.values():
        for t in d: df[t] += 1
    n = len(H); s = np.zeros(len(P.paths), np.float32)
    for i, p in enumerate(P.paths):
        d = H.get(p)
        if d: L = sum(d.values()); s[i] = sum(math.log(1 + (n - df[t] + .5) / (df[t] + .5)) * d[t] * 3 / (d[t] + 2 * (.25 + .75 * L / 60)) for t in terms if t in d)
    return s
_p = {}
def pairs(P, terms, most=3):
    """words of names that stand beside a word of the question in the same piece far more often than by chance"""
    if P.repo not in _p:
        ok = (P.df >= 3) & (P.df <= P.n * .1); _p[P.repo] = ((P.M["w"] > 0).astype(np.float32).tocsc(), ((P.M["wy"] + P.M["wc"]) > 0).astype(np.float32).tocsc(), ok, {i: t for t, i in P.voc.items()})
    B, Y, ok, name = _p[P.repo]; dy = np.asarray(Y.sum(0)).ravel(); out = defaultdict(float)
    for t in terms:
        j = P.voc.get(t)
        if j is None or P.df[j] > P.n * .05 or P.df[j] < 3: continue
        c = np.asarray((B[:, j].T @ Y).todense()).ravel(); c[~ok | (c < 3)] = 0; c[j] = 0
        g = np.where(c > 0, np.log(np.maximum(1e-9, c * P.n / (P.df[j] * np.maximum(dy, 1)))) * c / (c + 5), 0)
        for k in np.argsort(-g)[:most]:
            if g[k] > 1.5: out[name[k]] = max(out[name[k]], g[k])
    return list(out)
_e = {}
def vec(P, m, repo, qi):
    """a piece cut anew takes the likeness of the old piece it lies in"""
    if (m, repo) not in _e:
        e = load_emb(m, repo); 
        if e is None: _e[m, repo] = None
        else:
            by = defaultdict(list)
            for i, c in enumerate(chunks(repo)): by[c["p"]].append((c["s"], c["e"], i))
            mp = []
            for p, s, t in P.pos: b = max(by[p], key=lambda z: min(t, z[1]) - max(s, z[0])); mp.append(b[2])
            _e[m, repo] = (e[0], e[1], np.array(mp))
    e = _e[m, repo]; return None if e is None else np.maximum(0, (e[0] @ e[1][qi])[e[2]])
def best(P, t, w):
    Q, G, N = base(P, t, w); L = [top(s).tolist() for s in (Q, G, N)]
    J = P.bm(list(dict.fromkeys(t["q"] + u(t["words"]) + u(t["names"])))) * w; F = np.zeros(len(P.paths), np.float32); np.maximum.at(F, P.file, J); fo = top(nz(F)[P.file] * J.max() * w + J).tolist()
    each = P.bm(list(dict.fromkeys(t["q"] + u(t["words"]))), each=True); C = sum(np.minimum(x, np.percentile(x[x > 0], 50)) for x in each) * w
    return L + [fo, top(C).tolist()], J, C
def ways(models):
    def f(P, t, q):
        w = P.weight(); L, J, C = best(P, t, w); out = {"best plain": rrf(*L)}
        qi = [x["id"] for x in questions(P.repo)].index(q["id"]); allw = list(dict.fromkeys(t["q"] + u(t["words"])))
        for nme, tt in (("question", t["q"]), ("question and guesses", allw)):
            h = histscore(P, tt)
            if h is not None: out[f"+ commits, {nme}"] = rrf(*L, top(nz(h)[P.file] * J.max() * w * .7 + J).tolist())
        x = pairs(P, t["q"]); out["+ word pairs"] = rrf(*L, top(P.bm(x) * w).tolist(), w=[1]*5 + [.5]) if x else out["best plain"]
        for m in models:
            v = vec(P, m, P.repo, qi)
            if v is None: continue
            d = top(v * w).tolist(); out[f"+ {m}"] = rrf(*L, d); out[f"+ {m}, twice"] = rrf(*L, d, d)
            pool = rrf(*L)[:400]; out[f"{m} orders the best 400"] = sorted(pool, key=lambda i: -v[i] * w[i]) 
        return out
    return f
if __name__ == "__main__":
    repos = {"dev": DEV, "held": HELD}.get(sys.argv[1]) or sys.argv[1].split(","); h, n, p = run(repos, 2, ways(sys.argv[2:]), many=2); show(h, n, repos)
