// The two settings on trial, `contents` and `list` 2, beside today's search on a used set of questions. How to run it: bench/find-contents.md.
//   node --no-warnings bench/find-contents.mjs view  <work>            free: how many right places are in view, with the stored first answers
//   node --no-warnings bench/find-contents.mjs index <work>            free: builds the indexes, so that no question pays for that with its time
//   node --no-warnings bench/find-contents.mjs run   <work> --pay      PAID: proof P2, at most $0.60; without --pay a stand-in answers and nothing is paid
//   node --no-warnings bench/find-contents.mjs score <work> [folder]   free: the results of a run
// <work> holds repos/<name>, labels/questions.json and raw/<round>.jsonl (stored answers of an earlier test). ARMS=contents,double leaves today's arm out.
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { HfyIndex } from "../src/index.ts";
import { config, most } from "../src/scout/back.ts";
import { findNow } from "../src/scout/find.ts";
import { DEFAULTS } from "../src/scout/install.ts";
import { layer } from "../src/scout/state.ts";
import { talk } from "../src/scout/talk.ts";
import { isFound, precisionOf, toLines } from "./score.ts";

const LIMIT = 0.6;
const VIEWS = { today: { contents: false, list: 1 }, contents: { contents: true, list: 1 }, double: { contents: false, list: 2 } };
const ROUNDS = ["main-1", "choose-1", "new-1", "new-2"];
const [mode, work, ...more] = process.argv.slice(2);
const json = (f) => JSON.parse(readFileSync(join(work, f), "utf8"));
const rows = (f) => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const sum = (a) => a.reduce((n, x) => n + x, 0);
const pc = (a, b) => (b === 0 ? "-" : `${((100 * a) / b).toFixed(1)}%`);

/** What a prompt shows: its pieces, and the lines of its contents. */
function shown(prompt) {
  const pieces = [];
  const entries = [];
  let file = "";
  const [, ...parts] = prompt.split(/^={40}$/m);
  for (const l of (parts[0] ?? "").split("\n")) {
    const piece = /^piece \d+: (.*)$/.exec(l);
    const line = /^(\d+)\| /.exec(l);
    const entry = /^e\d+ (\d+)-(\d+) (part of|lines in|lines|definition) ?(.*)$/.exec(l);
    if (piece !== null) pieces.push({ path: piece[1] === "(same file)" ? pieces.at(-1).path : piece[1], start: 0, end: 0 });
    else if (/^pick \d+: /.test(l)) pieces.push({ path: "", start: 0, end: 0 }); // lines of a pick are no new place
    else if (line !== null) { const p = pieces.at(-1); p.start ||= Number(line[1]); p.end = Number(line[1]); }
    else if (l.startsWith("file ") && pieces.length === 0) file = l.slice(5);
    else if (entry !== null && pieces.length === 0) entries.push({ path: file, start: Number(entry[1]), end: Number(entry[2]), name: entry[4] });
  }
  return { pieces: pieces.filter((p) => p.path !== ""), entries };
}
const kindOf = (prompt) => (/^pick \d+: |^You chose lines/m.test(prompt) ? "opened" : /^piece 1: /m.test(prompt) ? "picks" : "names");
const open = (repo) => { mkdirSync(join(work, "idx"), { recursive: true }); const ix = new HfyIndex(join(work, "repos", repo), join(work, "idx", `${repo}.db`)); ix.update(); return ix; };
let layers = 0;
/** One question as `hfy find` answers it, with nothing known from before. */
async function once(ix, root, q, view, ask, line) {
  const dir = join(work, "layers", `${process.pid}-${layers++}`);
  const db = layer({ root, dir, exclude: null });
  try {
    return await findNow({ ix, db, ask, why: "", limits: DEFAULTS, timeout: 20, view, ...(line === undefined ? {} : { talk: line }) }, q.query, 2500);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

async function viewOf(repo) {
  const ix = open(repo);
  const root = join(work, "repos", repo);
  for (const round of ROUNDS) {
    const stored = new Map(rows(join(work, "raw", `${round}.jsonl`)).map((r) => [r.id, r]));
    for (const q of json("labels/questions.json").queries.filter((x) => x.repo === repo)) {
      const first = stored.get(q.id)?.calls.filter((c) => c.kind === "names" && c.text !== undefined).map((c) => c.text) ?? [];
      if (first.length === 0) continue;
      const out = { id: q.id, round, places: q.expect.length };
      for (const [arm, view] of Object.entries(VIEWS)) {
        const names = [...first];
        let s = { pieces: [], entries: [] };
        let bytes = 0;
        const from = performance.now();
        await once(ix, root, q, view, async (prompt) => {
          if (kindOf(prompt) === "names") return { text: names.shift() ?? "{}", usd: 0 };
          s = shown(prompt);
          bytes = Buffer.byteLength(prompt);
          return { text: '{"parts": [], "none": true, "open": []}', usd: 0 };
        });
        out[arm] = { ms: performance.now() - from, bytes, pieces: s.pieces.length, entries: s.entries.length, code: q.expect.map((e) => isFound(e, s.pieces)), all: q.expect.map((e) => isFound(e, [...s.pieces, ...s.entries])),
          // of those only the contents show: does a line that names something lead to it
          named: q.expect.map((e) => isFound(e, [...s.pieces, ...s.entries.filter((x) => x.name !== "")])),
          same: JSON.stringify(s.pieces) === JSON.stringify(stored.get(q.id).list) };
      }
      console.log(JSON.stringify(out));
    }
  }
  ix.close();
}
/** The same work for each project in a program of its own, side by side. */
async function each(what) {
  const names = Object.keys(json("labels/questions.json").repos);
  let text = "";
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let repo = names.shift(); repo !== undefined; repo = names.shift())
      await new Promise((done, fail) => {
        const child = spawn(process.execPath, ["--no-warnings", fileURLToPath(import.meta.url), what, work, repo], { stdio: ["ignore", "pipe", "inherit"] });
        child.stdout.setEncoding("utf8").on("data", (t) => (text += t));
        child.on("close", (code) => (code === 0 ? done() : fail(new Error(`${repo}: ended with code ${code}`))));
      });
  }));
  return text.split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

