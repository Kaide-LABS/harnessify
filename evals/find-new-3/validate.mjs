#!/usr/bin/env node
// Validator for the find-new-3 questions, a copy of the one of find-new-2.
// No network, no model calls, no search.
//
//   node evals/find-new-3/validate.mjs [--quote] --root paperless=<dir> --root navidrome=<dir> --root vaultwarden=<dir> \
//                                      --root bookstack=<dir> --root jellyfin=<dir> --root directus=<dir>
//
// Each root must be a git checkout at the commit pinned in questions.json.
// --quote prints the first and last line of every range.

import { readFileSync, existsSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPOS = ["paperless", "navidrome", "vaultwarden", "bookstack", "jellyfin", "directus"];
const LARGE = [];
const ANSWERABLE = new Set(["exact-name", "how-it-works", "callers", "call-path", "cross-file", "config-default"]);
const DIRECT = new Set(["exact-name", "callers"]); // these name something; every other kind is in plain words
const CODE = /\.(java|ts|tsx|js|jsx|rs|go|php|ex|exs|py|rb|c|cpp|h|kt|cs|svelte)$/;

const roots = {};
let quote = false;
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === "--quote") quote = true;
  else if (a === "--root") {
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

const doc = JSON.parse(readFileSync(join(HERE, "questions.json"), "utf8"));
if (doc.schema_version !== 1) fail("schema_version must be 1");

for (const repo of REPOS) {
  if (!roots[repo]) { fail(`no --root for ${repo}`); continue; }
  try {
    const git = (...a) => execFileSync("git", ["-C", roots[repo], ...a], { encoding: "utf8", maxBuffer: 1 << 26 });
    const head = git("rev-parse", "HEAD").trim();
    if (head !== doc.repos?.[repo]?.commit) fail(`${repo}: checkout is at ${head}, not the pinned commit`);
    if (git("status", "--porcelain").trim() !== "") fail(`${repo}: checkout is not clean`);
    const code = git("ls-files").split("\n").filter((f) => CODE.test(f)).length;
    console.log(`${repo}: ${head} ${code} code files`);
    if (LARGE.includes(repo) && code < 3000) fail(`${repo}: fewer than 3000 code files`);
  } catch { fail(`${repo}: root is not a git checkout`); }
}

const ids = new Set();
const count = Object.fromEntries(REPOS.map((r) => [r, [0, 0]])); // [plain, direct]
let ranges = 0;
for (const q of doc.queries) {
  const id = q.id;
  if (!text(id) || ids.has(id)) fail(`missing or duplicate id ${id}`);
  ids.add(id);
  if (!REPOS.includes(q.repo)) { fail(`${id}: unknown repo`); continue; }
  if (!ANSWERABLE.has(q.kind)) fail(`${id}: unknown kind`);
  count[q.repo][DIRECT.has(q.kind) ? 1 : 0]++;
  if (!text(q.query) || !text(q.answer)) fail(`${id}: query and answer are required`);
  if (!Array.isArray(q.expect) || q.expect.length === 0) { fail(`${id}: needs at least one range`); continue; }
  if (q.kind === "callers" && (q.expect.length < 2 || q.expect.length > 6)) fail(`${id}: callers needs 2 to 6 ranges`);
  if (q.kind === "cross-file" && new Set(q.expect.map((e) => e.path)).size < 2) fail(`${id}: cross-file needs two files`);
  q.expect.forEach((e, i) => {
    ranges++;
    const at = `${id} range ${i + 1}`;
    if (!text(e.why)) fail(`${at}: no reason`);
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
    if (quote) {
      console.log(`${at} ${e.path}:${e.startLine}-${e.endLine}`);
      console.log(`  first| ${l[e.startLine - 1].trim().slice(0, 110)}`);
      console.log(`  last | ${l[e.endLine - 1].trim().slice(0, 110)}`);
    }
  });
}
const plain = REPOS.reduce((n, r) => n + count[r][0], 0);
const direct = REPOS.reduce((n, r) => n + count[r][1], 0);
for (const r of REPOS) if (count[r][0] < 5) fail(`${r}: fewer than 5 plain questions`);
if (doc.queries.length !== 40 || plain !== 30 || direct !== 10) fail(`expected 30 plain and 10 direct, got ${plain} and ${direct}`);
console.log(`${doc.queries.length} questions, ${plain} plain, ${direct} direct, ${ranges} required ranges`);
if (failures.length) { console.error(`${failures.length} failure(s):\n  ${failures.join("\n  ")}`); process.exit(1); }
console.log("OK: find-new-3 valid");
