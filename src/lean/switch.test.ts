// `hfy on | off lean`, `hfy lean allow`: the person's settings file comes back byte for byte, and nothing of theirs is lost on the way.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join } from "node:path";
import { git, print, put } from "../limit/testkit.ts";
import { inside } from "../setup/testkit.ts";
import type { Home } from "../setup/testkit.ts";
import { desk } from "../scout/testkit.ts";
import { HELD, LEAN } from "./list.mjs";
import { allow, isOn, off, on, planOff, planOn } from "./switch.ts";
import { FILE, call, good, session, settings } from "./testkit.ts";
import type { Desk } from "./testkit.ts";

const LOADED = LEAN.filter((t) => !HELD.includes(t));
const all = (dir: string) => ({ files: print(dir), folders: readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => !f.startsWith(".git") && lstatSync(join(dir, f)).isDirectory()).sort() });
const json = (d: Desk) => JSON.parse(readFileSync(settings(d), "utf8").replace(/^\uFEFF/, ""));
const lean = (d: Desk, word: string): string => good(d.hfy(word, "lean", "--yes"));
const scout = (d: Desk, word: string): string => good(d.hfy("scout", word, ...(word === "on" ? ["--yes"] : [])));
const records = (d: Desk): string[] => (existsSync(join(d.home, "state/harnessify/lean")) ? readdirSync(join(d.home, "state/harnessify/lean")) : []);
/** Runs `work` in this process, in the home and project of this desk. */
const within = <T>(d: Desk, work: () => T): Promise<T> => inside({ dir: d.base, claude: join(d.home, ".claude"), project: d.dir, env: d.env } as Home, work);

const HOOK = '{"matcher": "Bash", "hooks": [{"type": "command", "command": "mine"}]}';
const FILES: Record<string, string | null> = {
  "no file": null,
  "an empty file": "",
  "an empty object": "{}",
  "an odd empty object": "{ }\n\n",
  "line ends of Windows and a mark at the start": `\uFEFF{\r\n\t"permissions": {"allow": ["Bash(ls:*)"]},\r\n\t"hooks": {"SessionStart": [${HOOK}]}\r\n}`,
  "one line": `{"permissions":{"deny":["WebFetch"]},"hooks":{"SessionStart":[${HOOK}]}}`,
  "empty parts": '{"permissions": {"deny": []}, "hooks": {"SessionStart": [], "UserPromptSubmit": []}}\n',
  "a key that stands twice and a number no program can hold": '{ "a": 1, "a": 2,\n "n": 12345678901234567890, "e": 1e999 }',
  "letters": '{\n  "env": {"NAME": "Zoë ü \\u00fc 漢字"}\n}\n',
};

for (const [what, text] of Object.entries(FILES)) {
  const start = (): Desk => {
    const d = desk();
    if (text !== null) put(d.dir, { [FILE]: text });
    return d;
  };
  test(`on, off: the same bytes again: ${what}`, () => {
    const d = start();
    const before = all(d.dir);
    lean(d, "on");
    assert.deepEqual(json(d).permissions.deny.slice(-LOADED.length), LOADED);
    assert.deepEqual(Object.keys(json(d).hooks), ["SessionStart", "UserPromptSubmit"]);
    const now = readFileSync(settings(d), "utf8");
    assert.equal(now.startsWith("\uFEFF"), text?.startsWith("\uFEFF") === true, "the mark at the start");
    assert.equal(/\r\n/.test(now), /\r\n/.test(text ?? ""));
    if (/\r\n/.test(now)) assert.doesNotMatch(now, /[^\r]\n/, "no line end of the other kind");
    assert.match(good(d.hfy("features")), /^lean +on /m);
    lean(d, "off");
    assert.deepEqual(all(d.dir), before);
    assert.deepEqual(records(d), []);
  });
  const orders = [["lean on", "scout on", "lean off", "scout off"], ["lean on", "scout on", "scout off", "lean off"], ["scout on", "lean on", "lean off", "scout off"], ["scout on", "lean on", "scout off", "lean off"], ["lean on", "scout on", "allow", "scout off", "lean off"], ["lean on", "scout on", "allow", "lean off", "scout off"], ["lean on", "scout on", "again", "lean off", "scout off"], ["scout on", "lean on", "again", "scout off", "lean off"]];
  test(`with the scout, in every order: the same bytes again: ${what}`, () => {
    for (const order of orders) {
      const d = start();
      const before = all(d.dir);
      for (const step of order) {
        const [who, word] = step.split(" ") as [string, string];
        if (who === "again") good(d.hfy("scout", "on", "--yes", "--model", "sonnet"));
        else if (who === "allow") good(d.hfy("lean", "allow", "Workflow"));
        else (who === "lean" ? lean : scout)(d, word);
        const text = existsSync(settings(d)) ? readFileSync(settings(d), "utf8") : "";
        const done = order.slice(0, order.indexOf(step) + 1);
        for (const [name, mark] of [["lean", "hfy-lean"], ["scout", "hfy-scout"]] as const) assert.equal(text.includes(mark), done.includes(`${name} on`) && !done.includes(`${name} off`), `${order}: ${name} after ${step}`);
      }
      assert.deepEqual(all(d.dir), before, `${order}`);
    }
  });
}

