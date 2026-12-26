// On and off: only our own files, and a session of Claude Code never pays for a failure of ours.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { Desk, print, put, tmp } from "./testkit.ts";

const FOLDER = "skills/harnessify-adapt";

describe("switching", { concurrency: 4 }, () => {

test("on, off, on: nothing of Claude Code's own is changed, and nothing of ours is left", () => {
  const d = new Desk();
  put(d.claude, { "settings.json": "{ // a comment, and a mistake", "settings.local.json": "{}", "skills/mine/SKILL.md": "mine", "CLAUDE.md": "mine" });
  const before = print(d.claude);
  d.ok("on", "hooks");
  d.ok("on", "git");
  const now = print(d.claude);
  for (const f of Object.keys(before)) assert.equal(now[f], before[f]);
  const hooks = JSON.parse(readFileSync(join(d.claude, FOLDER, "hooks/hooks.json"), "utf8")).hooks as Record<string, { hooks: { command: string; args: string[]; async?: boolean; timeout: number; onFailure: string }[] }[]>;
  assert.deepEqual(Object.keys(hooks).sort(), ["Interrupt", "SessionEnd", "SessionStart", "Stop", "UserPromptSubmit"]);
  for (const [name, [entry]] of Object.entries(hooks)) {
    const h = entry?.hooks[0];
    assert.deepEqual([h?.command, h?.args.at(-1), h?.timeout, h?.onFailure, h?.async], [process.execPath, d.store, 5, "continue", name === "SessionEnd" || name === "Interrupt" ? undefined : true]);
  }
  d.ok("off", "hooks");
  assert.ok(existsSync(join(d.claude, FOLDER)), "git still needs it");
  d.ok("off", "git");
  assert.deepEqual(print(d.claude), before);
  assert.match(d.ok("off"), /Nothing was on for /);
  assert.equal(existsSync(join(d.claude, FOLDER)), false);
});

test("a folder of that name that is not ours: `on` refuses, `off` and `forget` leave it alone", () => {
  for (const files of [{ [`${FOLDER}/SKILL.md`]: "mine" }, { [`${FOLDER}/lib/hook.mjs`]: "// mine" }, { [`${FOLDER}/lib/sub/x`]: "" }, { [`${FOLDER}/.claude-plugin/plugin.json`]: "{}" }] as Record<string, string>[]) {
    const d = new Desk();
    put(d.claude, files);
    const before = print(d.claude);
    const r = d.adapt(["on", "hooks"]);
    assert.equal(r.status, 1);
    assert.match(r.err, /did not come from this tool[^]*Nothing was changed/);
    assert.equal(existsSync(join(d.store, "config.json")), false);
    d.adapt(["off"]);
    d.adapt(["forget", "everything", "--yes"]);
    assert.deepEqual(print(d.claude), before);
  }
  const d = new Desk();
  d.ok("on", "hooks");
  put(d.claude, { [`${FOLDER}/notes.txt`]: "mine", [`${FOLDER}/lib/extra.mjs`]: "mine" });
  assert.match(d.ok("off"), /Left alone, because it did not come from this tool: .*notes\.txt|extra\.mjs/);
  assert.deepEqual(Object.keys(print(join(d.claude, FOLDER))).map((f) => f.slice(join(d.claude, FOLDER).length + 1).replaceAll("\\", "/")), ["lib/extra.mjs", "notes.txt"]);
});

test("a link in place of our folder is neither followed nor removed", () => {
  const d = new Desk();
  const elsewhere = tmp();
  put(elsewhere, { "x.txt": "mine" });
  mkdirSync(join(d.claude, "skills"), { recursive: true });
  symlinkSync(elsewhere, join(d.claude, FOLDER), process.platform === "win32" ? "junction" : "dir");
  assert.equal(d.adapt(["on", "hooks"]).status, 1);
  d.adapt(["off"]);
  assert.equal(readFileSync(join(elsewhere, "x.txt"), "utf8"), "mine");
  assert.ok(existsSync(join(d.claude, FOLDER)));
});

test("two projects: off in one leaves the other on", () => {
  const d = new Desk();
  const other = new Desk();
  d.ok("on", "hooks");
  const there = (...args: string[]) => spawnSync(process.execPath, ["--no-warnings", join(import.meta.dirname, "cli.ts"), ...args, "--project", other.project], { env: d.env, encoding: "utf8" });
  assert.equal(there("on", "hooks").status, 0);
  d.ok("off");
  assert.ok(existsSync(d.hookFile()));
  const s = d.session(new Date()).prompt("x").answer();
  d.hook("Stop", s);
  assert.ok(!d.kept().includes("prompt.submitted"));
  assert.match(there("off").stdout, /Off for/);
  assert.equal(existsSync(d.hookFile()), false);
});

test("an old copy, or one that is gone, is named by status", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  assert.doesNotMatch(d.ok("status"), /older copy|missing/);
  writeFileSync(d.hookFile(), `${readFileSync(d.hookFile(), "utf8")}\n`);
  assert.match(d.ok("status"), /older copy/);
  d.ok("on", "hooks");
  assert.doesNotMatch(d.ok("status"), /older copy/);
  rmSync(join(d.claude, FOLDER), { recursive: true });
  assert.match(d.ok("status"), /connection to Claude Code is missing/);
});

test("whatever a hook is given, it is silent and ends with 0; it never ends with 2, which would stop a prompt", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session();
  const good = JSON.parse(d.payload("Stop", s)) as object;
  for (const input of ["", "{", "null", "[]", "5", '"x"', "{}", JSON.stringify({ ...good, cwd: 5 }), JSON.stringify({ ...good, cwd: "/nowhere" }), JSON.stringify({ ...good, transcript_path: "/etc/passwd" }), JSON.stringify({ ...good, transcript_path: 7 }), JSON.stringify({ ...good, transcript_path: join(d.claude, "projects") }), JSON.stringify({ ...good, session_id: "../../x" }), "\u0000".repeat(1000), "x".repeat(3_000_000)]) {
    const r = spawnSync(process.execPath, ["--no-warnings", d.hookFile(), d.store], { input, env: d.env, encoding: "utf8", cwd: d.project });
    assert.deepEqual([r.status, r.stdout, r.stderr], [0, "", ""], input.slice(0, 60));
  }
  for (const args of [[], ["/nowhere"], [join(d.project, "a.ts")]]) assert.equal(spawnSync(process.execPath, ["--no-warnings", d.hookFile(), ...args], { input: JSON.stringify(good), env: d.env }).status, 0);
  assert.equal(existsSync("/nowhere"), false);
});

