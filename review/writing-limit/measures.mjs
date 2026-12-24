// Which measure of size is hard to game and steady across languages? And how big are the reference solutions of a benchmark that already exists?
// usage: node measures.mjs <dir of source files> [--refs <bench/versus/tasks dir>]
// Measures: lines that are not blank, characters without whitespace, bytes / 4 (the usual rough guess at provider tokens), and units (lib.mjs).
// No model and no tokenizer of any provider is used.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { classOf, lines, median, netAdded, nws, quantile, units } from "./lib.mjs";

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    if (name === "node_modules" || name === ".git") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const pct = (x) => `${x >= 0 ? "+" : ""}${(100 * x).toFixed(0)}%`;
const M = { lines, "chars, no whitespace": nws, "bytes / 4": (t) => Math.ceil(Buffer.byteLength(t) / 4), units };

// The ways an agent could make code look smaller without making it simpler, done crudely by plain code.
const KEYWORDS = new Set("if else for while return function const let var class def import from export async await new try catch finally throw raise except with as in of not and or is None True False null undefined true false this self type interface extends implements static public private readonly void string number boolean typeof instanceof switch case break continue default do yield lambda pass del global elif int str float bool list dict set tuple print len range require module exports console log".split(" "));
const GAMES = {
  "names cut to two letters": (t) => t.replace(/[A-Za-z_$][A-Za-z0-9_$]*/g, (w) => (KEYWORDS.has(w) || w.length <= 2 ? w : w.slice(0, 2))),
  "lines joined (braces languages only)": (t) => t.replace(/\n\s*/g, " "),
  "comments removed": (t) => t.replace(/^\s*(\/\/|#).*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, ""),
  "blank lines and indentation removed": (t) => t.split("\n").map((l) => l.trim()).filter((l) => l !== "").join("\n"),
  "body moved into one string and run with eval": (t) => `eval(${JSON.stringify(t)})`,
};

const args = process.argv.slice(2);
const refs = args.includes("--refs") ? args[args.indexOf("--refs") + 1] : null;
const dir = args[0];
const files = walk(dir).filter((p) => classOf(p) === "code" && statSync(p).size < 400_000);
const byExt = new Map();
for (const p of files) byExt.set(extname(p), [...(byExt.get(extname(p)) ?? []), readFileSync(p, "utf8")]);

console.log(`## ${dir.split("/").slice(-2).join("/")}: ${files.length} code files\n`);
console.log("How the measures relate, per file (median, P10 to P90):\n");
console.log("| language | files | units per line | chars (no whitespace) per unit | bytes/4 per unit |");
console.log("|---|---:|---|---|---|");
const spread = (xs) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return `${median(s).toFixed(2)} (${quantile(s, 0.1).toFixed(2)} to ${quantile(s, 0.9).toFixed(2)})`;
};
for (const [ext, texts] of [...byExt].sort((a, b) => b[1].length - a[1].length)) {
  if (texts.length < 5) continue;
  console.log(`| ${ext} | ${texts.length} | ${spread(texts.map((t) => units(t) / lines(t)))} | ${spread(texts.map((t) => nws(t) / units(t)))} | ${spread(texts.map((t) => Buffer.byteLength(t) / 4 / units(t)))} |`);
}

console.log("\nWhat each trick does to each measure (all files together; a measure that drops can be gamed that way):\n");
console.log(`| trick | ${Object.keys(M).join(" | ")} |`);
console.log(`|---|${Object.keys(M).map(() => "---:").join("|")}|`);
const all = files.map((p) => readFileSync(p, "utf8"));
for (const [name, game] of Object.entries(GAMES)) {
  const row = Object.values(M).map((m) => {
    const before = all.reduce((n, t) => n + m(t), 0);
    const after = all.reduce((n, t) => n + m(game(t)), 0);
    return pct(after / before - 1);
  });
  console.log(`| ${name} | ${row.join(" | ")} |`);
}

if (refs !== null) {
  console.log("\n## Reference solutions of the kstack `bench/versus` tasks\n");
  console.log("| task | kind | size class | code units | code lines | test units | docs and other units |");
  console.log("|---|---|---|---:|---:|---:|---:|");
  for (const id of readdirSync(refs).sort()) {
    const task = JSON.parse(readFileSync(join(refs, id, "task.json"), "utf8"));
    const added = { code: [], test: [], rest: [] };
    const removed = { code: [], test: [], rest: [] };
    const bucket = (path) => (classOf(path) === "code" ? "code" : classOf(path) === "test" ? "test" : "rest");
    try {
      let file = null;
      for (const l of readFileSync(join(refs, id, "reference.patch"), "utf8").split("\n")) {
        if (l.startsWith("+++ ")) file = l === "+++ /dev/null" ? null : l.slice(6);
        else if (l.startsWith("--- ")) {
          if (l !== "--- /dev/null") file = l.slice(6);
        } else if (file !== null && l.startsWith("+")) added[bucket(file)].push(l.slice(1));
        else if (file !== null && l.startsWith("-")) removed[bucket(file)].push(l.slice(1));
      }
    } catch {
      for (const p of walk(join(refs, id, "reference"))) added[bucket(p)].push(...readFileSync(p, "utf8").split("\n"));
    }
    const net = (b) => netAdded(added[b], removed[b]).join("\n");
    console.log(`| ${id} | ${task.kind} | ${task.size} | ${units(net("code"))} | ${lines(net("code"))} | ${units(net("test"))} | ${units(net("rest"))} |`);
  }
}
