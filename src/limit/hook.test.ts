// The hook program with the inputs Claude Code 2.1.358 sends (recorded, cut to the fields that are read): R-E3, R-E5, R-E7, R-S1, R-S11 and R-H5 of
// docs/writing-limit/SPEC.md section 10, failures, and what a project might plant. In Claude Code itself: claude.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { capOf, rule } from "./budget.ts";
import { DEFAULTS, locked, newTask, saveTask } from "./state.ts";
import { at, host, latest, start, status, write } from "./task.ts";
import { ROOT, commit, desk, git, print, put, random, repo, tmp } from "./testkit.ts";
import type { Desk } from "./testkit.ts";

const HOOK = join(ROOT, "src/limit/hook.ts");
const SESSION = "937fcda7-2ae2-41d8-8ad2-53158f1c2f5e";
const usual = { refuse_at: "estimate", plan_above: 1500 };
const units = (n: number, tag = "v"): string => Array.from({ length: n / 5 }, (_, i) => `let ${tag}${i} = ${i};\n`).join("");

type Said = { systemMessage?: string; hookSpecificOutput?: { hookEventName: string; additionalContext?: string; permissionDecision?: string; permissionDecisionReason?: string } } | null;
const raw = (d: Desk, input: string, env: NodeJS.ProcessEnv = d.env) => spawnSync(process.execPath, ["--no-warnings", HOOK], { input, encoding: "utf8", env, cwd: d.dir });
function send(d: Desk, event: string, more: object = {}, session = SESSION, env = d.env): Said {
  const r = raw(d, JSON.stringify({ session_id: session, transcript_path: "/none.jsonl", cwd: d.dir, permission_mode: "default", hook_event_name: event, ...more }), env);
  assert.deepEqual([r.status, r.stderr], [0, ""]);
  return r.stdout === "" ? null : JSON.parse(r.stdout);
}
const prompt = (d: Desk, session = SESSION): Said => send(d, "UserPromptSubmit", { prompt: "do it" }, session);
const stop = (d: Desk, more: object = { background_tasks: [] }): Said => send(d, "Stop", { stop_hook_active: false, last_assistant_message: "ready", ...more });
const tool = (d: Desk, name: string, tool_input: object, session = SESSION): Said => send(d, "PreToolUse", { tool_name: name, tool_input, tool_use_id: "toolu_1" }, session);
/** Asks as Claude Code does, and writes if it may. */
function writes(d: Desk, name: string, content: string): string {
  const said = tool(d, "Write", { file_path: join(d.dir, name), content })?.hookSpecificOutput;
  assert.ok([undefined, "deny"].includes(said?.permissionDecision));
  if (said === undefined) put(d.dir, { [name]: content });
  return said?.permissionDecisionReason ?? "";
}
const plan = (d: Desk, n: number, session = SESSION): string =>
  spawnSync(process.execPath, ["--no-warnings", join(ROOT, "src/limit/cli.ts"), "plan", "--units", String(n)], { cwd: d.dir, encoding: "utf8", env: { ...d.env, CLAUDE_CODE_SESSION_ID: session } }).stdout;
