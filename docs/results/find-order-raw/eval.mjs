// node eval.mjs <checkout> <work> <tag> [repo...]  : replays stored first answers, no model.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs"; import { join } from "node:path"; import { pathToFileURL, fileURLToPath } from "node:url"; import { spawn } from "node:child_process";
const [co, W, tag, ...only] = process.argv.slice(2); const ALL = ["fineract", "medplum", "actual", "livebook", "kanboard", "miniflux", "lobsters", "atuin", "ntfy", "jsoup", "sqlite-utils", "fd"];
mkdirSync(join(W, "out", tag), { recursive: true });
if (only.length !== 1 || process.env.ALLOW) { const q = [...(only.length ? only : ALL)]; await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const r = q.shift(); await new Promise((ok) => spawn(process.execPath, ["--no-warnings", fileURLToPath(import.meta.url), co, W, tag, r], { stdio: "inherit" }).on("exit", ok)); } })); process.exit(0); }
const repo = only[0]; const src = (f) => import(pathToFileURL(join(co, f)).href);
const { HfyIndex } = await src("src/index.ts"); const { find } = await src("src/scout/find.ts"); const { DEFAULTS } = await src("src/scout/install.ts"); const { layer } = await src("src/scout/state.ts"); const { isFound, precisionOf, toLines } = await src("bench/score.ts");
const J = (f) => readFileSync(join(W, "raw", f), "utf8").trim().split("\n").map((l) => JSON.parse(l)); const parse = (t) => { try { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { return null; } };
const first = {}; const put = (id, src, a) => a && (first[id] ??= []).push({ src, ...a });
for (const r of J("runs.jsonl")) if (r.v === "new") put(r.id, "think", parse(r.answers[0]));
for (const n of [1, 2, 3]) for (const r of J(`new-${n}.jsonl`)) if (r.calls[0]?.kind === "names") put(r.id, "think", parse(r.calls[0].text));
for (const r of J("fast-1.jsonl")) if (r.calls[0]?.kind === "names") put(r.id, "fast", parse(r.calls[0].text));
const root = join(W, "repos", repo); mkdirSync(join(W, "idx", tag), { recursive: true }); const ix = new HfyIndex(root, join(W, "idx", tag, `${repo}.db`)); const t0 = performance.now(); const st = ix.update(); const build = performance.now() - t0;
const lay = join(W, "lay", tag, repo); rmSync(lay, { recursive: true, force: true }); const db = layer({ root, dir: lay, exclude: null });
const lo = new Map(); const linesOf = (p) => lo.get(p) ?? lo.set(p, toLines(readFileSync(join(root, p), "utf8"))).get(p);
const out = { repo, build, files: ix.totalFiles(), chunks: ix.totalChunks(), bytes: ix.dbBytes(), st: st.added, q: [] };
const sc = (e, rs) => { const p = precisionOf(e, rs, linesOf); return { found: e.filter((x) => isFound(x, rs)).length, hit: e.map((x) => isFound(x, rs) ? 1 : 0), good: p.good, all: p.all }; };
for (const set of ["q1", "q2"]) for (const q of JSON.parse(readFileSync(join(W, `${set}.json`), "utf8")).queries.filter((q) => q.repo === repo && q.expect.length > 0)) {
  const base = { ix, db, why: "", limits: DEFAULTS, timeout: 20 }; const row = { id: q.id, set, kind: q.kind, n: q.expect.length, runs: [] };
  let t = performance.now(); const off = await find({ ...base, ask: null }, q.query, 2500, false); row.ms = performance.now() - t;
  row.offPath = off.path; row.off = sc(q.expect, off.ranges.map((x) => ({ path: x.path, start: x.from, end: x.to }))); if (["exact-name", "callers"].includes(q.kind)) row.notes = off.notes;
  for (const a of first[q.id] ?? []) { let list = null, chars = 0; db.exec("DELETE FROM finding");
    const ask = async (p) => { if (!/^piece 1: /m.test(p)) return { text: JSON.stringify({ names: a.names, words: a.words ?? [] }), usd: 0 };
      list = []; chars = p.length; for (const l of p.split("\n")) { const h = /^piece \d+: (.*?)(?: \(in .*\))?$/.exec(l), m = /^(\d+)\| /.exec(l); if (h) list.push({ path: h[1], start: 0, end: 0 }); else if (m) { const z = list.at(-1); z.start ||= +m[1]; z.end = +m[1]; } } return { text: '{"picks":[],"none":true}', usd: 0 }; };
    t = performance.now(); const r = await find({ ...base, ask }, q.query, 2500, false); const ms = performance.now() - t;
    const l = list ?? r.ranges.map((x) => ({ path: x.path, start: x.from, end: x.to })); const s = sc(q.expect, l); row.runs.push({ src: a.src, listed: s.found, hit: s.hit, pieces: list?.length ?? 0, chars, ms, asked: list !== null }); }
  out.q.push(row);
}
db.close(); ix.close(); writeFileSync(join(W, "out", tag, `${repo}.json`), JSON.stringify(out)); console.log(repo, "files", out.files, "chunks", out.chunks, "build", Math.round(build), "ms", (out.bytes / 1e6).toFixed(0), "MB");
