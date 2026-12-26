// The stop above the line and the rate, second repair (docs/writing-limit/STOP_FIX.md). One test or more for each point of the review.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, readFileSync, readdirSync } from "node:fs";
import { delimiter, join } from "node:path";
import { admit, marginOf, plan } from "./budget.ts";
import { rateOf } from "./rate.ts";
import { DEFAULTS, loadTask, locked, newTask, saveTask } from "./state.ts";
import type { Task } from "./state.ts";
import { ROOT, desk, put, tmp } from "./testkit.ts";
import type { Desk, Files } from "./testkit.ts";

/** A line of `n` units, and `lines` of them. */
const code = (n: number, lines: number): string => Array.from({ length: lines }, (_, i) => `v${i}${" +a".repeat((n - 1) / 2)}`).join("\n");
const project = (units: number, count: number, name = (i: number) => `src/f${i}.ts`, lines = 100): Record<string, string> => Object.fromEntries(Array.from({ length: count }, (_, i) => [name(i), code(units, lines)]));
const of = (files: Record<string, string>) => rateOf(Object.keys(files), (path) => files[path] ?? null);
const PLAIN_UNITS = (n: number): string => Array.from({ length: n / 5 }, (_, i) => `let v${i} = ${i};\n`).join("");

const shipped = { refuse_at: "estimate", plan_above: 1500, margin: 0.25, cut_up_to: 0.5 };
const hook = (d: Desk, event: string, more: object = {}, env: NodeJS.ProcessEnv = {}) => {
  const r = spawnSync(process.execPath, ["--no-warnings", join(ROOT, "src/limit/hook.ts")], { input: JSON.stringify({ session_id: "s", cwd: d.dir, hook_event_name: event, ...more }), encoding: "utf8", env: { ...d.env, ...env }, cwd: d.dir });
  return r.stdout === "" ? null : JSON.parse(r.stdout);
};
const write = (d: Desk, name: string, content: string) => hook(d, "PreToolUse", { tool_name: "Write", tool_input: { file_path: join(d.dir, name), content } })?.hookSpecificOutput;
const hfy = (d: Desk, ...args: string[]) => spawnSync(process.execPath, ["--no-warnings", join(ROOT, "src/limit/cli.ts"), ...args], { cwd: d.dir, encoding: "utf8", env: { ...d.env, CLAUDE_CODE_SESSION_ID: "s" } });
const tasks = (d: Desk): any[] => readdirSync(join(d.records(), "tasks")).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(join(d.records(), "tasks", f), "utf8")));

/** A task with a line of 2,000 units, and a write that is carried out when it is let in, as the hook keeps the count. */
const job = (): { t: Task; add(units: number): string } => {
  const t = newTask("t", DEFAULTS);
  plan(t, 2000, "feature", "agent");
  assert.equal(t.refuse_above, 2000);
  assert.equal(marginOf(t, 2000), 2500);
  let counted = 0;
  return {
    t,
    add(units) {
      t.counted = counted;
      const { decision } = admit(t, units);
      if (decision !== "refuse") counted += units;
      return decision;
    },
  };
};

test("1: requests to cut do not use up the stop", () => {
  const a = job();
  assert.deepEqual([a.add(1950), a.add(700), a.add(5), a.add(5), a.add(100_000)], ["allow", "allow", "allow", "allow", "refuse"]);
});

test("1: small writes that are refused do not use up the stop for a large one, and are not refused for ever", () => {
  const a = job();
  a.add(2900);
  assert.deepEqual([a.add(200), a.add(200), a.add(200), a.add(200)], ["refuse", "refuse", "refuse", "allow"]);
  assert.deepEqual([a.add(100_000), a.add(100_000), a.add(100_000), a.add(100_000)], ["refuse", "refuse", "refuse", "allow"]);
});

test("2: the same huge file sent again is refused again, with a plan or with other content", () => {
  const d = desk(undefined, shipped);
  hook(d, "UserPromptSubmit");
  assert.equal(write(d, "big.ts", PLAIN_UNITS(100_000)).permissionDecision, "deny"); // asks for a plan
  hfy(d, "plan", "--lines", "200");
  assert.equal(write(d, "big.ts", PLAIN_UNITS(100_000))?.permissionDecision, "deny");
  assert.equal(write(d, "big.ts", PLAIN_UNITS(100_000))?.permissionDecision, "deny");
  assert.equal(write(d, "big.ts", PLAIN_UNITS(50_000))?.permissionDecision, "deny");
});