test("the scout does not take lean's hooks for its own, nor lean the scout's", () => {
  const d = desk();
  lean(d, "on");
  assert.match(good(d.hfy("scout", "status")), /^hfy scout is off/);
  assert.match(good(d.hfy("scout", "off")), /is not on/);
  lean(d, "off");
  scout(d, "on");
  assert.match(good(d.hfy("lean", "status")), /^Lean is off/);
  assert.match(lean(d, "off"), /nothing to do/);
});

test("what the person adds while lean is on stays, in its own layout, and only our entries go", () => {
  const d = desk();
  put(d.dir, { [FILE]: '{\n  "permissions": {\n    "deny": ["WebFetch"]\n  }\n}\n' });
  lean(d, "on");
  const now = readFileSync(settings(d), "utf8");
  // the person allows something, takes one of our entries out, and denies one of the same tools once more
  writeFileSync(settings(d), now.replace('"permissions": {', '"n": 12345678901234567890,\n  "permissions": {\n    "allow":   ["Bash(ls:*)"],').replace('"ReportFindings",', "").replace('["WebFetch"', '["Workflow", "WebFetch"'));
  lean(d, "off");
  assert.equal(readFileSync(settings(d), "utf8"), '{\n  "n": 12345678901234567890,\n  "permissions": {\n    "allow":   ["Bash(ls:*)"],\n    "deny": ["Workflow", "WebFetch"]\n  }\n}\n');
});

test("a file that did not exist and that Claude Code wrote into meanwhile keeps what it wrote", () => {
  const d = desk();
  lean(d, "on");
  const s = json(d);
  writeFileSync(settings(d), JSON.stringify({ ...s, permissions: { ...s.permissions, allow: ["Bash(ls:*)"] } }, null, 2));
  lean(d, "off");
  assert.deepEqual(json(d), { permissions: { allow: ["Bash(ls:*)"] } });
});

test("the hook taken out by hand: off still finds its entries; all taken out: off forgets its record", () => {
  const d = desk();
  put(d.dir, { [FILE]: '{"a": 1}' });
  lean(d, "on");
  const { hooks: _, ...rest } = json(d);
  writeFileSync(settings(d), JSON.stringify(rest));
  assert.match(good(d.hfy("features")), /^lean +off /m);
  lean(d, "off");
  assert.equal(readFileSync(settings(d), "utf8"), '{"a": 1}');
  lean(d, "on");
  writeFileSync(settings(d), '{"b": 1}');
  lean(d, "off");
  assert.equal(readFileSync(settings(d), "utf8"), '{"b": 1}');
  assert.deepEqual(records(d), []);
});

