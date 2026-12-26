// One run of one version over all questions, after bench/find.ts of test/find-new: the same call of `find`, a fresh layer for every question.
// Three processes, one question each at a time. Money is counted here call by call, over all runs, in <work>/ledger.json.
//   node --no-warnings run.mjs <work> <old|new> <run>      <work> holds old/, new/ (checkouts), repos/, idx/, labels/queries.json
import { fork } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const CAP = 1.4;
const [work, version, run] = process.argv.slice(2);
const budget = 2500;
const src = (f) => import(pathToFileURL(join(work, version, "src", f)).href);

if (process.send === undefined) {
  const ledger = join(work, "ledger.json");
  let spent = existsSync(ledger) ? JSON.parse(readFileSync(ledger, "utf8")).spent : 0;
  const before = spent;
  const save = () => writeFileSync(ledger, JSON.stringify({ spent }));
  const queue = JSON.parse(readFileSync(join(work, "labels/queries.json"), "utf8")).queries;
  const out = join(work, "raw", `${version}-${run}.jsonl`);
  if (existsSync(out)) throw new Error(`${out} exists: no run is repeated`);
  mkdirSync(join(work, "raw"), { recursive: true });
  let refused = 0;
  const started = Date.now();
  await Promise.all([0, 1, 2].map(() => new Promise((done, fail) => {
    const child = fork(process.argv[1], [work, version, run], { execArgv: ["--no-warnings"] });
    child.on("message", (m) => {
      if (m.reserve !== undefined) {
        const ok = spent + m.reserve <= CAP;
        if (ok) spent += m.reserve; else refused++;
        save();
        child.send({ ok });
        return;
      }
      if (m.settle !== undefined) { spent += m.settle; save(); return; }
      if (m.row !== undefined) appendFileSync(out, `${JSON.stringify(m.row)}\n`);
      child.send({ q: queue.shift() ?? null });
    });
    child.on("exit", (code) => (code === 0 ? done() : fail(new Error(`a worker ended with code ${code}`))));
  })));
  console.log(`${version} run ${run}: ${((Date.now() - started) / 1000).toFixed(0)} s, $${(spent - before).toFixed(4)}, in all $${spent.toFixed(4)}, calls refused by the cap: ${refused}`);
} else {
  const { HfyIndex } = await src("index.ts");
  const { config, back, most } = await src("scout/back.ts");
  const { find } = await src("scout/find.ts");
  const { DEFAULTS } = await src("scout/install.ts");
  const { layer } = await src("scout/state.ts");
  const c = config();
  const ixs = new Map();
  let answer = null;
  const next = () => new Promise((r) => process.once("message", r));
  const send = async (m) => { const a = next(); process.send(m); return a; };

  async function ask1(q, root, ix, attempt) {
    const calls = [];
    let list = [];
    const real = back(c, root);
    const ask = async (prompt, ms) => {
      const top = most(c, prompt);
      if (!(await send({ reserve: top })).ok) throw new Error("the money for this test is spent");
      const pieces = [];
      if (/^piece 1: /m.test(prompt)) {
        for (const l of prompt.split("\n")) {
          const head = /^piece \d+: (.*)$/.exec(l);
          const line = /^(\d+)\| /.exec(l);
          if (head !== null) pieces.push({ path: head[1], start: 0, end: 0 });
          else if (line !== null && pieces.length > 0) { const p = pieces.at(-1); p.start ||= Number(line[1]); p.end = Number(line[1]); }
        }
        list = pieces;
      }
      const t = performance.now();
      try {
        const r = await real(prompt, ms);
        process.send({ settle: (r.usd ?? top) - top });
        calls.push({ kind: pieces.length > 0 ? "picks" : "names", ms: Math.round(performance.now() - t), usd: r.usd ?? top, priced: r.usd !== null, text: r.text });
        return r;
      } catch (e) {
        calls.push({ kind: pieces.length > 0 ? "picks" : "names", ms: Math.round(performance.now() - t), usd: top, priced: false, error: e.message });
        throw e;
      }
    };
    const db = layer({ root, dir: join(work, "layers", `${version}-${run}`, `${q.id}-${attempt}`), exclude: null });
    const t = performance.now();
    const r = await find({ ix, db, ask, why: "", limits: DEFAULTS, timeout: c.timeout }, q.query, budget);
    const ms = Math.round(performance.now() - t);
    db.close();
    return {
      id: q.id, repo: q.repo, kind: q.kind, version, run: Number(run), attempt, ms, path: r.path, scout: r.scout, reason: r.reason,
      usd: calls.reduce((n, x) => n + x.usd, 0), calls, list, ranges: r.ranges.map((x) => ({ path: x.path, start: x.from, end: x.to })),
    };
  }

  let m = await send({});
  while (m.q !== null) {
    const q = m.q;
    const root = join(work, "repos", q.repo);
    let ix = ixs.get(q.repo);
    if (ix === undefined) { ix = new HfyIndex(root, join(work, "idx", version, `${q.repo}.db`)); ix.update(); ixs.set(q.repo, ix); }
    let row = await ask1(q, root, ix, 1);
    // a call that failed technically: the question is asked once more
    if (row.calls.some((x) => x.error !== undefined)) row = { ...(await ask1(q, root, ix, 2)), first: row };
    m = await send({ row });
  }
  process.exit(0);
}
