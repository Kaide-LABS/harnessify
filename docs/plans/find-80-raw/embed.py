"""Embeds all pieces and the questions of projects with one local model. python embed.py <model> <threads> <project...>
Text of a piece: path, name, code. Prints pieces a second. Vectors as float16 .npy in work/emb/<model>/."""
import sys, time, numpy as np; from common import *
from tokenizers import Tokenizer
M = f"{W}/models/"
MODELS = {  # onnx, tokenizer, pooling, words before the question, most tokens
 "minilm": (M+"_maycombhq_embed_model_2_0_0_beta_1/package/model.onnx", M+"_maycombhq_embed_model_2_0_0_beta_1/package/tokenizer.json", "mean", "", 256),
 "minilm8": (M+"kontexta_reranker_model_1_1_0/package/models/Xenova/all-MiniLM-L6-v2/onnx/model_quantized.onnx", M+"kontexta_reranker_model_1_1_0/package/models/Xenova/all-MiniLM-L6-v2/tokenizer.json", "mean", "", 256),
 "bge": (M+"impro_plugin_semantic_mute_model_1_0_1/package/bge-small-en-v1.5-q8.onnx", M+"impro_plugin_semantic_mute_model_1_0_1/package/bge-small-en-v1.5-tokenizer.json", "cls", "Represent this sentence for searching relevant passages: ", 256),
 "granite": (M+"isorite_model_granite_1_0_0/package/model.onnx", M+"isorite_model_granite_1_0_0/package/tokenizer.json", "cls", "", 256),
 "potion": (M+"zvec_grep_potion_code_16m_v2_model_0_1_0/package/assets/model.safetensors", M+"zvec_grep_potion_code_16m_v2_model_0_1_0/package/assets/tokenizer/tokenizer.json", "static", "", 512)}
class Model:
    def __init__(self, name, threads=3):
        path, tok, self.pool, self.pre, self.most = MODELS[name]
        self.tok = Tokenizer.from_file(tok); self.tok.no_padding(); self.tok.enable_truncation(self.most)
        if self.pool == "static":
            from safetensors.numpy import load_file
            d = load_file(path); self.E = d["embeddings"].astype(np.float32); self.w = d.get("weights"); self.m = d.get("mapping")
        else:
            import onnxruntime as ort
            o = ort.SessionOptions(); o.intra_op_num_threads = threads
            self.s = ort.InferenceSession(path, o, providers=["CPUExecutionProvider"]); self.inp = [i.name for i in self.s.get_inputs()]
    def __call__(self, texts, batch=32):
        enc = self.tok.encode_batch(texts, add_special_tokens=self.pool != "static")
        if self.pool == "static":
            out = np.zeros((len(texts), self.E.shape[1]), np.float32)
            for i, e in enumerate(enc):
                ids = np.array(e.ids, dtype=np.int64)
                if len(ids) == 0: continue
                v = self.E[self.m[ids] if self.m is not None else ids]
                if self.w is not None: v = v * self.w[ids][:, None]
                out[i] = v.mean(0)
        else:
            order = sorted(range(len(enc)), key=lambda i: -len(enc[i].ids)); out = None
            for b in range(0, len(order), batch):
                ix = order[b:b+batch]; L = max(1, len(enc[ix[0]].ids))
                ids = np.zeros((len(ix), L), np.int64); mask = np.zeros_like(ids)
                for r, i in enumerate(ix): n = len(enc[i].ids); ids[r, :n] = enc[i].ids; mask[r, :n] = 1
                f = {"input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids)}
                h = self.s.run(None, {k: f[k] for k in self.inp})[0]
                v = h if h.ndim == 2 else h[:, 0] if self.pool == "cls" else (h * mask[..., None]).sum(1) / np.maximum(1, mask.sum(1))[:, None]
                if out is None: out = np.zeros((len(texts), v.shape[1]), np.float32)
                out[ix] = v
        return out / np.maximum(1e-9, np.linalg.norm(out, axis=1, keepdims=True))
def text(c): return f"{c['p']} {c['y'] or ''}\n{c['x'][:4000]}"
if __name__ == "__main__":
    name, th, repos = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
    lim = int(os.environ.get("LIMIT", 0)); m = Model(name, th); os.makedirs(f"{W}/emb/{name}", exist_ok=True)
    for r in repos:
        f = f"{W}/emb/{name}/{r}.npy"
        if os.path.exists(f) and not lim: continue
        cs = chunks(r); cs = cs[::max(1, len(cs)//lim)] if lim else cs
        t = time.time(); v = np.concatenate([m([text(c) for c in cs[i:i+512]]) for i in range(0, len(cs), 512)]); dt = time.time() - t
        print(name, r, len(cs), "pieces", f"{dt:.1f} s, {len(cs)/dt:.0f} a second, {v.shape[1]} numbers each", flush=True)
        if not lim:
            np.save(f, v.astype(np.float16)); qs = questions(r); np.save(f"{W}/emb/{name}/{r}.q.npy", m([m.pre + q["q"] for q in qs]))
