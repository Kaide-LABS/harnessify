// Free rules for the list, tried on the stored lists without a model: what each would put on the list, in the same 70,000 bytes. Made after the paid run, on used questions.
//   node --no-warnings rules.mjs <work> <project>      one row for each stored list and rule, as JSON lines
//   node --no-warnings rules.mjs <work> sum <file>     the table
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isFound } from "../../../bench/score.ts";
const [work, repo, file] = process.argv.slice(2);
const rowsOf = (f) => readFileSync(new URL(f, import.meta.url), "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((x) => x.path === 5 || x.version === "opus-free");
const TOTAL = 70_000;

if (repo === "sum") {
  const all = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  /** Questions drawn anew, all rounds of a question together: net gain in points. */
  const range = (x) => {
    const ids = [...new Set(x.map((r) => r.id))], of = new Map(ids.map((i) => [i, x.filter((r) => r.id === i).reduce(([a, b], r) => [a + r.won - r.lost, b + r.places], [0, 0])]));
    let seed = 1;
    const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    const d = Array.from({ length: 2000 }, () => { let a = 0, b = 0; for (let i = 0; i < ids.length; i++) { const [y, z] = of.get(ids[Math.floor(random() * ids.length)]); a += y; b += z; } return (100 * a) / b; }).sort((y, z) => y - z);
    return `${d[50].toFixed(0)} to ${d[1949].toFixed(0)}`;
  };
  for (const [set, is] of [["set 2, both rounds", (r) => r.set === 2], ["set 1, one round", (r) => r.set === 1]]) {
    console.log(`\n${set}\n${"rule".padEnd(38)}${["places", "listed", "%", "won", "lost", "net", "95% of net", "projects won", "pieces added", "hold a place", "ms"].map((x) => x.padStart(13)).join("")}`);
    for (const rule of [...new Set(all.map((r) => r.rule))]) {
      const x = all.filter((r) => r.rule === rule && is(r));
      if (x.length === 0) continue;
      const n = (f) => x.reduce((a, r) => a + f(r), 0);
      const by = new Map();
      for (const r of x) by.set(r.repo, (by.get(r.repo) ?? 0) + r.won - r.lost);
      console.log(`${rule.padEnd(38)}${[n((r) => r.places), n((r) => r.listed), ((100 * n((r) => r.listed)) / n((r) => r.places)).toFixed(1), n((r) => r.won), n((r) => r.lost), n((r) => r.won - r.lost), range(x), `${[...by.values()].filter((v) => v > 0).length} of ${by.size}`, (n((r) => r.added) / x.length).toFixed(1), `${((100 * n((r) => r.right)) / Math.max(1, n((r) => r.added))).toFixed(1)}%`, Math.round(n((r) => r.ms) / x.length)].map((v) => String(v).padStart(13)).join("")}`);
    }
  }
  process.exit(0);
}

const src = (f) => import(new URL(`../../../src/${f}`, import.meta.url).href);
const { HfyIndex } = await src("index.ts");
const { tokenize, nameKey } = await src("tokenize.ts");
const { ordered } = await src("scout/order.ts");
const { isTestFile } = await src("search.ts");
const { isCodeFile } = await src("chunker.ts");
const ix = new HfyIndex(join(work, "repos", repo), join(work, "idx", `${repo}.db`));
const lines = new Map();
const linesOf = (p) => { let l = lines.get(p); if (l === undefined) { l = readFileSync(join(work, "repos", repo, p), "utf8").split(/\r?\n/); lines.set(p, l); } return l; };
const cost = (p) => { let n = p.path.length + 40; for (const l of linesOf(p.path).slice(p.start - 1, p.end)) n += Buffer.byteLength(l) + 8; return n; };
// as in src/scout/find.ts, where these two are not exported
const occurs = (name) => {
  const parts = name.split(/[^\p{L}\p{M}\p{N}_$]+/u).filter((p) => p !== "");
  return name.length <= 100 && !/\s/.test(name) && parts.length > 0 && parts.every((part) => { const key = nameKey(part).replaceAll("$", ""), w = tokenize(part); return ix.db.prepare("SELECT 1 FROM symbols WHERE lname = ? LIMIT 1").get(key) !== undefined || (/^[\p{L}\p{N}]+$/u.test(key) && ix.df(key, 1) > 0) || (w.length === 1 && ix.df(w[0], 1) > 0); });
};
const inCode = (said) => [...new Set(said.flatMap((w) => w.match(/[\p{L}\p{M}\p{N}_]+/gu) ?? []).flatMap((w) => (occurs(w) ? [w] : w.replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, "$1_$2").split("_").filter((x) => x.length > 1 && occurs(x)))))];
const chunks = ix.db.prepare('SELECT c.id AS id, f.path AS path, c.start AS start, c."end" AS "end", c.symbol AS symbol FROM chunks c JOIN files f ON f.id = c.file_id ORDER BY f.path, c.start').all();
const inFile = new Map();
for (const c of chunks) (inFile.get(c.path) ?? inFile.set(c.path, []).get(c.path)).push(c);
const defs = new Map();
for (const s of ix.db.prepare("SELECT s.name AS name, f.path AS path, s.start AS start FROM symbols s JOIN files f ON f.id = s.file_id").all()) if (!isTestFile(s.path) && isCodeFile(s.path)) (defs.get(s.name) ?? defs.set(s.name, []).get(s.name)).push(s);
/** Which pieces mention a word that is written like a name. */
const uses = new Map();
const wordsIn = (p) => new Set(linesOf(p.path).slice(p.start - 1, p.end).join("\n").match(/[A-Za-z_][A-Za-z0-9_]{3,}/g) ?? []);
for (const c of chunks) if (!isTestFile(c.path) && isCodeFile(c.path)) for (const w of wordsIn(c)) if (defs.has(w)) (uses.get(w) ?? uses.set(w, []).get(w)).push(c);
const at = (path, line) => (inFile.get(path) ?? []).filter((c) => c.start <= line && line <= c.end).sort((a, b) => a.end - a.start - (b.end - b.start))[0];
const has = (list, c) => list.some((p) => p.path === c.path && p.start <= c.start && c.end <= p.end);
const uniq = (list, base) => { const seen = new Set(); return list.filter((c) => c !== undefined && !seen.has(c.id) && seen.add(c.id) && !has(base, c)); };

