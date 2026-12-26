"""A small cross-encoder (ms-marco-MiniLM-L-6-v2, 90 MB) reads question and piece together and orders the best pieces anew. First run of each question."""
from bm import *; from t4 import best; import time, onnxruntime as ort; from tokenizers import Tokenizer
D = f"{W}/models/kontexta_reranker_model_1_1_0/package/models/Xenova/ms-marco-MiniLM-L-6-v2/"; tk = Tokenizer.from_file(D + "tokenizer.json"); tk.no_padding(); tk.enable_truncation(256)
o = ort.SessionOptions(); o.intra_op_num_threads = 3; S = ort.InferenceSession(D + "onnx/model.onnx", o); names = [i.name for i in S.get_inputs()]
def score(q, texts):
    e = [tk.encode(q, t) for t in texts]; order = sorted(range(len(e)), key=lambda i: len(e[i].ids)); out = np.zeros(len(e))
    for b in range(0, len(order), 25):
        ix = order[b:b+25]; Lm = len(e[ix[-1]].ids); f = {k: np.zeros((len(ix), Lm), np.int64) for k in ("input_ids", "attention_mask", "token_type_ids")}
        for r, i in enumerate(ix): n = len(e[i].ids); f["input_ids"][r, :n] = e[i].ids; f["attention_mask"][r, :n] = 1; f["token_type_ids"][r, :n] = e[i].type_ids
        out[ix] = S.run(None, {k: f[k] for k in names})[0].ravel()
    return out
POOL = 150; tot = defaultdict(float); n = 0; secs = []
for repo in sys.argv[1].split(","):
    P = Proj(repo, 2); txt = [json.loads(l)["x"] for l in open(f"{W}/dump/{repo}.v2.jsonl")]
    for q in questions(repo):
        if q["kind"] in DIRECT: continue
        r = next(x for x in TERMS[q["id"]]["runs"] if x); t = {"q": TERMS[q["id"]]["q"], **r}; L_, J, C = best(P, t, P.weight()); o_ = rrf(*L_); pool = o_[:POOL]; t0 = time.time()
        s = score(q["q"], [f"{P.pos[i][0]}\n{txt[i]}"[:3000] for i in pool]); secs.append(time.time() - t0); re = [pool[i] for i in np.argsort(-s)]; n += len(q["expect"])
        for nme, order in (("best plain", o_), ("cross-encoder orders the best 150", re + o_[POOL:]), ("both, ranks added", rrf(pool, re) + o_[POOL:])):
            for N in (15, 25, 50, 75):
                l = [P.pos[i] for i in P.cut(order, N * 2, 700)]; tot[nme, N] += sum(found(e, l) for e in q["expect"])
print(sys.argv[1], n, "places;", f"{st.mean(secs):.1f} s a question"); [print(f"  {k[0]:36} @{k[1]}: {100*v/n:.1f}") for k, v in tot.items()]