test("a hook whose input never ends is over after its deadline", async () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const from = performance.now();
  const p = spawn(process.execPath, ["--no-warnings", d.hookFile(), d.store], { env: d.env, stdio: ["pipe", "ignore", "ignore"] });
  const stop = setTimeout(() => p.kill("SIGKILL"), 8000);
  assert.equal(await new Promise((done) => p.on("close", done)), 0);
  clearTimeout(stop);
  assert.ok(performance.now() - from < 6000);
});

test("a pipe in place of a session file does not hold us", { skip: process.platform === "win32" }, () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session();
  rmSync(s.file);
  spawnSync("mkfifo", [s.file]);
  const from = performance.now();
  assert.equal(d.hook("Stop", s).status, 0);
  assert.match(d.ok("on", "history"), /session files read: 0/);
  assert.ok(performance.now() - from < 5000);
  assert.ok(statSync(s.file).isFIFO());
});

test("the project can not send our records elsewhere", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session(new Date()).prompt("hello there").answer();
  const env = { ADAPT_HOME: d.project, HOME: d.project, USERPROFILE: d.project, XDG_STATE_HOME: d.project, CLAUDE_CONFIG_DIR: d.project };
  const before = print(d.project);
  d.hook("Stop", s, {}, env);
  assert.deepEqual(print(d.project), before);
  assert.equal(d.events().length, 2);
});