async function run() {
  const pay = more.includes("--pay");
  const arms = (process.env.ARMS ?? "today,contents,double").split(",");
  if (!arms.every((a) => a in VIEWS)) throw new Error(`ARMS: ${Object.keys(VIEWS).join(", ")}`);
  const fake = process.env.FAKE ?? "";
  const out = join(work, pay ? "paid" : "stand-in");
  mkdirSync(out, { recursive: true });
  const ledger = join(out, "ledger.json");
  let spent = existsSync(ledger) ? JSON.parse(readFileSync(ledger, "utf8")).usd : 0;
  const book = (usd) => { spent += usd; writeFileSync(ledger, JSON.stringify({ usd: spent, limit: LIMIT })); };
  const c = config("/none"); // Haiku through Claude Code, as hfy asks it by itself
  const { queries, repos } = json("labels/questions.json");
  const stored = new Map(rows(join(work, "raw", "choose-1.jsonl")).map((r) => [r.id, r.calls.filter((x) => x.kind === "names" && x.text !== undefined).map((x) => x.text)]));
  const have = new Set(rows(join(out, "rows.jsonl")).map((r) => `${r.id} ${r.arm}`));
  // one question of each project in turn: if the money ends, every project has had its share
  const by = Object.keys(repos).map((r) => queries.filter((q) => q.repo === r));
  const order = Array.from({ length: Math.max(...by.map((l) => l.length)) }, (_, i) => by.flatMap((l) => l[i] ?? [])).flat();
  const ixs = new Map();
  let over = false;
  for (const [i, q] of order.entries()) {
    const root = join(work, "repos", q.repo);
    if (!ixs.has(q.repo)) ixs.set(q.repo, open(q.repo));
    // no arm is always the first
    for (const arm of arms.map((_, j) => arms[(i + j) % arms.length])) {
      if (over || have.has(`${q.id} ${arm}`)) continue;
      const ask1 = [...(stored.get(q.id) ?? [])]; // the same first answer for every arm, so they differ only in what is on trial
      const calls = [];
      let entries = [], opened = [], list = [];
      const paid = (ask, before) => async (prompt, ms) => {
        const kind = kindOf(prompt);
        const s = shown(prompt);
        if (kind === "picks") ({ pieces: list, entries } = s);
        if (kind === "opened") opened = s.pieces;
        // the most it can cost: stored at twice the price, Claude Code's own part too
        const top = 2 * most(c, prompt) + (2 * (before() / 3) * c.price.input) / 1e6;
        if (over || spent + top > LIMIT) { over = true; throw new Error("the money for this test is spent"); }
        book(top);
        const from = performance.now();
        const done = (r, usd) => { book((usd ?? top) - top); calls.push({ kind, ms: Math.round(performance.now() - from), usd: usd ?? top, priced: usd !== null && usd !== undefined, ...r }); };
        try {
          const a = pay ? await ask(prompt, ms) : stand(kind, s, fake);
          done({ text: a.text }, a.usd);
          return a;
        } catch (e) {
          done({ error: e.message }, e.usd);
          throw e;
        }
      };
      const line = pay ? talk(c, root, paid) : { ask: paid(null, () => 0), close: async () => {} }; // the stand-in starts no program at all
      const reply = (prompt, ms) => (kindOf(prompt) === "names" && ask1.length > 0 ? Promise.resolve({ text: ask1.shift(), usd: 0 }) : line.ask(prompt, ms));
      const from = performance.now();
      const r = await once(ixs.get(q.repo), root, q, VIEWS[arm], reply, pay ? line : undefined);
      const ms = Math.round(performance.now() - from);
      await line.close();
      if (over) continue; // cut short by the limit: no answer; what it cost stays in the ledger
      const ranges = (l) => l.map((x) => ({ path: x.path, start: x.from, end: x.to }));
      appendFileSync(join(out, "rows.jsonl"), `${JSON.stringify({ id: q.id, arm, path: r.path, scout: r.scout, reason: r.reason, ms, usd: sum(calls.map((x) => x.usd)), calls, list, entries, opened, ranges: ranges(r.ranges), cut: ranges(r.cut) })}\n`);
    }
  }
  console.log(`${pay ? "" : "stand-in, nothing was paid: "}$${spent.toFixed(4)} of $${LIMIT}${over ? "; STOPPED by the limit, only questions with every arm are compared" : ""}. ${out}`);
  for (const ix of ixs.values()) ix.close();
}
/** Plays the model: picks the first lines, opens the first three entries, keeps all and adds the first opened place. */
function stand(kind, { pieces, entries }, fake) {
  const p = (x) => ({ piece: 1, from: x.start, to: Math.min(x.end, x.start + 30), anchor: "the" });
  const v = kind === "opened" ? { add: [p(pieces[0])] } : kind === "picks" ? { picks: [p(pieces[0])], open: entries.slice(0, 3).map((_, i) => `e${i + 1}`) } : { names: [], words: [] };
  return { text: JSON.stringify(v), usd: fake === "noprice" ? null : fake === "dear" ? 0.02 : 0.004 };
}