const tasks = (d: Desk): any[] => readdirSync(join(d.records(), "tasks")).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(join(d.records(), "tasks", f), "utf8")));
const ledger = (d: Desk): any[] => readFileSync(join(d.records(), "ledger.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));

test("R-S1, R-H5: where the limit is off, and for input that is none, nothing is said and nothing written", () => {
  const d = desk();
  d.env.HFY_LIMIT = "";
  for (const event of ["UserPromptSubmit", "SessionStart", "PreToolUse", "Stop", "SubagentStop", "SessionEnd", "Unknown"])
    assert.equal(send(d, event, { source: "compact", tool_name: "Write", tool_input: { file_path: join(d.dir, "b.ts"), content: units(9000) } }), null);
  assert.equal(tool(d, "Bash", { command: "hfy-limit status" }), null);
  d.env.HFY_LIMIT = "1";
  for (const input of ["", "no JSON", "null", "[]", '{"hook_event_name":"Stop"}', JSON.stringify({ session_id: "s", cwd: join(d.dir, "gone"), hook_event_name: "UserPromptSubmit" })]) {
    const r = raw(d, input);
    assert.deepEqual([r.status, r.stdout, r.stderr], [0, "", ""], input);
  }
  assert.deepEqual(readdirSync(d.home), ["config"]);
});

test("only our own commands, alone in the line, need no question to the person", () => {
  const d = desk();
  const asks = (command: string): string | undefined => tool(d, "Bash", { command })?.hookSpecificOutput?.permissionDecision;
  for (const command of ["hfy-limit plan --units 4000 --kind feature", "hfy-limit status", 'hfy-limit except --reason "the old form must be read, too"']) assert.equal(asks(command), "allow", command);
  for (const command of ["hfy-limit off", "hfy-limit raise --units 9 --reason x", "hfy-limit close", "hfy-limit plan --units 1; rm -rf x", "hfy-limit status && ls", "hfy-limit status | sh", "hfy-limit status > a.ts", "hfy-limit plan --units $(id)", "hfy-limit status\nrm x", "hfy-limit status x\nid", "hfy-limit status --json\n id", "hfy-limit status & x", "hfy-limit statusx", "x hfy-limit status"])
    assert.equal(asks(command), undefined, command);
});

test("before our command stands only a blank of the shell: with any other sign the path put in would lie below the project", () => {
  const d = desk();
  const said = (command: string): any => tool(d, "Bash", { command })?.hookSpecificOutput;
  for (const blank of ["", " ", "\t", "\n", " \t\n "]) assert.ok(said(`${blank}hfy-limit status`).updatedInput.command.startsWith(`${blank}'`), JSON.stringify(blank));
  for (const other of ["\u00a0", "\u2003", "\u3000", "\ufeff", "\u2028", "\u0085", "\u200b", "\v", "\f", "\r", " \u00a0", "\u00a0 "]) assert.equal(said(`${other}hfy-limit status`), undefined, JSON.stringify(other));
});

test("no command without a question makes the shell look into a folder, of this computer or of another", () => {
  const d = desk();
  const share = ["//server/share/*", "//server/share/?", "//server/share/[a-z]", "~", "~other/x", "a:~/x", "//server/{a,b}", "//server/{a..c}", "\\\\server\\share\\*", "\\\\server\\share", "C:\\*", "//server/@(a)", "/etc/host*"];
  for (const start of ["hfy-limit status ", "hfy-limit plan --lines ", "hfy-limit plan --lines=5 --kind=", "hfy-limit except --reason ", 'hfy-limit replan --lines 5 --reason "it is" '])
    for (const s of share) assert.equal(tool(d, "Bash", { command: start + s }), null, start + s);
});

test("at the start of a session our command comes first on the path of its shell; elsewhere nothing is written", () => {
  const d = desk(undefined, usual);
  const file = join(d.home, "session.sh");
  d.env.CLAUDE_ENV_FILE = file;
  put(d.home, { "session.sh": "export THEIRS=1\n" });
  const begin = (source: string, env = d.env): Said => send(d, "SessionStart", { source }, SESSION, env);
  begin("startup", { ...d.env, HFY_LIMIT: "0" });
  assert.equal(readFileSync(file, "utf8"), "export THEIRS=1\n");
  for (const source of ["startup", "resume", "clear"]) assert.equal(begin(source), null, source);
  const bin = join(ROOT, "src/bin").replaceAll("\\", "/").replace(/^([A-Z]):/, (_, drive: string) => `/${drive.toLowerCase()}`);
  assert.equal(readFileSync(file, "utf8"), `export THEIRS=1\nexport PATH='${bin}':"$PATH"\n`); // once
  assert.equal(begin("startup", { ...d.env, CLAUDE_ENV_FILE: undefined }), null);
  // After compaction the text comes as well.
  assert.match(begin("compact")?.hookSpecificOutput?.additionalContext ?? "", /measures/);
});

test("R-S11: the life of a task: goes on after an interruption, a question or a wait for agents; ends with finished work or the session", () => {
  const d = desk(undefined, usual);
  assert.match(prompt(d)?.hookSpecificOutput?.additionalContext as string, /^The person you work for measures the code each request adds/);
  assert.equal(prompt(d), null); // interrupted: the same task
  assert.equal(tasks(d).length, 1);
  assert.match(plan(d, 3000), /^Budget: 1,500 units/);
  assert.equal(stop(d), null); // it asks something; the plan stands
  put(d.dir, { "b.ts": units(1000) });
  assert.equal(stop(d, { background_tasks: [{ id: "1", type: "subagent", status: "running" }] }), null);
  assert.equal(prompt(d), null);
  assert.deepEqual(tasks(d).map((t) => [t.task, t.closed, t.agent]), [[`${SESSION}.1`, false, "claude-code"]]);
  assert.match(stop(d, { background_tasks: [{ id: "2", type: "shell", status: "running" }] })?.systemMessage as string, /^hfy-limit: 1,000 units of code/);
  assert.equal(prompt(d), null); // the next task; its first text was said before
  assert.equal(stop(d), null); // nothing written: nothing to say
  prompt(d);
  put(d.dir, { "b.ts": units(1200) });
  assert.equal(send(d, "SessionEnd", { reason: "other" }), null);
  assert.deepEqual(ledger(d).map((l) => [l.task.split(".")[1], l.counted]), [["1", 1000], ["2", 0], ["3", 200]]);
  assert.equal(prompt(d), null); // the same session taken up again
  assert.equal(tasks(d).at(-1).task, `${SESSION}.4`);
});

test("after compaction the texts come again, with the budget if there is one, and never where nothing is limited", () => {
  const d = desk(undefined, usual);
  const compact = (): string => send(d, "SessionStart", { source: "compact" })?.hookSpecificOutput?.additionalContext ?? "";
  prompt(d);
  assert.match(compact(), /^The person you work for measures/);
  plan(d, 3000);
  assert.match(compact(), /^Size plan of the current task: budget 1,500 .* The line is 3,000 units, about 300 lines: do not write past it\.\nThe person you work for measures/);
  send(d, "UserPromptSubmit", {}, "another-session");
  assert.equal(compact(), "");
  const shown = desk(undefined, { mode: "show" });
  assert.equal(prompt(shown), null);
  assert.equal(send(shown, "SessionStart", { source: "compact" }), null);
});

test("writes are added up without a count until they reach the line; then the files decide, also for code the shell wrote", () => {
  const d = desk(undefined, usual);
  prompt(d);
  plan(d, 3000);
  assert.deepEqual([writes(d, "b.ts", units(1000)), writes(d, "c.ts", units(1000, "c")), tasks(d)[0].most, tasks(d)[0].counted], ["", "", 2000, null]);
  // Taken back again: the sum knows nothing of it, the files do.
  put(d.dir, { "c.ts": null });
  assert.deepEqual([writes(d, "e.ts", units(1500, "e")), tasks(d)[0].most], ["", 2500]);
  put(d.dir, { "shell.ts": units(1000, "s") });
  assert.equal(writes(d, "f.ts", units(100, "f")), ""); // not seen yet
  assert.match(writes(d, "g.ts", units(500, "g")), /It would add 500 units to 3,600, about 110 lines \(1,100 units\) over\. Budget 1,500; refused above 3,000\./);
  assert.equal(tasks(d)[0].most, 3600); // what was refused is not in the sum
  // Removing is never refused, nor is code that git ignores, a test, or a file of another place.
  assert.equal(writes(d, "e.ts", units(100, "e")), "");
  put(d.dir, { ".gitignore": "/out/\n" });
  mkdirSync(join(d.dir, "nested"));
  git(join(d.dir, "nested"), "init", "-q");
  for (const name of ["out/x.ts", "a.test.ts", "notes.md", "nested/x.ts"]) assert.equal(writes(d, name, units(9000, "x")), "", name);
  assert.equal(tool(d, "Write", { file_path: join(d.home, "x.ts"), content: units(9000) }), null);
});

test("R-E7: what a write is thought to add is what the files show after it", () => {
  const d = desk({ "a.ts": units(200, "a"), "b.py": "# one two\ndef f():\n    return 1\n".repeat(9), "c.test.ts": units(50), "crlf.ts": units(100, "r").replaceAll("\n", "\r\n") }, { ...usual, max_refusals: 0 });
  Object.assign(process.env, d.env);
  host.here = true;
  const a = { ...(at(d.dir) as NonNullable<ReturnType<typeof at>>), id: `${SESSION}.1` };
  start(a, { units: 1, kind: "feature" }, "claude-code");
  // Above the line from the first write on, so every later one is counted in full.
  write(a, join(d.dir, "big.ts"), () => units(2000, "big"));
  put(d.dir, { "big.ts": units(2000, "big") });
  const rnd = random(5);
  let compared = 0;
  for (let i = 0; i < 150; i++) {
    const name = ["a.ts", "b.py", "c.test.ts", "crlf.ts", "n/new.ts", "package.json"][rnd(6)] as string;
    const path = join(d.dir, name);
    const old = existsSync(path) ? readFileSync(path, "utf8").replaceAll("\r\n", "\n") : "";
    const line = (): string => ["// some words here\n", `call_${rnd(40)}(${rnd(9)});\n`, `let a${rnd(40)} = ${rnd(40)};\n`][rnd(3)] as string;
    const lines = old.split("\n");
    lines.splice(rnd(lines.length + 1), rnd(4), ...Array.from({ length: rnd(4) }, () => line().trim()));
    const next = name === "package.json" ? JSON.stringify({ dependencies: Object.fromEntries(Array.from({ length: rnd(4) }, (_, k) => [`p${k}`, "1"])) }, null, 1) : lines.join("\n");
    assert.notEqual(write(a, path, () => next).decision, "refuse");
    const thought = (latest(a, SESSION) as { most: number }).most;
    put(d.dir, { [name]: next });
    const { counted } = status(a).json as { counted: number };
    // A write that takes away is let through; only the fall is not kept.
    assert.ok(thought >= counted, `${i} ${name}: ${thought} ${counted}`);
    if (thought === counted) compared++;
  }
  assert.ok(compared > 60, String(compared));
});

test("R-E3, R-B4 with hooks: a write that only takes away passes far above the line, and a small plan does not open a large budget", () => {
  const d = desk(undefined, usual);
  prompt(d);
  plan(d, 299);
  const line = rule(capOf(299, "feature", DEFAULTS), DEFAULTS).refuse_above;
  assert.equal(writes(d, "b.ts", units(line)), "");
  assert.match(writes(d, "c.ts", units(5, "c")), /Budget 300; refused above 1,500/);
  put(d.dir, { "b.ts": units(4500) });
  assert.equal(writes(d, "b.ts", units(2000)), "");
  const edit = tool(d, "Edit", { file_path: join(d.dir, "b.ts"), old_string: "let v0 = 0;\n", new_string: "let $& = 0;\nlet w = 1;\n", replace_all: false });
  assert.match(edit?.hookSpecificOutput?.permissionDecisionReason as string, /It would add 6 units to 2,000/);
  assert.equal(tool(d, "Edit", { file_path: join(d.dir, "b.ts"), old_string: "not there", new_string: units(5000) }), null);
  // Claude Code gives the text of an edit with plain line ends, whatever the file has.
  put(d.dir, { "crlf.ts": "a();\r\nb();\r\n" });
  assert.match(tool(d, "Edit", { file_path: join(d.dir, "crlf.ts"), old_string: "a();\nb();\n", new_string: units(100, "z") })?.hookSpecificOutput?.permissionDecisionReason ?? "", /It would add/);
});

test("with after_refusals ask, the write after the last refusal is put to the person", () => {
  const d = desk(undefined, { ...usual, max_refusals: 0, after_refusals: "ask" });
  prompt(d);
  plan(d, 1000);
  const said = tool(d, "Write", { file_path: join(d.dir, "b.ts"), content: units(2000) })?.hookSpecificOutput;
  assert.deepEqual([said?.permissionDecision, said?.permissionDecisionReason], ["ask", "hfy-limit: this write takes the task to 2,000 units of code (budget 750, estimate 1,000). Allow it?"]);
});

test("the task of a session: another cannot plan for it or close it, and neither can its agent close it", () => {
  const d = desk(undefined, usual);
  prompt(d);
  prompt(d, "other");
  assert.match(plan(d, 3000), /Nothing is limited/);
  assert.match(plan(d, 2000, "other"), /Nothing is limited/);
  assert.deepEqual(tasks(d).map((t) => [t.task, t.plan.units]), [[`${SESSION}.1`, 3000], ["other.1", 2000]]);
  assert.equal(plan(d, 5, "third"), "");
  send(d, "SessionEnd", { reason: "clear" }, "other");
  assert.deepEqual(tasks(d).map((t) => t.closed), [false, true]);
  assert.equal(plan(d, 5, "third"), ""); // also where only one is open
  const agent = { ...d, env: { ...d.env, CLAUDE_CODE_SESSION_ID: SESSION } };
  for (const args of [["close"], ["check"], ["start", "--task", "mine"], ["raise", "--units", "9", "--reason", "x"]])
    assert.equal(spawnSync(process.execPath, ["--no-warnings", join(ROOT, "src/limit/cli.ts"), ...args, "--repo", d.dir], { encoding: "utf8", env: agent.env }).stderr, "This command is for the person or the host.\n", args[0]);
});

test("too large at the end: sent back once, then accepted as it stands", () => {
  const d = desk(undefined, usual);
  prompt(d);
  plan(d, 2000);
  put(d.dir, { "b.ts": units(5000) });
  assert.match(stop(d)?.hookSpecificOutput?.additionalContext ?? "", /^Size check: this task added 5,000 units/);
  assert.match(stop(d)?.systemMessage ?? "", /5,000 units of code .* Sent back once\./);
});

test("without git: an agent in a folder below means the same task, and files outside are free", () => {
  const d = { ...desk(null, usual) };
  prompt(d);
  mkdirSync(join(d.dir, "below"));
  assert.match(plan({ ...d, dir: join(d.dir, "below") }, 1000), /^Budget: 750 units/);
  assert.equal(tool(d, "Write", { file_path: join(d.home, "x.ts"), content: units(9000) }), null);
  assert.match(writes(d, "below/x.ts", units(2000)), /It would add 2,000 units to 0/);
});

test("a failure lets every write through, is said once, and the limit rests for the session", () => {
  const broken: Record<string, (d: Desk) => void> = {
    settings: (d) => put(d.home, { "config/hfy-limit/config.json": "{ no JSON" }),
    record: (d) => tasks(d).forEach((t) => put(d.records(), { [`tasks/${t.task}.json`]: "{}" })),
    git: (d) => put(d.dir, { ".git/HEAD": "nothing" }),
  };
  for (const [what, damage] of Object.entries(broken)) {
    const d = desk(undefined, usual);
    prompt(d);
    damage(d);
    const [first, ...rest] = [1, 2, 3].map(() => tool(d, "Write", { file_path: join(d.dir, "b.ts"), content: units(9000) }));
    assert.match(first?.systemMessage ?? "", /^hfy-limit: the size count did not run \(.+\)\. Nothing is held up, and nothing is limited any more in this session\./, what);
    assert.equal(first?.hookSpecificOutput, undefined);
    assert.deepEqual([...rest, prompt(d), stop(d)], [null, null, null, null], what);
  }
});

test("after a failure the limit rests, also when what was wrong is right again and no git is needed", () => {
  const d = desk(null, usual);
  prompt(d);
  const big = (): Said => tool(d, "Write", { file_path: join(d.dir, "b.ts"), content: units(9000) });
  put(d.home, { "config/hfy-limit/config.json": "{ no JSON" });
  assert.match(big()?.systemMessage ?? "", /did not run/);
  d.settings(usual);
  const before = tasks(d);
  assert.deepEqual([big(), prompt(d), stop(d)], [null, null, null]);
  assert.deepEqual(tasks(d), before);
  // In another session it would have been refused.
  prompt(d, "other");
  send(d, "SessionEnd", { reason: "other" });
  send(d, "SessionEnd", { reason: "other" }, "other");
  prompt(d, "third");
  assert.match(tool(d, "Write", { file_path: join(d.dir, "b.ts"), content: units(9000) }, "third")?.hookSpecificOutput?.permissionDecisionReason ?? "", /^Write refused/);
});

test("two writes at once after the last line: one opens the task, the other goes through and is no failure", () => {
  const d = desk(undefined, usual);
  prompt(d);
  assert.equal(writes(d, "b.ts", units(1000)), "");
  assert.match(stop(d)?.systemMessage ?? "", /1,000 units/);
  // The other write begins its task in the moment between our look for an open one and our own start: just before the lock is taken for the second time.
  const other = join(d.home, "other");
  locked(other, (box) => saveTask(box, { ...newTask(`${SESSION}.2`, { ...DEFAULTS, ...usual } as typeof DEFAULTS, "token"), agent: "claude-code" }));
  const from = join(other, `tasks/${SESSION}.2.json`);
  const to = join(d.records(), `tasks/${SESSION}.2.json`);
  const between = `import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module"; const real = fs.writeFileSync; let n = 0;
    fs.writeFileSync = (f, ...more) => { if (/[\\\\/]lock$/.test(String(f)) && ++n === 2) fs.copyFileSync(${JSON.stringify(from)}, ${JSON.stringify(to)}); return real(f, ...more); }; syncBuiltinESMExports();`;
  const input = JSON.stringify({ session_id: SESSION, cwd: d.dir, hook_event_name: "PreToolUse", tool_name: "Write", tool_input: { file_path: join(d.dir, "c.ts"), content: units(500, "c") } });
  const r = spawnSync(process.execPath, ["--no-warnings", "--import", `data:text/javascript,${encodeURIComponent(between)}`, HOOK], { input, encoding: "utf8", env: d.env, cwd: d.dir });
  assert.deepEqual([r.status, r.stdout, r.stderr, existsSync(to)], [0, "", "", true]);
  assert.deepEqual(readdirSync(d.home).concat(readdirSync(join(d.home, "state/hfy-limit"))).filter((f) => /told|errors/.test(f)), []);
});

test("a git that hangs costs its wait once", { skip: process.platform === "win32" }, () => {
  const d = desk(undefined, usual);
  prompt(d);
  const bin = tmp();
  writeFileSync(join(bin, "git"), "#!/bin/sh\nexec sleep 60\n");
  chmodSync(join(bin, "git"), 0o755);
  const slow = { ...d.env, PATH: `${bin}${delimiter}${d.env.PATH}` };
  const input = { tool_name: "Write", tool_input: { file_path: join(d.dir, "b.ts"), content: units(9000) } };
  const from = Date.now();
  assert.match(send(d, "PreToolUse", input, SESSION, slow)?.systemMessage ?? "", /did not finish within the 3 seconds that all calls of git have together/);
  assert.ok(Date.now() - from < 6000);
  const then = Date.now();
  assert.equal(send(d, "PreToolUse", input, SESSION, slow), null);
  assert.ok(Date.now() - then < 2900);
});

test("nothing in a project takes the place of the hook program or of git", () => {
  const bait = "#!/bin/sh\ntouch \"$(dirname \"$0\")/ran\"\n";
  const names = ["node", "git", "hfy-limit", "node.cmd", "git.cmd", "git.exe", "node.exe"];
  const dir = repo();
  // Laid after the commit: on Windows the git of the test itself would else be the planted one.
  put(dir, { ...Object.fromEntries(names.flatMap((n) => [[n, bait], [`bin/${n}`, bait]])), "node_modules/.bin/git": bait, "hook.ts": "throw 1;\n", "package.json": '{"type":"commonjs","imports":{"#x":"./hook.ts"}}', "tsconfig.json": "{" });
  if (process.platform !== "win32") for (const n of names) for (const f of [n, `bin/${n}`]) chmodSync(join(dir, f), 0o755);
  const d = { ...desk(undefined, usual), dir };
  const name = Object.keys(d.env).find((k) => k.toUpperCase() === "PATH") as string; // "Path" on Windows
  d.env[name] = [".", "", "bin", dir, join(dir, "bin"), join(dir, "node_modules/.bin"), d.env[name]].join(delimiter);
  d.env.CLAUDE_CONFIG_DIR = join(d.home, "claude");
  assert.equal(spawnSync(process.execPath, ["--no-warnings", join(ROOT, "src/limit/cli.ts"), "on", "--repo", dir], { env: d.env }).status, 0);
  const { hooks } = JSON.parse(readFileSync(join(d.home, "claude/skills/hfy-limit/hooks/hooks.json"), "utf8"));
  const { command, args } = hooks.UserPromptSubmit[0].hooks[0];
  assert.deepEqual([command, args.at(-1)], [process.execPath, join(d.home, "claude/skills/hfy-limit/lib/hook.mjs")]);
  const run = (event: string, more = {}): string => spawnSync(command, args, { cwd: dir, env: d.env, encoding: "utf8", input: JSON.stringify({ session_id: SESSION, cwd: dir, hook_event_name: event, ...more }) }).stdout;
  assert.match(run("UserPromptSubmit"), /The person you work for measures/);
  put(dir, { "b.ts": units(1000) });
  assert.match(run("Stop"), /1,000 units of code/);
  assert.deepEqual([existsSync(join(dir, "ran")), existsSync(join(dir, "bin/ran"))], [false, false]);
});

test("R-S2, R-S3: hooks write nothing into the project, and no record keeps a prompt or what a file said", () => {
  const d = desk(undefined, usual);
  commit(d.dir);
  const before = print(d.dir);
  send(d, "UserPromptSubmit", { prompt: "MARKER_prompt" });
  tool(d, "Write", { file_path: join(d.dir, "b.ts"), content: "MARKER_text();\n" });
  tool(d, "Bash", { command: "hfy-limit status MARKER_command" });
  stop(d);
  send(d, "SessionEnd", { reason: "other" });
  assert.deepEqual(print(d.dir), before);
  for (const f of Object.keys(print(join(d.home, "state")))) assert.doesNotMatch(readFileSync(f, "utf8"), /MARKER/);
});

test("the command that needs no question is started by the full path of ours, whatever the PATH holds, and nothing else in it is changed", () => {
  const d = desk();
  const said = tool(d, "Bash", { command: " hfy-limit plan --lines 40 --kind fix", description: "hfy-limit", timeout: 5 })?.hookSpecificOutput as any;
  const program = join(ROOT, "src/bin/hfy-limit").replaceAll("\\", "/"); // beside the folder of the hook, as in the plugin
  assert.deepEqual(said.updatedInput, { command: ` '${program}' plan --lines 40 --kind fix`, description: "hfy-limit", timeout: 5 });
  for (const command of ["hfy-limit plan --units 1 \\\\server", "hfy-limit plan --units (1)", "hfy-limit plan --units {1}", "./hfy-limit status", "hfy-limit off --repo x"]) assert.equal(tool(d, "Bash", { command }), null, command);
});

test("inside a session the commands without a question reach no other folder and no other task", () => {
  const [d, other] = [desk(undefined, usual), desk(undefined, usual)];
  other.json("start", "--task", "theirs");
  const run = (session: string | undefined, ...args: string[]) => spawnSync(process.execPath, ["--no-warnings", join(ROOT, "src/limit/cli.ts"), ...args], { cwd: d.dir, encoding: "utf8", env: { ...other.env, CLAUDE_CODE_SESSION_ID: session } });
  for (const to of [["--repo", other.dir], [`--repo=${other.dir}`], ["--task", "theirs"], ["--repo", "//server/share"]])
    for (const args of [["plan", "--units", "300"], ["status"], ["replan", "--lines", "9", "--reason", "x"], ["except", "--reason", "x"]]) {
      const r = run(SESSION, ...args, ...to);
      assert.deepEqual([r.status, r.stdout, /--repo and --task are not for a session/.test(r.stderr)], [2, "", true], args.concat(to).join(" "));
    }
  assert.equal(tasks(other)[0].plan, null);
  // From a terminal of the person as before.
  assert.match(run(undefined, "plan", "--units", "300", "--repo", other.dir, "--task", "theirs").stdout, /^Budget: 300/);
});

test("an estimate in lines is ten units a line, in a plan and in a replan; one of the two is given", () => {
  const d = desk();
  d.json("start", "--task", "t");
  assert.match(d.run("plan", "--lines", "300", "--units", "3000").stderr, /give --lines or --units, not both/);
  for (const bad of ["0", "1000001", "3.5", "-3"]) assert.equal(d.run("plan", "--lines", bad).status, 2, bad);
  assert.match(d.run("plan", "--lines", "300").stdout, /^Budget: 1,500 units of non-test code, about 150 lines \(estimate 3,000\)/);
  put(d.dir, { "b.ts": units(1000) });
  assert.match(d.run("replan", "--lines", "400", "--reason", "the old form must be read too").stdout, /^Replan granted\. Budget 2,000/);
});

test("code written after the last line is a task of its own: limited, counted, and told", () => {
  const d = desk(undefined, usual);
  prompt(d);
  plan(d, 2000);
  assert.equal(writes(d, "b.ts", units(1000)), "");
  assert.match(stop(d)?.systemMessage ?? "", /1,000 units/);
  // Someone else's hook sends Claude back; no prompt comes.
  assert.equal(writes(d, "c.ts", units(1000, "c")), "");
  assert.match(writes(d, "e.ts", units(6000, "e")), /^Write refused, this once/);
  assert.match(stop(d)?.systemMessage ?? "", /^hfy-limit: 1,000 units of code \(no plan needed up to 1,500\)\. Refusals 0\. Asked once for a plan\./);
  assert.deepEqual(ledger(d).map((l) => [l.task, l.counted, l.plan_refused]), [[`${SESSION}.1`, 1000, false], [`${SESSION}.2`, 1000, true]]);
  // A tool that reads or a shell command opens none.
  tool(d, "Bash", { command: "hfy-limit status" });
  assert.equal(tasks(d).length, 2);
});

test("replace_all is weighed as often as it replaces; a link is let through", () => {
  const d = desk({ "a.ts": "x;\n".repeat(400) }, usual);
  prompt(d);
  const edit = (replace_all: boolean): Said => tool(d, "Edit", { file_path: join(d.dir, "a.ts"), old_string: "x;", new_string: "x; y(1); z(2);", replace_all });
  assert.equal(edit(false), null);
  assert.match(edit(true)?.hookSpecificOutput?.permissionDecisionReason ?? "", /^Write refused, this once/);
  if (process.platform === "win32") return;
  symlinkSync(join(d.dir, "a.ts"), join(d.dir, "l.ts"));
  assert.equal(writes(d, "l.ts", units(9000)), "");
});

test("a prompt whose count fails is reported, once, and written down", () => {
  const d = desk(undefined, usual);
  put(d.dir, Object.fromEntries(Array.from({ length: 2001 }, (_, i) => [`n/${i}.ts`, ""])));
  assert.match(prompt(d)?.systemMessage ?? "", /^hfy-limit: the size count did not run \(more than 2000 files /);
  assert.equal(prompt(d), null);
  assert.match(readFileSync(join(d.home, "state/hfy-limit/errors.log"), "utf8"), /^\S+ UserPromptSubmit: more than 2000 files /);
});

test("after a failure the end of the session closes what is open, as not measured, and forgets the failure", () => {
  const d = desk(undefined, usual);
  prompt(d);
  put(d.home, { "config/hfy-limit/config.json": "{ no" });
  assert.match(tool(d, "Write", { file_path: join(d.dir, "b.ts"), content: "x" })?.systemMessage ?? "", /did not run/);
  d.settings(usual);
  assert.equal(tool(d, "Write", { file_path: join(d.dir, "b.ts"), content: units(9000) }), null);
  assert.equal(send(d, "SessionEnd", { reason: "other" }), null);
  assert.deepEqual(ledger(d).map((l) => [l.counted, l.notes]), [[null, ["count-failed:an earlier count had failed", "unmeasured"]]]);
  assert.equal(prompt(d), null);
  assert.match(tool(d, "Write", { file_path: join(d.dir, "b.ts"), content: units(9000) })?.hookSpecificOutput?.permissionDecisionReason ?? "", /^Write refused/);
});

test("a wait for team mates and workflows keeps the task open as well", () => {
  const d = desk(undefined, usual);
  prompt(d);
  put(d.dir, { "b.ts": units(1000) });
  for (const type of ["teammate", "workflow"]) assert.equal(stop(d, { background_tasks: [{ id: "1", type, status: "running" }] }), null);
  assert.equal(tasks(d)[0].closed, false);
});

test("without git, a session that ends in a folder below closes the task of the folder above", () => {
  const d = desk(null, usual);
  prompt(d);
  mkdirSync(join(d.dir, "below"));
  send({ ...d, dir: join(d.dir, "below") }, "SessionEnd", { reason: "other" });
  assert.equal(tasks(d)[0].closed, true);
});

test("the version of Claude Code is kept if it says it, else the field is empty", () => {
  for (const [says, want] of [["claude-code_2-1-358_harness", "2.1.358"], ["something else", null], [undefined, null]] as const) {
    const d = desk(undefined, usual);
    d.env.AI_AGENT = says;
    prompt(d);
    put(d.dir, { "b.ts": units(100) });
    stop(d);
    assert.equal(ledger(d)[0].agent_version, want);
  }
});

test("worktrees are not limited, and the record says so: a session in one, and a write into one", () => {
  const d = desk(undefined, usual);
  d.env.HFY_LIMIT = "";
  put(d.home, { "config/hfy-limit/config.json": JSON.stringify({ repos: { [d.dir]: { enabled: true } } }) });
  const [away, below] = [join(d.home, "tree"), join(d.dir, ".claude/worktrees/x")];
  for (const [i, at] of [away, below].entries()) git(d.dir, "worktree", "add", "-q", "-b", `b${i}`, at);
  const there = { ...d, dir: away };
  const said = send(there, "UserPromptSubmit", {}, "in-tree");
  assert.equal(said?.systemMessage, `hfy-limit: this session works in a separate worktree of ${d.dir}. Nothing is counted or limited here.`);
  assert.equal(send(there, "UserPromptSubmit", {}, "in-tree"), null); // once
  assert.equal(tool(there, "Write", { file_path: join(away, "b.ts"), content: units(9000) }, "in-tree"), null);
  assert.deepEqual(ledger(d).map((l) => [l.task, l.verdict, l.notes, l.agent]), [["in-tree", null, ["worktree"], "claude-code"]]);
  // A session of the main folder, or an agent of it, writes into a worktree.
  prompt(d);
  for (const at of [away, below]) assert.equal(tool(d, "Write", { file_path: join(at, "c.ts"), content: units(9000) }), null);
  put(d.dir, { "b.ts": units(100) });
  assert.match(stop(d)?.systemMessage ?? "", /^hfy-limit: 100 units of code .* Work in a separate worktree is not in this size and was not limited\./);
  // A repository of its own is no worktree.
  const other = repo();
  assert.equal(send({ ...d, dir: other }, "UserPromptSubmit", {}, "other"), null);
});

test("a slow git: all calls of one hook share one wait, and then the limit rests", { skip: process.platform === "win32" }, () => {
  const d = desk(undefined, usual);
  prompt(d);
  const bin = tmp();
  const real = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
  // The first call of a hook takes 2.5 seconds, the next one hangs. With one deadline that ends after 3 or 5 seconds; if each call had the whole time, after 5.5 or 7.5.
  const seen = join(bin, "seen");
  writeFileSync(join(bin, "git"), `#!/bin/sh\n[ -e "${seen}" ] && exec sleep 60\n: > "${seen}"\nsleep 2.5\nexec ${real} "$@"\n`);
  chmodSync(join(bin, "git"), 0o755);
  const slow = { ...d.env, PATH: `${bin}${delimiter}${d.env.PATH}` };
  const timed = (event: string, more: object = {}): [Said, number] => {
    rmSync(seen, { force: true });
    const from = Date.now();
    return [send(d, event, more, SESSION, slow), Date.now() - from];
  };
  const write = { tool_name: "Write", tool_input: { file_path: join(d.dir, "b.ts"), content: units(9000) } };
  const [said, took] = timed("PreToolUse", write);
  assert.match(said?.systemMessage ?? "", /within the 3 seconds that all calls of git have together/);
  assert.ok(took > 2500 && took < 5400, String(took));
  for (const [event, more] of [["PreToolUse", write], ["Stop", { background_tasks: [] }], ["UserPromptSubmit", {}], ["SessionEnd", {}]] as const) {
    assert.equal(timed(event, more)[0], null, event);
    assert.equal(existsSync(seen), false, `${event} started git`);
  }
  // The end of a turn has five seconds for its two counts.
  const e = desk(undefined, usual);
  prompt(e);
  put(e.dir, { "b.ts": units(100) });
  rmSync(seen, { force: true });
  const from = Date.now();
  assert.match(send(e, "Stop", { background_tasks: [] }, SESSION, { ...e.env, PATH: slow.PATH })?.systemMessage ?? "", /within the 5 seconds/);
  assert.ok(Date.now() - from < 7400);
  assert.equal(send(e, "Stop", { background_tasks: [] }, SESSION, { ...e.env, PATH: slow.PATH }), null);
});

test("a count that fails at the very end, after the verdict, is said too, and the limit rests", { skip: process.platform === "win32" }, () => {
  const d = desk(undefined, usual);
  prompt(d);
  put(d.dir, { "b.ts": units(100) });
  const bin = tmp();
  const real = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
  // The second comparison of the files fails.
  writeFileSync(join(bin, "git"), `#!/bin/sh\ncase "$*" in *diff-index*) [ -e "${bin}/seen" ] && exit 9; : > "${bin}/seen";; esac\nexec ${real} "$@"\n`);
  chmodSync(join(bin, "git"), 0o755);
  assert.match(send(d, "Stop", { background_tasks: [] }, SESSION, { ...d.env, PATH: `${bin}${delimiter}${d.env.PATH}` })?.systemMessage ?? "", /the size count did not run \(git diff-index failed/);
  assert.equal(tool(d, "Write", { file_path: join(d.dir, "c.ts"), content: units(9000) }), null);
});

/**
 * What a hook adds to a tool call, in the form that Claude Code runs: the plain copy that `on` makes. The goals are those of SPEC.md: a person should not feel a write,
 * so 150 ms where starting a program is quick, and 400 on Windows, where starting git alone takes several times as long. The middle of 15 calls counts: one pause of the
 * machine does not move it, and a slowdown of the program does. It runs on its own.
 */
test("the time of each hook", { skip: process.env.HFY_QUIET === undefined }, (t) => {
  const goal = process.platform === "win32" ? 400 : 150;
  const d = desk(Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`d${i % 20}/f${i}.ts`, `let a${i} = ${i};\n`])), usual);
  d.env.CLAUDE_CONFIG_DIR = join(d.home, "claude");
  assert.equal(d.run("on").status, 0);
  const copy = join(d.home, "claude/skills/hfy-limit/lib/hook.mjs");
  const hook = (hook_event_name: string, more: object, env = d.env): string => {
    const r = spawnSync(process.execPath, ["--no-warnings", copy], { input: JSON.stringify({ session_id: SESSION, cwd: d.dir, hook_event_name, ...more }), encoding: "utf8", env, cwd: d.dir });
    assert.deepEqual([r.status, r.stderr, /did not run/.test(r.stdout)], [0, "", false]);
    return r.stdout;
  };
  const write = (n: number, tag: string, env?: NodeJS.ProcessEnv): string => hook("PreToolUse", { tool_name: "Write", tool_input: { file_path: join(d.dir, "b.ts"), content: units(n, tag) } }, env);
  hook("UserPromptSubmit", {});
  plan(d, 6000);
  const took: Record<string, number[]> = {};
  const time = (name: string, run: () => void): void => {
    const from = performance.now();
    run();
    (took[name] ??= []).push(performance.now() - from);
  };
  for (let i = 0; i < 15; i++) {
    time("nothing but Node", () => spawnSync(process.execPath, ["-e", "0"]));
    time("write, far from the line", () => assert.equal(write(20, `b${i}_`), ""));
    time("own command", () => assert.match(hook("PreToolUse", { tool_name: "Bash", tool_input: { command: "hfy-limit status" } }), /allow/));
    time("write in a folder that is off", () => write(20, "b", { ...d.env, HFY_LIMIT: "0" }));
  }
  put(d.dir, { "big.ts": units(6000) });
  assert.match(write(6000, "b"), /Write refused/);
  for (let i = 0; i < 15; i++) time("write, counted in full", () => write(20, "b"));
  for (let i = 0; i < 15; i++) time("end of a turn and next prompt", () => (hook("Stop", {}), hook("UserPromptSubmit", {})));
  for (const [name, all] of Object.entries(took)) t.diagnostic(`${name}: ${all.sort((a, b) => a - b)[7]?.toFixed(0)} ms (slowest of 15: ${all[14]?.toFixed(0)})`);
  // A turn has no goal of its own; it comes once, holds two hooks and counts twice: three times that of a write.
  for (const [name, all] of Object.entries(took)) assert.ok((all[7] as number) < goal * (name.startsWith("end of") ? 3 : 1), `${name}: ${all[7]}`);
});
