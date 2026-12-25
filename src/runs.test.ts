// Blocker 1 of the second review (docs/results/SEARCH_FAULTS_REVIEW_2.md on branch review/search-faults-2): no pattern of the scanner may start again inside a run.
// The limit on work does not see what happens inside a pattern, so this is measured, for every pattern of every language at once: whatever a pattern looks for,
// a run that makes it slow is made of the characters it knows. Every run of one character is tried at 400 KB, every run of two at 100 KB and the slowest at 400 KB.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import { join } from "node:path";

const HERE = new URL(".", import.meta.url).pathname;
const LANGUAGES = ["js", "py", "go", "rs", "java", "kt", "swift", "cs", "cpp", "php", "rb"];

/** Runs in a process of its own, because a quadratic scanner does not come back. Prints one line for each sample that is too slow, then the number of samples. */
const SWEEP = `
import { lex } from ${JSON.stringify(join(HERE, "lexer.ts"))}; import { chunkFile } from ${JSON.stringify(join(HERE, "chunker.ts"))}; import { writeSync } from "node:fs";
const CHARS = [..."!\\"#$%&'()*+,-./:;<=>?@[\\\\]^_\`{|}~aRu0 \\n\\t\\r\\u00e9"];
const fill = (e, unit, size, tail = "") => (e === "php" ? "<?php " : "") + unit.repeat(size / unit.length) + tail;
const time = (f, e, x) => { const t = performance.now(); f("a." + e, x); return performance.now() - t; };
let n = 0;
const check = (f, e, x, limit, name) => {
  n++;
  // the limit is far above what the size costs and far below what its square costs; a slow moment of the machine does not come three times
  let ms = Infinity;
  for (let i = 0; i < 3 && ms > limit; i++) ms = Math.min(ms, time(f, e, x));
  if (ms > limit) { writeSync(1, "SLOW " + e + " " + name + ": " + ms.toFixed(0) + " ms\\n"); process.exit(0); }
  return ms;
};
for (const e of process.argv[1].split(",")) {
  // chunkFile scans the file, and then looks for definitions in it. First a short run, so that a slow pattern is named and not only stopped
  for (const a of CHARS) for (const tail of ["", '"', "a"]) for (const [size, limit] of [[50_000, 300], [400_000, 1200]]) check(chunkFile, e, fill(e, a, size, tail), limit, size + " times " + JSON.stringify(a) + ", then " + JSON.stringify(tail));
  const pairs = [];
  // "abab" and "baba" are the same run
  CHARS.forEach((a, i) => CHARS.slice(i + 1).forEach((b) => pairs.push([check(lex, e, fill(e, a + b, 100_000, '"'), 400, "run of " + JSON.stringify(a + b)), a + b])));
  pairs.sort((x, y) => y[0] - x[0]);
  for (const [, u] of pairs.slice(0, 20)) check(lex, e, fill(e, u, 400_000, '"'), 1200, "long run of " + JSON.stringify(u));
}
writeSync(1, n + " samples\\n");`;

const sweep = (languages: string): Promise<string> =>
  new Promise((done) => {
    const p = spawn(process.execPath, ["--no-warnings", "--input-type=module", "-e", SWEEP, languages], { stdio: ["ignore", "pipe", "pipe"], timeout: 120_000 });
    let out = "";
    for (const s of [p.stdout, p.stderr]) s.on("data", (d) => (out += String(d)));
    p.on("close", (code) => done(code === 0 ? out : `${languages}: stopped (${code}) ${out}`));
  });

test("blocker 1: runs of one and of two characters, in every language, take time that grows with their size", async () => {
  const n = Math.max(1, availableParallelism() - 1); // other tests run beside this one
  const groups = Array.from({ length: n }, (_, k) => LANGUAGES.filter((_, i) => i % n === k).join(",")).filter((g) => g !== "");
  for (const out of await Promise.all(groups.map(sweep))) assert.match(out, /^\d+ samples\n$/, out.slice(0, 2000));
});

test("blocker 1: long runs of quotes, '#' and '$' that open a string, and lines that almost end a here-document", async () => {
  const { lex } = await import("./lexer.ts");
  const q = (k: number): string => '"'.repeat(k);
  const SAMPLES: [string, string, (n: number) => string][] = [
    ["C#: a string that opens with very many quotes", "cs", (n) => `${q(n / 3)}x${q(n / 3 - 1)}x${q(n / 3)}`],
    ["C#: 64 quotes and runs of 63", "cs", (n) => `${q(64)}${`x${q(63)}`.repeat(n / 64)}x${q(64)}`],
    ["C#: holes of 64 braces", "cs", (n) => `${"$".repeat(64)}${q(3)}${`x${"{".repeat(63)}`.repeat(n / 64)}${q(3)}`],
    ["Rust: a raw string with very many '#'", "rs", (n) => `r${"#".repeat(n / 3)}"${`"${"#".repeat(300)}`.repeat(n / 900)}"${"#".repeat(n / 3)}`],
    ["Swift: runs of 63 '#'", "swift", (n) => `${"#".repeat(63)}"`.repeat(n / 64)],
    ["Ruby: lines that begin like the end, with many spaces", "rb", (n) => "x = <<~SQL\n".repeat(n / 22) + `SQL${" ".repeat(190)}x\n`.repeat(n / 390)],
  ];
  for (const [name, ext, make] of SAMPLES) {
    let ms = Infinity;
    for (let i = 0; i < 3 && ms > 500; i++) {
      const t = performance.now();
      lex(`a.${ext}`, make(400_000));
      ms = Math.min(ms, performance.now() - t);
    }
    assert.ok(ms <= 500, `${name}: ${ms.toFixed(0)} ms`);
  }
});

test("guard for blocker 1 (passes on the old code too): raw strings are still read as strings, with one or more marks", async () => {
  const { lex } = await import("./lexer.ts");
  const hidden: [string, string][] = [
    ["cs", 'var a = """no(1) "" no(2)"""; yes(1);'], ["cs", 'var a = $$"""no(1) {no(2)} {{yes(2)}} no(3)"""; yes(1);'], ["cs", 'var a = $@"no(1) ""no(2) {yes(2)}"; yes(1);'], ["cs", 'var a = @$"no(1)"; yes(1);'], ["cs", `var a = ${'"'.repeat(5)}no(1) """" no(2)${'"'.repeat(5)}; yes(1);`],
    ["cs", 'var a = ""; var b = "no(1)"; yes(1);'], ["swift", 'let a = ##"no(1) "# \\#(no(2)) \\##(yes(2))"##; yes(1)'], ["swift", 'let a = #"""\nno(1) "" no(2)\n"""#\nyes(1)'], ["rs", 'let a = r##"no(1) "# no(2)"##; yes(1);'], ["rs", 'let a = br"no(1)"; yes(1);'],
  ];
  for (const [ext, text] of hidden) {
    const { code } = lex(`a.${ext}`, text);
    assert.doesNotMatch(code, /no\(/, text);
    assert.equal((code.match(/yes\(/g) ?? []).length, (text.match(/yes\(/g) ?? []).length, text);
  }
});
