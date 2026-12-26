#!/usr/bin/env node
// Validator for the find-new questions: a copy of evals/v1/validate.mjs that knows the new projects and counts.
// No network, no model calls, no search.
//
//   node evals/find-new/validate.mjs --root fd=<dir> --root sqlite-utils=<dir> --root jsoup=<dir> \
//                                    --root miniflux=<dir> --root lobsters=<dir> --root actual=<dir>
//
// Each root must be a git checkout at the commit pinned in questions.json.

import { readFileSync, existsSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPOS = ["fd", "sqlite-utils", "jsoup", "miniflux", "lobsters", "actual"];
const ANSWERABLE = new Set(["exact-name", "how-it-works", "callers", "call-path", "cross-file", "config-default"]);
const ABSENT = "not-in-repo";
const ABSENT_IN = new Set(["fd", "jsoup", "miniflux", "actual"]);
const perRepo = (r) => [6, ABSENT_IN.has(r) ? 1 : 0]; // [answerable, absent]
const DIRECT = new Set(["exact-name", "callers"]); // these name a function; every other kind is in plain words

const roots = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === "--root") {
    const v = process.argv[++i] ?? "";
    roots[v.slice(0, v.indexOf("="))] = resolve(v.slice(v.indexOf("=") + 1));
  } else { console.error(`unknown argument ${a}`); process.exit(2); }
}

const failures = [];
const fail = (msg) => failures.push(msg);
const text = (s) => typeof s === "string" && s.trim() !== "";
const cache = new Map();
function lines(abs) {
  if (!cache.has(abs)) {
    const l = readFileSync(abs, "utf8").split(/\r?\n/);
    if (l.at(-1) === "") l.pop();
    cache.set(abs, l);
  }
  return cache.get(abs);
}

const practice = JSON.parse(readFileSync(join(HERE, "questions.json"), "utf8"));
const sets = [["find-new", practice]];

for (const repo of REPOS) {
  if (!roots[repo]) { fail(`no --root for ${repo}`); continue; }
  try {
    const head = execFileSync("git", ["-C", roots[repo], "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    const pin = practice.repos?.[repo]?.commit;
    if (head !== pin) fail(`${repo}: checkout is at ${head}, pinned commit is ${pin}`);
  } catch { fail(`${repo}: root is not a git checkout`); }
}

const ids = new Set();
const kinds = {};
const all = [];
for (const [name, doc] of sets) {
  if (doc.schema_version !== 1) fail(`${name}: schema_version must be 1`);
  if (JSON.stringify(doc.repos) !== JSON.stringify(practice.repos)) fail(`${name}: pinned commits differ from practice`);
  kinds[name] = {};
  const count = Object.fromEntries(REPOS.map((r) => [r, [0, 0]]));
  for (const q of doc.queries) {
    const id = q.id;
    all.push({ set: name, q });
    if (!text(id) || ids.has(id)) fail(`${name}: missing or duplicate id ${id}`);
    ids.add(id);
    if (!REPOS.includes(q.repo)) { fail(`${id}: unknown repo`); continue; }
    const absent = q.kind === ABSENT;
    if (!absent && !ANSWERABLE.has(q.kind)) fail(`${id}: unknown kind`);
    count[q.repo][absent ? 1 : 0]++;
    (kinds[name][q.repo] ??= {})[q.kind] = (kinds[name][q.repo][q.kind] ?? 0) + 1;
    if (!text(q.query) || !text(q.answer)) fail(`${id}: query and answer are required`);
    if (!Array.isArray(q.expect)) { fail(`${id}: expect must be a list`); continue; }
    if (absent && (q.expect.length !== 0 || !text(q.note))) fail(`${id}: needs an empty expect and a note`);
    if (!absent && q.expect.length === 0) fail(`${id}: needs at least one range`);
    if (q.kind === "callers" && (q.expect.length < 2 || q.expect.length > 6)) fail(`${id}: callers needs 2 to 6 ranges`);
    if (q.kind === "cross-file" && new Set(q.expect.map((e) => e.path)).size < 2) fail(`${id}: cross-file needs two files`);
    q.expect.forEach((e, i) => {
      const at = `${id} range ${i + 1}`;
      if (!text(e.path) || e.path.startsWith("/") || e.path.includes("\\") || e.path.split("/").includes("..")) return fail(`${at}: bad path`);
      if (!roots[q.repo]) return;
      const abs = join(roots[q.repo], e.path);
      if (!existsSync(abs) || !statSync(abs).isFile()) return fail(`${at}: file does not exist`);
      const l = lines(abs);
      if (!Number.isInteger(e.startLine) || !Number.isInteger(e.endLine) || e.startLine < 1 || e.endLine < e.startLine || e.endLine > l.length)
        return fail(`${at}: line numbers out of bounds`);
      if (l[e.startLine - 1].trim() === "" || l[e.endLine - 1].trim() === "") fail(`${at}: starts or ends on a blank line`);
      q.expect.slice(0, i).forEach((o, j) => {
        if (o.path === e.path && o.startLine <= e.endLine && e.startLine <= o.endLine) fail(`${at}: overlaps range ${j + 1}`);
      });
    });
  }
  for (const r of REPOS) if (String(count[r]) !== String(perRepo(r))) fail(`${name}/${r}: counts are ${count[r]}, expected ${perRepo(r)}`);
}

const answerable = all.map(({ q }) => q).filter((q) => q.kind !== ABSENT);
const plain = answerable.filter((q) => !DIRECT.has(q.kind));
const places = [0, 0, 0]; // one place, two or three, four or more
for (const q of plain) places[q.expect.length === 1 ? 0 : q.expect.length <= 3 ? 1 : 2]++;
if (answerable.length !== 36 || all.length !== 40 || plain.length !== 30) fail(`expected 36 answerable of 40 with 30 plain, got ${answerable.length}, ${all.length}, ${plain.length}`);
if (String(places) !== "10,10,10") fail(`plain questions by number of places are ${places}, expected 10,10,10`);
console.log(`${all.length} questions, ${answerable.length} answerable, ${plain.length} plain; plain by places 1 / 2-3 / 4+: ${places.join(" / ")}`);
for (const [name] of sets) console.log(`${name}: ${JSON.stringify(kinds[name])}`);
if (failures.length) { console.error(`${failures.length} failure(s):\n  ${failures.join("\n  ")}`); process.exit(1); }
console.log(`OK: ${sets.map(([n]) => n).join(" and ")} valid`);