/** Names used in the first pieces, by how early and in how many of them they stand; the definition of each if there are at most `most`. */
const follow = (list, top, most, only = () => true) => {
  const score = new Map();
  list.slice(0, top).forEach((p, i) => { for (const w of wordsIn(p)) if (defs.has(w) && defs.get(w).length <= most && only(w, defs.get(w))) score.set(w, (score.get(w) ?? 0) + 1 / (5 + i)); });
  return uniq([...score].sort((a, b) => b[1] / defs.get(b[0]).length - a[1] / defs.get(a[0]).length).flatMap(([w]) => defs.get(w).map((d) => at(d.path, d.start))), list);
};
const callers = (list, top, most) => uniq(list.slice(0, top).flatMap((p) => [...defs].length === 0 ? [] : (inFile.get(p.path) ?? []).filter((c) => c.symbol !== null && p.start <= c.start && c.end <= p.end).map((c) => c.symbol.split(/[.#:]+/).pop())).flatMap((n) => { const u = uses.get(n) ?? []; return u.length <= most ? u : []; }), list);
const rest = (list, top) => { const f = [...new Set(list.slice(0, top).map((p) => p.path))]; const near = (c) => Math.min(...list.filter((p) => p.path === c.path).map((p) => Math.max(0, p.start - c.end, c.start - p.end))); return uniq(f.flatMap((p) => (inFile.get(p) ?? []).map((c) => ({ c, d: near(c) })).sort((a, b) => a.d - b.d).map(({ c }) => c)), list); };
const setting = (w, d) => /^[A-Z][A-Z0-9_]{3,}$/.test(w) || d.some((x) => /(^|[/_.-])(config|configuration|settings?|constants?|options|defaults?)([/_.-]|$)/i.test(x.path));
/** The first pieces of the list, then `more` in at most `room` bytes; everything in 70,000. */
const mix = (list, more, room) => {
  const add = [];
  let left = room;
  for (const c of more) { const n = cost(c); if (n <= left) { add.push(c); left -= n; } }
  const keep = [];
  let all = TOTAL - (room - left);
  for (const p of list) { const n = cost(p); if (n > all) continue; all -= n; keep.push(p); }
  return { list: [...keep, ...add], add };
};
const fill = (hits, cap, total = TOTAL) => { const out = [], per = new Map(); let room = total; for (const h of hits) { if (out.length === 100 && total === TOTAL) break; if (has(out, h) || (per.get(h.path) ?? 0) >= cap) continue; const p = { path: h.path, start: h.start, end: Math.min(h.end, linesOf(h.path).length) }; const n = cost(p); if (n > room) continue; room -= n; per.set(h.path, (per.get(h.path) ?? 0) + 1); out.push(p); } return out; };
const said = (text) => { const v = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)); return { names: inCode((v.names ?? []).slice(0, 8)), words: inCode((v.words ?? []).slice(0, 10)) }; };
/** The words of the first searches of the free Opus, before it had seen a line of the project; as hfy would take them. */
const opusSaid = (row) => {
  const w = [...new Set(row.steps.filter((s) => s.turn === 1 && s.tool === "Grep").flatMap((s) => s.input.pattern.replace(/\\[bwsdSWD]/g, " ").match(/[A-Za-z_][A-Za-z0-9_-]{2,}/g) ?? []))].filter((x) => !/^(func|function|def|class|async|public|static|const|export|glob)$/.test(x));
  const name = (x) => /[a-z][A-Z]|_|[A-Z]{2}|-/.test(x);
  return { names: inCode(w.filter(name).slice(0, 8)), words: inCode([...w.filter((x) => !name(x)), ...w.filter(name).slice(8)].slice(0, 10)) };
};

for (const set of [2, 1]) {
  const TAG = set === 1 ? "-1" : "";
  const qs = JSON.parse(readFileSync(join(work, `labels/questions${TAG}.json`), "utf8")).queries.filter((q) => q.repo === repo);
  const free = new Map(rowsOf(`free${TAG}.jsonl`).map((r) => [r.id, r]));
  for (const [round, f] of (set === 2 ? ["../find-order-paid-raw/order-1.jsonl", "../find-order-paid-raw/order-2.jsonl"] : ["haiku-1.jsonl"]).entries()) for (const row of rowsOf(f).filter((r) => r.repo === repo)) {
    const q = qs.find((x) => x.id === row.id);
    const base = row.list;
    const first = said(row.calls.findLast((c) => /"names"/.test(c.text ?? "")).text);
    const { hits } = ordered(ix, q.query, first.names, first.words);
    const again = fill(hits, 1e9);
    if (JSON.stringify(again) !== JSON.stringify(base.map(({ path, start, end }) => ({ path, start, end })))) console.error("the list is not the stored one", row.id, round + 1);
    const was = q.expect.map((e) => isFound(e, base));
    const tell = (rule, make) => {
      const t = performance.now();
      const { list, add } = make();
      const ms = performance.now() - t;
      const now = q.expect.map((e) => isFound(e, list));
      const right = add.filter((c) => q.expect.some((e) => e.path === c.path && c.start <= e.endLine && c.end >= e.startLine)).length;
      console.log(JSON.stringify({ set, repo, id: row.id, round: round + 1, rule, places: was.length, listed: now.filter(Boolean).length, won: now.filter((x, i) => x && !was[i]).length, lost: now.filter((x, i) => !x && was[i]).length, wonAt: now.flatMap((x, i) => (x && !was[i] ? [i] : [])), added: add.length, right, ms: Math.round(ms) }));
    };
    const other = (hs, cap) => { const list = fill(hs, cap); return { list, add: list.filter((c) => !has(base, c)) }; };
    tell("the list as it is", () => ({ list: base, add: [] }));
    for (const room of [10_000, 20_000]) {
      tell(`rest of the first 3 files, ${room / 1000}k`, () => mix(base, rest(base, 3), room));
      tell(`rest of the first 8 files, ${room / 1000}k`, () => mix(base, rest(base, 8), room));
      tell(`followed names, ${room / 1000}k`, () => mix(base, follow(base, 10, 3), room));
      tell(`followed names, first 5, ${room / 1000}k`, () => mix(base, follow(base, 5, 2), room));
      tell(`followed settings, ${room / 1000}k`, () => mix(base, follow(base, 20, 3, setting), room));
      tell(`callers, ${room / 1000}k`, () => mix(base, callers(base, 8, 6), room));
    }
    for (const cap of [2, 3, 5]) tell(`at most ${cap} pieces a file`, () => other(hits, cap));
    // a second, small list after Haiku's answer: nothing of the first list is lost, it costs one more call
    const picked = row.ranges.map((r) => ({ path: r.path, start: r.start, end: r.end }));
    const extra = (more, room) => { const add = []; let left = room; for (const c of more) { const n = cost(c); if (n <= left) { add.push(c); left -= n; } } return { list: [...base, ...add], add }; };
    const near = () => uniq(picked.flatMap((p) => (inFile.get(p.path) ?? []).map((c) => ({ c, d: Math.max(0, p.start - c.end, c.start - p.end) }))).sort((x, y) => x.d - y.d).map(({ c }) => c), base);
    const names2 = () => follow(picked, 8, 3).filter((c) => !has(base, c));
    const turns = (x, y) => uniq(Array.from({ length: Math.max(x.length, y.length) }, (_, i) => [x[i], y[i]]).flat(), base);
    for (const room of [10_000, 30_000]) {
      tell(`control: first list ${room / 1000}k longer`, () => { const list = fill(hits, 1e9, TOTAL + room); return { list, add: list.filter((c) => !has(base, c)) }; });
      tell(`2nd look: same files, ${room / 1000}k`, () => extra(near(), room));
      tell(`2nd look: followed names, ${room / 1000}k`, () => extra(names2(), room));
      tell(`2nd look: callers, ${room / 1000}k`, () => extra(callers(picked.map((p) => ({ ...p, start: p.start - 40, end: p.end + 40 })), 8, 6), room));
      tell(`2nd look: all in turn, ${room / 1000}k`, () => extra(turns(near(), names2()), room));
    }
    // single lines: where Haiku's own words stand, the rarest word first, at most 20 lines a word; "listed" means here that a line of the place, or one within 10 lines, is shown
    const shownBy = (w, most, close) => {
      const got = [];
      const lists = w.map((x) => { const re = new RegExp(x.replace(/[^\w]/g, "."), "i"); const l = []; for (const [path, cs] of inFile) { if (isTestFile(path) || !isCodeFile(path)) continue; const all = linesOf(path); for (let i = 0; i < all.length && l.length < 400; i++) if (re.test(all[i])) l.push({ path, line: i + 1 }); if (l.length >= 400) break; } return l; }).sort((x, y) => x.length - y.length);
      for (const l of lists) got.push(...l.slice(0, 20));
      const cut = got.slice(0, most);
      const real = q.expect.map((e, i) => was[i] || cut.some((g) => g.path === e.path && g.line >= e.startLine - close && g.line <= e.endLine + close));
      return { real, n: cut.length };
    };
    for (const most of [100, 200]) {
      const t = performance.now(), { real, n } = shownBy([...new Set([...first.names, ...first.words])], most, 10);
      console.log(JSON.stringify({ set, repo, id: row.id, round: round + 1, rule: `single lines of Haiku's words, ${most}`, places: was.length, listed: real.filter(Boolean).length, won: real.filter((x, i) => x && !was[i]).length, lost: 0, wonAt: real.flatMap((x, i) => (x && !was[i] ? [i] : [])), added: n, right: 0, ms: Math.round(performance.now() - t) }));
    }
    if (round === 0) {
      const o = opusSaid(free.get(row.id));
      tell("first words of Opus, one list", () => other(ordered(ix, q.query, o.names, o.words).hits, 1e9));
      const plain = { names: [], words: inCode([...new Set([...o.names, ...o.words].filter((x) => !/[a-z][A-Z]|_/.test(x)))].slice(0, 10)) };
      tell("only plain words of Opus", () => other(ordered(ix, q.query, plain.names, plain.words).hits, 1e9));
      tell("both first words, one list", () => other(ordered(ix, q.query, [...new Set([...o.names, ...first.names])], [...new Set([...o.words, ...first.words])]).hits, 1e9));
    }
  }
}