function score(folder) {
  const all = rows(join(folder, "rows.jsonl"));
  const arms = Object.keys(VIEWS).filter((a) => all.some((r) => r.arm === a));
  const got = new Map(all.map((r) => [`${r.id} ${r.arm}`, r]));
  const { queries } = json("labels/questions.json");
  const qs = queries.filter((q) => arms.every((a) => got.has(`${q.id} ${a}`)));
  const asked = qs.filter((q) => arms.some((a) => got.get(`${q.id} ${a}`).calls.length > 0));
  console.log(`questions with every arm: ${qs.length} of ${queries.length}; the model was asked for ${asked.length}`);
  const files = new Map();
  const linesOf = (repo) => (path) => { const f = join(work, "repos", repo, path); if (!files.has(f)) files.set(f, toLines(readFileSync(f, "utf8"))); return files.get(f); };
  for (const [name, set] of [["all", qs], ["only where the model was asked", asked]]) {
    console.log(`\n${name}: ${set.length} questions, ${sum(set.map((q) => q.expect.length))} places`);
    for (const arm of arms) {
      const x = set.map((q) => ({ q, r: got.get(`${q.id} ${arm}`), p: precisionOf(q.expect, got.get(`${q.id} ${arm}`).ranges, linesOf(q.repo)) }));
      const places = x.flatMap(({ q, r }) => q.expect.map((e) => ({ found: isFound(e, r.ranges), listed: isFound(e, r.list), only: r.entries.length > 0 && !isFound(e, r.list) && isFound(e, [...r.list, ...r.entries]), opened: isFound(e, [...r.list, ...r.opened]) })));
      const n = (f) => places.filter(f).length;
      const ms = x.map(({ r }) => r.ms).sort((a, b) => a - b);
      const third = x.filter(({ r }) => r.calls.some((k) => k.kind === "opened"));
      console.log(`  ${arm.padEnd(9)} places found ${n((p) => p.found)} (${pc(n((p) => p.found), places.length)}); picks right ${pc(sum(x.map((y) => y.p.good)), sum(x.map((y) => y.p.all)))}; on the list ${n((p) => p.listed)}, found of these ${pc(n((p) => p.listed && p.found), n((p) => p.listed))}; ${((100 * sum(x.map(({ r }) => r.usd))) / Math.max(1, x.length)).toFixed(2)} cent and ${(ms[ms.length >> 1] / 1000).toFixed(1)} s (median) a question; failed ${x.filter(({ r }) => r.scout === "failed").length}, calls without a price ${sum(x.map(({ r }) => r.calls.filter((k) => !k.priced).length))}`);
      if (arm === "contents") console.log(`            only the contents show ${n((p) => p.only)} places: opened ${n((p) => p.only && p.opened)} (${pc(n((p) => p.only && p.opened), n((p) => p.only))}), found ${n((p) => p.only && p.found)}; a third call in ${third.length} of ${x.length}, ${(sum(third.map(({ r }) => r.opened.length)) / Math.max(1, third.length)).toFixed(1)} places in it`);
    }
  }
}

