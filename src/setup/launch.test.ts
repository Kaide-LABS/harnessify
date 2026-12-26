// The launchers, from a really installed copy and from this checkout.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, put } from "../limit/testkit.ts";
import { home, install, launch } from "./testkit.ts";
import type { Home, Ran } from "./testkit.ts";

const LAUNCHERS = ["hfy", "hfy-limit", "adapt"] as const;
const quiet = (text: string): void => assert.doesNotMatch(text, /ExperimentalWarning|ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING/);

test("an installed copy starts all three commands; hfy index and pack work; adapt check-skills runs its worker", { timeout: 300_000 }, () => {
  const h = home();
  const copy = install(h);
  for (const name of LAUNCHERS) {
    const r = copy.run(h, name, "--help");
    quiet(r.stderr);
    assert.match(r.stdout + r.stderr, new RegExp(name === "adapt" ? "adapt check-skills" : `usage.*${name}|${name}.*usage`, "i"), `${name}: ${r.stderr}`);
  }
  put(h.project, { "a.ts": "export function findTheNeedle() {\n  return 1;\n}\n" });
  for (const args of [["index"], ["pack", "findTheNeedle"], ["stats"]]) {
    const r = copy.run(h, "hfy", ...args);
    quiet(r.stderr);
    assert.equal(r.status, 0, r.stderr);
    if (args[0] === "pack") assert.match(r.stdout, /findTheNeedle/);
  }
  put(h.claude, { "skills/one/.claude-plugin/plugin.json": '{"name":"one"}', "skills/one/SKILL.md": "---\nname: one\ndescription: says hello\n---\nSay hello.\n" });
  const r = copy.run(h, "adapt", "check-skills", "--details", "--no-record");
  quiet(r.stderr);
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stdout, /the checks broke off|the checks could not be started/);
  assert.match(r.stdout, /adapt check-skills/);
  assert.doesNotMatch(r.stdout, /node --no-warnings|node_modules/);
  // `adapt` is one command for all its parts: the recorder, the mirror and the look at a pack too, and what the recorder puts into Claude Code runs.
  const adapt = (...args: string[]): string => {
    const r = copy.run(h, "adapt", ...args);
    quiet(r.stderr);
    assert.equal(r.status, 0, `${args.join(" ")}: ${r.stdout}${r.stderr}`);
    return r.stdout;
  };
  assert.match(adapt("status"), /No source is switched on/);
  assert.match(adapt("start", "--numbers"), /adapt numbers/);
  assert.match(adapt("pack", "look", "."), /WHAT STARTS BY ITSELF/);
  adapt("on", "hooks");
  const { command, args } = JSON.parse(readFileSync(join(h.claude, "skills/harnessify-adapt/hooks/hooks.json"), "utf8")).hooks.UserPromptSubmit[0].hooks[0];
  const hook = spawnSync(command, args, { cwd: h.project, env: h.env, input: JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: "s", cwd: h.project, prompt: "find the needle" }), encoding: "utf8", timeout: 60_000 });
  assert.deepEqual([hook.status, hook.stderr], [0, ""]);
  assert.match(adapt("show"), /1 event[^]*session\.setup/);
  adapt("off");
  put(h.project, { "request.md": "Make a teapot.\n" });
  const job = copy.run(h, "hfy", "job", "text", "request.md");
  quiet(job.stderr);
  assert.equal(job.status, 0, job.stderr);
  assert.match(job.stdout, /^Make a teapot\.\r?\n\r?\nUse as few output tokens/);
  assert.equal(copy.run(h, "hfy", "job").status, 2);
  // The limit's commands reach switch.ts below node_modules.
  const on = copy.run(h, "hfy-limit", "on");
  quiet(on.stderr);
  assert.equal(on.status, 0, on.stderr);
});

