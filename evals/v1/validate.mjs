#!/usr/bin/env node
// Dependency-free validator for the v1 code-search question sets. No network, no model calls.
//
//   node evals/v1/validate.mjs --root express=<dir> --root mizan=<dir> --root caddy=<dir> --root django=<dir>
//                              [--hidden <readable hidden.json, kept outside the repo>]
//
// Each root must be a git checkout at the commit pinned in the set.
// With --hidden, the hidden set, the overall counts and the overlap between the sets are checked too.
// Messages about the hidden set name only the question id and a range number, never its text, paths or
// lines, so the output is safe to share.

import { readFileSync, existsSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPOS = ["express", "mizan", "caddy", "django"];
const ANSWERABLE = new Set(["exact-name", "how-it-works", "callers", "call-path", "cross-file", "config-default"]);
const ABSENT = "not-in-repo";
const PER_REPO = { practice: [4, 1], hidden: [6, 3] }; // [answerable, absent]

const roots = {};
let hiddenPath;
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === "--root") {
    const v = process.argv[++i] ?? "";
    roots[v.slice(0, v.indexOf("="))] = resolve(v.slice(v.indexOf("=") + 1));
  } else if (a === "--hidden") hiddenPath = resolve(process.argv[++i] ?? "");
  else { console.error(`unknown argument ${a}`); process.exit(2); }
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

const practice = JSON.parse(readFileSync(join(HERE, "practice.json"), "utf8"));
const sets = [["practice", practice]];
if (hiddenPath) sets.push(["hidden", JSON.parse(readFileSync(hiddenPath, "utf8"))]);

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
  for (const r of REPOS) if (String(count[r]) !== String(PER_REPO[name])) fail(`${name}/${r}: counts are ${count[r]}, expected ${PER_REPO[name]}`);
}

if (hiddenPath) {
  const a = all.filter(({ q }) => q.kind !== ABSENT);
  const exact = a.filter(({ q }) => q.kind === "exact-name").length;
  const multi = a.filter(({ q }) => q.expect.length >= 2).length;
  if (a.length !== 40 || all.length !== 56) fail(`expected 40 answerable of 56, got ${a.length} of ${all.length}`);
  if (exact * 8 > a.length) fail(`too many exact-name questions: ${exact}`);
  if (multi < 24) fail(`only ${multi} questions need two or more ranges`);
  for (const k of ANSWERABLE) for (const s of ["practice", "hidden"])
    if (!a.some((x) => x.set === s && x.q.kind === k)) fail(`${s}: no ${k} question`);
  for (const p of a.filter((x) => x.set === "practice")) for (const h of a.filter((x) => x.set === "hidden"))
    if (p.q.repo === h.q.repo && p.q.expect.some((e) => h.q.expect.some((o) => o.path === e.path && o.startLine <= e.endLine && e.startLine <= o.endLine)))
      fail(`${p.q.id} and ${h.q.id} share lines`);
  console.log(`both sets: ${all.length} questions, ${a.length} answerable, ${exact} exact-name, ${multi} needing two or more ranges`);
}
for (const [name] of sets) console.log(`${name}: ${JSON.stringify(kinds[name])}`);
if (failures.length) { console.error(`${failures.length} failure(s):\n  ${failures.join("\n  ")}`); process.exit(1); }
console.log(`OK: ${sets.map(([n]) => n).join(" and ")} valid`);