test("not valid, not UTF-8, another shape, a link: nothing is written, and it says why", () => {
  for (const text of ["{ // mine\n}", "[]", '{"permissions": []}', '{"permissions": {"deny": "Bash"}}', '{"hooks": {"SessionStart": {}}}', Buffer.from([0xff, 0xfe, 0x7b, 0, 0x7d, 0]), Buffer.from('{"a": "\xfc"}', "latin1")]) {
    const d = desk();
    put(d.dir, { [FILE]: text });
    const before = all(d.dir);
    const r = d.hfy("on", "lean", "--yes");
    assert.equal(r.status, 2, `${text}`);
    assert.match(r.stderr, /settings\.local\.json (is not|does not).*nothing was changed/);
    assert.deepEqual(all(d.dir), before);
    assert.deepEqual(records(d), []);
  }
  const d = desk();
  put(join(d.home, ".claude"), { "settings.json": "{" });
  assert.match(d.hfy("on", "lean", "--yes").stderr, /settings\.json is not readable JSON/);
  assert.ok(!existsSync(settings(d)));
  if (process.platform === "win32") return;
  for (const link of [".claude", FILE]) {
    const d = desk();
    put(d.base, { "far/settings.local.json": "{}" });
    mkdirSync(dirname(join(d.dir, link)), { recursive: true });
    symlinkSync(join(d.base, link === FILE ? "far/settings.local.json" : "far"), join(d.dir, link));
    assert.match(d.hfy("on", "lean", "--yes").stderr, /is a link/);
    assert.equal(readFileSync(join(d.base, "far/settings.local.json"), "utf8"), "{}");
  }
});

test("changed between the question and the yes: nothing is written, on and off", async () => {
  const d = desk();
  put(d.dir, { [FILE]: "{}" });
  await within(d, () => {
    planOn(d.dir);
    writeFileSync(settings(d), '{"mine": 1}');
    assert.throws(() => on(d.dir), /changed by something else meanwhile; nothing was written/);
    assert.equal(readFileSync(settings(d), "utf8"), '{"mine": 1}');
    assert.deepEqual(records(d), []);
    planOn(d.dir);
    on(d.dir);
    const now = readFileSync(settings(d), "utf8");
    planOff(d.dir);
    writeFileSync(settings(d), `${now} `);
    assert.throws(() => off(d.dir), /meanwhile/);
    assert.equal(readFileSync(settings(d), "utf8"), `${now} `);
    assert.equal(records(d).length, 1, "the way back stays");
  });
});

test("changed in the very moment of writing: the other's text stays, and nothing of ours is left", async () => {
  for (const text of [null, "{}"]) {
    const d = desk();
    if (text !== null) put(d.dir, { [FILE]: text });
    const real = fs.fsyncSync;
    // our new file is on the disk and not yet in place: now somebody else writes
    fs.fsyncSync = (fd) => {
      real(fd);
      writeFileSync(settings(d), '{"theirs": 1}');
    };
    syncBuiltinESMExports();
    try {
      await within(d, () => assert.throws(() => on(d.dir), /meanwhile; nothing was written/));
    } finally {
      fs.fsyncSync = real;
      syncBuiltinESMExports();
    }
    assert.equal(readFileSync(settings(d), "utf8"), '{"theirs": 1}');
    assert.deepEqual(readdirSync(dirname(settings(d))), ["settings.local.json"]);
    assert.deepEqual(records(d), []);
  }
});

test("the file keeps its rights, and no half-written file is left beside it", { skip: process.platform === "win32" }, () => {
  const d = desk();
  put(d.dir, { [FILE]: "{}" });
  chmodSync(settings(d), 0o600);
  lean(d, "on");
  assert.equal(statSync(settings(d)).mode & 0o777, 0o600);
  assert.deepEqual(readdirSync(dirname(settings(d))), ["settings.local.json"]);
  // a folder that can not be written: the error is said, and the file and the records are as before
  lean(d, "off");
  if (process.getuid?.() === 0) return;
  chmodSync(dirname(settings(d)), 0o500);
  assert.equal(d.hfy("on", "lean", "--yes").status, 2);
  chmodSync(dirname(settings(d)), 0o700);
  assert.equal(readFileSync(settings(d), "utf8"), "{}");
  assert.deepEqual(records(d), []);
});