test("`hfy adapt ...` is `adapt ...`: the same words, exit codes and refusals, also in the shell of an AI, and from an installed copy", { timeout: 300_000 }, () => {
  const h = home();
  put(h.project, { ".mcp.json": '{"mcpServers":{"fern":{"command":"node"}}}' });
  put(h.claude, { "skills/one/SKILL.md": "---\nname: one\ndescription: says hello\n---\nSay hello.\n" });
  const same = (h: Home, ...args: string[]) => {
    const [one, two] = [launch(h, "adapt", ...args), launch(h, "hfy", "adapt", ...args)];
    const plain = (r: Ran): Ran => ({ ...r, stdout: r.stdout.replaceAll(/bin\/hfy\.mjs("?) adapt/g, "bin/adapt.mjs$1").replaceAll(/\\bin\\hfy\.mjs("?) adapt/g, "\\bin\\adapt.mjs$1") });
    assert.deepEqual(plain(two), one, args.join(" "));
    return two;
  };
  const agent = { ...h, env: { ...h.env, CLAUDECODE: "1" } };
  for (const [status, ...args] of [[0], [0, "--help"], [0, "status"], [1, "nonsense"], [1, "on", "nonsense"], [0, "start", "--numbers"], [1, "start"], [1, "start", "--nonsense"], [0, "servers"], [0, "servers", "--numbers"], [1, "check-servers", "none"], [0, "undo"], [1, "undo", "chg_0001"], [0, "check-skills", "--no-record"], [2, "check-skills", "--nonsense"], [2, "pack"], [0, "pack", "look", "."], [1, "read", "--once"], [1, "forget", "everything"]] as [number, ...string[]][])
    for (const where of [h, agent]) assert.equal(same(where, ...args).status, status, args.join(" "));
  assert.match(same(agent, "servers", "--tool", "fern").stdout, /needs you at the keyboard, in a terminal of your own and not inside Claude Code/);
  const alone = launch(h, "hfy");
  assert.deepEqual([alone.status, alone.stderr.includes("| adapt [--help] |")], [2, true]);
  const direct = spawnSync(process.execPath, ["--no-warnings", join(ROOT, "src/cli.ts"), "adapt", "check-servers", "none"], { cwd: h.project, env: h.env, encoding: "utf8" });
  assert.equal(direct.status, 1, direct.stderr);
  const copy = install(h);
  for (const [status, ...args] of [[0, "servers"], [1, "undo", "chg_0001"], [2, "check-skills", "--nonsense"]] as [number, ...string[]][]) {
    const r = copy.run(h, "hfy", "adapt", ...args);
    quiet(r.stderr);
    assert.deepEqual(r, { ...copy.run(h, "adapt", ...args) }, args.join(" "));
    assert.equal(r.status, status, r.stderr);
  }
  assert.match(copy.run(h, "hfy", "adapt", "check-skills", "--no-record").stdout, /hfy adapt check-skills/);
});

test("package.json: the three bin paths, no dependencies and no install script", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.deepEqual(pkg.bin, { hfy: "bin/hfy.mjs", "hfy-limit": "bin/hfy-limit.mjs", adapt: "bin/adapt.mjs" });
  for (const key of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies", "bundleDependencies", "files"]) assert.equal(pkg[key], undefined, key);
  for (const key of ["preinstall", "install", "postinstall", "prepare", "preuninstall", "uninstall"]) assert.equal(pkg.scripts[key], undefined, key);
});

test("below Node 22.18, and on 23.0 to 23.4, one sentence and exit 2", () => {
  const h = home();
  const as = (version: string, name: string) => {
    const preload = `data:text/javascript,Object.defineProperty(process,"versions",{value:{...process.versions,node:"${version}"}})`;
    return spawnSync(process.execPath, ["--import", preload, join(ROOT, "bin", `${name}.mjs`), "--help"], { cwd: h.project, env: h.env, encoding: "utf8", timeout: 60_000 });
  };
  for (const name of LAUNCHERS) {
    for (const version of ["18.0.0", "22.17.1", "23.4.0"]) {
      const r = as(version, name);
      assert.deepEqual([r.status, r.stdout, r.stderr.trim().split("\n").length], [2, "", 1], `${name} ${version}: ${r.stderr}`);
      assert.ok(r.stderr.includes("22.18") && r.stderr.includes(version) && r.stderr.includes("nodejs.org"), r.stderr);
    }
    assert.doesNotMatch(as("22.18.0", name).stderr, /needs Node/);
    const code = readFileSync(join(ROOT, "bin", `${name}.mjs`), "utf8").replace(/^\/\/.*$/gm, "");
    assert.doesNotMatch(code, /^\s*import\s[^(]|\?\.|\?\?|\bawait\b/m, name);
  }
});

test("the sources still run directly; no launcher warns of experiments; other warnings get through", () => {
  const h = home();
  put(h.project, { "a.ts": "let a = 1;\n" });
  for (const file of ["src/cli.ts", "src/limit/cli.ts", "src/adapt/cli.ts", "src/adapt/main.ts"]) {
    const r = spawnSync(process.execPath, ["--no-warnings", join(ROOT, file), "--help"], { cwd: h.project, env: h.env, encoding: "utf8", timeout: 60_000 });
    assert.match(r.stdout + r.stderr, /usage|adapt check-skills/i, file);
    assert.doesNotMatch(r.stderr, /SyntaxError|ERR_/, file);
  }
  const index = launch(h, "hfy", "index"); // opens the database
  assert.deepEqual([index.status, index.stderr], [0, ""]);
  quiet(launch(h, "hfy-limit", "on").stderr);
  const warn = `data:text/javascript,process.nextTick(()=>{process.emitWarning("kept-one");process.emitWarning("dropped-one","ExperimentalWarning");process.emitWarning("dropped-two",{type:"ExperimentalWarning"})})`;
  const r = spawnSync(process.execPath, ["--import", warn, join(ROOT, "bin/hfy.mjs"), "stats"], { cwd: h.project, env: h.env, encoding: "utf8", timeout: 60_000 });
  assert.match(r.stderr, /kept-one/);
  assert.doesNotMatch(r.stderr, /dropped-/);
});
