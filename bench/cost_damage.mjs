// Damages `hfy cost`, one way at a time, in a copy, and checks that the tests notice each one.
// Run from the repository: node bench/cost_damage.mjs
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const DAMAGES = [
  ["the first usage of an answer counts, not the last", "records.js", "req.usage = usage;", "req.usage ??= usage;"],
  ["a resumed session counts old messages again", "records.js", "const first = owned.get(req.id);", "const first = undefined;"],
  ["long prompts are not dearer", "prices.js", "? p.longTimes : 1", "? 1 : 1"],
  ["a model without price gets a guessed one", "prices.js", "data.models[baseName(model)] : undefined", 'data.models[baseName(model)] : data.models["claude-opus-5-6"]'],
  ["a half-written last line counts as broken", "records.js", "if (ended) file.broken++;", "if (ended || !ended) file.broken++;"],
  ["a clock going backwards looks like a long pause", "walk.js", "const gap = Math.max(0, since);", "const gap = Math.abs(since);"],
  ["a pause over one hour starts at six minutes", "walk.js", 'gap > 3600 ? "Pause1h"', 'gap > 360 ? "Pause1h"'],
  ["one cheap read too many is allowed", "owner.js", "pays: 3 }", "pays: 4 }"],
  ["a helper's work is never done again", "owner.js", "was * (1 - c.redo)", "was * 1"],
  ["a project name is shown instead of a random label", "report.js", "labels.set(project, `P-${randomBytes(4).toString(\"hex\")}`)", "labels.set(project, project)"],
  ["a tool result is counted twice", "records.js", "|| answered.has(b.tool_use_id)", ""],
  ["a picture is counted by the length of its data", "blocks.js", "export function pictureTokens(data) {", "export function pictureTokens(data) {\n  return String(data).length / 4;"],
  ["a PDF is counted by the length of its data", "blocks.js", "export function pdfTokens(data) {", "export function pdfTokens(data) {\n  return String(data).length / 4;"],
  ["a file without a media type is counted by the length of its data", "blocks.js", ": v.blob;", ": undefined;"],
  ["the helper takes a break away", "owner.js", "- ask - wait.main -", "- ask -"],
  ["the helper's own breaks are free", "owner.js", "waits * size *", "0 * size *"],
  ["the notes of a failed try are free", "owner.js", "(1 - c.notes - c.fails) * code", "(1 - c.notes) * (1 - c.fails) * code"],
  ["seeing a failed try needs no request", "owner.js", "c.fails * s.p.read", "0 * s.p.read"],
  ["an easy job stays easy after a hard message", "replays.js", "else if (s.req.person) easy = easy && simple;", ""],
  ["the shortening reads a conversation that is gone", "replays.js", "warm ? s.p.read : s.writePrice", "s.p.read"],
  ["a restart is charged on a shortened request", "replays.js", "!s.shortened && size", "size"],
  ["the typist counts again what the helper removed", "owner.js", "h.share * (carried(s, h.off + left.get(s)) - carried(s, h.off))", "smaller"],
  ["a re-store within the hour is a break", "walk.js", "gap > 300 && life !== 3600", "gap > 300"],
  ["reads in a break that cost nothing are free", "owner.js", "!good && s.prev !== null && s.gap >= EVERY", "false"],
  ["shares are given for a small priced rest", "report.js", "UNPRICED_LIMIT = 0.05", "UNPRICED_LIMIT = 1"],
  ["a result takes out more than the conversation grew", "walk.js", "Math.min(own, grew)", "own"],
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
  const noticed = spawnSync(process.execPath, ["--no-warnings", "--test", "src/cost.test.ts", "src/cost.repair.test.ts"], { cwd: copy }).status !== 0;
  console.log(`${noticed ? "noticed" : "MISSED "}  ${name}`);
  if (!noticed) missed++;
  rmSync(copy, { recursive: true, force: true });
}
console.log(`${DAMAGES.length - missed} of ${DAMAGES.length} noticed`);
process.exitCode = missed === 0 ? 0 : 1;
