// Study script for FIND_MISSES.md. No model is called and no product code is changed: src/ is copied to a temporary folder, and in the copy some limits
// can be overridden through globalThis.L. Without overrides the copy behaves as src/ does.
//
//   node --no-warnings docs/results/find-misses.ts --questions questions.json --roots <folder with fd/ sqlite-utils/ jsoup/ miniflux/ lobsters/ actual/> --out find-misses.json
//
// The questions are evals/find-new/questions.json of branch labels/find-new. Each project must be checked out at the commit named there, with history
// (git fetch --depth 600) for the "changed in one commit" link.
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const arg = (n: string): string => process.argv[process.argv.indexOf(`--${n}`) + 1] as string;
const Q = JSON.parse(readFileSync(arg("questions"), "utf8"));
const ROOTS = resolve(arg("roots"));
const work = mkdtempSync(join(tmpdir(), "find-misses-"));

// ---- the copy with adjustable limits -----------------------------------------------------------------------------------------------------
const L: Record<string, number | undefined> = {};
(globalThis as any).L = L;
cpSync(join(import.meta.dirname, "../../src"), join(work, "src"), { recursive: true });
writeFileSync(join(work, "package.json"), '{"type":"module"}');
function patch(file: string, from: string, to: string): void {
  const p = join(work, "src", file);
  const s = readFileSync(p, "utf8");
  if (!s.includes(from)) throw new Error(`patch: ${from} not in ${file}`);
  writeFileSync(p, s.replaceAll(from, to));
}
const G = "(globalThis as any).L";
patch("search.ts", "opts.k ?? 60;", `opts.k ?? ${G}.k ?? 60;`);
patch("search.ts", "...(opts.weights ?? {}) };", `...(opts.weights ?? {}), ...(${G}.pool ? { pool: ${G}.pool } : {}), ...(${G}.spread ? { spread: ${G}.spread } : {}), ...(${G}.test ? { test: ${G}.test } : {}), ...(${G}.preamble ? { preamble: ${G}.preamble } : {}) };`);
patch("search.ts", "present.filter((t) => t.df < DF_CAP)", `present.filter((t) => t.df < (${G}.dfcap ?? DF_CAP))`);
patch("search.ts", ".slice(0, MAX_TERMS)", `.slice(0, ${G}.terms ?? MAX_TERMS)`);
patch("index.ts", "cap: number = DF_CAP", `cap: number = ${G}.dfcap ?? DF_CAP`);
patch("scout/layer.ts", "out.length === MOST_PIECES", `out.length === (${G}.pieces ?? MOST_PIECES)`);
patch("scout/layer.ts", "let room = PIECE_CHARS;", `let room = ${G}.chars ?? PIECE_CHARS;`);
patch("scout/find.ts", "let room = NAME_CHARS;", `let room = ${G}.nameChars ?? NAME_CHARS;`);
patch("scout/find.ts", "s.hits.slice(0, 40)", `s.hits.slice(0, ${G}.nameHits ?? 40)`);
const load = (f: string): Promise<any> => import(pathToFileURL(join(work, "src", f)).href);
const { HfyIndex } = await load("index.ts");
const { searchIndex, isTestFile } = await load("search.ts");
const { pieces } = await load("scout/layer.ts");
const { find } = await load("scout/find.ts");
const { layer } = await load("scout/state.ts");
const { DEFAULTS } = await load("scout/install.ts");
const { buildPack } = await load("pack.ts");
const { tokenize, references, nameKey } = await load("tokenize.ts");
const { queryTerms } = await load("query-terms.ts");
const { isIndexable } = await load("files.ts");

type Range = { path: string; start: number; end: number };
/** As bench/score.ts: at least half the lines of the range are inside the ranges. */
const covers = (e: any, list: readonly Range[]): boolean => {
  let n = 0;
  for (let l = e.startLine; l <= e.endLine; l++) if (list.some((r) => r.path === e.path && r.start <= l && l <= r.end)) n++;
  return n * 2 >= e.endLine - e.startLine + 1;
};
const touches = (e: any, r: Range): boolean => r.path === e.path && r.start <= e.endLine && e.startLine <= r.end;
const tok = (chars: number): number => Math.ceil(chars / 4);
const DIRECT = new Set(["exact-name", "callers"]);

