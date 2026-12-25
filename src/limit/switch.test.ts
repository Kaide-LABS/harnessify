// `hfy-limit on` and `off`: what they leave in the folder of Claude Code, whatever else is there and whenever they are stopped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { desk, later, print, put, repo } from "./testkit.ts";
import type { Desk, Files, Ran } from "./testkit.ts";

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
  assert.match(readFileSync(join(d.plugin, "bin/hfy-limit"), "utf8"), /cli\.ts' "\$@"\n$/);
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
    assert.match(ok(d.run("off")), /Nothing of it is left in Claude Code\.\n$/);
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

test("a folder of that name that holds something else is left alone", () => {
  const d = home({ ...THEIRS, "skills/hfy-limit/SKILL.md": "mine\n" });
  const before = print(d.claude);
  assert.match(d.run("on").stderr, /holds something else \(SKILL\.md\); nothing was changed/);
  assert.deepEqual([print(d.claude), config(d)], [before, { host_key: KEY }]);
});

/** Runs a switch with a fault at each step in turn until it gets through; `check` looks at what is left. */
async function faults(name: "on" | "off", fault: string, check: (d: Home, r: Ran) => void): Promise<number> {
  for (let at = 1; at < 60; at += 3) {
    const ends = await Promise.all([at, at + 1, at + 2].map(async (step) => {
      const d = home();
      if (name === "off") ok(await later(d, ["on"]));
      const before = others(d);
      const r = await later(d, [name], { [fault]: String(step) });
      assert.deepEqual(others(d), before, `${name} ${fault} ${step}`);
      config(d); // whole, whichever it is
      const through = r.status === 0;
      check(d, r);
      // Whatever was left behind, the next call puts it right.
      ok(await later(d, [name]));
      assert.equal(sound(d), name === "on");
      if (name === "on") ok(await later(d, ["off"]));
      assert.deepEqual([others(d), existsSync(d.plugin)], [before, false]);
      return through;
    }));
    if (ends.some((e) => e)) return at;
  }
  return assert.fail("never through");
}

test("killed at any step: the files of the person are whole, and what is there of the plugin is all of it or does not load", async () => {
  assert.ok((await faults("on", "KILL_AT", (d) => void sound(d))) >= 10);
  assert.ok((await faults("off", "KILL_AT", (d) => void sound(d))) >= 4);
});

test("a full disk: on leaves nothing half done, and off works all the same", async () => {
  await faults("on", "FULL_AT", (d, r) => assert.deepEqual([r.status === 0, /ENOSPC/.test(r.stderr)], [sound(d), !existsSync(d.plugin)]));
  await faults("off", "FULL_AT", (d, r) => assert.deepEqual([r.status, sound(d)], [0, false]));
});
