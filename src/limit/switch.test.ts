// `hfy-limit on` and `off`: what they leave in the folder of Claude Code, whatever else is there and whenever they are stopped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, readlinkSync, rmSync, statSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { NAMES } from "./copy.ts";
import { ROOT, desk, later, print, put, repo, tmp } from "./testkit.ts";
import type { Desk, Files, Ran } from "./testkit.ts";

/** The sentence that every file of ours holds. */
const MARK = "Made by `hfy-limit on`, removed by `hfy-limit off`.";
const KEY = "the-key-of-the-host";
/** What a person may have there: comments, a broken file, hooks and plugins of others. */
const THEIRS: Files = {
  "settings.json": '{\r\n  // mine\n  "permissions": { "allow": ["Bash(ls:*)",], },\n\t"hooks": { "Stop": [{ "hooks": [{ "type": "command", "command": "say done" }] }] } /* end */\n}',
  "settings.local.json": '{ "broken": ',
  "skills/other/.claude-plugin/plugin.json": '{"name":"other"}',
  "skills/other/hooks/hooks.json": '{"hooks":{"PreToolUse":[]}}',
  "skills/notes/SKILL.md": "---\nname: notes\n---\n",
  "CLAUDE.md": "be brief\n",
};
interface Home extends Desk { readonly claude: string; readonly plugin: string }
function home(theirs: Files = THEIRS): Home {
  const d = desk();
  const claude = join(d.home, "claude");
  put(claude, theirs);
  for (const f of Object.keys(theirs)) chmodSync(join(claude, f), 0o444); // read only
  put(d.home, { "config/hfy-limit/config.json": JSON.stringify({ host_key: KEY }) });
  Object.assign(d.env, { HFY_LIMIT: "", CLAUDE_CONFIG_DIR: claude, HFY_LIMIT_HOST_KEY: KEY });
  return { ...d, claude, plugin: join(claude, "skills/hfy-limit") };
}
const config = (d: Desk): any => JSON.parse(readFileSync(join(d.home, "config/hfy-limit/config.json"), "utf8"));
const ok = (r: Ran): string => {
  assert.deepEqual([r.status, r.stderr], [0, ""]);
  return r.stdout;
};
/** Every file but those of the plugin. */
const others = (d: Home): Record<string, string> => Object.fromEntries(Object.entries(print(d.claude)).filter(([f]) => !f.startsWith(d.plugin)));
/** Would Claude Code load it? Then all of it must be there. */
function sound(d: Home): boolean {
  if (!existsSync(join(d.plugin, ".claude-plugin/plugin.json"))) return false;
  JSON.parse(readFileSync(join(d.plugin, ".claude-plugin/plugin.json"), "utf8"));
  assert.ok(JSON.parse(readFileSync(join(d.plugin, "hooks/hooks.json"), "utf8")).hooks.Stop);
  assert.match(readFileSync(join(d.plugin, "bin/hfy-limit"), "utf8"), /cli\.mjs' "\$@"\n$/);
  return true;
}

test("on and off touch no file of the person, and off leaves nothing", () => {
  for (const theirs of [THEIRS, { "x.txt": "x" }]) {
    const d = home(theirs);
    const before = print(d.claude);
    const project = print(d.dir);
    assert.match(ok(d.run("on")), /^The writing limit is on for /);
    assert.ok(sound(d));
    ok(d.run("on")); // again: the same
    assert.deepEqual([others(d), config(d).repos], [before, { [d.dir]: { enabled: true } }]);
    assert.match(ok(d.run("off")), /Nothing of it is left in Claude Code\. Sessions that are still open are not limited any more either, but may report a failed hook until you start them anew\.\n$/);
    ok(d.run("off"));
    assert.deepEqual([print(d.claude), print(d.dir), existsSync(d.plugin), config(d)], [before, project, false, { host_key: KEY, repos: { [d.dir]: { enabled: false } } }]);
  }
});

test("on for two folders: off for one leaves the other on; other settings of a folder stay", () => {
  const d = home();
  const two = repo();
  put(d.home, { "config/hfy-limit/config.json": JSON.stringify({ host_key: KEY, factor: 1.2, repos: { [d.dir]: { refuse_at: "budget" } } }) });
  ok(d.run("on"));
  ok(d.run("on", "--repo", two)); // the last --repo counts, and that is the first folder again
  const second = { ...d, dir: two };
  return later(second, ["on"]).then(async (r) => {
    ok(r);
    assert.match(ok(d.run("off")), /It stays on for other folders/);
    assert.ok(sound(d));
    assert.deepEqual(config(d), { host_key: KEY, factor: 1.2, repos: { [d.dir]: { refuse_at: "budget", enabled: false }, [two]: { enabled: true } } });
    ok(await later(second, ["off"]));
    assert.equal(sound(d), false);
  });
});

test("off is for the person, closes what is open, and works with a mistake in the settings", () => {
  const d = home();
  ok(d.run("on"));
  d.json("start", "--task", "t");
  d.env.HFY_LIMIT_HOST_KEY = "";
  assert.deepEqual([d.run("off").status, sound(d)], [2, true]);
  d.env.HFY_LIMIT_HOST_KEY = KEY;
  ok(d.run("off"));
  assert.match(readFileSync(join(d.records(), "ledger.jsonl"), "utf8"), /"task":"t"/);
  assert.equal(existsSync(join(d.records(), "base/t")), false);
  put(d.home, { "config/hfy-limit/config.json": "{ no" });
  const r = d.run("on");
  assert.deepEqual([r.status, /not readable JSON/.test(r.stderr), existsSync(d.plugin)], [2, true, false]);
});

test("what is not ours in a folder of that name is never removed, and off says so", () => {
  // Also under the very names our own files have.
  for (const name of ["SKILL.md", "bin/hfy-limit", "hooks/hooks.json", ".claude-plugin/plugin.json", "lib/hook.mjs", "notes.1.tmp", "sub/deep/x.txt"]) {
    const d = home({ ...THEIRS, [`skills/hfy-limit/${name}`]: "mine\n" });
    const before = print(d.claude);
    assert.match(d.run("on").stderr, /did not come from this tool, but lies where its files go; nothing was changed/, name);
    assert.deepEqual([print(d.claude), config(d)], [before, { host_key: KEY }]);
    const said = ok(d.run("off"));
    assert.deepEqual(print(d.claude), before, name);
    // A folder of the person is named, not what is in it.
    assert.ok(said.includes(`. ${join(d.plugin, name.replace(/^sub.*/, "sub"))} in its folder did not come from this tool and was left alone.`), said);
    assert.doesNotMatch(said, /Nothing of it is left/);
  }
  // Laid beside our files later: ours go, so that the limit ends, and theirs stay.
  const d = home();
  ok(d.run("on"));
  put(d.plugin, { "notes.md": "mine\n", "lib/own.mjs": "mine\n" });
  assert.match(ok(d.run("off")), /and 1 more in its folder did not come from this tool and was left alone/);
  assert.deepEqual(Object.keys(print(d.plugin)).length, 2);
});

test("a file is ours only by one of our names and our sentence together: a note that quotes it and a changed copy stay, whenever they came", () => {
  const large = `// ${MARK}\n${"x".repeat(1_100_000)}`;
  const theirs: Files = {
    "notes.md": `What is this folder? It says: ${MARK}\n`, "hooks/hooks.json.mine": `{"description":"${MARK}","hooks":{}}\n`, "lib/notes.mjs": `// ${MARK}\n`, "lib/hook.mjs.old": `// ${MARK}\n`, "hook.mjs": `// ${MARK}\n`,
    "bin/hooks.json": MARK, "notes.1.tmp": "", "lib/sub/hook.mjs": `// ${MARK}\n`, "lib/hook.mjs": large,
  };
  for (const [name, text] of Object.entries(theirs)) {
    const named = name.replace(/^lib\/sub\/.*/, "lib/sub");
    for (const before of [true, false]) {
      if (!before && text === large) continue; // our own file is there
      const d = home();
      if (!before) ok(d.run("on"));
      put(d.plugin, { [name]: text });
      const was = print(d.plugin)[join(d.plugin, name)];
      if (before) {
        const r = d.run("on");
        assert.deepEqual([r.status, r.stderr], [2, `hfy-limit: ${join(d.plugin, named)} did not come from this tool, but lies where its files go; nothing was changed\n`]);
        assert.deepEqual(config(d), { host_key: KEY });
      }
      const said = ok(d.run("off"));
      assert.ok(said.includes(`${join(d.plugin, named)} in its folder did not come from this tool and was left alone.`), said);
      assert.deepEqual([print(d.plugin), sound(d)], [{ [join(d.plugin, name)]: was }, false], name);
    }
  }
  // A folder with nothing in it is the person's as well.
  const d = home();
  mkdirSync(join(d.plugin, "ideas"), { recursive: true });
  assert.equal(d.run("on").status, 2);
  assert.ok(ok(d.run("off")).includes(`${join(d.plugin, "ideas")} in its folder did not come`));
  assert.ok(existsSync(join(d.plugin, "ideas")));
});

test("our names are those of the files that on writes, and halves of them are ours too", () => {
  const d = home();
  ok(d.run("on"));
  assert.deepEqual(readdirSync(join(d.plugin, "lib")).filter((f) => !NAMES.includes(f)), []);
  put(d.plugin, { "lib/hook.mjs.77.tmp": "", "bin/hfy-limit.78.tmp": `#!/bin/sh\n# ${MARK}\n` });
  assert.match(ok(d.run("off")), /Nothing of it is left/);
  assert.equal(existsSync(d.plugin), false);
});

test("settings of the limit that are kept elsewhere, with a link here: the file there is written, and the link stays", { skip: process.platform === "win32" }, () => {
  const d = home();
  const [link, kept] = [join(d.home, "config/hfy-limit/config.json"), join(tmp(), "kept.json")];
  const point = (to: string): void => (rmSync(link, { force: true }), symlinkSync(to, link));
  cpSync(link, kept);
  point(kept);
  ok(d.run("on"));
  assert.deepEqual([readlinkSync(link), JSON.parse(readFileSync(kept, "utf8"))], [kept, { host_key: KEY, repos: { [d.dir]: { enabled: true } } }]);
  ok(d.run("off"));
  assert.deepEqual([readlinkSync(link), JSON.parse(readFileSync(kept, "utf8")).repos, readdirSync(dirname(kept))], [kept, { [d.dir]: { enabled: false } }, ["kept.json"]]);
  // It leads nowhere: nothing is changed.
  point(join(d.home, "gone.json"));
  const r = d.run("on");
  assert.deepEqual([r.status, /ENOENT/.test(r.stderr), readlinkSync(link), existsSync(d.plugin), existsSync(join(d.home, "gone.json"))], [2, true, join(d.home, "gone.json"), false, false]);
});

test("a link in place of the folder, or in it, is not followed", { skip: process.platform === "win32" }, () => {
  const mine = tmp();
  // It even says that it is ours: a copy the person keeps elsewhere.
  const text = "// Made by `hfy-limit on`, removed by `hfy-limit off`.\n";
  put(mine, { "lib/a.mjs": text });
  for (const at of [".", "lib"]) {
    const d = home();
    if (at === "lib") mkdirSync(d.plugin);
    symlinkSync(at === "lib" ? join(mine, "lib") : mine, join(d.plugin, at === "lib" ? "lib" : "").replace(/\/$/, ""));
    assert.equal(d.run("on").status, 2);
    assert.match(ok(d.run("off")), /was left alone/);
    assert.deepEqual([existsSync(join(d.plugin, "lib/a.mjs")), readFileSync(join(mine, "lib/a.mjs"), "utf8")], [true, text]);
  }
});

test("what Claude Code is told to start, when, how long it waits, and that a failure holds nothing up", () => {
  const d = home();
  ok(d.run("on"));
  const { hooks } = JSON.parse(readFileSync(join(d.plugin, "hooks/hooks.json"), "utf8"));
  const run = { type: "command", command: process.execPath, args: ["--no-warnings", join(d.plugin, "lib/hook.mjs")], timeout: 10, onFailure: "continue" };
  const quick = { ...run, timeout: 6 };
  assert.deepEqual(hooks, {
    UserPromptSubmit: [{ hooks: [run] }],
    SessionStart: [{ hooks: [run] }],
    PreToolUse: [{ matcher: "Write|Edit", hooks: [quick] }, { matcher: "Bash", hooks: [{ ...quick, if: "Bash(hfy-limit *)" }] }],
    Stop: [{ hooks: [run] }],
    SessionEnd: [{ hooks: [run] }],
  });
});

test("on for every folder, for a folder below, and for one reached by a link", () => {
  const d = home();
  put(d.home, { "config/hfy-limit/config.json": JSON.stringify({ host_key: KEY, enabled: true }) });
  ok(d.run("on"));
  assert.match(ok(d.run("off")), /It stays on for other folders/);
  assert.ok(sound(d));
  const e = home();
  mkdirSync(join(e.dir, "below"));
  const link = join(e.home, "link");
  symlinkSync(e.dir, link, "junction");
  const at = (dir: string, name: string): string => ok(spawnSync(process.execPath, ["--no-warnings", join(ROOT, "src/limit/cli.ts"), name], { cwd: dir, env: e.env, encoding: "utf8" }));
  at(join(e.dir, "below"), "on");
  assert.deepEqual(config(e).repos, { [e.dir]: { enabled: true } });
  put(e.home, { "config/hfy-limit/config.json": JSON.stringify({ host_key: KEY, repos: { [link]: { enabled: true, factor: 1.1 } } }) });
  at(e.dir, "off");
  assert.deepEqual(config(e).repos, { [link]: { enabled: false, factor: 1.1 } });
  if (process.platform !== "win32") assert.equal(statSync(join(e.home, "config/hfy-limit/config.json")).mode & 0o777, 0o600);
});

test("two switches at once take turns", async () => {
  const d = home();
  const lock = join(d.home, "config/hfy-limit/lock");
  put(d.home, { "config/hfy-limit/lock": "another" });
  const waiting = later(d, ["on"]);
  await new Promise((done) => setTimeout(done, 1500));
  assert.deepEqual([config(d), existsSync(d.plugin)], [{ host_key: KEY }, false]);
  rmSync(lock);
  ok(await waiting);
  assert.deepEqual([sound(d), existsSync(lock)], [true, false]);
});

/** A copy of our program in a folder with a difficult name, and a person whose folder is as difficult. */
function moved(): Home & { readonly source: string; at(name: string): Ran; prompt(session: string): any } {
  const d = home({});
  const source = join(tmp(), process.platform === "win32" ? "it's a $b `c`" : `it's a "b" $c \`d\``);
  for (const f of ["src/limit", "src/git.ts"]) cpSync(join(ROOT, f), join(source, f), { recursive: true });
  put(source, { "package.json": '{"type":"module"}' });
  const claude = join(d.home, "it's $mine");
  Object.assign(d.env, { CLAUDE_CONFIG_DIR: claude });
  const plugin = join(claude, "skills/hfy-limit");
  const at = (name: string): Ran => spawnSync(process.execPath, ["--no-warnings", join(source, "src/limit/cli.ts"), name, "--repo", d.dir], { env: d.env, encoding: "utf8" });
  const prompt = (session_id: string): any => {
    const { args } = JSON.parse(readFileSync(join(plugin, "hooks/hooks.json"), "utf8")).hooks.Stop[0].hooks[0];
    return JSON.parse(ok(spawnSync(process.execPath, args, { env: d.env, encoding: "utf8", input: JSON.stringify({ session_id, cwd: d.dir, hook_event_name: "UserPromptSubmit" }) })));
  };
  return { ...d, claude, plugin, source, at, prompt };
}

test("spaces, quotes and signs of the shell in a path change nothing: the plugin's command starts our program", { skip: spawnSync("bash", ["-c", "true"]).status !== 0 }, () => {
  const d = moved();
  ok(d.at("on"));
  const { args } = JSON.parse(readFileSync(join(d.plugin, "hooks/hooks.json"), "utf8")).hooks.Stop[0].hooks[0];
  const said = ok(spawnSync(process.execPath, args, { env: d.env, encoding: "utf8", input: JSON.stringify({ session_id: "s", cwd: d.dir, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "hfy-limit status --json", timeout: 9 } }) }));
  const { permissionDecision, updatedInput } = JSON.parse(said).hookSpecificOutput;
  assert.deepEqual([permissionDecision, updatedInput.timeout], ["allow", 9]);
  assert.match(updatedInput.command, /^'.*\/skills\/hfy-limit\/bin\/hfy-limit' status --json$/);
  d.prompt("s");
  const r = spawnSync("bash", ["-c", updatedInput.command], { cwd: d.dir, env: { ...d.env, CLAUDE_CODE_SESSION_ID: "s" }, encoding: "utf8" });
  assert.equal(JSON.parse(ok(r)).task, "s.1");
});