// ---- the graph of one project ------------------------------------------------------------------------------------------------------------
interface Chunk { i: number; path: string; start: number; end: number; symbol: string | null; text: string; ids: Set<string>; calls: Set<string>; defs: Set<string>; parent: string }
function graph(ix: any, root: string) {
  const rows = ix.db.prepare('SELECT f.path AS path, c.start AS start, c."end" AS "end", c.symbol AS symbol FROM chunks c JOIN files f ON f.id=c.file_id ORDER BY f.path, c.start').all() as any[];
  const lines = new Map<string, string[]>();
  const linesOf = (p: string): string[] => {
    let l = lines.get(p);
    if (!l) lines.set(p, (l = readFileSync(join(root, p), "utf8").split(/\r?\n/)));
    return l;
  };
  const chunks: Chunk[] = rows.map((r, i) => ({ ...r, i, text: linesOf(r.path).slice(r.start - 1, r.end).join("\n"), ids: new Set(), calls: new Set(), defs: new Set(), parent: "" }));
  const byFile = new Map<string, Chunk[]>();
  for (const c of chunks) (byFile.get(c.path) ?? byFile.set(c.path, []).get(c.path)!).push(c);
  const syms = ix.db.prepare('SELECT f.path AS path, s.name AS name, s.start AS start, s."end" AS "end" FROM symbols s JOIN files f ON f.id=s.file_id').all() as any[];
  const symsBy = new Map<string, any[]>();
  for (const s of syms) (symsBy.get(s.path) ?? symsBy.set(s.path, []).get(s.path)!).push(s);
  const defIn = new Map<string, Set<number>>(); // name -> chunks that define it
  for (const s of syms) {
    for (const c of byFile.get(s.path) ?? []) {
      if (s.start >= c.start && s.start <= c.end) {
        c.defs.add(s.name);
        if (!defIn.has(s.name)) defIn.set(s.name, new Set());
        defIn.get(s.name)!.add(c.i);
      }
    }
  }
  const use = new Map<string, Set<number>>(); // identifier -> chunks that hold it
  for (const c of chunks) {
    for (const m of c.text.matchAll(/[\p{L}_$][\p{L}\p{N}_$]*/gu)) {
      const id = m[0];
      if (id.length < 4) continue;
      c.ids.add(id);
      if (/^\s?\(/.test(c.text.slice(m.index + id.length, m.index + id.length + 2))) c.calls.add(id);
    }
    for (const id of c.ids) (use.get(id) ?? use.set(id, new Set()).get(id)!).add(c.i);
    // the class: Go's receiver, else the nearest class-like definition that holds the chunk
    const go = c.path.endsWith(".go") ? /^func\s+\([^)]*?(\w+)(?:\[[^\]]*\])?\)/m.exec(c.text)?.[1] : undefined;
    if (go) c.parent = `${posix.dirname(c.path)}#${go}`;
    else {
      const file = linesOf(c.path);
      const holds = (symsBy.get(c.path) ?? []).filter((s) => s.start <= c.start && s.end >= c.end && /\b(?:class|module|impl|struct|trait|interface)\b/.test(file[s.start - 1] ?? "") ).sort((a, b) => b.start - a.start)[0]
        ?? (symsBy.get(c.path) ?? []).filter((s) => s.start <= c.end && s.end >= c.start && /^\s*(?:\S+\s+)*(?:class|impl)\b/.test(file[s.start - 1] ?? "")).sort((a, b) => b.start - a.start)[0];
      if (holds) c.parent = `${c.path}#${holds.name}`;
    }
  }
  const byParent = new Map<string, number[]>();
  for (const c of chunks) if (c.parent) (byParent.get(c.parent) ?? byParent.set(c.parent, []).get(c.parent)!).push(c.i);
  // imports between files
  const files = [...byFile.keys()];
  const fileSet = new Set(files);
  const imports = new Map<string, Set<string>>();
  const link = (a: string, b: string): void => void (a !== b && (imports.get(a) ?? imports.set(a, new Set()).get(a)!).add(b));
  const packages: { name: string; dir: string }[] = [];
  for (const f of files) if (f.endsWith("package.json")) {
    try { const n = JSON.parse(readFileSync(join(root, f), "utf8")).name; if (n) packages.push({ name: n, dir: posix.dirname(f) }); } catch {}
  }
  const tryPaths = (base: string): string | undefined => ["", ".ts", ".tsx", ".js", ".jsx", "/index.ts", "/index.tsx", "/index.js"].map((x) => base + x).find((p) => fileSet.has(p));
  const rubyConst = new Map<string, string>();
  for (const f of files) if (f.endsWith(".rb")) rubyConst.set(posix.basename(f, ".rb").replace(/(^|_)(\w)/g, (_, __, c) => c.toUpperCase()), f);
  for (const f of files) {
    const text = linesOf(f).join("\n");
    if (/\.[mc]?[tj]sx?$/.test(f)) {
      for (const m of text.matchAll(/(?:from|import|require\()\s*\(?\s*['"]([^'"]+)['"]/g)) {
        const spec = m[1]!;
        if (spec.startsWith(".")) { const t = tryPaths(posix.normalize(posix.join(posix.dirname(f), spec))); if (t) link(f, t); }
        else if (spec.startsWith("#")) { const pk = packages.filter((p) => f.startsWith(p.dir + "/")).sort((a, b) => b.dir.length - a.dir.length)[0]; if (pk) { const t = tryPaths(`${pk.dir}/src/${spec.slice(1).replace(/^\//, "")}`); if (t) link(f, t); } }
        else { const pk = packages.find((p) => spec === p.name || spec.startsWith(p.name + "/")); if (pk) { const rest = spec.slice(pk.name.length + 1); const t = tryPaths(rest ? `${pk.dir}/src/${rest}` : `${pk.dir}/src/index`) ?? (rest ? tryPaths(`${pk.dir}/${rest}`) : undefined); if (t) link(f, t); } }
      }
    } else if (f.endsWith(".py")) {
      for (const m of text.matchAll(/^\s*(?:from\s+([.\w]+)\s+import\s+([\w, ]+)|import\s+([\w.]+))/gm)) {
        const mod = m[1] ?? m[3]!;
        const dots = /^\.*/.exec(mod)![0].length;
        const base = posix.join(dots ? posix.join(posix.dirname(f), "../".repeat(dots - 1)) : "", mod.slice(dots).replaceAll(".", "/"));
        for (const t of [`${base}.py`, `${base}/__init__.py`, ...(m[2] ?? "").split(",").map((n) => posix.join(base, `${n.trim()}.py`))]) if (fileSet.has(t)) link(f, t);
      }
    } else if (f.endsWith(".go")) {
      for (const m of text.matchAll(/"[\w./-]*?miniflux\.app(?:\/v2)?\/([\w/]+)"/g)) for (const t of files) if (posix.dirname(t) === m[1] && t.endsWith(".go") && !t.endsWith("_test.go")) link(f, t);
    } else if (f.endsWith(".java")) {
      for (const m of text.matchAll(/^import\s+(?:static\s+)?(org\.jsoup[\w.]*)/gm)) { const t = files.find((x) => x.endsWith(`${m[1]!.replaceAll(".", "/")}.java`)); if (t) link(f, t); }
      for (const t of files) if (t.endsWith(".java") && posix.dirname(t) === posix.dirname(f) && new RegExp(`\\b${posix.basename(t, ".java")}\\b`).test(text)) link(f, t);
    } else if (f.endsWith(".rs")) {
      for (const m of text.matchAll(/\b(?:use\s+crate::|crate::|mod\s+|super::)(\w+)(?:::(\w+))?/g)) for (const t of [`src/${m[1]}.rs`, `src/${m[1]}/mod.rs`, `src/${m[1]}/${m[2]}.rs`, posix.join(posix.dirname(f), `${m[1]}.rs`)]) if (fileSet.has(t)) link(f, t);
    } else if (f.endsWith(".rb")) {
      for (const m of text.matchAll(/\b([A-Z]\w+)\b/g)) { const t = rubyConst.get(m[1]!); if (t) link(f, t); }
    }
  }
  const importedBy = new Map<string, Set<string>>();
  for (const [a, bs] of imports) for (const b of bs) (importedBy.get(b) ?? importedBy.set(b, new Set()).get(b)!).add(a);
  // files changed together (commits of at most 30 files)
  const co = new Map<string, Set<string>>();
  const log = execFileSync("git", ["-C", root, "log", "--no-merges", "--name-only", "--format=%x00"], { encoding: "utf8", maxBuffer: 1 << 28 });
  let commits = 0;
  for (const block of log.split("\0")) {
    const fs = block.split("\n").filter((p) => fileSet.has(p));
    if (fs.length < 2 || fs.length > 30) continue;
    commits++;
    for (const a of fs) for (const b of fs) if (a !== b) (co.get(a) ?? co.set(a, new Set()).get(a)!).add(b);
  }
  return { chunks, byFile, defIn, use, byParent, imports, importedBy, co, commits };
}
type Graph = ReturnType<typeof graph>;
const KINDS = ["call", "import", "class", "file", "test", "name", "commit"] as const;
type Kind = (typeof KINDS)[number];

/** The chunks one step away from chunk `c`, by each kind of link. */
function steps(g: Graph, c: Chunk): Record<Kind, Set<number>> {
  const out = Object.fromEntries(KINDS.map((k) => [k, new Set<number>()])) as Record<Kind, Set<number>>;
  const add = (k: Kind, i: number): void => void (i !== c.i && out[k].add(i));
  // call: c calls a name that at most 5 chunks define; or somebody calls a name that c defines
  for (const n of c.calls) { const d = g.defIn.get(n); if (d && d.size <= 5) for (const i of d) add("call", i); }
  for (const n of c.defs) if ((g.defIn.get(n)?.size ?? 0) <= 5) for (const i of g.use.get(n) ?? []) if (g.chunks[i]!.calls.has(n)) add("call", i);
  for (const f of [...(g.imports.get(c.path) ?? []), ...(g.importedBy.get(c.path) ?? [])]) for (const x of g.byFile.get(f) ?? []) add("import", x.i);
  for (const i of c.parent ? g.byParent.get(c.parent)! : []) add("class", i);
  for (const x of g.byFile.get(c.path) ?? []) add("file", x.i);
  // test: a test chunk that holds a name c defines also holds a name the other chunk defines
  if (!isTestFile(c.path)) for (const n of c.defs) {
    if ((g.defIn.get(n)?.size ?? 0) > 5) continue;
    for (const t of g.use.get(n) ?? []) {
      const tc = g.chunks[t]!;
      if (!isTestFile(tc.path)) continue;
      for (const m of tc.ids) { const d = g.defIn.get(m); if (d && d.size <= 5) for (const i of d) if (!isTestFile(g.chunks[i]!.path)) add("test", i); }
    }
  }
  // name: the two hold the same identifier that stands in at most 10 chunks
  for (const n of c.ids) { const u = g.use.get(n)!; if (u.size <= 10) for (const i of u) add("name", i); }
  for (const f of g.co.get(c.path) ?? []) for (const x of g.byFile.get(f) ?? []) add("commit", x.i);
  return out;
}


// Words for item 3, written by the study's author (an AI that had already seen the keys, so the verdicts lean generous). "yes": a word the question itself
// suggests; "perhaps": a plausible second guess. The script measures where each word ranks the place; a word counts if the place is among the first 10.
const GUESSES: Record<string, [string[], string[]]> = {
  "fd-n01#1": [["time", "date", "since", "changed", "modified"], ["parse", "duration", "timestamp", "from_str", "newer"]],
  "fd-n02#2": [["batch", "batch_size", "exec_batch"], ["limit", "size", "command"]],
  "fd-n03#1": [["sort", "order"], ["buffer", "stream", "threads"]],
  "fd-n03#2": [["sort", "order"], ["buffer", "receive", "output"]],
  "fd-n03#3": [["sort", "order"], ["buffer", "stream", "flush"]],
  "fd-n04#1": [["sanitize", "escape"], ["control", "ansi", "invisible", "printable"]],
  "sq-n02#1": [["hash", "hash_id"], ["sha1", "sort_keys", "hash_record"]],
  "sq-n03#2": [["detect_types", "types", "csv"], ["TypeTracker", "tracker", "transform"]],
  "sq-n03#3": [["integer", "detect", "types"], ["TypeTracker", "tracker", "guess", "leading"]],
  "sq-n04#1": [["memory", "attach"], ["stem", "table_name", "file_stem"]],
  "js-n02#1": [["encoding", "header", "utf8", "charset"], ["mojibake", "decode", "ISO_8859_1", "fixHeaderEncoding"]],
  "js-n04#1": [["maxBodySize", "truncated"], ["limit", "bodySize", "maximum"]],
  "js-n04#2": [["maxBodySize", "truncated"], ["limit", "bodyStream", "ControllableInputStream"]],
  "js-n04#3": [["maxBodySize", "truncated"], ["limit", "prepareParse", "readFully"]],
  "js-n04#4": [["truncated", "isTruncated", "maxBodySize"], ["limit", "exceeded"]],
  "js-n04#6": [["truncated", "maxSize", "read"], ["limit", "remaining", "capped"]],
  "js-n05#1": [["redirect", "cookie", "authorization"], ["maxRedirects", "redirects", "headers"]],
  "js-n05#2": [["redirect", "post"], ["temporary", "method", "307"]],
  "js-n05#3": [["origin", "sameOrigin", "host"], ["authorization", "redirect", "port"]],
  "mf-n03#3": [["modified", "etag", "last_modified"], ["not_modified", "IsModified", "StatusNotModified"]],
  "mf-n04#1": [["cleanup", "delete", "archive"], ["remove", "read_days", "tombstone"]],
  "mf-n04#2": [["cleanup", "archive", "days"], ["retention", "unread", "expire"]],
  "mf-n04#4": [["tombstone", "deleted"], ["removed", "insert", "refresh", "exists"]],
  "mf-n05#1": [["failure", "error", "parsing_error"], ["translated", "refresh", "count"]],
  "mf-n05#2": [["parsing_error_count", "error_count", "failure"], ["increment", "counter", "reset"]],
  "mf-n05#3": [["parsing_error", "limit", "failure"], ["polling", "error_limit", "threshold"]],
  "mf-n05#4": [["scheduler", "error_limit", "failure"], ["polling", "jobs", "disabled"]],
  "mf-n05#5": [["error_limit", "parsing_error", "count"], ["batch", "disabled", "where"]],
  "mf-n05#7": [["reset", "errors", "flush"], ["reset_feed_errors", "flag", "cli"]],
  "lb-n02#1": [["username", "rename", "change_name"], ["timeout", "recently_used", "validate"]],
  "lb-n02#2": [["username", "rename", "change_name"], ["renamed_away", "old_username", "history"]],
  "lb-n03#2": [["flag", "score"], ["recalculate", "merged", "update_score"]],
  "lb-n04#1": [["suggest", "suggestion", "quorum"], ["title", "threshold", "SUGGESTION_QUORUM"]],
  "lb-n04#2": [["suggest", "suggestion", "title"], ["can_have_suggestions", "allowed", "offer"]],
  "lb-n04#3": [["quorum", "suggest", "title"], ["vote", "save_suggested", "majority"]],
  "lb-n04#4": [["suggest", "karma"], ["min_karma", "can_offer"]],
  "lb-n04#5": [["suggest", "can_suggest"], ["can_offer_suggestions", "karma", "offer"]],
  "lb-n05#2": [["delete_account", "deactivate", "delete"], ["good_riddance", "disable", "ban"]],
  "lb-n05#3": [["login", "deleted", "deactivated"], ["undelete", "reactivate", "held"]],
  "lb-n05#5": [["reactivate", "password_reset", "undelete"], ["set_new_password", "reset", "moderator"]],
  "ac-n01#1": [["merge", "keep"], ["duplicate", "drop", "dedupe", "determineKeepDrop"]],
  "ac-n02#1": [["backup", "backups"], ["prune", "remove", "updateBackups", "retention"]],
  "ac-n03#1": [["fuzzy", "match", "duplicate"], ["compare", "reconcile", "import"]],
  "ac-n03#2": [["fuzzy", "match", "reconcile"], ["date", "payee", "matchTransactions"]],
  "ac-n03#3": [["fuzzy", "match", "reconcile"], ["exact", "payee", "matchTransactions"]],
  "ac-n04#1": [["delete", "transfer"], ["batch_update", "batchUpdateTransactions", "split"]],
  "ac-n04#2": [["transfer", "delete", "removeTransfer"], ["split", "onDelete"]],
  "ac-n04#3": [["transfer", "delete", "onDelete"], ["split", "removeTransfer"]],
  "ac-n05#1": [["schedule", "post_transaction", "recurring"], ["postTransactionForSchedule", "upcoming", "due"]],
  "ac-n05#2": [["schedule", "recurring", "missed"], ["advance", "next_date"]],
  "ac-n05#3": [["schedule", "recurring", "missed"], ["advance", "advanceSchedulesService", "due"]],
  "ac-n05#4": [["schedule", "sync", "missed"], ["advance", "after_sync", "advanceSchedulesAfterSync"]],
};

// ---- the questions ------------------------------------------------------------------------------------------------------------------------
const out: any = { note: "no model calls; the scout's recorded answers of the test were not in the repository", places: [], questions: [], projects: {} };
const only = process.argv.includes("--only") ? arg("only").split(",") : Object.keys(Q.repos);
for (const repo of only) {
  const root = join(ROOTS, repo);
  const ix = new HfyIndex(root, join(work, `${repo}.db`));
  ix.update();
  const g = graph(ix, root);
  out.projects[repo] = { files: ix.totalFiles(), chunks: ix.totalChunks(), commitsUsed: g.commits };
  for (const q of Q.queries.filter((x: any) => x.repo === repo && x.expect.length > 0)) {
    for (const k of Object.keys(L)) delete L[k];
    const direct = DIRECT.has(q.kind);
    const today: Range[] = buildPack(ix, q.query, { budget: 2500, save: false }).items.map((i: any) => ({ path: i.path, start: i.start, end: i.end }));
    // the real find(), with a stand-in scout that names nothing and picks nothing: it gives the route and the exact first prompt
    const prompts: string[] = [];
    const db = layer({ root, dir: join(work, q.id), exclude: null });
    const r = await find({ ix, db, why: "", limits: DEFAULTS, timeout: 30, ask: async (p: string) => (prompts.push(p), { text: prompts.length === 1 ? '{"names":[]}' : '{"picks":[],"none":true}', usd: 0 }) }, q.query, 2500);
    db.close();
    const s = searchIndex(ix, q.query);
    const full = searchIndex(ix, q.query, { k: 1_000_000, weights: { pool: 1_000_000 } });
    const offered = new Map<string, string[]>();
    for (const line of (prompts[0] ?? "").split("\n=")[1]?.split("\n").slice(2) ?? (prompts[0] ?? "").split("\n").filter((l) => /^\S+?: /.test(l))) {
      const m = /^(.*?): (.*)$/.exec(line);
      if (m && m[1] !== "question") offered.set(m[1]!, m[2]!.split(", "));
    }
    const offeredAll = new Set([...offered.values()].flat());
    const list0: Range[] = pieces(ix, q.query, [], s);
    const listOf = (names: string[]): Range[] => pieces(ix, q.query, [...new Set(names)].sort(), s);
    const single = new Map<string, Range[]>([...offeredAll].map((n) => [n, listOf([n])]));
    const fileOrder = (hits: any[]): string[] => [...new Set<string>(hits.map((h) => h.path))];
    // the names that belong to a place: defined inside it, or the innermost definition around it
    const namesOf = (e: any): string[] => {
      const rows = ix.db.prepare('SELECT s.name AS name, s.start AS start, s."end" AS "end" FROM symbols s JOIN files f ON f.id=s.file_id WHERE f.path=?').all(e.path) as any[];
      const inside = rows.filter((x) => x.start >= e.startLine - 3 && x.start <= e.endLine);
      const around = rows.filter((x) => x.start <= e.startLine && x.end >= e.startLine).sort((a, b) => b.start - a.start).slice(0, 1);
      return [...new Set<string>([...inside, ...around].map((x) => x.name))];
    };
    // the best case for the first call: the 8 offered names that belong to the required places, chosen one for each place in turn
    const perPlace = q.expect.map((e: any) => namesOf(e).filter((n) => offeredAll.has(n)));
    const best: string[] = [];
    for (let i = 0; i < 20 && best.length < 8; i++) for (const p of perPlace) if (p[i] && !best.includes(p[i]) && best.length < 8) best.push(p[i]);
    const listBest = listOf(best);
    // words of the whole project that would find a place
    const seed = g.chunks.filter((c) => list0.some((r) => r.path === c.path && r.start <= c.end && c.start <= r.end));
    const one = seed.map((c) => steps(g, c));
    const union = (k: Kind): Set<number> => new Set(one.flatMap((o) => [...o[k]]));
    const seedSet = new Set(seed.map((c) => c.i));
    const reach1 = Object.fromEntries(KINDS.map((k) => [k, new Set([...union(k)].filter((i) => !seedSet.has(i)))])) as Record<Kind, Set<number>>;
    const any1 = new Set(KINDS.filter((k) => k !== "commit").flatMap((k) => [...reach1[k]]));
    const any2 = new Set(any1);
    for (const i of any1) { const o = steps(g, g.chunks[i]!); for (const k of KINDS) if (k !== "commit") for (const j of o[k]) if (!seedSet.has(j)) any2.add(j); }
    const qTokens = new Set<string>(tokenize(`${queryTerms(q.query).words.join(" ")} ${queryTerms(q.query).identifiers.join(" ")}`));
    const places: any[] = [];
    for (const [n, e] of q.expect.entries()) {
      const indexed = isIndexable(e.path) && statSync(join(root, e.path)).size <= 400_000;
      const text = readFileSync(join(root, e.path), "utf8").split(/\r?\n/).slice(e.startLine - 1, e.endLine).join("\n");
      const shared = [...new Set<string>([...tokenize(text), ...tokenize(e.path)])].filter((t) => qTokens.has(t));
      const rank = (hits: any[]): number => hits.findIndex((h) => touches(e, h)) + 1;
      const own = namesOf(e);
      const ownOffered = own.filter((x) => offeredAll.has(x));
      const bringers = [...single].filter(([, l]) => covers(e, l)).map(([x]) => x);
      const unofferedBringers = own.filter((x) => !offeredAll.has(x) && covers(e, listOf([x])));
      const route = r.path;
      const cls = route !== 5 ? (covers(e, today) ? "no scout: shown" : "no scout: not shown")
        : covers(e, list0) ? "in list without names"
        : bringers.length > 0 ? "needs an offered name"
        : covers(e, listBest) ? "needs several offered names"
        : unofferedBringers.length > 0 || covers(e, listOf(own)) ? "needs a name not offered"
        : "no tested name brings it";
      // one step / two steps from the pieces listed without names
      const target = g.chunks.filter((c) => touches(e, c)).map((c) => c.i);
      const by1 = KINDS.filter((k) => target.some((i) => reach1[k].has(i)));
      const by2any = target.some((i) => any2.has(i));
      // plain search by one word: the rank of the place among all chunks
      const words = new Set<string>([...own, ...[...text.matchAll(/[\p{L}_][\p{L}\p{N}_]{2,}/gu)].map((m) => m[0])]);
      for (const w of [...words]) for (const p of tokenize(w)) if (p.length > 2) words.add(p);
      const stmt = ix.db.prepare("SELECT count(*) AS n FROM fts WHERE fts MATCH ?");
      const found: { word: string; rank: number; chunks: number }[] = [];
      if (!direct && cls !== "in list without names") for (const w of [...words].slice(0, 250)) {
        const terms: string[] = tokenize(w);
        if (terms.length === 0) continue;
        const match = terms.map((t) => `"${t}"`).join(" AND ");
        const df = (stmt.get(`{body sym path} : (${match})`) as any).n;
        if (df === 0 || df > 200) continue;
        const rows = ix.db.prepare("SELECT c.start AS start, c.\"end\" AS \"end\", f.path AS path FROM fts JOIN chunks c ON c.id=fts.rowid JOIN files f ON f.id=c.file_id WHERE fts MATCH ? ORDER BY bm25(fts,1,3,1,0), f.path, c.start").all(`{body sym path} : (${match})`) as any[];
        const at = rows.findIndex((x) => touches(e, x)) + 1;
        if (at > 0 && at <= 40) found.push({ word: w, rank: at, chunks: df });
      }
      found.sort((a, b) => a.rank - b.rank || a.chunks - b.chunks);
      const rankOf = (w: string): { word: string; rank: number; chunks: number } => {
        const match = (tokenize(w) as string[]).map((t) => `"${t}"`).join(" AND ");
        if (match === "") return { word: w, rank: 0, chunks: 0 };
        const rows = ix.db.prepare("SELECT c.start AS start, c.\"end\" AS \"end\", f.path AS path FROM fts JOIN chunks c ON c.id=fts.rowid JOIN files f ON f.id=c.file_id WHERE fts MATCH ? ORDER BY bm25(fts,1,3,1,0), f.path, c.start").all(`{body sym path} : (${match})`) as any[];
        return { word: w, rank: rows.findIndex((x) => touches(e, x)) + 1, chunks: rows.length };
      };
      const g2 = GUESSES[`${q.id}#${n + 1}`];
      let guess: any;
      if (g2 && cls !== "in list without names") {
        const [sure, maybe] = g2.map((ws) => ws.map(rankOf));
        const best = (l: any[]) => l.filter((x) => x.rank > 0).sort((a, b) => a.rank - b.rank)[0];
        const a = best(sure!), b = best(maybe!);
        guess = a && a.rank <= 10 ? { verdict: "yes", ...a } : b && b.rank <= 10 ? { verdict: "perhaps", ...b } : { verdict: "no", ...(best([a, b].filter(Boolean)) ?? {}) };
        guess.tried = [...sure!, ...maybe!].map((x) => `${x.word}@${x.rank}`);
      }
      const place = {
        id: q.id, n: n + 1, repo, kind: q.kind, direct, route, path: e.path, start: e.startLine, end: e.endLine, indexed,
        class: cls, today: covers(e, today), sharedWords: shared,
        wordListRank: rank(s.hits), inWordList60: covers(e, s.hits), fullRank: rank(full.hits), fullTotal: full.hits.length,
        fileRankInWordList: fileOrder(s.hits).indexOf(e.path) + 1, fileRankFull: fileOrder(full.hits).indexOf(e.path) + 1, filesFull: fileOrder(full.hits).length,
        fileInList: list0.some((x) => x.path === e.path), fileInNamesPrompt: offered.has(e.path), ownNames: own, ownNamesOffered: ownOffered,
        offeredNamesThatBringIt: bringers.length, bringers: bringers.slice(0, 6), unofferedNamesThatBringIt: unofferedBringers, inBestCaseList: route === 5 && covers(e, listBest),
        links1: by1, reachedBy2: by2any || by1.length > 0, words: found.slice(0, 6), guess,
      };
      places.push(place);
      out.places.push(place);
    }
    const chars = (l: Range[]): number => l.reduce((a, p) => a + readFileSync(join(root, p.path), "utf8").split(/\r?\n/).slice(p.start - 1, p.end).join("\n").length, 0);
    // longer lists, without new names and with the best-case names
    const scale: any = {};
    if (r.path === 5) for (const x of [1, 2, 4, 8]) for (const mode of ["list", "all"]) {
      for (const k of Object.keys(L)) delete L[k];
      Object.assign(L, { pieces: 40 * x, chars: 56_000 * x }, mode === "all" ? { k: 60 * x, pool: 80 * x } : {});
      const sx = searchIndex(ix, q.query);
      const a: Range[] = pieces(ix, q.query, [], sx);
      const b: Range[] = pieces(ix, q.query, [...best].sort(), sx);
      scale[`${mode}${x}`] = { pieces0: a.length, chars0: chars(a), found0: q.expect.map((e: any) => covers(e, a)), piecesBest: b.length, charsBest: chars(b), foundBest: q.expect.map((e: any) => covers(e, b)) };
    }
    // one limit at a time (the largest project)
    const limits: any = {};
    if (repo === "actual" && r.path === 5) {
      const trials: Record<string, Record<string, number>> = {
        "as today": {}, "pool 80 -> 800": { pool: 800 }, "hit list 60 -> 600": { k: 600 }, "pieces 40 -> 400": { pieces: 400 }, "piece characters 56k -> 560k": { chars: 560_000 },
        "pieces and characters x10": { pieces: 400, chars: 560_000 }, "names room 10k -> 100k characters": { nameChars: 100_000 }, "name files from 40 -> 400 hits": { nameHits: 400, k: 400 },
        "common word limit 3000 -> 100000": { dfcap: 100_000 }, "question terms 24 -> 64": { terms: 64 }, "callee spread 16 -> 160": { spread: 160 }, "test weight 0.35 -> 1": { test: 1 }, "preamble weight 0.25 -> 1": { preamble: 1 },
        "names room 1M characters, name files from 400 hits": { nameChars: 1_000_000, nameHits: 400, k: 400 }, "every chunk with a word of the question listed": { k: 1_000_000, pool: 1_000_000, pieces: 1_000_000, chars: 1_000_000_000 },
        "everything x10": { pool: 800, k: 600, pieces: 400, chars: 560_000, nameChars: 100_000, nameHits: 400, spread: 160 },
      };
      for (const [name, t] of Object.entries(trials)) {
        for (const k of Object.keys(L)) delete L[k];
        Object.assign(L, t);
        const sx = searchIndex(ix, q.query);
        const a: Range[] = pieces(ix, q.query, [], sx);
        const seen: string[] = [];
        const d2 = layer({ root, dir: join(work, `${q.id}-${seen.length}-${name.replace(/\W/g, "")}`), exclude: null });
        await find({ ix, db: d2, why: "", limits: DEFAULTS, timeout: 30, ask: async (p: string) => (seen.push(p), { text: seen.length === 1 ? '{"names":[]}' : '{"picks":[],"none":true}', usd: 0 }) }, q.query, 2500);
        d2.close();
        const all = new Set((seen[0] ?? "").split("\n").flatMap((l) => (/^.*?: (.*)$/.exec(l)?.[1] ?? "").split(", ")));
        const names = q.expect.flatMap((e: any) => namesOf(e).filter((x) => all.has(x)).slice(0, 2)).slice(0, 8);
        const b: Range[] = pieces(ix, q.query, [...new Set<string>(names)].sort(), sx);
        limits[name] = { list: q.expect.map((e: any) => covers(e, a)), offered: q.expect.map((e: any) => namesOf(e).some((x) => all.has(x))), best: q.expect.map((e: any) => covers(e, b)) };
      }
      for (const k of Object.keys(L)) delete L[k];
    }
    const picksChars = prompts[1]?.length ?? 0;
    out.questions.push({
      id: q.id, repo, kind: q.kind, direct, query: q.query, route: r.path, places: q.expect.length, hits: s.hits.length, wordFiles: fileOrder(s.hits).length, fullHits: full.hits.length,
      namesPromptTokens: tok(prompts[0]?.length ?? 0), namesOffered: offeredAll.size, nameFiles: offered.size, picksPromptTokens: tok(picksChars), pieces: list0.length, pieceTokens: tok(chars(list0)),
      bestNames: best, piecesBest: listBest.length, todayFound: q.expect.filter((e: any) => covers(e, today)).length, todayRanges: today, todayRightFile: q.expect.some((e: any) => today.some((t) => t.path === e.path)),
      noise: { seed: seed.length, ...Object.fromEntries(KINDS.map((k) => [k, reach1[k].size])), anyOne: any1.size, anyTwo: any2.size, chunks: g.chunks.length },
      topWordHits: s.hits.slice(0, 8).map((h: any) => `${h.path}:${h.start}-${h.end}`), list0: list0.map((p) => `${p.path}:${p.start}-${p.end}`), scale, limits,
    });
    process.stderr.write(`${q.id} `);
  }
  ix.close();
}
// ---- one sentence of fact for each place, and the counts -------------------------------------------------------------------------------------
for (const p of out.places) {
  const f: string[] = [];
  if (p.direct) f.push(p.route === 5 ? "direct question that went to the scout" : "direct question: answered by plain code, the scout is never asked");
  if (!p.sharedWords.length) f.push("shares no word with the question");
  if (p.fileRankInWordList) f.push(`its file is number ${p.fileRankInWordList} in the word hits`);
  else f.push(p.fileRankFull ? `its file is not in the 60 word hits (rank ${p.fileRankFull} of ${p.filesFull} files)` : "its file holds no candidate for the question's words");
  if (!p.direct && !p.wordListRank) f.push(p.fullRank ? `the place ranks ${p.fullRank} of ${p.fullTotal} candidates, only 60 are hits` : "the place is no candidate at all for the question's words");
  if (!p.direct) {
    if (!p.ownNames.length) f.push("no name is defined there");
    else if (!p.ownNamesOffered.length) f.push(p.fileInNamesPrompt ? `its names (${p.ownNames.slice(0, 3).join(", ")}) were cut from its file's share of the 10,000 characters` : `its names (${p.ownNames.slice(0, 3).join(", ")}) are not offered: its file is not among the files of the first 40 hits`);
    else f.push(`its names offered: ${p.ownNamesOffered.slice(0, 3).join(", ")}`);
  }
  if (p.class === "needs an offered name") f.push(`${p.offeredNamesThatBringIt} offered names bring it into the list, e.g. ${p.bringers.slice(0, 3).join(", ")}`);
  if (p.direct && p.route !== 5 && !p.today) f.push(`plain code showed only ${out.questions.find((q: any) => q.id === p.id).todayRanges.map((r: any) => `${r.path}:${r.start}-${r.end}`).join(", ")}`);
  p.fact = f.join("; ");
}
writeFileSync(arg("out"), `${JSON.stringify(out, null, 1)}\n`);
console.log("done", out.places.length, "places");