test("ask: three questions with answers from lists; what is typed instead is not kept", () => {
  const d = new Desk();
  assert.equal(d.adapt(["ask"]).status, 1);
  d.ok("on", "about");
  const said = d.adapt(["ask", "--yes"], "PLANTED gardener\n1 2\n99\n1\n10 PLANTED\n10, 7\n1 7\n").out;
  assert.match(said, /Only what you choose is stored, nothing that you type/);
  assert.match(said, /Only one number from 1 to 11, please\. What you typed was not kept[^]*4 new events|5 new events/);
  assert.deepEqual(d.events().map((r) => [r.kind, r.author, r.body.choice]), [["identity.role", "person", "developer"], ["identity.work", "person", "data"], ["identity.work", "person", "test"], ["statement.wish", "person", "short answers"], ["statement.wish", "person", "no comments in the code unless asked"]]);
  assert.ok(!d.kept().includes("PLANTED"));
  assert.match(d.adapt(["ask", "--yes"], "\n\n1 2\n").out, /now: developer[^]*now: data, test/);
  assert.equal(d.adapt(["ask"], "1\n").status, 1, "not through a pipe");
});

});

test("the time of each hook", { skip: process.env.ADAPT_QUIET === undefined ? "needs a quiet machine (ADAPT_QUIET=1)" : false }, (t) => {
  // Counted in starts of Node, not in milliseconds: just before each hook a bare Node is started and timed. A slow or busy machine slows both, so what is left is what the hook itself does.
  const goal = 6;
  const d = new Desk({ "a.ts": "alpha line\n" });
  for (const s of ["hooks", "git"]) d.ok("on", s);
  // a long session, and two weeks of records
  const s = d.session(new Date(Date.now() + 1000));
  for (let i = 0; i < 1500; i++) s.prompt(`please write part ${i}`).tool("Bash", { command: "ls" }, { stdout: "x".repeat(2000) }).answer();
  d.hook("SessionStart", s, { source: "startup" });
  const took: Record<string, { ms: number; starts: number }[]> = {};
  const clock = (work: () => void): number => {
    const from = performance.now();
    work();
    return performance.now() - from;
  };
  const time = (name: string, work: () => void): void => {
    const bare = clock(() => spawnSync(process.execPath, ["-e", "0"]));
    const ms = clock(work);
    (took[name] ??= []).push({ ms, starts: ms / bare });
  };
  const other = new Desk();
  for (let i = 0; i < 15; i++) {
    s.prompt("go on").edit("a.ts", `alpha line\nmore ${i} text\nand ${i} more\n`).answer();
    time("Stop, after an edit", () => d.hook("Stop", s));
    if (i % 2 === 0) writeFileSync(join(d.project, "a.ts"), "alpha line\n");
    time("UserPromptSubmit", () => d.hook("UserPromptSubmit", s));
    time("SessionEnd", () => d.hook("SessionEnd", s));
    time("Interrupt", () => d.hook("Interrupt", s, { prompt_id: `p${i}`, source: "user" }));
    time("a project that is off", () => spawnSync(process.execPath, ["--no-warnings", d.hookFile(), d.store], { env: d.env, input: d.payload("Stop", s, { cwd: other.project }) }));
  }
  assert.ok(d.events().length > 4500);
  assert.equal(existsSync(join(d.store, "last-failure.json")), false);
  const middle = (all: number[]): number => all.sort((a, b) => a - b)[7] as number;
  const found = Object.entries(took).map(([name, all]) => ({ name, starts: middle(all.map((a) => a.starts)), ms: middle(all.map((a) => a.ms)) }));
  for (const f of found) t.diagnostic(`${f.name}: ${f.starts.toFixed(1)} starts of Node (${f.ms.toFixed(0)} ms)`);
  for (const f of found) assert.ok(f.starts < goal, `${f.name}: ${f.starts.toFixed(1)} starts of Node`);
});