if (mode === "view" && more[0] !== undefined) await viewOf(more[0]);
else if (mode === "index" && more[0] !== undefined) open(more[0]).close();
else if (mode === "index") await each("index");
else if (mode === "view") {
  const all = await each("view");
  for (const round of [...ROUNDS, "all"]) {
    const x = all.filter((r) => round === "all" || r.round === round);
    if (x.length === 0) continue;
    const places = sum(x.map((r) => r.places));
    const n = (arm, key) => sum(x.map((r) => r[arm][key].filter(Boolean).length));
    const mean = (arm, key) => Math.round(sum(x.map((r) => r[arm][key])) / x.length);
    console.log(`${round}: ${x.length} questions, ${places} places; in view today ${pc(n("today", "code"), places)} (${n("today", "code")}), contents ${pc(n("contents", "all"), places)} (${n("contents", "all")}; as code ${n("contents", "code")}, by a name ${n("contents", "named")}), doubled ${pc(n("double", "code"), places)} (${n("double", "code")})`);
    if (round === "all") {
      console.log(`stored lists that came out again exactly: ${x.filter((r) => r.today.same).length} of ${x.length}`);
      for (const arm of Object.keys(VIEWS)) console.log(`${arm}: ${mean(arm, "bytes")} bytes in the prompt, ${mean(arm, "pieces")} pieces, ${mean(arm, "entries")} entries, ${mean(arm, "ms")} ms`);
      // the questions drawn anew, all rounds of one together
      const ids = [...new Set(x.map((r) => r.id))].map((id) => x.filter((r) => r.id === id));
      let seed = 1;
      const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
      for (const [arm, key] of [["contents", "all"], ["double", "code"]]) {
        const gains = Array.from({ length: 5000 }, () => {
          const d = ids.flatMap(() => ids[Math.floor(random() * ids.length)]);
          return (100 * sum(d.map((r) => r[arm][key].filter(Boolean).length - r.today.code.filter(Boolean).length))) / sum(d.map((r) => r.places));
        }).sort((a, b) => a - b);
        console.log(`${arm} against today, 95% of draws: ${gains[125].toFixed(1)} to ${gains[4875].toFixed(1)} points`);
      }
    }
  }
} else if (mode === "run") await run();
else if (mode === "score") score(more[0] ?? join(work, "paid"));
else throw new Error("view, index, run or score, and the work folder");
