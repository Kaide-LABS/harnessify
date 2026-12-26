// scout off, plain questions: today's search against the five views, on the new index. Also with the stored words as --words
import { readFileSync } from "node:fs"; import { join } from "node:path"; const [co, W, tag, ...repos] = process.argv.slice(2);
const { HfyIndex } = await import(co + "/src/index.ts"); const { searchIndex } = await import(co + "/src/search.ts"); const { ordered } = await import(co + "/src/scout/order.ts"); const { buildPack } = await import(co + "/src/pack.ts"); const { isFound, precisionOf, toLines } = await import(co + "/bench/score.ts");
const J = (f) => readFileSync(join(W, "raw", f), "utf8").trim().split("\n").map((l) => JSON.parse(l)); const P = (t) => { try { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { return null; } };
const st = new Map([...J("runs.jsonl").filter((r) => r.v === "new").map((r) => [r.id, P(r.answers[0])]), ...J("new-1.jsonl").map((r) => [r.id, P(r.calls[0]?.text ?? "")])]);
const T = {}; const add = (k, a) => { const t = (T[k] ??= [0, 0, 0, 0, 0, 0]); a.forEach((x, i) => (t[i] += x)); };
for (const repo of repos) { const ix = new HfyIndex(join(W, "repos", repo), join(W, "idx", tag, repo + ".db")); const lines = (p) => toLines(readFileSync(join(W, "repos", repo, p), "utf8"));
 for (const q of ["q1", "q2"].flatMap((f) => JSON.parse(readFileSync(join(W, f + ".json"))).queries).filter((q) => q.repo === repo && q.expect.length && !["exact-name", "callers"].includes(q.kind))) {
  const s = searchIndex(ix, q.query); const a = st.get(q.id); const w = a?.words ?? [];
  const V = { today: s, fused: { ...s, ...ordered(ix, q.query, [], []) }, "fused+words": { ...s, ...ordered(ix, q.query, [], w) }, "today+words": searchIndex(ix, q.query + " " + w.join(" ")), };
  for (const [k, x] of Object.entries(V)) { const r = buildPack(ix, q.query, { budget: 2500, search: x, save: false }).items.map((i) => ({ path: i.path, start: i.start, end: i.end })); const p = precisionOf(q.expect, r, lines); const at = (n) => q.expect.filter((e) => isFound(e, x.hits.slice(0, n))).length; add(k, [q.expect.filter((e) => isFound(e, r)).length, q.expect.length, p.good, p.all, at(25), at(50)]); } } ix.close(); }
for (const [k, t] of Object.entries(T)) console.log(k.padEnd(14), `places ${t[0]}/${t[1]} precision ${(100 * t[2] / t[3]).toFixed(1)} first25 ${t[4]} first50 ${t[5]}`);
