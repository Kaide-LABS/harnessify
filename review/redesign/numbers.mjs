// Numbers for docs/REDESIGN_PLAN.md. No model, no network. Practice questions only (evals/v1/practice.json on branch labels/v1).
//   node --no-warnings review/redesign/numbers.mjs <src dir> <practice.json> <db dir> express=<dir> mizan=<dir> caddy=<dir> django=<dir>
// Prints:
//   1. size of four candidate repository maps, per repository (tokens = characters / 4, the estimate used everywhere in this project)
//   2. per practice question: first-pack recall, and three ceilings that use the answer key (bounds, not methods):
//        K  names of the symbols that the key ranges lie in ("the right names")
//        defs    the definitions of K only (what a pure name lookup would return)
//        q+K     the question with K added, plus defs (the review's a4, on practice)
//   3. how many of the right names a reader could see: in the first pack, and in a budgeted map of 2k / 4k / 8k / 16k tokens
//   4. spread of the per-question gain, for the sample-size estimate
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const [src, qf, db, ...rs] = process.argv.slice(2);
const imp = (f) => import(pathToFileURL(`${src}/${f}`).href);
const roots = Object.fromEntries(rs.map((s) => s.split("=")));
const { HfyIndex } = await imp("index.ts");
const { buildPack } = await imp("pack.ts");
const { nameKey } = await imp("tokenize.ts");
const { isTestFile } = await imp("search.ts");
const { isCodeFile } = await imp("chunker.ts");
const { queryTerms } = await imp("query-terms.ts");
const tok = (s) => Math.ceil(s.length / 4);

const ixs = {};
const ixOf = (repo) => (ixs[repo] ??= (() => { const x = new HfyIndex(roots[repo], `${db}/${repo}.db`); x.update(); return x; })());

// ---------- 1. maps ----------
// in-degree of a symbol = number of chunks whose refs column holds its name (capped by dfOf at 3,000)
function symbolsOf(ix) {
  const rows = ix.db.prepare('SELECT s.name AS name, s.lname AS lname, f.path AS path, s.start AS start, s."end" AS "end" FROM symbols s JOIN files f ON f.id = s.file_id ORDER BY f.path, s.start').all();
  const deg = new Map();
  const out = [];
  for (const r of rows) {
    if (!isCodeFile(r.path) || isTestFile(r.path)) continue;
    if (!deg.has(r.lname)) deg.set(r.lname, ix.dfOf(`refs : "${r.lname}"`).seen);
    out.push({ ...r, deg: deg.get(r.lname) });
  }
  return out;
}
function mapText(syms, budget) {
  // most-referenced names first, at most 12 per file in the first pass; rendered grouped by file: "path: a b c"
  const pick = [];
  const perFile = new Map();
  let chars = 0;
  for (const s of [...syms].sort((a, b) => b.deg - a.deg || (a.path < b.path ? -1 : a.path > b.path ? 1 : a.start - b.start))) {
    const had = perFile.get(s.path);
    if (had !== undefined && had.has(s.name)) continue;
    const cost = s.name.length + 1 + (had === undefined ? s.path.length + 2 : 0);
    if ((chars + cost) / 4 > budget) break;
    chars += cost;
    (had ?? perFile.set(s.path, new Set()).get(s.path)).add(s.name);
    pick.push(s);
  }
  const text = [...perFile].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([p, n]) => `${p}: ${[...n].join(" ")}`).join("\n");
  return { text, names: new Set(pick.map((s) => s.lname)), files: new Set(perFile.keys()) };
}
const BUDGETS = [2000, 4000, 8000, 16000];
const maps = {};
console.log("## 1. map sizes (tokens, chars/4)\n");
console.log("| repo | files | symbols (code, not tests) | distinct names | directory tree | every file path | every path + its symbols |");
console.log("|---|---:|---:|---:|---:|---:|---:|");
for (const repo of Object.keys(roots)) {
  const ix = ixOf(repo);
  const files = ix.db.prepare("SELECT path FROM files ORDER BY path").all().map((r) => r.path);
  const syms = symbolsOf(ix);
  const dirs = new Map();
  for (const f of files) { const d = f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "."; dirs.set(d, (dirs.get(d) ?? 0) + 1); }
  const tree = [...dirs].map(([d, n]) => `${d}/ (${n})`).join("\n");
  const byFile = new Map();
  for (const s of syms) (byFile.get(s.path) ?? byFile.set(s.path, new Set()).get(s.path)).add(s.name);
  const full = files.map((f) => (byFile.has(f) ? `${f}: ${[...byFile.get(f)].join(" ")}` : f)).join("\n");
  console.log(`| ${repo} | ${files.length} | ${syms.length} | ${new Set(syms.map((s) => s.lname)).size} | ${tok(tree)} | ${tok(files.join("\n"))} | ${tok(full)} |`);
  maps[repo] = Object.fromEntries(BUDGETS.map((b) => [b, mapText(syms, b)]));
  maps[repo].syms = syms;
}

