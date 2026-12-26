// `hfy-limit on` and `off`: what they leave in the folder of Claude Code, whatever else is there and whenever they are stopped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, readlinkSync, rmSync, statSync, symlinkSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { NAMES, intact, sign } from "./copy.ts";
import { unsettled } from "./state.ts";
import { isOn, mayOff, offAll, planOff, planOn, replace, skills } from "./switch.ts";
import type { Changes } from "./switch.ts";
import { host } from "./task.ts";
import { ROOT, desk, later, print, put, refused, repo, tmp } from "./testkit.ts";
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

/** The parts of switch.ts, called in this process with the variables of this home. */
function here<T>(d: Home, work: () => T): T {
  const names = ["CLAUDE_CONFIG_DIR", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "HFY_LIMIT", "HFY_LIMIT_HOST_KEY", "CLAUDE_CODE_SESSION_ID"];
  const was = names.map((n) => process.env[n]);
  const set = (values: readonly (string | undefined)[]): void => names.forEach((n, i) => void (values[i] === undefined ? delete process.env[n] : (process.env[n] = values[i])));
  set(names.map((n) => d.env[n]));
  try {
    return work();
  } finally {
    set(was);
  }
}
/** Every file and folder of the home and the project, with what it holds. */
function everything(d: Home): Map<string, string> {
  const found = new Map<string, string>();
  for (const top of [d.home, d.dir])
    for (const e of readdirSync(top, { recursive: true, withFileTypes: true })) {
      const path = join(e.parentPath, e.name);
      if (!path.includes(`${d.dir}/.git`)) found.set(path, e.isFile() ? readFileSync(path, "latin1") : "");
    }
  return found;
}
/** Is each path that changed named in the plan, or does it lie in a named folder of records; and does each named path change? */
function matches(d: Home, plan: Changes, work: () => void): void {
  const before = everything(d);
  work();
  const after = everything(d);
  const records = plan.change.filter((p) => existsSync(p) && statSync(p).isDirectory());
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter((p) => before.get(p) !== after.get(p));
  const named = [...plan.make, ...plan.change, ...plan.remove];
  assert.deepEqual(changed.filter((p) => !named.includes(p) && !records.some((r) => p.startsWith(r + sep))), []);
  assert.deepEqual(named.filter((p) => !changed.includes(p) && !records.includes(p)), []);
}
const EMPTY = { make: [], change: [], remove: [] };
const work = ({ make, change, remove }: Changes) => ({ make, change, remove });