test("3: other people's folders and tables of data say nothing of the rate", () => {
  const own = project(9, 6);
  for (const folder of ["external", "deps", "Pods", "3rdparty", "bower_components", "dist"]) assert.equal(of({ ...own, ...project(29, 20, (i) => `${folder}/x/m${i}.ts`) }).measured, 9, folder);
  const table = Array.from({ length: 300 }, (_, i) => `  { code: "c${i}", name: "Name ${i}", dial: ${i}, lat: ${i}.5, lon: -${i}.25, zone: "z" },`).join("\n");
  const tables = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`src/table${i}.ts`, `export const T${i} = [\n${table}\n];\n`]));
  assert.equal(of({ ...own, ...tables }).measured, 9);
});

test("4: a large project is sampled from all of it, not from the front of the alphabet", () => {
  const files = { ...project(29, 100, (i) => `a/f${i}.ts`, 300), ...project(11, 100, (i) => `z/f${i}.ts`, 300) };
  const { measured } = of(files);
  assert.ok(measured > 18 && measured < 22, String(measured));
});

test("5: the language is the one with the most lines, not the most files", () => {
  const got = of({ ...project(9, 12, (i) => `web/w${i}.js`, 2), ...project(21, 10, (i) => `app/m${i}.py`) });
  assert.deepEqual([got.language, got.rate], ["Python", 21]);
});

test("6: a later job of the same session does not take a higher rate from what was written since", () => {
  const d = desk(project(9, 8) as Files, shipped);
  hook(d, "UserPromptSubmit");
  write(d, "a.ts", "let a = 1;\n");
  put(d.dir, { "a.ts": PLAIN_UNITS(100), ...(project(59, 40, (i) => `src/dense${i}.ts`) as Files) });
  hook(d, "Stop", { background_tasks: [] }); // sent back once
  hook(d, "Stop", { background_tasks: [] });
  write(d, "b.ts", "let b = 1;\n");
  assert.deepEqual(tasks(d).map((t) => t.rate), [10, 10]);
});

test("7: a job that was open during the update is still sent back, and its lines are numbers", () => {
  const d = desk(undefined, shipped);
  hook(d, "UserPromptSubmit");
  hfy(d, "plan", "--units", "2000");
  locked(d.records(), (box) => {
    const t = loadTask(box, "s.1") as unknown as Record<string, any>;
    for (const key of ["rate", "cuts", "remarked", "refused", "small_refusals"]) delete t[key];
    for (const key of ["margin", "cut_up_to"]) delete t.settings[key];
    saveTask(box, t as unknown as Task);
  });
  put(d.dir, { "b.ts": PLAIN_UNITS(6000) });
  assert.match(hfy(d, "status").stdout, /refused above 2,000/);
  assert.match(hook(d, "Stop", { background_tasks: [] })?.hookSpecificOutput?.additionalContext ?? "", /^Size check:/);
});

test("8: the guide says up to where a write without a plan goes through", () => {
  const lines = Math.round((DEFAULTS.plan_above * (1 + DEFAULTS.margin)) / 10);
  assert.equal(lines, 188);
  assert.match(readFileSync(join(ROOT, "docs/writing-limit/USE.md"), "utf8"), /without a plan[^.]*about 190 lines/);
});

test("9: Scala, Dart, Lua and Elixir are measured like the others", () => {
  for (const [ext, language] of [["scala", "Scala"], ["dart", "Dart"], ["lua", "Lua"], ["ex", "Elixir"]]) {
    const got = of(project(21, 6, (i) => `lib/m${i}.${ext}`));
    assert.deepEqual([got.language, got.rate], [language, 21]);
  }
});

test("9: a rate that could not be taken is said", { skip: process.platform === "win32" }, () => {
  const real = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
  const bin = tmp();
  // The list of the files for the rate fails; every other call of git works.
  put(bin, { git: `#!/bin/sh\ncase "$*" in *"ls-files -z --cached --others"*) exit 1;; esac\nexec '${real}' "$@"\n` });
  chmodSync(join(bin, "git"), 0o755);
  const d = desk(project(21, 6) as Files, shipped);
  hook(d, "UserPromptSubmit", {}, { PATH: `${bin}${delimiter}${process.env.PATH}` });
  assert.deepEqual([tasks(d)[0].rate, tasks(d)[0].notes.includes("rate-unmeasured")], [10, true]);
  put(d.dir, { "b.ts": PLAIN_UNITS(100) });
  assert.match(hook(d, "Stop", { background_tasks: [] }).systemMessage, /could not be measured/);
});