test("which tools stay on: used lately in any project, named in the settings, held back by Claude Code itself", () => {
  const d = desk();
  assert.match(lean(d, "on"), /These tools go off.*: PushNotification, ReportFindings, ScheduleWakeup, Workflow\.\n[^]*holds their descriptions back[^]*CronCreate/);
  lean(d, "off");
  session(d, "-other-project/one", [call("Workflow", 2), call("ReportFindings", 40)]);
  put(join(d.home, ".claude"), { "settings.json": '{"permissions": {"allow": ["PushNotification(x)"]}}' });
  const said = lean(d, "on");
  assert.match(said, /Workflow \(used in the last 30 days\)/);
  assert.match(said, /PushNotification \(your own settings name it\)/);
  assert.deepEqual(json(d).permissions.deny, ["ReportFindings", "ScheduleWakeup"]);
  lean(d, "off");
  put(d.dir, { ".claude/settings.json": '{"permissions": {"ask": ["ScheduleWakeup"]}}', [FILE]: '{"permissions": {"deny": ["ReportFindings"]}}' });
  assert.match(lean(d, "on"), /No tool would go off here/);
  assert.equal(readFileSync(settings(d), "utf8"), '{"permissions": {"deny": ["ReportFindings"]}}');
});

test("where Claude Code's tool search is off all 13 go, but the notebook tool stays where there are notebooks or no git", () => {
  const with_ = (files: Record<string, string>, isGit = true): string[] => {
    const d = desk(files, isGit);
    put(join(d.home, ".claude"), { "settings.json": '{"env": {"ENABLE_TOOL_SEARCH": "false"}}' });
    lean(d, "on");
    return json(d).permissions.deny;
  };
  assert.deepEqual(with_({ "a.js": "" }), LEAN);
  assert.deepEqual(with_({ "a.js": "", "sub/x.ipynb": "{}" }), LEAN.filter((t) => t !== "NotebookEdit"));
  assert.deepEqual(with_({ "a.js": "" }, false), LEAN.filter((t) => t !== "NotebookEdit"));
});

test("allow: the tool comes back with its siblings, stays back when `on` is typed again, and off gives the same bytes", () => {
  const d = desk();
  put(join(d.home, ".claude"), { "settings.json": '{"env": {"ENABLE_TOOL_SEARCH": "0"}}' });
  put(d.dir, { [FILE]: '{"a": 1}' });
  assert.match(d.hfy("lean", "allow", "Workflow").stderr, /lean is not on/);
  lean(d, "on");
  assert.match(d.hfy("lean", "allow", "Bash").stderr, /has not switched off "Bash" here/);
  assert.match(good(d.hfy("lean", "allow", "croncreate")), /CronCreate, CronDelete, CronList are back/);
  const rest = LEAN.filter((t) => !t.startsWith("Cron"));
  const check = (): void => {
    assert.deepEqual(json(d).permissions.deny, rest);
    for (const e of ["SessionStart", "UserPromptSubmit"]) assert.deepEqual(json(d).hooks[e].map((g: any) => g.hooks[0].args[4]), [rest.join(",")]);
  };
  check();
  assert.match(lean(d, "on"), /nothing to do/);
  check();
  for (const t of rest.filter((t) => t !== "ExitWorktree")) good(d.hfy("lean", "allow", t));
  assert.equal(readFileSync(settings(d), "utf8"), '{"a": 1}', "the last one back switches lean off");
});

test("on again after Node moved: the hook is renewed, nothing stands twice, and off still gives the first bytes", () => {
  const d = desk();
  put(d.dir, { [FILE]: '{"a":1}' });
  lean(d, "on");
  const right = readFileSync(settings(d), "utf8");
  writeFileSync(settings(d), right.replaceAll(process.execPath.replaceAll("\\", "/"), "/old/node"));
  assert.match(good(d.hfy("features")), /^lean +off /m);
  lean(d, "on");
  assert.equal(readFileSync(settings(d), "utf8"), right);
  assert.equal(records(d).length, 1);
  lean(d, "off");
  assert.equal(readFileSync(settings(d), "utf8"), '{"a":1}');
});

