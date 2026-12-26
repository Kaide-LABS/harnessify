// The final test on set 4, after find-choose-raw/run.mjs: three versions of the search on the same questions. Three processes, one question each at a time, a fresh layer for every
// question. Money is counted call by call in <work>/ledger.json; before each call the most it can cost is set aside. No question is repeated because of its result.
//   node --no-warnings run.mjs <work> index|trial|new|choose|main <checkout of that version> [round]
//   <work> holds repos/, labels/queries.json (questions without keys), ledger.json, and for the trial trial.json ({id, repo, kind, query}). FAKE=ok|dear|noprice: nobody is asked, nothing is paid
import { fork } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// The owner's limits: $1.10 for this test, $2.00 with the trying out. Each version has its own part for its first rounds, so that none can use up another's; second rounds of the old ones: RULES.md.
const CAPS = { trial: 0.02, new: 0.56, choose: 0.25, main: 0.25 };
const TEST = 1.1, ALL = 1.98;
const FAKE = process.env.FAKE ?? "";
const [work, mode, code, round] = process.argv.slice(2);
const IDX = join(work, "idx", basename(resolve(code ?? "."))); // each version has an index of its own
const src = (f) => import(pathToFileURL(join(code, "src", f)).href);
const json = (f) => JSON.parse(readFileSync(join(work, f), "utf8"));
const ORDER = Object.keys(json("labels/queries.json").repos);

