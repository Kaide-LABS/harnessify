"""Ways to order the candidates. Without a model call; the scout's stored names and guessed words are used as they were given.
python trial.py dev|held [model...]   Measures the share of the needed places of the plain questions in a list of N pieces and of N x 1,400 characters."""
import sys, numpy as np; from common import *
SIZES = (50, 75, 100, 150, 200)
def load_emb(m, repo):
    f = f"{W}/emb/{m}/{repo}"
    return (np.load(f + ".npy").astype(np.float32), np.load(f + ".q.npy")) if os.path.exists(f + ".q.npy") else None
def cut(ids, cs, N):
    out, room = [], N * 1400
    for i in ids:
        if len(out) == N: break
        k = cost(cs[i])
        if k > room: continue
        room -= k; out.append(i)
    return out
def today(r, rq, N):
    """the product's own list, made larger in the same shares: names and question in turn, 4/5 of it, then the guessed words"""
    rn, rw = [x[0] for x in r["rn"]], [x[0] for x in r["rw"]]
    return rn, rw
def fused(r, rq, extra=(), w=(1, 1, 1)):
    return rrf([x[0] for x in r["rn"]], rq, [x[0] for x in r["rw"]], *extra, w=list(w) + [1] * len(extra))
def product(r, rq, cs, N):
    a = cut(interleave([x[0] for x in r["rn"]], rq), cs, N * 4 // 5); s = set(a)
    return a + cut([x[0] for x in r["rw"] if x[0] not in s], cs, N - N * 4 // 5)
def evaluate(repos, ways):
    """ways(repo, q index, q, run, cs) -> {name: function N -> list of piece ids}"""
    hit = defaultdict(lambda: defaultdict(float)); n = defaultdict(int); per = defaultdict(dict)
    for repo in repos:
        cs = {c["id"]: c for c in chunks(repo)}
        for qi, q in enumerate(questions(repo)):
            if q["kind"] in DIRECT: continue
            E = q["expect"]; runs = [r for r in q["runs"] if not r.get("none")]
            n[repo] += len(E); n["all"] += len(E)
            got = defaultdict(list)
            for r in runs:
                for name, f in ways(repo, qi, q, r, cs).items():
                    for N in SIZES:
                        l = [(cs[i]["p"], cs[i]["s"], cs[i]["e"]) for i in f(N)]
                        got[name, N].append(sum(found(e, l) for e in E))
            for k, v in got.items():
                m = st.mean(v); hit[k][repo] += m; hit[k]["all"] += m; per[k][q["id"]] = (m, len(E))
    return hit, n, per
def show(hit, n, repos):
    print(f"{'way':44} | all projects @" + " @".join(map(str, SIZES)) + " | @50 " + " ".join(f"{r[:8]:>8}" for r in repos) + " | @100 " + " ".join(f"{r[:8]:>8}" for r in repos))
    for w in dict.fromkeys(k[0] for k in hit):
        print(f"{w:44} | " + " ".join(f"{100*hit[w,N]['all']/n['all']:5.1f}" for N in SIZES) + " | " + " ".join(f"{100*hit[w,50][r]/n[r]:8.0f}" for r in repos) + " | " + " ".join(f"{100*hit[w,100][r]/n[r]:8.0f}" for r in repos))
def boot(per, a, b, N, seed=1):
    """the questions drawn anew: middle 95% of the gain of b over a"""
    rng = np.random.default_rng(seed); ids = list(per[a, N]); A = np.array([per[a, N][i][0] for i in ids]); B = np.array([per[b, N][i][0] for i in ids]); K = np.array([per[a, N][i][1] for i in ids])
    d = rng.integers(0, len(ids), (10000, len(ids))); g = 100 * (B[d].sum(1) - A[d].sum(1)) / K[d].sum(1); return np.percentile(g, [2.5, 97.5])
