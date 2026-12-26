// The direct questions: what plain code prints today, and what it would print if it stopped behind the exact answer.   node direct.mjs <checkout> <work>
import { readFileSync } from "node:fs"; import { join } from "node:path"; import { pathToFileURL } from "node:url";
const [co, W] = process.argv.slice(2); const src = (f) => import(pathToFileURL(join(co, f)).href);
const { HfyIndex } = await src("src/index.ts"); const { searchIndex } = await src("src/search.ts"); const { buildPack } = await src("src/pack.ts"); const { isFound, precisionOf, toLines } = await src("bench/score.ts");
const { queryTerms } = await src("src/query-terms.ts"); const { nameKey } = await src("src/tokenize.ts");
// a question that names something but asks for more than its definition: the definitions of the names it holds (at most 3 each), nothing else
const named = (ix, q, s) => { const st = ix.db.prepare('SELECT f.path, s.start, s."end" AS e, s.chunk_id AS c FROM symbols s JOIN files f ON f.id = s.file_id WHERE s.lname = ? AND s.name = ? LIMIT 4'); const out = [];
  for (const i of queryTerms(q).identifiers) { const l = i.split(/[./]/).pop(); const d = st.all(nameKey(l).replaceAll("$", ""), l); if (d.length > 0 && d.length < 4) for (const x of d) out.push({ chunkId: x.c, path: x.path, start: x.start, end: Math.min(x.e, x.start + 119), symbol: l, score: 1 }); }
  return out.length ? { ...s, hits: out } : s; };
const T = {}; const add = (k, a) => { const t = (T[k] ??= [0, 0, 0, 0]); a.forEach((x, i) => (t[i] += x)); };
for (const f of ["q1", "q2"]) for (const q of JSON.parse(readFileSync(join(W, `${f}.json`), "utf8")).queries.filter((q) => ["exact-name", "callers"].includes(q.kind))) {
  const root = join(W, "repos", q.repo), ix = new HfyIndex(root, join(W, "idx", `${q.repo}.db`)); const s = searchIndex(ix, q.query); const lines = (p) => toLines(readFileSync(join(root, p), "utf8")); const row = [];
  for (const [k, x] of [["today", s], ["only what is named", s.intent === "behaviour" ? named(ix, q.query, s) : s]]) {
    const r = buildPack(ix, q.query, { budget: 2500, search: x }).items.map((i) => ({ path: i.path, start: i.start, end: i.end })); const p = precisionOf(q.expect, r, lines); const n = q.expect.filter((e) => isFound(e, r)).length;
    add(`${f} ${k}`, [n, q.expect.length, p.good, p.all]); row.push(`${n}/${q.expect.length} ${Math.round(p.good)}/${Math.round(p.all)}`); }
  console.log(q.id, q.kind, "intent", s.intent, "direct", s.direct, "|", row.join(" | ")); ix.close();
}
for (const [k, t] of Object.entries(T)) console.log(k, "found", `${t[0]}/${t[1]}`, "precision", (100 * t[2] / t[3]).toFixed(1), "tokens", Math.round(t[3]));
