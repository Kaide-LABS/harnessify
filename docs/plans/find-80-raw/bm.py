"""BM25 over fields for all pieces of a project (no pool), with file scores and links. Used by the trials."""
from trial import *; import scipy.sparse as sp, pickle
TERMS = json.load(open(f"{W}/dump/terms.json"))
class Proj:
    def __init__(self, repo, v):
        self.repo, self.v = repo, v; f = f"{W}/dump/{repo}.{'v2' if v == 2 else 'v1'}.pkl"
        if os.path.exists(f): self.__dict__.update(pickle.load(open(f, "rb"))); return
        raw = [json.loads(l) for l in open(f"{W}/dump/{repo}.{'v2' if v == 2 else 'chunks'}.jsonl")]
        if v == 1:  # the terms of name and path come from the other export
            m2 = {}; 
            for l in open(f"{W}/dump/{repo}.v2.jsonl"): d = json.loads(l); m2[d["p"]] = d["wp"]; m2[d["y"]] = d["wy"]
            for c in raw: c["wy"] = m2.get(c["y"], "") if c["y"] else ""; c["wc"] = ""; c["wp"] = m2.get(c["p"], ""); c["ctx"] = []
        voc = {}; mats = {}
        for fld in ("w", "wy", "wc", "wp"):
            r, c_, d = [], [], []
            for i, c in enumerate(raw):
                cnt = defaultdict(int)
                for t in c[fld].split(): cnt[t] += 1
                for t, x in cnt.items(): r.append(i); c_.append(voc.setdefault(t, len(voc))); d.append(x if fld == "w" else 1)
            mats[fld] = (r, c_, d)
        n = len(raw); self.voc = voc; self.M = {k: sp.csc_matrix((np.array(d, np.float32), (r, c_)), shape=(n, len(voc))) for k, (r, c_, d) in mats.items()}
        self.len = np.array([len(c["w"].split()) for c in raw], np.float32); self.paths = sorted({c["p"] for c in raw}); pi = {p: i for i, p in enumerate(self.paths)}
        self.file = np.array([pi[c["p"]] for c in raw]); self.k = np.array([c["k"] for c in raw]); self.code = np.array([c["c"] for c in raw], bool); self.test = np.array([c["t"] for c in raw], bool)
        self.pos = [(c["p"], c["s"], c["e"]) for c in raw]; self.cost = np.array([cost(c) for c in raw]); key = lambda s: "".join(ch for ch in s.replace("_", "").lower() if ch.isalnum())
        self.sym = [key(c["y"]) if c["y"] else "" for c in raw]; self.defs = defaultdict(list)
        for i, s in enumerate(self.sym):
            if s: self.defs[s].append(i)
        self.refs = [c["r"] for c in raw]; self.back = defaultdict(list)
        for i, r in enumerate(self.refs):
            for x in r: self.back[x].append(i)
        df = sum((self.M[k] for k in self.M)); self.df = np.asarray((df > 0).sum(0)).ravel(); self.n = n
        pickle.dump({k: v for k, v in self.__dict__.items()}, open(f, "wb"))
    def bm(self, terms, sym=3., path=1., ctx=1., k1=2., b=.75, each=False):
        """one row a term if each, else the sum"""
        out = []
        norm = k1 * (1 - b + b * self.len / 150)
        for t in terms:
            j = self.voc.get(t)
            if j is None: continue
            tf = np.zeros(self.n, np.float32)
            for f, w in (("w", 1.), ("wy", sym), ("wp", path), ("wc", ctx)):
                m = self.M[f]; a, z = m.indptr[j], m.indptr[j+1]; tf[m.indices[a:z]] += w * m.data[a:z]
            idf = math.log(1 + (self.n - self.df[j] + .5) / (self.df[j] + .5)); out.append(idf * tf * (k1 + 1) / (tf + norm))
        if each: return out
        return sum(out) if out else np.zeros(self.n, np.float32)
    def weight(self, test=.35, prose=.3, imports=.1, pre=1.):
        w = np.where(self.test, test, 1.) * np.where(self.code, 1., prose) * np.where(self.k == "imports", imports, 1.)
        return w * np.where(self.k == "preamble", pre, 1.) 
    def cut(self, ids, N, chars=1400):
        out, room = [], N * chars
        for i in ids:
            if len(out) == N: break
            if self.cost[i] > room: continue
            room -= self.cost[i]; out.append(int(i))
        return out
def run(repos, v, way, sizes=SIZES, many=None):
    """way(P, terms, q) -> {name: order of piece numbers}. many: pieces allowed for N (small pieces: only the characters count)."""
    hit = defaultdict(lambda: defaultdict(float)); n = defaultdict(int); per = defaultdict(dict)
    for repo in repos:
        P = Proj(repo, v)
        for qi, q in enumerate(questions(repo)):
            if q["kind"] in DIRECT: continue
            E = q["expect"]; n[repo] += len(E); n["all"] += len(E); got = defaultdict(list)
            for ri, r in enumerate(TERMS[q["id"]]["runs"]):
                if r is None: continue
                for name, o in way(P, {"q": TERMS[q["id"]]["q"], **r}, q).items():
                    for N in sizes:
                        ids = P.cut(o, N) if not many else P.cut(o, int(N * many), 1400 / many)
                        got[name, N].append(sum(found(e, [P.pos[i] for i in ids]) for e in E))
            for k, g in got.items(): m = st.mean(g); hit[k][repo] += m; hit[k]["all"] += m; per[k][q["id"]] = (m, len(E))
    return hit, n, per