// ---------- 2-4. practice questions ----------
const file = {};
const linesOf = (r, p) => (file[r + "\0" + p] ??= readFileSync(`${roots[r]}/${p}`, "utf8").split(/\r?\n/));
function measure(q, items) {
  const S = new Set();
  for (const r of items) for (let l = r.start; l <= r.end; l++) S.add(`${r.path}\0${l}`);
  let good = 0, all = 0;
  for (const k of S) {
    const [p, l] = k.split("\0");
    const c = ((linesOf(q.repo, p)[l - 1] ?? "").length + 1) / 4;
    all += c;
    if (q.expect.some((e) => e.path === p && +l >= e.startLine - 10 && +l <= e.endLine + 10)) good += c;
  }
  const f = q.expect.filter((e) => { let n = 0; for (let l = e.startLine; l <= e.endLine; l++) n += S.has(`${e.path}\0${l}`) ? 1 : 0; return 2 * n >= e.endLine - e.startLine + 1; }).length;
  return { f, n: q.expect.length, good, all };
}
const T = {};
const add = (k, m) => { const t = (T[k] ??= { f: 0, n: 0, good: 0, all: 0, q: 0 }); for (const x of ["f", "n", "good", "all"]) t[x] += m[x]; t.q++; };
const rows = [];
const seen = { ranges: 0, inSymbol: 0, names: 0, inPack: 0, ...Object.fromEntries(BUDGETS.map((b) => [`map${b}`, 0])), ...Object.fromEntries(BUDGETS.map((b) => [`file${b}`, 0])) };
for (const q of JSON.parse(readFileSync(qf, "utf8")).queries) {
  if (!q.expect?.length || !roots[q.repo]) continue;
  const ix = ixOf(q.repo);
  const ask = (t) => buildPack(ix, t, { save: false }).items;
  const first = buildPack(ix, q.query, { save: false });
  const base = first.items;
  // does the question already hold a name of the code? (same test as the search uses: identifier-shaped, or followed by "()", and known to the index)
  const qt = queryTerms(q.query);
  const known = (w) => { const k = nameKey(w.split(/[./]/).pop()); return k.length >= 2 && (ix.db.prepare("SELECT 1 FROM symbols WHERE lname = ? LIMIT 1").get(k) !== undefined || ix.dfOf(`refs : "${k}"`).seen > 0); };
  const hasName = [...qt.identifiers, ...[...q.query.matchAll(/([\p{L}_$][\p{L}\p{N}_$]*)\(\)/gu)].map((m) => m[1])].some(known);
  // K: for each key range, the innermost symbol whose definition overlaps it
  const K = new Map();
  for (const e of q.expect) {
    seen.ranges++;
    const s = maps[q.repo].syms.filter((s) => s.path === e.path && s.start <= e.endLine && e.startLine <= s.end).sort((a, b) => (a.end - a.start) - (b.end - b.start))[0];
    if (s === undefined) continue;
    seen.inSymbol++;
    K.set(s.lname, s.name);
  }
  const names = [...K.values()];
  const packText = base.map((it) => it.lines.join("\n")).join("\n");
  const packNames = new Set((packText.match(/[A-Za-z_$][\w$]*/g) ?? []).map(nameKey));
  const had = new Set((q.query.match(/[\p{L}_$][\p{L}\p{N}_$]*/gu) ?? []).map(nameKey));
  for (const [k] of K) {
    if (had.has(k)) continue;
    seen.names++;
    if (packNames.has(k)) seen.inPack++;
    for (const b of BUDGETS) if (maps[q.repo][b].names.has(k)) seen[`map${b}`]++;
  }
  for (const b of BUDGETS) if (q.expect.some((e) => maps[q.repo][b].files.has(e.path))) seen[`file${b}`]++;
  const defs = names.flatMap((n) => ask(`what does ${n} do?`));
  const again = names.length ? ask(`${q.query} ${names.join(" ")}`) : base;
  const m0 = measure(q, base), mD = measure(q, defs), mA = measure(q, [...again, ...defs]);
  const group = hasName ? "name in question" : "plain words";
  for (const g of ["all", group]) { add(`${g} | first pack`, m0); add(`${g} | defs of K only`, mD); add(`${g} | question + K, and defs`, mA); }
  rows.push({ id: q.id, kind: q.kind, group, n: m0.n, first: m0.f, defs: mD.f, both: mA.f, names: names.length, tokFirst: Math.round(m0.all), tokDefs: Math.round(mD.all), tokBoth: Math.round(mA.all) });
}
console.log("\n## 2. practice questions (bounds made with the answer key)\n");
console.log("| id | kind | group | ranges | first pack | defs of K | q + K and defs | names in K | tokens first / defs / q+K |");
console.log("|---|---|---|---:|---:|---:|---:|---:|---|");
for (const r of rows) console.log(`| ${r.id} | ${r.kind} | ${r.group} | ${r.n} | ${r.first} | ${r.defs} | ${r.both} | ${r.names} | ${r.tokFirst} / ${r.tokDefs} / ${r.tokBoth} |`);
console.log("\n| group | arm | questions | recall | precision | tokens per question |");
console.log("|---|---|---:|---:|---:|---:|");
for (const k of Object.keys(T).sort()) { const t = T[k]; const [g, a] = k.split(" | "); console.log(`| ${g} | ${a} | ${t.q} | ${(100 * t.f / t.n).toFixed(1)} (${t.f}/${t.n}) | ${(100 * t.good / t.all).toFixed(1)} | ${Math.round(t.all / t.q)} |`); }

