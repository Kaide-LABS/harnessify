// What Claude is told: the list, the two texts, and the hook as Claude Code starts it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, tmp } from "../limit/testkit.ts";
import { COUNTED, HELD, LEAN, note, reminder, sentence } from "./list.mjs";

const run = (input: unknown, tools: readonly string[] = LEAN, root = ROOT, env: NodeJS.ProcessEnv = {}) =>
  spawnSync(process.execPath, ["--no-warnings", join(root, "bin/lean-hook.mjs"), "hfy-lean", "id-0123456789abcdef", tools.join(",")], { input: typeof input === "string" ? input : JSON.stringify(input), encoding: "utf8", env: { ...process.env, ...env } });
const typed = (prompt: string, tools?: readonly string[], more: object = {}, env = {}): string => run({ hook_event_name: "UserPromptSubmit", prompt, cwd: ROOT, ...more }, tools, ROOT, env).stdout;

test("the list holds the 13 tools of the plan and none that must never go off", () => {
  assert.deepEqual(LEAN, ["CronCreate", "CronDelete", "CronList", "EnterWorktree", "ExitWorktree", "Monitor", "NotebookEdit", "PushNotification", "RemoteTrigger", "ReportFindings", "ScheduleWakeup", "SendMessage", "Workflow"]);
  assert.ok(HELD.every((t) => LEAN.includes(t)));
  const never = ["Read", "Edit", "Write", "Bash", "BashOutput", "KillShell", "PowerShell", "Agent", "Task", "ToolSearch", "Skill", "TodoWrite", "TaskCreate", "TaskGet", "TaskList", "TaskUpdate", "TaskStop", "TaskOutput", "EnterPlanMode", "ExitPlanMode", "AskUserQuestion", "WebFetch", "WebSearch", "Grep", "Glob"];
  assert.deepEqual(LEAN.filter((t) => never.includes(t) || t.startsWith("mcp__")), []);
});

test("at the start of a session: the tools and the sentence, under 400 characters, also from a path with spaces", () => {
  const other = join(tmp(), "my tools ü");
  mkdirSync(join(other, "src/lean"), { recursive: true });
  cpSync(join(ROOT, "bin/lean-hook.mjs"), join(other, "bin/lean-hook.mjs"));
  cpSync(join(ROOT, "src/lean/list.mjs"), join(other, "src/lean/list.mjs"));
  for (const root of [ROOT, other]) {
    const r = run({ hook_event_name: "SessionStart", source: "startup" }, LEAN, root);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, note(LEAN));
    assert.ok(r.stdout.length < 400, `${r.stdout.length}`);
    for (const t of LEAN) assert.ok(r.stdout.includes(t));
    assert.ok(r.stdout.includes("Harnessify lean has switched off <tool>. Type: hfy lean allow <tool>, then start a new session."));
  }
  assert.equal([...note(LEAN).matchAll(COUNTED)].length, 0, "our own note is not counted as a miss");
  for (const t of LEAN) assert.deepEqual([...sentence(t).matchAll(COUNTED)].map((m) => m[1]), [t]);
});

test("with a message: only when it needs a tool that is off", () => {
  assert.equal(typed("/loop check the deploy"), reminder("ScheduleWakeup"));
  assert.equal(typed("/loop 5m check the deploy"), reminder("CronCreate"));
  assert.equal(typed("/loop 5m check the deploy", ["ScheduleWakeup", "Workflow"]), "", "a timetable needs only CronCreate, which is on");
  for (const p of ["ultracode fix it", "Use a workflow to review this", "run the review workflow"]) assert.equal(typed(p), reminder("Workflow"), p);
  for (const p of ["fix the loop in a.js", "look at our GitHub workflow", "run the CI workflow", "/code-review high", "the workflow of our users is slow", ""]) assert.equal(typed(p), "", p);
  assert.equal(typed("ultracode fix it", ["ScheduleWakeup"]), "");
  assert.ok(reminder("PushNotification").length < 400);
});

test("a saved workflow is known by its name, in the project and in the person's own folder", () => {
  const dir = tmp();
  mkdirSync(join(dir, ".claude/workflows"), { recursive: true });
  writeFileSync(join(dir, ".claude/workflows/ship.js"), "");
  assert.equal(typed("/ship it", LEAN, { cwd: dir }), reminder("Workflow"));
  assert.equal(typed("/other it", LEAN, { cwd: dir }), "");
  assert.equal(typed("/ship it", LEAN, {}, { CLAUDE_CONFIG_DIR: join(dir, ".claude") }), reminder("Workflow"));
});

test("nonsense, another event or a foreign tool name: silence and exit 0", () => {
  for (const input of ["", "{", "null", { hook_event_name: "Stop" }]) {
    const r = run(input);
    assert.deepEqual([r.status, r.stdout, r.stderr], [0, "", ""]);
  }
  assert.equal(run({ hook_event_name: "SessionStart" }, ["Bash", "x; rm"]).stdout, "");
});