if (process.send === undefined) {
  if (!["index", "trial", "new", "choose", "main"].includes(mode) || code === undefined) throw new Error("index, trial, new, choose or main, and a checkout");
  mkdirSync(join(work, "raw"), { recursive: true });
  mkdirSync(IDX, { recursive: true });
  const file = join(work, "ledger.json");
  const ledger = JSON.parse(readFileSync(file, "utf8")); // { trying, trial, new, choose, main }: dollars
  const before = ledger[mode] ?? 0;
  const test = () => ledger.trial + ledger.new + ledger.choose + ledger.main;
  const outOf = (run) => join(work, "raw", mode === "trial" ? "trial.jsonl" : `${mode}-${run}.jsonl`);
  const trial = mode === "trial" || (mode === "index" && existsSync(join(work, "trial.json"))) ? [{ ...json("trial.json"), run: 1 }] : [];
  let queue;
  if (mode === "trial") queue = trial;
  else {
    const all = json("labels/queries.json").queries;
    if (mode === "index") queue = [...ORDER, ...trial.map((t) => t.repo)].map((repo) => ({ repo }));
    else {
      // after a crash only what has no stored row is asked
      const have = (run) => new Set(existsSync(outOf(run)) ? readFileSync(outOf(run), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l).id) : []);
      queue = (round !== undefined ? [Number(round)] : mode === "new" ? [1, 2] : [1]).flatMap((run) => { const h = have(run); return ORDER.flatMap((repo) => all.filter((q) => q.repo === repo && !h.has(q.id)).map((q) => ({ ...q, run }))); });
    }
  }
  let refused = 0;
  await Promise.all([0, 1, 2].map(() => new Promise((done, fail) => {
    const child = fork(process.argv[1], process.argv.slice(2), { execArgv: ["--no-warnings"] });
    child.on("message", (m) => {
      if (m.reserve !== undefined) {
        const ok = refused === 0 && (round === "2" || ledger[mode] + m.reserve <= CAPS[mode]) && test() + m.reserve <= TEST && ledger.trying + test() + m.reserve <= ALL;
        if (ok) ledger[mode] += m.reserve; else refused++;
        writeFileSync(file, JSON.stringify(ledger));
        child.send({ ok });
        return;
      }
      if (m.settle !== undefined) ledger[mode] += m.settle;
      else {
        if (m.row !== undefined) appendFileSync(outOf(m.row.run), `${JSON.stringify(m.row)}\n`);
        child.send({ q: refused > 0 ? null : (queue.shift() ?? null) });
      }
      writeFileSync(file, JSON.stringify(ledger));
    });
    child.on("exit", (code) => (code === 0 ? done() : fail(new Error(`a worker ended with code ${code}`))));
  })));
  console.log(`$${((ledger[mode] ?? 0) - before).toFixed(4)}, the test so far $${test().toFixed(4)}, with the trying out $${(ledger.trying + test()).toFixed(4)}, calls refused by the cap: ${refused}, not asked: ${queue.length}`);
} else {
  const { HfyIndex } = await src("index.ts");
  const { config, most } = await src("scout/back.ts");
  const { findNow } = await src("scout/find.ts");
  const { DEFAULTS } = await src("scout/install.ts");
  const { layer } = await src("scout/state.ts");
  const { talk } = await src("scout/talk.ts");
  const c = config("/none");
  const next = () => new Promise((r) => process.once("message", r));
  const send = async (m) => { const a = next(); process.send(m); return a; };

  /** Plays the model: takes the first line of the first piece. */
  const stand = (prompt, kind) => {
    const [, no, line] = /^piece 1: .*\n(\d+)\| (.*)/m.exec(prompt) ?? [];
    const p = { piece: 1, from: Number(no), to: Number(no), anchor: /\w{3,}/.exec(line ?? "")?.[0] };
    return { text: JSON.stringify(kind === "names" ? { names: [], words: [] } : kind === "again" ? { add: [p] } : { picks: [p] }), usd: FAKE === "noprice" ? null : FAKE === "dear" ? 0.02 : 0.003 };
  };

  async function once(q, root, ix, attempt) {
    const calls = [];
    let list = [], second = [], broke = false;
    const pay = (ask, before) => async (prompt, ms) => {
      // the prompt is stored at twice the price: its bytes and what was sent before count twice, and so does Claude Code's own part
      const top = 2 * most(c, prompt) + (2 * (before() / 3) * c.price.input) / 1e6;
      if (!(await send({ reserve: top })).ok) { broke = true; throw new Error("the money for this test is spent"); }
      const pieces = [];
      if (/^piece 1: /m.test(prompt)) {
        for (const l of prompt.split("\n")) {
          const head = /^piece \d+: (.*)$/.exec(l);
          const line = /^(\d+)\| /.exec(l);
          if (head !== null) pieces.push({ path: head[1] === "(same file)" ? pieces.at(-1).path : head[1], start: 0, end: 0 });
          else if (line !== null && pieces.length > 0) { const p = pieces.at(-1); p.start ||= Number(line[1]); p.end = Number(line[1]); }
        }
        if (/^This is a second look/.test(prompt)) second = pieces; else list = pieces;
      }
      const kind = /^This is a second look/.test(prompt) ? "again" : pieces.length > 0 ? "picks" : "names";
      const t = performance.now();
      const took = () => Math.round(performance.now() - t);
      try {
        const r = FAKE === "" ? await ask(prompt, ms) : stand(prompt, kind);
        process.send({ settle: (r.usd ?? top) - top });
        calls.push({ kind, ms: took(), usd: r.usd ?? top, priced: r.usd !== null, model: r.model, text: r.text });
        return r;
      } catch (e) {
        const usd = e.usd ?? top;
        process.send({ settle: usd - top });
        calls.push({ kind, ms: took(), usd, priced: e.usd !== null && e.usd !== undefined, error: e.message });
        throw e;
      }
    };
    const db = layer({ root, dir: join(work, "layers", `${mode}-${q.run}-${q.id}-${attempt}-${process.pid}`), exclude: null });
    const line = talk(c, root, pay);
    const t = performance.now();
    const r = await findNow({ ix, db, ask: line.ask, why: "", limits: DEFAULTS, timeout: c.timeout, talk: line }, q.query, 2500);
    const ms = Math.round(performance.now() - t);
    await line.close();
    db.close();
    // beside the marks and free: the same answers once more without the second look
    let first;
    if (calls.some((x) => x.kind === "again")) {
      const again = calls.filter((x) => x.kind !== "again" && x.text !== undefined).map((x) => x.text);
      const db = layer({ root, dir: join(work, "layers", `first-${q.run}-${q.id}-${attempt}-${process.pid}`), exclude: null });
      const f = await findNow({ ix, db, ask: async () => { if (again.length === 0) throw new Error("no second look"); return { text: again.shift(), usd: 0 }; }, why: "", limits: DEFAULTS, timeout: c.timeout }, q.query, 2500);
      db.close();
      first = f.ranges.map((x) => ({ path: x.path, start: x.from, end: x.to }));
    }
    return {
      id: q.id, repo: q.repo, kind: q.kind, version: mode, run: q.run, ...(broke ? { broke } : {}), attempt, ms, path: r.path, scout: r.scout, reason: r.reason,
      usd: calls.reduce((n, x) => n + x.usd, 0), calls, list, second, firstRanges: first, ranges: r.ranges.map((x) => ({ path: x.path, start: x.from, end: x.to })), cut: r.cut.map((x) => ({ path: x.path, start: x.from, end: x.to })),
    };
  }

  const ixs = new Map();
  let m = await send({});
  while (m.q !== null) {
    const q = m.q;
    const root = join(work, "repos", q.repo);
    let ix = ixs.get(q.repo);
    if (ix === undefined) { ix = new HfyIndex(root, join(IDX, `${q.repo}.db`)); ix.update(); ixs.set(q.repo, ix); }
    if (mode === "index") { m = await send({}); continue; }
    let row = await once(q, root, ix, 1);
    // a question that ended in a technical failure is asked once more, as in the stored runs
    if (row.scout === "failed" && row.calls.at(-1)?.error !== undefined && row.broke !== true) row = { ...(await once(q, root, ix, 2)), first: row };
    // cut short by the cap: not an answer, so it is not stored; its cost stays in the ledger
    m = await send(row.broke === true ? {} : { row });
  }
  process.exit(0);
}
