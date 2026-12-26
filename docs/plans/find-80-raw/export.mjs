// Dumps one project for the experiments: chunks with their tokens and calls, and for each question the product's own rankings. No model call.
//   node export.mjs <checkout> <work> <project>
import { writeFileSync, readFileSync, createWriteStream } from "node:fs"; import { join } from "node:path"; import { pathToFileURL } from "node:url";
const [co, W, repo] = process.argv.slice(2); const src = (f) => import(pathToFileURL(join(co, "src", f)).href);
const { HfyIndex } = await src("index.ts"); const { searchIndex, isTestFile } = await src("search.ts"); const { pieces } = await src("scout/layer.ts");
const { tokenize, references } = await src("tokenize.ts"); const { isCodeFile } = await src("chunker.ts"); const { queryTerms } = await src("query-terms.ts"); const { find } = await src("scout/find.ts"); const { DEFAULTS } = await src("scout/install.ts"); const { layer } = await src("scout/state.ts");
const ix = new HfyIndex(join(W, "repos", repo), join(W, "idx", `${repo}.db`));
const rows = ix.db.prepare('SELECT c.id, f.path, c.start, c."end" AS e, c.symbol, c.kind FROM chunks c JOIN files f ON f.id=c.file_id ORDER BY f.path, c.start, c.id').all();
const out = createWriteStream(join(W, "dump", `${repo}.chunks.jsonl`)); let last = "", lines = [];
for (const r of rows) {
  if (r.path !== last) { last = r.path; lines = (ix.reader.read(r.path) ?? Buffer.from("")).toString("utf8").split(/\r?\n/); }
  const text = lines.slice(r.start - 1, r.e).join("\n");
  out.write(JSON.stringify({ id: r.id, p: r.path, s: r.start, e: r.e, y: r.symbol, k: r.kind, c: isCodeFile(r.path) ? 1 : 0, t: isTestFile(r.path) ? 1 : 0, x: text, w: tokenize(text).join(" "), r: [...new Set(references(text, r.symbol))] }) + "\n");
}
const syms = ix.db.prepare('SELECT s.name, s.lname, s.chunk_id AS c, s.start, s."end" AS e, f.path AS p FROM symbols s JOIN files f ON f.id=s.file_id').all();
writeFileSync(join(W, "dump", `${repo}.syms.json`), JSON.stringify(syms));
// stored first answers of the scout
const J = (f) => readFileSync(join(W, "raw", f), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const parse = (t) => { try { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { return null; } };
const first = new Map(); const put = (id, a) => { if (a) (first.get(id) ?? first.set(id, []).get(id)).push(a); };
for (const r of J("runs.jsonl")) if (r.v === "new") put(r.id, { ...parse(r.answers[0]), listed: r.listed });
for (const n of [1, 2, 3]) for (const r of J(`new-${n}.jsonl`)) put(r.id, r.calls[0]?.kind === "names" ? { ...parse(r.calls[0].text), list: r.list } : { none: true, ranges: r.ranges });
const qs = ["q1", "q2"].flatMap((f) => JSON.parse(readFileSync(join(W, `${f}.json`), "utf8")).queries).filter((q) => q.repo === repo && q.expect.length > 0);
const rank = (q, o) => searchIndex(ix, q, { k: 1000, weights: { pool: 1000 }, ...o }).hits.map((h) => [h.chunkId, +h.score.toFixed(3)]);
const res = [];
for (const q of qs) {
  const runs = [];
  const s = searchIndex(ix, q.query);
  for (const a of first.get(q.id) ?? []) {
    if (a.none) { runs.push({ none: true, ranges: a.ranges }); continue; }
    // replay of the two calls of the product with the stored answers: the prompt of the second call is the list
    let list = null; const db = layer({ root: join(W, "repos", repo), dir: join(W, "lay", `${q.id}-${runs.length}`), exclude: null });
    const t = { ix, db, why: "", limits: DEFAULTS, timeout: 20, ask: async (p) => { if (!/^piece 1: /m.test(p)) return { text: JSON.stringify({ names: a.names, words: a.words ?? [] }), usd: 0 };
      list = []; for (const l of p.split("\n")) { const h = /^piece \d+: (.*)$/.exec(l), m = /^(\d+)\| /.exec(l); if (h) list.push([h[1], 0, 0]); else if (m) { const z = list.at(-1); z[1] ||= +m[1]; z[2] = +m[1]; } } return { text: '{"picks":[],"none":true}', usd: 0 }; } };
    await find(t, q.query, 2500, false); db.close();
    const names = [...new Set(a.names ?? [])].slice(0, 8).sort(), words = (a.words ?? []).slice(0, 10);
    runs.push({ names, words, list, stored: a.list ? a.list.map((x) => [x.path, x.start, x.end]) : null, listed: a.listed, rn: names.length ? rank(names.map((n) => `${n}()`).join(" "), { plain: true }) : [], rw: words.length ? rank(words.join(" "), { plain: true, asked: q.query }) : [] });
  }
  res.push({ id: q.id, repo, kind: q.kind, q: q.query, expect: q.expect, intent: s.intent, h60: s.hits.map((h) => [h.path, h.start, h.end]), rq: rank(q.query, { plain: true }), terms: queryTerms(q.query).words.flatMap((w) => tokenize(w)), runs });
}
writeFileSync(join(W, "dump", `${repo}.q.json`), JSON.stringify(res)); out.end(); ix.close(); console.log(repo, rows.length, res.length);
