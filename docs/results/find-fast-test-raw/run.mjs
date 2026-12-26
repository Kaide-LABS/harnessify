// One run over set 2 with one process and without thinking, after find-words-test-raw/run.mjs of test/find-words: three processes, one question each at a time, a fresh
// layer for every question. Money is counted call by call in <work>/ledger.json, which already holds the trials. No question is repeated because of its result.
//   node --no-warnings run.mjs <work>      <work> holds repos/, labels/queries.json, ledger.json; the code is the checkout that this file lies in
import { fork } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const CAP = 0.33;
const ORDER = ["fineract", "medplum", "atuin", "ntfy", "kanboard", "livebook"];
const [work] = process.argv.slice(2);
const src = (f) => import(new URL(`../../../src/${f}`, import.meta.url).href);

if (process.send === undefined) {
  const file = join(work, "ledger.json");
  const ledger = JSON.parse(readFileSync(file, "utf8"));
  const before = ledger.spent;
  const all = JSON.parse(readFileSync(join(work, "labels/queries.json"), "utf8")).queries;
  const queue = ORDER.flatMap((repo) => all.filter((q) => q.repo === repo));
  const out = join(work, "raw", "fast-1.jsonl");
  if (existsSync(out)) throw new Error(`${out} exists: no run is repeated`);
  mkdirSync(join(work, "raw"), { recursive: true });
  let refused = 0;
  await Promise.all([0, 1, 2].map(() => new Promise((done, fail) => {
    const child = fork(process.argv[1], [work], { execArgv: ["--no-warnings"] });
    child.on("message", (m) => {
      if (m.reserve !== undefined) {
        const ok = ledger.spent + m.reserve <= CAP;
        if (ok) ledger.spent += m.reserve; else refused++;
        child.send({ ok });
      } else if (m.settle !== undefined) ledger.spent += m.settle;
      else {
        if (m.row !== undefined) appendFileSync(out, `${JSON.stringify(m.row)}\n`);
        child.send({ q: refused > 0 ? null : (queue.shift() ?? null) });
      }
      writeFileSync(file, JSON.stringify(ledger));
    });
    child.on("exit", (code) => (code === 0 ? done() : fail(new Error(`a worker ended with code ${code}`))));
  })));
  console.log(`$${(ledger.spent - before).toFixed(4)}, in all $${ledger.spent.toFixed(4)}, calls refused by the cap: ${refused}, questions not asked: ${queue.length}`);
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

  async function once(q, root, ix, attempt) {
    const calls = [];
    let list = [];
    const pay = (ask) => async (prompt, ms) => {
      const top = most(c, prompt) + 0.003; // the prompt is stored at twice the price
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
      const kind = pieces.length > 0 ? "picks" : "names";
      const t = performance.now();
      const took = () => Math.round(performance.now() - t);
      try {
        const r = await ask(prompt, ms);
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
    const db = layer({ root, dir: join(work, "layers", `${q.id}-${attempt}`), exclude: null });
    const line = talk(c, root, pay);
    const t = performance.now();
    const r = await findNow({ ix, db, ask: line.ask, why: "", limits: DEFAULTS, timeout: c.timeout, talk: line }, q.query, 2500);
    const ms = Math.round(performance.now() - t);
    await line.close();
    db.close();
    return {
      id: q.id, repo: q.repo, kind: q.kind, version: "fast", run: 1, attempt, ms, path: r.path, scout: r.scout, reason: r.reason,
      usd: calls.reduce((n, x) => n + x.usd, 0), calls, list, ranges: r.ranges.map((x) => ({ path: x.path, start: x.from, end: x.to })),
    };
  }

  const ixs = new Map();
  let m = await send({});
  while (m.q !== null) {
    const q = m.q;
    const root = join(work, "repos", q.repo);
    let ix = ixs.get(q.repo);
    if (ix === undefined) { ix = new HfyIndex(root, join(work, "idx", `${q.repo}.db`)); ix.update(); ixs.set(q.repo, ix); }
    let row = await once(q, root, ix, 1);
    // a question that ended in a technical failure is asked once more, as in the stored runs
    if (row.scout === "failed" && row.calls.at(-1)?.error !== undefined && !/money/.test(row.reason)) row = { ...(await once(q, root, ix, 2)), first: row };
    m = await send({ row });
  }
  process.exit(0);
}
