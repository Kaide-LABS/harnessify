// Takes one repair out at a time, on a copy, and runs the tests that should notice. node docs/adapt/raw/join/damage.mjs [how many at once]
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
const root = join(import.meta.dirname, "../../../..");
const C = "src/adapt/collect/", L = "src/adapt/layer/";
const DAMAGES = [
  ["accents end a word again", C + "filter.ts", "\\p{sc=Han}\\p{sc=Hiragana}\\p{sc=Katakana}\\p{sc=Thai}", "\\p{scx=Han}\\p{scx=Hiragana}\\p{scx=Katakana}\\p{scx=Thai}", C + "join.test.ts"],
  ["a label does not take its whole word", C + "filter.ts", "for (const m of found) widen(text, m);", "", C + "join.test.ts"],
  ["listed names only as whole words", C + "filter.ts", "n.length > 3 ||", "", C + "join.test.ts"],
  ["short listed names anywhere", C + "filter.ts", "n.length > 3 ||", "true ||", C + "join.test.ts"],
  ["one round only", C + "filter.ts", "if (ranges.length === 0) return", "if (ranges.length === 0 || round > 1) return", C + "filter.test.ts"],
  ["the brackets of a label may stay alone", C + "filter.ts", "|\\[\\[|\\]\\]/u", "/u", C + "join.test.ts"],
  ["the hook works 80 ms more", C + "hook.ts", "async function work(): Promise<void> {", "async function work(): Promise<void> {\n  for (const t = performance.now(); performance.now() - t < 80; );", C + "switch.test.ts"],
  ["a second folder of records is begun", C + "cli.ts", "if (unnamed(id, path)) throw", "if (false) throw", L + "join.test.ts"],
  ["lost records keep events past their date", C + "cli.ts", "if (anySettings().c?.projects[id] === undefined)", "if (false)", L + "join.test.ts"],
  ["damaged labels count as none", C + "cli.ts", "throw new Problem(UNREAD(id));", "return { drawn: [], labels: {} };", L + "join.test.ts"],
  ["show does not name the source", C + "cli.ts", "` by ${word}`", '""', L + "join.test.ts"],
  ["a ledger that can not be read is taken for empty", L + "mirror-cli.ts", "io.say(unsure ?", "io.say(damaged > 0 ?", L + "join.test.ts"],
  ["unknown blocks are sent", L + "turns.ts", " || tagged(p.raw)", "", L + "join.test.ts"],
  ["forget misses the folder above a hidden repository", L + "forget.ts", " || leads(top, common)", "", L + "join.test.ts"],
];
const one = ([what, file, from, to, tests]) => new Promise((done) => {
  const dir = mkdtempSync(join(tmpdir(), "damage-"));
  for (const f of ["src", "package.json"]) cpSync(join(root, f), join(dir, f), { recursive: true });
  const text = readFileSync(join(dir, file), "utf8");
  if (text.split(from).length !== 2) throw new Error(`not there once: ${what}`);
  writeFileSync(join(dir, file), text.replace(from, () => to));
  const time = tests.endsWith("switch.test.ts");
  const p = spawn(process.execPath, ["--no-warnings", "--test", "--test-reporter=tap", ...(time ? ["--test-name-pattern=the time of each hook"] : []), tests], { cwd: dir, env: { ...process.env, ...(time ? { ADAPT_QUIET: "1" } : {}) } });
  let out = "";
  p.stdout.on("data", (d) => (out += d));
  p.on("close", () => {
    const n = (w) => /\d+/.exec(new RegExp(`^# ${w} \\d+`, "m").exec(out)?.[0] ?? "")?.[0];
    console.log(`${Number(n("fail")) > 0 ? "noticed    " : "NOT NOTICED"}  ${what}: tests ${n("tests")}, pass ${n("pass")}, fail ${n("fail")}`);
    rmSync(dir, { recursive: true, force: true });
    done();
  });
});
// the time alone: beside others a bare Node is slower, and a fixed wait then counts as fewer starts
const timed = (d) => d[4].endsWith("switch.test.ts");
for (const d of DAMAGES.filter(timed)) await one(d);
const todo = DAMAGES.filter((d) => !timed(d));
await Promise.all(Array.from({ length: Number(process.argv[2] ?? Math.max(1, availableParallelism() - 1)) }, async () => {
  for (let d = todo.shift(); d !== undefined; d = todo.shift()) await one(d);
}));
