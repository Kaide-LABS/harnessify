// Rebuilds, without a model, the texts that Haiku got in the two stored rounds: the real findNow() of this checkout gets Haiku's stored answers, and what it sends is written down.
// It proves the bytes by two things: the pieces (path, first and last line) equal the stored ones, and the stored answer leads to the same final ranges.
//   node --no-warnings lists.mjs <work>      writes <work>/prompts/<run>-<id>.json ({names, namesAnswer, picks}) and prints one line for each question that differs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
const work = process.argv[2];
const src = (f) => import(new URL(`../../../src/${f}`, import.meta.url).href);
const { HfyIndex } = await src("index.ts");
const { findNow } = await src("scout/find.ts");
const { DEFAULTS } = await src("scout/install.ts");
const { layer } = await src("scout/state.ts");
mkdirSync(join(work, "prompts"), { recursive: true });
const all = JSON.parse(readFileSync(join(work, "labels/queries.json"), "utf8")).queries;
const ixs = new Map();
const table = [];
let bad = 0;
for (const run of [1, 2]) for (const line of readFileSync(new URL(`../find-order-paid-raw/order-${run}.jsonl`, import.meta.url), "utf8").trim().split("\n")) {
  const row = JSON.parse(line);
  if (row.path !== 5) continue;
  const q = all.find((x) => x.id === row.id);
  const root = join(work, "repos", q.repo);
  let ix = ixs.get(q.repo);
  if (ix === undefined) { ix = new HfyIndex(root, join(work, "idx", `${q.repo}.db`)); ix.update(); ixs.set(q.repo, ix); }
  const sent = [];
  const texts = row.calls.map((c) => c.text);
  const ask = async (prompt) => { const text = texts[sent.length]; sent.push(prompt); return { text, usd: 0 }; };
  const db = layer({ root, dir: join(work, "layers", `list-${run}-${q.id}-${process.pid}`), exclude: null });
  const r = await findNow({ ix, db, ask, why: "", limits: DEFAULTS, timeout: 20 }, q.query, 2500);
  db.close();
  const at = sent.findIndex((p) => /^piece 1: /m.test(p));
  const pieces = [];
  for (const l of sent[at].split("\n")) {
    const head = /^piece \d+: (.*)$/.exec(l), num = /^(\d+)\| /.exec(l);
    if (head !== null) pieces.push({ path: head[1], start: 0, end: 0 });
    else if (num !== null && pieces.length > 0) { const p = pieces.at(-1); p.start ||= Number(num[1]); p.end = Number(num[1]); }
  }
  const sameList = JSON.stringify(pieces) === JSON.stringify(row.list);
  const sameEnd = JSON.stringify(r.ranges.map((x) => ({ path: x.path, start: x.from, end: x.to }))) === JSON.stringify(row.ranges);
  if (!sameList || !sameEnd) { bad++; console.log("DIFFERS", run, q.id, { sameList, sameEnd, now: pieces.length, then: row.list.length }); }
  writeFileSync(join(work, "prompts", `${run}-${q.id}.json`), JSON.stringify({ before: sent.slice(0, at), beforeAnswers: texts.slice(0, at), picks: sent[at], calls: sent.length }));
  table.push({ run, id: q.id, pieces: pieces.length, bytes: Buffer.byteLength(sent[at]), sha256: createHash("sha256").update(sent[at]).digest("hex"), before: createHash("sha256").update(sent.slice(0, at).join("\0")).digest("hex"), sameList, sameEnd, usd: row.calls[at].usd });
}
writeFileSync(new URL("lists.json", import.meta.url), `${JSON.stringify(table).replaceAll("},{", "},\n{")}\n`);
console.log(`${table.length} texts, ${bad} differ; bytes mean ${Math.round(table.reduce((n, x) => n + x.bytes, 0) / table.length)}`);