test("a tool file that was changed stays and stops on; one without a fingerprint and a half-written one are ours", () => {
  const d = home();
  ok(d.run("on"));
  const hook = join(d.plugin, "lib/hook.mjs");
  const signed = readFileSync(hook, "utf8");
  assert.ok(intact(signed, MARK));
  assert.match(signed, /^\/\/ Made by .*off`\. \[[0-9a-f]{16}\]\n/);
  put(d.plugin, { "lib/hook.mjs": `${signed}// mine\n` });
  assert.match(d.run("on").stderr, /did not come from this tool/);
  assert.ok(ok(d.run("off")).includes(`${hook} in its folder did not come`));
  assert.deepEqual(Object.keys(print(d.plugin)), [hook]);
  put(d.plugin, { "lib/hook.mjs": `// ${MARK}\nold\n`, "lib/tree.mjs.5.tmp": sign(`// ${MARK}\nwhole\n`, MARK).slice(0, -3) });
  assert.match(ok(d.run("off")), /Nothing of it is left/);
});

test("sign and intact: the fingerprint fits the text as it was; JSON stays JSON", () => {
  const text = JSON.stringify({ description: `x ${MARK}`, other: MARK });
  const signed = sign(text, MARK);
  assert.equal(JSON.parse(signed).other, MARK);
  assert.deepEqual([intact(text, MARK), intact(signed, MARK), intact(signed.replace("other", "mine!"), MARK), intact("nothing", MARK)], [true, true, false, false]);
});

test("planOn and planOff change nothing, and name what on and off then change", () => {
  const d = home();
  rmSync(join(d.home, "config"), { recursive: true });
  d.env.CLAUDE_CONFIG_DIR = join(d.home, "new/claude");
  here(d, () => {
    const untouched = everything(d);
    const first = planOn(d.dir);
    assert.deepEqual([everything(d), isOn(d.dir), work(planOff(d.dir))], [untouched, false, EMPTY]);
    assert.ok(first.make.includes(join(d.home, "new")) && first.make.includes(join(d.home, "config/hfy-limit/config.json")));
    matches(d, first, () => ok(d.run("on")));
    assert.deepEqual([isOn(d.dir), work(planOn(d.dir))], [true, EMPTY]);
    // A plugin that is out of date is renewed; the settings are not touched.
    put(skills(), { "hfy-limit/hooks/hooks.json": `{"description":"${MARK}"}` });
    const again = planOn(d.dir);
    assert.deepEqual(work(again), { make: [], change: [join(skills(), "hfy-limit/hooks/hooks.json")], remove: [] });
    matches(d, again, () => ok(d.run("on")));
    d.env.HFY_LIMIT_HOST_KEY = KEY;
  });
  put(d.home, { "config/hfy-limit/config.json": JSON.stringify({ host_key: KEY, repos: { [d.dir]: { enabled: true } } }) });
  here(d, () => matches(d, planOff(d.dir), () => ok(d.run("off"))));
});

test("planOff with task records: an open one names the records folder, closed ones do not, and records are never work by themselves", () => {
  const d = home();
  ok(d.run("on"));
  d.json("start", "--task", "t");
  here(d, () => {
    const plan = planOff(d.dir);
    assert.ok(plan.change.includes(d.records()));
    assert.ok(planOff(null).change.includes(d.records()));
    matches(d, plan, () => ok(d.run("off")));
  });
  ok(d.run("on"));
  here(d, () => {
    const plan = planOff(d.dir);
    assert.ok(!plan.change.includes(d.records()));
    const before = print(d.records());
    matches(d, plan, () => ok(d.run("off")));
    assert.deepEqual(print(d.records()), before);
    for (const record of [null, '{"closed":false}', "damaged"]) {
      if (record !== null) put(d.records(), { "tasks/u.json": record });
      for (const folder of [d.dir, null]) assert.deepEqual(work(planOff(folder)), EMPTY, `${record} ${folder}`);
    }
  });
});

test("planOff with a setting that nobody knows names no records folder, since off makes none then", () => {
  const d = home();
  ok(d.run("on"));
  put(d.home, { "config/hfy-limit/config.json": JSON.stringify({ unknown: 1, repos: { [d.dir]: { enabled: true } } }) });
  here(d, () => {
    host.here = true;
    try {
      const plan = planOff(null);
      assert.deepEqual(plan.make, []);
      matches(d, plan, () => void offAll());
    } finally {
      host.here = false;
    }
  });
});

test("unsettled: a missing folder, and an open, a closed, a damaged and a lost record; no file changes", () => {
  const d = home();
  ok(d.run("on"));
  assert.equal(unsettled(join(d.home, "nowhere")), false);
  d.json("start", "--task", "t");
  const dir = d.records();
  const is = (expected: boolean): void => {
    const before = print(dir);
    assert.deepEqual([unsettled(dir), print(dir)], [expected, before]);
  };
  is(true);
  d.json("close", "--task", "t");
  is(false);
  const sound = readFileSync(join(dir, "tasks/t.json"), "utf8");
  put(dir, { "tasks/t.json": sound.replace('"closed":true', '"closed":true ,"x":1') });
  is(true);
  put(dir, { "tasks/t.json": sound, "base/lost/x": "x" });
  is(true);
  put(dir, { "tasks/lost.json.bad": "" });
  is(false);
});

test("planOff and offAll where the manifest is gone: on by the settings, and off afterwards", () => {
  const d = home();
  ok(d.run("on"));
  rmSync(join(d.plugin, ".claude-plugin"), { recursive: true });
  here(d, () => {
    assert.equal(isOn(d.dir), false);
    const plan = planOff(d.dir);
    assert.equal(plan.change.length, 1);
    matches(d, planOff(null), () => void offAll());
    assert.deepEqual([config(d).repos, existsSync(d.plugin)], [{ [d.dir]: { enabled: false } }, false]);
  });
});

test("offAll: folders that are there and gone, the general switch, key order and unknown keys; refused without key or terminal", () => {
  const d = home();
  const two = repo();
  const gone = join(d.home, "gone");
  ok(d.run("on"));
  ok(d.run("on", "--repo", two));
  const settings = (all: object): void => put(d.home, { "config/hfy-limit/config.json": JSON.stringify(all) });
  settings({ host_key: KEY, enabled: true, repos: { [gone]: { enabled: true }, [two]: { enabled: true, factor: 1.1 }, [d.dir]: {} } });
  here(d, () => {
    delete process.env.HFY_LIMIT_HOST_KEY;
    const before = everything(d);
    for (const call of [() => mayOff(null), () => mayOff(d.dir), () => offAll()]) assert.throws(call, /^Error: This command is for the person or the host\./);
    assert.deepEqual(everything(d), before);
    process.env.HFY_LIMIT_HOST_KEY = KEY;
    assert.match(offAll(), /^The writing limit is off everywhere\. Nothing of it is left/);
    const after = config(d);
    assert.deepEqual([after.enabled, Object.keys(after.repos), after.repos[gone], after.repos[two]], [false, [gone, two, d.dir], { enabled: false }, { enabled: false, factor: 1.1 }]);
    assert.equal(existsSync(d.plugin), false);
    // An unknown key is kept. Its folder's key cannot be read then, so only the host may.
    settings({ mystery: 1, enabled: true });
    host.here = true;
    try {
      offAll();
    } finally {
      host.here = false;
    }
    assert.deepEqual(config(d), { mystery: 1, enabled: false });
  });
});

test("settings that are no JSON: one sentence with the path, before anything is changed", () => {
  const d = home();
  const file = join(d.home, "config/hfy-limit/config.json");
  for (const text of ["{ no", "[]", '{"repos":{"a":1}}']) {
    put(d.home, { "config/hfy-limit/config.json": text });
    here(d, () => {
      for (const call of [() => planOn(d.dir), () => planOff(d.dir), () => planOff(null), () => mayOff(null), () => offAll(), () => isOn(d.dir)]) assert.throws(call, { message: `${file} is not readable JSON` });
    });
    assert.deepEqual([readFileSync(file, "utf8"), existsSync(d.plugin)], [text, false]);
  }
});

test("a settings file that is a link: the plan names the real file", { skip: process.platform === "win32" }, () => {
  const d = home();
  const [link, kept] = [join(d.home, "config/hfy-limit/config.json"), join(tmp(), "kept.json")];
  cpSync(link, kept);
  rmSync(link);
  symlinkSync(kept, link);
  here(d, () => {
    assert.ok(planOn(d.dir).change.includes(kept));
    ok(d.run("on"));
    assert.ok(planOff(d.dir).change.includes(kept));
    ok(d.run("off"));
    assert.equal(readlinkSync(link), kept);
  });
});

test("a rename that Windows refuses for a moment is tried again; one that is refused for good ends with its own error and the old file", () => {
  const dir = tmp();
  const file = join(dir, "a.json");
  put(dir, { "a.json": "old" });
  assert.throws(() => refused(Infinity, file, () => replace(file, "new", 0o600)), { code: "EPERM", message: /operation not permitted, rename/ });
  assert.deepEqual([readFileSync(file, "utf8"), readdirSync(dir)], ["old", ["a.json"]]);
  assert.equal(refused(3, file, () => replace(file, "new", 0o600)), 4);
  assert.deepEqual([readFileSync(file, "utf8"), readdirSync(dir)], ["new", ["a.json"]]);
});