test("a copy that no longer matches the repository says so once in a session, until on is typed again", () => {
  const d = moved();
  ok(d.at("on"));
  assert.equal(d.prompt("a").systemMessage, undefined);
  const file = join(d.source, "src/limit/units.ts");
  const was = readFileSync(file, "utf8");
  put(d.source, { "src/limit/units.ts": `${was}// newer\n` });
  const said = d.prompt("b");
  assert.match(said.systemMessage, /was changed or moved since the limit was switched on, and this session still uses the older copy\. To renew it, type the `on` command again\./);
  assert.match(said.hookSpecificOutput.additionalContext, /^The person you work for measures/);
  ok(d.at("on"));
  assert.equal(d.prompt("c").systemMessage, undefined);
  assert.match(readFileSync(join(d.plugin, "lib/units.mjs"), "utf8"), /newer/);
  rmSync(join(d.source, "src"), { recursive: true });
  assert.match(d.prompt("d").systemMessage, /changed or moved/);
  // The copy can switch off, but not on.
  const own = (name: string): Ran => spawnSync(process.execPath, ["--no-warnings", join(d.plugin, "lib/cli.mjs"), name, "--repo", d.dir], { env: d.env, encoding: "utf8" });
  assert.match(own("on").stderr, /switch on with src\/limit\/cli\.ts of the repository/);
  assert.ok(sound(d));
  // A program that cannot even start must not end with code 2: by that Claude Code would block the prompt.
  put(d.plugin, { "lib/tree.mjs": `${readFileSync(join(d.plugin, "lib/tree.mjs"), "utf8")}broken(` });
  assert.throws(() => d.prompt("e"), /1 !== 0|1,/);
  put(d.plugin, { "lib/tree.mjs": readFileSync(join(d.plugin, "lib/tree.mjs"), "utf8").replace(/broken\($/, "") });
  ok(own("off"));
  assert.deepEqual([existsSync(d.plugin), readdirSync(join(d.claude, "skills"))], [false, []]);
});

/** Runs a switch with a fault at one step after the other until it gets through; `check` looks at what is left. The files of the copy are written and removed all alike,
 * three steps each, so of those every fourth step is taken; the first steps and the last are all taken. */
async function faults(name: "on" | "off", fault: string, check: (d: Home, r: Ran) => void): Promise<number> {
  const AHEAD = "60000"; // a killed command keeps its lock for half a minute
  const run = (steps: readonly number[]): Promise<boolean[]> =>
    Promise.all(steps.map(async (step) => {
      const d = home();
      if (name === "off") ok(await later(d, ["on"]));
      const before = others(d);
      const r = await later(d, [name], { [fault]: String(step) });
      assert.deepEqual(others(d), before, `${name} ${fault} ${step}`);
      config(d); // whole, whichever it is
      const through = r.status === 0;
      check(d, r);
      // Whatever was left behind, the next call puts it right.
      ok(await later(d, [name], { AHEAD }));
      assert.equal(sound(d), name === "on");
      if (name === "on") ok(await later(d, ["off"], { AHEAD }));
      assert.deepEqual([others(d), existsSync(d.plugin)], [before, false]);
      return through;
    }));
  for (let at = 1; at < 200; at += at < 13 ? 4 : 16) {
    const steps = [0, 1, 2, 3].map((i) => at + i * (at < 13 ? 1 : 4));
    const through = (await run(steps)).indexOf(true);
    if (through < 0) continue;
    const end = steps[through] as number;
    await run([end - 3, end - 2, end - 1].filter((s) => s > 0));
    return end;
  }
  return assert.fail("never through");
}

test("killed at any step: the files of the person are whole, and what is there of the plugin is all of it or does not load", async () => {
  assert.ok((await faults("on", "KILL_AT", (d) => void sound(d))) >= 10);
  assert.ok((await faults("off", "KILL_AT", (d) => void sound(d))) >= 4);
});

test("a full disk: on leaves nothing half done, and off works all the same", async () => {
  await faults("on", "FULL_AT", (d, r) => assert.deepEqual([r.status === 0, /ENOSPC/.test(r.stderr)], [sound(d), !existsSync(d.plugin)]));
  await faults("off", "FULL_AT", (d, r) => {
    assert.deepEqual([r.status, sound(d)], [0, false]);
    // Off that could not be written down says why.
    if (config(d).repos[d.dir].enabled) assert.match(r.stdout, /^The writing limit is off, for every folder: ENOSPC: no space left on device, \w+\. Nothing of it is left/);
  });
});