console.log("\n## 3. could a reader see the right names?\n");
console.log(`key ranges: ${seen.ranges}; inside a named symbol of the symbol table: ${seen.inSymbol}`);
console.log(`right names not already in the question: ${seen.names}`);
console.log(`- appear in the text of the first pack: ${seen.inPack}`);
for (const b of BUDGETS) console.log(`- appear in a ${b}-token map (most-referenced names first): ${seen[`map${b}`]}; questions with at least one key FILE in that map: ${seen[`file${b}`]} of ${rows.length}`);

console.log("\n## 4. spread of per-question recall and of the paired gain (q + K and defs, minus first pack)\n");
const sd = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return [m, Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1))]; };
for (const g of ["all", "plain words", "name in question"]) {
  const R = rows.filter((r) => g === "all" || r.group === g);
  if (R.length < 2) continue;
  const [m1, s1] = sd(R.map((r) => r.first / r.n)), [md, sdd] = sd(R.map((r) => (r.both - r.first) / r.n));
  console.log(`${g}: ${R.length} questions; per-question recall mean ${m1.toFixed(2)} sd ${s1.toFixed(2)}; paired gain mean ${md.toFixed(2)} sd ${sdd.toFixed(2)}`);
}

// ---------- 5. cards: how much of the answer is in the first N ranked hits, and what a one-line card per hit would cost ----------
// ---------- 6. hops: are the ranges missed by the first pack one call away from it? ----------
{
  const { searchIndex } = await imp("search.ts");
  const { references } = await imp("tokenize.ts");
  const NS = [10, 20, 40, 80];
  const C = {}; // group -> N -> {f, n, tok, q}
  const H = { q: 0, missed: 0, callee: 0, caller: 0, either: 0, calleeChunks: 0, callerChunks: 0, calleeTok: 0, callerTok: 0 };
  const half = (e, rs) => { let n = 0; for (let l = e.startLine; l <= e.endLine; l++) if (rs.some((r) => r.path === e.path && r.start <= l && l <= r.end)) n++; return 2 * n >= e.endLine - e.startLine + 1; };
  for (const q of JSON.parse(readFileSync(qf, "utf8")).queries) {
    if (!q.expect?.length || !roots[q.repo]) continue;
    const ix = ixOf(q.repo);
    const group = rows.find((r) => r.id === q.id).group;
    const s = searchIndex(ix, q.query, { k: 100 });
    for (const N of NS) {
      const hits = s.hits.slice(0, N);
      let chars = 0;
      for (const h of hits) { const sig = (linesOf(q.repo, h.path)[h.start - 1] ?? "").trim().slice(0, 100); chars += `${h.path}:${h.start}-${h.end} ${sig}\n`.length; }
      for (const g of ["all", group]) { const t = ((C[g] ??= {})[N] ??= { f: 0, n: 0, tok: 0, q: 0 }); t.f += q.expect.filter((e) => half(e, hits)).length; t.n += q.expect.length; t.tok += chars / 4; t.q++; }
    }
    if (group !== "plain words") continue;
    const pack = buildPack(ix, q.query, { save: false, search: s }).items;
    const missed = q.expect.filter((e) => !half(e, pack));
    H.q++; H.missed += missed.length;
    const chunkAt = ix.db.prepare('SELECT c.id AS id, c.start AS start, c."end" AS "end", c.symbol AS symbol FROM chunks c JOIN files f ON f.id = c.file_id WHERE f.path = ? AND c.start <= ? AND c."end" >= ?');
    const inPack = new Map();
    for (const it of pack) for (const c of chunkAt.all(it.path, it.end, it.start)) inPack.set(c.id, { ...c, path: it.path });
    const defs = ix.db.prepare('SELECT s.chunk_id AS id, f.path AS path, s.start AS start, s."end" AS "end" FROM symbols s JOIN files f ON f.id = s.file_id WHERE s.lname = ? LIMIT 6');
    const callee = new Map(), caller = new Map();
    for (const c of inPack.values()) {
      const text = linesOf(q.repo, c.path).slice(c.start - 1, c.end).join("\n");
      for (const r of new Set(references(text, c.symbol))) { const d = defs.all(r); if (d.length === 0 || d.length > 5) continue; for (const x of d) if (!inPack.has(x.id) && !isTestFile(x.path)) callee.set(x.id, x); }
      if (c.symbol === null) continue;
      const k = nameKey(c.symbol);
      if (ix.db.prepare("SELECT count(*) c FROM symbols WHERE lname = ?").get(k).c > 5) continue;
      for (const { id } of ix.db.prepare("SELECT rowid AS id FROM fts WHERE fts MATCH ? LIMIT 40").all(`refs : "${k}"`)) { const p = ix.place(id); if (p && !inPack.has(id) && !isTestFile(p.path) && isCodeFile(p.path)) caller.set(id, p); }
    }
    const tokOf = (m) => [...m.values()].reduce((n, x) => n + linesOf(q.repo, x.path).slice(x.start - 1, x.end).join("\n").length / 4, 0);
    const a = missed.filter((e) => half(e, [...callee.values()])).length, b = missed.filter((e) => half(e, [...caller.values()])).length;
    H.callee += a; H.caller += b; H.either += missed.filter((e) => half(e, [...callee.values(), ...caller.values()])).length;
    H.calleeChunks += callee.size; H.callerChunks += caller.size; H.calleeTok += tokOf(callee); H.callerTok += tokOf(caller);
  }
  console.log("\n## 5. cards: key ranges among the first N ranked hits, and the cost of one line per hit (path, lines, first line of the chunk)\n");
  console.log("| group | N | ranges in the first N hits | tokens for N one-line cards, mean |");
  console.log("|---|---:|---:|---:|");
  for (const g of Object.keys(C).sort()) for (const N of NS) { const t = C[g][N]; console.log(`| ${g} | ${N} | ${(100 * t.f / t.n).toFixed(1)} (${t.f}/${t.n}) | ${Math.round(t.tok / t.q)} |`); }
  console.log("\n## 6. plain-word questions: ranges the first pack missed, and whether they are one call away from it\n");
  console.log(`questions ${H.q}; ranges missed by the first pack ${H.missed}`);
  console.log(`- defined by something a pack chunk calls or mentions (names with 1 to 5 definitions): ${H.callee}; that frontier is ${Math.round(H.calleeChunks / H.q)} chunks, ${Math.round(H.calleeTok / H.q)} tokens per question`);
  console.log(`- in a chunk that calls a symbol of the pack (first 40 references each): ${H.caller}; that frontier is ${Math.round(H.callerChunks / H.q)} chunks, ${Math.round(H.callerTok / H.q)} tokens per question`);
  console.log(`- either: ${H.either}`);
}
