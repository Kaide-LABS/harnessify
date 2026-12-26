// Deliberate faults, one at a time, in a copy of the sources; each must make a test fail.
//   node --no-warnings damage.mjs REPO_OF_THE_TOOL NEW_WORK_FOLDER
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [tool, work] = process.argv.slice(2);
const FAULTS = [
  ["no rate from the project", "task.ts", "rateOf(files.paths, files.read, facts(s)).rate", "PLAIN.rate"],
  ["the lines that stand for sizes do not follow the rate", "task.ts", "mine.settings = scaled(mine.settings, rate);", ""],
  ["plan --lines at 10 a line again", "task.ts", "size.lines * t.rate", "size.lines * 10"],
  ["packed lines count in full", "rate.ts", "Math.min(units(line), LINE_UNITS)", "units(line)"],
  ["no upper bound", "rate.ts", "Math.min(Math.max(Math.round(measured), start), MOST * start)", "Math.max(Math.round(measured), start)"],
  ["no lower bound", "rate.ts", "Math.max(Math.round(measured), start)", "Math.round(measured)"],
  ["tests and vendored files in the sample", "rate.ts", '&& classOf(path, { ...facts, existed: true }) === "code"', ""],
  ["made files in the sample", "rate.ts", "|| MADE.test(text.slice(0, 500))", ""],
  ["too few lines taken as enough", "rate.ts", "lines >= FEWEST.lines", "lines >= 1"],
  ["everything over the line passes", "budget.ts", "total <= marginOf(t, t.refuse_above))", "total <= 100 * t.refuse_above)"],
  ["far over is let in too", "budget.ts", "total <= t.refuse_above * (1 + s.cut_up_to)", "true"],
  ["the same file is refused again", "budget.ts", "if (again || ", "if ("],
  ["requests to cut are not counted", "budget.ts", "t.refusals + t.cuts < s.max_refusals", "t.refusals < s.max_refusals"],
  ["what was to be cut is not sent back", "budget.ts", "above(most(t.send_back_above))", "above(t.send_back_above) && own > 3 * (t.refuse_above ?? 0)"],
  ["the agent is not told of the cut", "hook.ts", 'if (decision === "allow") return text === "" ? null : says({ additionalContext: text });', 'if (decision === "allow") return null;'],
];
let missed = 0;
for (const [i, [what, file, from, to]] of FAULTS.entries()) {
  const dir = join(work, String(i));
  mkdirSync(dir, { recursive: true });
  cpSync(join(tool, "src"), join(dir, "src"), { recursive: true });
  cpSync(join(tool, "package.json"), join(dir, "package.json"));
  const path = join(dir, "src/limit", file);
  const text = readFileSync(path, "utf8");
  if (!text.includes(from)) throw new Error(`${what}: not found`);
  writeFileSync(path, text.replace(from, () => to));
  const run = (name) => spawnSync(process.execPath, ["--no-warnings", "--test", "--test-reporter=tap", join(dir, "src/limit", name)], { encoding: "utf8", cwd: dir });
  let noticed = null;
  for (const name of ["rate.test.ts", "budget.test.ts", "hook.test.ts"]) {
    const r = run(name);
    if (r.status !== 0) {
      noticed = `${name}: ${/^not ok \d+ - (.*)$/m.exec(r.stdout)?.[1]}`;
      break;
    }
  }
  if (noticed === null) missed++;
  console.log(`${noticed === null ? "NOT NOTICED" : "noticed"} | ${what} | ${noticed ?? ""}`);
}
console.log(`${FAULTS.length} faults, ${missed} not noticed`);