test("a folder that was moved, copied, or whose record is gone", () => {
  const d = desk();
  put(d.dir, { [FILE]: '{"a":   1}' });
  lean(d, "on");
  const copy = { ...d, dir: join(d.base, "copy") };
  cpSync(d.dir, copy.dir, { recursive: true });
  const at = (dir: string, ...args: string[]) => inside({ dir: d.base, claude: join(d.home, ".claude"), project: dir, env: d.env } as Home, () => (args[0] === "off" ? off(dir) : on(dir)));
  return (async () => {
    await at(copy.dir, "off");
    assert.equal(readFileSync(settings(copy), "utf8"), '{"a":   1}');
    assert.equal(records(d).length, 1, "the first folder still needs its record");
    const moved = { ...d, dir: join(d.base, "moved") };
    renameSync(d.dir, moved.dir);
    await at(moved.dir, "off");
    assert.equal(readFileSync(settings(moved), "utf8"), '{"a":   1}');
    assert.deepEqual(records(d), []);
    await at(moved.dir, "on");
    rmSync(join(d.home, "state/harnessify/lean"), { recursive: true });
    assert.match(await at(moved.dir, "off"), /record was lost/);
    assert.deepEqual(json(moved), { a: 1 });
  })();
});

test("a record or a hook that was tampered with can not make lean deny or take out another tool", async () => {
  const d = desk();
  put(d.dir, { [FILE]: '{"permissions": {"deny": ["Bash"]}}' });
  lean(d, "on");
  writeFileSync(settings(d), readFileSync(settings(d), "utf8").replaceAll("PushNotification,Rep", "Bash,PushNotification,Rep"));
  const file = join(d.home, "state/harnessify/lean", records(d)[0] as string);
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), tools: ["Bash", "Workflow", "Monitor"] }));
  await within(d, () => {
    assert.throws(() => allow(d.dir, "Monitor"), /never switches off Bash/);
    off(d.dir);
  });
  assert.deepEqual(json(d), { permissions: { deny: ["Bash"] } });
  // the hook gone by hand, so that only the record says what is ours
  lean(d, "on");
  writeFileSync(settings(d), JSON.stringify({ permissions: json(d).permissions }));
  const again = join(d.home, "state/harnessify/lean", records(d)[0] as string);
  writeFileSync(again, JSON.stringify({ ...JSON.parse(readFileSync(again, "utf8")), tools: ["Bash", ...LOADED] }));
  lean(d, "off");
  assert.deepEqual(json(d), { permissions: { deny: ["Bash"] } });
});

test("remove switches it off in every folder; a folder that is gone does not stop it", () => {
  const d = desk();
  const two = join(d.base, "two");
  put(two, { [FILE]: '{ "b": 2 }' });
  git(two, "init", "-q");
  const gone = join(d.base, "gone");
  put(gone, { "a.js": "" });
  const before = all(d.dir);
  return inside({ dir: d.base, claude: join(d.home, ".claude"), project: d.dir, env: d.env } as Home, () => {
    for (const dir of [d.dir, two, gone]) on(dir);
    rmSync(gone, { recursive: true });
    assert.equal(records(d).length, 3);
    const said = good(d.hfy("remove", "--data", "--yes"));
    assert.ok(said.includes(`change: ${settings({ ...d, dir: two })}`), said);
    assert.doesNotMatch(said, /yours: .*lean/);
    assert.deepEqual(all(d.dir), before);
    assert.equal(readFileSync(join(two, FILE), "utf8"), '{ "b": 2 }');
    assert.ok(!existsSync(join(d.home, "state/harnessify")));
  });
});

test("said before the question: git would show the file, a version not tried, the folder above; the home folder is refused", async () => {
  const d = desk();
  assert.match(lean(d, "on"), /WARNING: git does not leave out [^]*do not commit it/);
  lean(d, "off");
  writeFileSync(join(d.dir, ".git/info/exclude"), "settings.local.json\n");
  session(d, "p/one", [{ type: "user", version: "2.0.1", timestamp: new Date().toISOString() }]);
  const said = lean(d, "on");
  assert.doesNotMatch(said, /git does not leave out/);
  assert.match(said, /WARNING: this was tried with Claude Code .* you have 2\.0\.1/);
  lean(d, "off");
  mkdirSync(join(d.dir, "sub"));
  await within(d, () => {
    assert.ok(planOn(join(d.dir, "sub")).notes.some((n) => n.includes("whole project")));
    assert.throws(() => planOn(d.home), /home folder/);
    assert.equal(isOn(d.dir), false);
  });
});
