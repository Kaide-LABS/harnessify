// Damages `hfy cost` in ten ways, one at a time, in a copy, and checks that the tests notice each one.
// Run from the repository: node bench/cost_damage.mjs
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const DAMAGES = [
  ["the first usage of an answer counts, not the last", "records.js", "req.usage = usage;", "req.usage ??= usage;"],
  ["a resumed session counts old messages again", "records.js", "const first = owned.get(req.id);", "const first = undefined;"],
  ["long prompts are not dearer", "prices.js", "? p.longTimes : 1", "? 1 : 1"],
  ["a model without price gets a guessed one", "prices.js", "data.models[baseName(model)];", 'data.models[baseName(model)] ?? data.models["claude-opus-5-6"];'],
  ["a half-written last line counts as broken", "records.js", "if (ended) file.broken++;", "if (ended || !ended) file.broken++;"],
  ["a clock going backwards looks like a long pause", "walk.js", "const gap = Math.max(0, since);", "const gap = Math.abs(since);"],
  ["a pause over one hour starts at six minutes", "walk.js", 'gap > 3600 ? "Pause1h"', 'gap > 360 ? "Pause1h"'],
  ["one cheap read too many is allowed", "owner.js", "likely: 3, good", "likely: 4, good"],
  ["a helper's work is never done again", "owner.js", "was * (1 - c.redo)", "was * 1"],
  ["a project name is shown instead of a random label", "report.js", "labels.set(project, `P-${randomBytes(4).toString(\"hex\")}`)", "labels.set(project, project)"],
];

let missed = 0;
for (const [name, file, from, to] of DAMAGES) {
  const copy = mkdtempSync(join(tmpdir(), "hfy-damage-"));
  cpSync("src", join(copy, "src"), { recursive: true });
  cpSync("package.json", join(copy, "package.json"));
  const path = join(copy, "src", "cost", file);
  const source = readFileSync(path, "utf8");
  if (!source.includes(from)) throw new Error(`damage "${name}" no longer fits the source`);
  writeFileSync(path, source.replace(from, to));
  const noticed = spawnSync(process.execPath, ["--no-warnings", "--test", "src/cost.test.ts"], { cwd: copy }).status !== 0;
  console.log(`${noticed ? "noticed" : "MISSED "}  ${name}`);
  if (!noticed) missed++;
  rmSync(copy, { recursive: true, force: true });
}
console.log(`${DAMAGES.length - missed} of ${DAMAGES.length} noticed`);
process.exitCode = missed === 0 ? 0 : 1;
