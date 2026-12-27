// node validate.mjs --root name=dir [--root name=dir ...] [--quote]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const roots = {};
let quote = false;
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--quote") quote = true;
  else if (argv[i] === "--root") {
    const [, name, dir] = /^([^=]+)=(.+)$/.exec(argv[++i] ?? "") ?? [];
    if (!name) { console.error("--root needs name=dir"); process.exit(2); }
    roots[name] = path.resolve(dir);
  } else { console.error("unknown argument " + argv[i]); process.exit(2); }
}
const errors = [];
const bad = (m) => errors.push(m);
const read = (f) => JSON.parse(fs.readFileSync(path.join(here, f), "utf8"));
const full = read("questions.json");
const bare = read("queries.json");
const PLAIN = ["how-it-works", "cross-file", "config-default", "call-path"];
const DIRECT = ["exact-name", "callers"];

for (const [name, r] of Object.entries(full.repos)) {
  if (!/^[0-9a-f]{40}$/.test(r.commit)) bad(`${name}: commit is not 40 hex digits`);
  if (!roots[name]) { bad(`${name}: no --root given`); continue; }
  try {
    const head = execFileSync("git", ["-C", roots[name], "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    if (head !== r.commit) bad(`${name}: checkout is at ${head}, expected ${r.commit}`);
    const dirty = execFileSync("git", ["-C", roots[name], "status", "--porcelain"], { encoding: "utf8" }).trim();
    if (dirty) bad(`${name}: the checkout has local changes`);
  } catch (e) { bad(`${name}: git failed in ${roots[name]}: ${e.message}`); }
}
for (const n of Object.keys(roots)) if (!full.repos[n]) bad(`--root ${n}: no such project`);

const ids = new Set();
const counts = {};
let places = 0, longest = 0;
for (const q of full.queries) {
  if (ids.has(q.id)) bad(`${q.id}: id used twice`);
  ids.add(q.id);
  if (!full.repos[q.repo]) { bad(`${q.id}: unknown project ${q.repo}`); continue; }
  const m = /^(.+)-([nd])\d\d$/.exec(q.id);
  if (!m || m[1] !== q.repo) bad(`${q.id}: id does not fit the project`);
  else if (!(m[2] === "n" ? PLAIN : DIRECT).includes(q.kind)) bad(`${q.id}: kind ${q.kind} does not fit the id`);
  if (!q.query?.trim() || !q.answer?.trim()) bad(`${q.id}: query or answer missing`);
  if (!q.expect?.length) bad(`${q.id}: empty key`);
  (counts[q.repo] ??= {})[q.kind] = (counts[q.repo][q.kind] ?? 0) + 1;
  if (quote) console.log(`\n=== ${q.id} [${q.kind}] ${q.query}\n--- ${q.answer}`);
  const byFile = {};
  for (const e of q.expect ?? []) {
    places++;
    const at = `${q.id}: ${e.path}:${e.startLine}-${e.endLine}`;
    if (!e.why?.trim()) bad(`${at}: no why`);
    if (!Number.isInteger(e.startLine) || !Number.isInteger(e.endLine) || e.startLine < 1 || e.endLine < e.startLine) { bad(`${at}: bad range`); continue; }
    longest = Math.max(longest, e.endLine - e.startLine + 1);
    for (const o of byFile[e.path] ?? []) if (e.startLine <= o.endLine && o.startLine <= e.endLine) bad(`${at}: overlaps ${o.startLine}-${o.endLine}`);
    (byFile[e.path] ??= []).push(e);
    if (!roots[q.repo]) continue;
    const file = path.join(roots[q.repo], e.path);
    if (path.isAbsolute(e.path) || path.relative(roots[q.repo], file).startsWith("..") || !fs.existsSync(file) || !fs.statSync(file).isFile()) { bad(`${at}: no such file`); continue; }
    const lines = fs.readFileSync(file, "utf8").split("\n");
    if (lines.at(-1) === "") lines.pop();
    if (e.endLine > lines.length) { bad(`${at}: the file has ${lines.length} lines`); continue; }
    if (!lines[e.startLine - 1].trim() || !lines[e.endLine - 1].trim()) bad(`${at}: blank first or last line`);
    if (quote) {
      console.log(`  # ${e.path}:${e.startLine}-${e.endLine}  ${e.why}`);
      for (let n = e.startLine; n <= e.endLine; n++) console.log(String(n).padStart(6) + "  " + lines[n - 1]);
    }
  }
}
const strip = full.queries.map(({ expect, answer, ...rest }) => rest);
if (JSON.stringify(strip) !== JSON.stringify(bare.queries)) bad("queries.json: the questions differ from questions.json");
for (const k of ["schema_version", "set", "repos"]) if (JSON.stringify(full[k]) !== JSON.stringify(bare[k])) bad(`queries.json: ${k} differs`);
if (bare.queries.some((q) => "expect" in q || "answer" in q)) bad("queries.json holds keys");

const kinds = [...PLAIN, ...DIRECT];
const row = (a) => console.log(a.map((x, i) => String(x).padEnd(i ? 15 : 12)).join(""));
row(["project", ...kinds, "all"]);
for (const n of Object.keys(full.repos)) { const c = counts[n] ?? {}; row([n, ...kinds.map((k) => c[k] ?? 0), Object.values(c).reduce((a, b) => a + b, 0)]); }
row(["all", ...kinds.map((k) => full.queries.filter((q) => q.kind === k).length), full.queries.length]);
console.log(`${places} places, longest ${longest} lines`);
if (errors.length) { for (const e of errors) console.error("ERROR " + e); console.error(`${errors.length} error(s)`); process.exit(1); }
console.log("OK");
