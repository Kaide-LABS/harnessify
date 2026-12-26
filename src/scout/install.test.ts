// `scout on | off | status`: what was there comes back byte for byte, and nothing of the person is overwritten.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join, parse } from "node:path";
import { git, print, put, refused } from "../limit/testkit.ts";
import { off, on } from "./install.ts";
import { project } from "./state.ts";
import { desk } from "./testkit.ts";

/** Everything in the project and in git's info folder, by content. */
const all = (dir: string) => ({ files: print(dir), folders: readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => !f.startsWith(".git") && lstatSync(join(dir, f)).isDirectory()).sort() });
const read = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
const ok = (r: { status: number | null; stderr: string; stdout: string }): string => {
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return r.stdout;
};

test("on places two helpers, four hooks and a private ignore block; off leaves nothing", () => {
  const d = desk();
  const before = all(d.dir);
  assert.match(ok(d.hfy("scout", "status")), /is off/);
  ok(d.hfy("scout", "on", "--yes"));
  assert.match(read(d.dir, ".claude/agents/reader.md"), /^---\nname: reader\n[^]*\nmodel: haiku\ntools: Read, Grep, Glob, Bash\n/);
  assert.match(read(d.dir, ".claude/agents/checker.md"), /\nmodel: haiku\ntools: Bash, Read\n/);
  assert.deepEqual(Object.keys(JSON.parse(read(d.dir, ".claude/settings.local.json")).hooks), ["SessionStart", "PreToolUse", "PostToolUse", "PostToolUseFailure"]);
  assert.equal(git(d.dir, "status", "--porcelain"), "", "nothing new for git to commit");
  assert.match(ok(d.hfy("scout", "status")), /is on[^]*can promise[^]*can not promise/);
  ok(d.hfy("scout", "off"));
  assert.deepEqual(all(d.dir), before);
  assert.match(ok(d.hfy("scout", "off")), /is not on/);
});

test("Windows line ends, a mark at the start and hooks of the person come back byte for byte", () => {
  const d = desk();
  const mine = '\uFEFF{\r\n\t"permissions": {"allow": ["Bash(ls:*)"]},\r\n\t"hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "mine"}]}]}\r\n}';
  put(d.dir, { ".claude/settings.local.json": mine, ".claude/agents/other.md": "---\r\nname: other\r\n---\r\nx" });
  writeFileSync(join(d.dir, ".git/info/exclude"), "a\r\nb"); // no line end at the end
  const before = all(d.dir);
  ok(d.hfy("scout", "on", "--yes"));
  const now = read(d.dir, ".claude/settings.local.json");
  assert.ok(now.startsWith("\uFEFF{\r\n") && !/[^\r]\n/.test(now));
  assert.equal(JSON.parse(now.slice(1)).hooks.PreToolUse.length, 2);
  ok(d.hfy("scout", "off"));
  assert.deepEqual(all(d.dir), before);
});

test("twice on is safe, and new settings on an open install still undo to the start", () => {
  const d = desk();
  put(d.dir, { ".claude/settings.local.json": "{}\n" });
  const before = all(d.dir);
  ok(d.hfy("scout", "on", "--yes"));
  const once = all(d.dir);
  assert.match(ok(d.hfy("scout", "on", "--yes")), /already on/);
  assert.deepEqual(all(d.dir), once);
  ok(d.hfy("scout", "on", "--yes", "--model", "claude-haiku-5-5", "--min-files", "5"));
  assert.match(read(d.dir, ".claude/agents/reader.md"), /\nmodel: claude-haiku-5-5\n/);
  assert.match(ok(d.hfy("scout", "status")), /model set: claude-haiku-5-5\. reader limits: 5 files/);
  assert.equal(JSON.parse(read(d.dir, ".claude/settings.local.json")).hooks.SessionStart.length, 1);
  ok(d.hfy("scout", "off"));
  assert.deepEqual(all(d.dir), before);
});

test("a helper of the person with the same name, as a file or inside one, stops on and changes nothing", () => {
  for (const theirs of [{ ".claude/agents/reader.md": "mine\n" }, { ".claude/agents/team/x.md": "---\nname: 'checker'\ndescription: mine\n---\n" }, { ".claude/agents/y.md": "---\nname: Read-Er # mine\n---\n" }] as Record<string, string>[]) {
    const d = desk();
    put(d.dir, theirs);
    const before = all(d.dir);
    const r = d.hfy("scout", "on", "--yes");
    assert.equal(r.status, 2);
    assert.match(r.stderr, /same name[^]*nothing was changed/);
    assert.deepEqual(all(d.dir), before);
  }
});

test("a helper of the person in their home is not touched, and is named", () => {
  const d = desk();
  put(d.home, { ".claude/agents/reader.md": "---\nname: reader\n---\nmine\n" });
  assert.match(ok(d.hfy("scout", "on", "--yes")), /has the same name/);
  ok(d.hfy("scout", "off"));
  assert.equal(read(d.home, ".claude/agents/reader.md"), "---\nname: reader\n---\nmine\n");
});

test("what the person changed after on is kept by off", () => {
  const d = desk();
  put(d.dir, { ".claude/settings.local.json": '{\n  "model": "x"\n}\n' });
  ok(d.hfy("scout", "on", "--yes"));
  const s = JSON.parse(read(d.dir, ".claude/settings.local.json"));
  s.env = { MINE: "1" };
  s.hooks.PreToolUse.push({ matcher: "Write", hooks: [{ type: "command", command: "mine" }] });
  writeFileSync(join(d.dir, ".claude/settings.local.json"), JSON.stringify(s, null, 2));
  writeFileSync(join(d.dir, ".claude/agents/reader.md"), "I made this mine\n");
  writeFileSync(join(d.dir, ".git/info/exclude"), `${read(d.dir, ".git/info/exclude")}added-later\n`);
  const out = ok(d.hfy("scout", "off"));
  assert.match(out, /reader\.md was changed since/);
  assert.equal(read(d.dir, ".claude/agents/reader.md"), "I made this mine\n");
  assert.ok(!existsSync(join(d.dir, ".claude/agents/checker.md")));
  const after = JSON.parse(read(d.dir, ".claude/settings.local.json"));
  assert.deepEqual(after, { model: "x", hooks: { PreToolUse: [{ matcher: "Write", hooks: [{ type: "command", command: "mine" }] }] }, env: { MINE: "1" } });
  assert.match(read(d.dir, ".git/info/exclude"), /added-later/);
  assert.doesNotMatch(read(d.dir, ".git/info/exclude"), /hfy-scout/);
});

test("a link in the way is never written through", () => {
  for (const make of [
    (dir: string, out: string) => symlinkSync(out, join(dir, ".claude")),
    (dir: string, out: string) => (mkdirSync(join(dir, ".claude")), symlinkSync(join(out, "s.json"), join(dir, ".claude/settings.local.json"))),
    (dir: string, out: string) => (mkdirSync(join(dir, ".claude")), symlinkSync(out, join(dir, ".claude/agents"))),
    (dir: string, out: string) => (mkdirSync(join(dir, ".claude/agents"), { recursive: true }), symlinkSync(join(out, "nothing"), join(dir, ".claude/agents/reader.md"))),
  ]) {
    const d = desk();
    const out = join(d.base, "outside");
    put(out, { "s.json": "{}" });
    make(d.dir, out);
    const before = print(out);
    const r = d.hfy("scout", "on", "--yes");
    assert.equal(r.status, 2, r.stdout);
    assert.match(r.stderr, /link/);
    assert.deepEqual(print(out), before);
  }
});

test("a link made after on is not written through by off", () => {
  const d = desk();
  ok(d.hfy("scout", "on", "--yes"));
  const out = join(d.base, "outside.json");
  writeFileSync(out, "theirs\n");
  rmSync(join(d.dir, ".claude/settings.local.json"));
  symlinkSync(out, join(d.dir, ".claude/settings.local.json"));
  assert.match(ok(d.hfy("scout", "off")), /is now a link/);
  assert.equal(readFileSync(out, "utf8"), "theirs\n");
});

test("settings that can not be read, a model that is none, a folder without git", () => {
  const d = desk();
  put(d.dir, { ".claude/settings.local.json": "{ // no\n" });
  const before = all(d.dir);
  assert.equal(d.hfy("scout", "on", "--yes").status, 2);
  assert.equal(d.hfy("scout", "on", "--yes", "--model", "a\nb").status, 2);
  assert.equal(d.hfy("scout", "on", "--yes", "--min-files", "-1").status, 2);
  assert.deepEqual(all(d.dir), before);
  const bare = desk({ "a.js": "1\n" }, false);
  const was = all(bare.dir);
  ok(bare.hfy("scout", "on", "--yes"));
  ok(bare.hfy("scout", "off"));
  assert.deepEqual(all(bare.dir), was);
});

test("status names what would take the choice of the model away", () => {
  const d = desk();
  ok(d.hfy("scout", "on", "--yes"));
  put(d.home, { ".claude/settings.json": JSON.stringify({ env: { CLAUDE_CODE_SUBAGENT_MODEL_FORCE: "1", CLAUDE_CODE_SUBAGENT_MODEL: "opus" }, availableModels: ["opus"], disableAllHooks: true }) });
  const out = ok(d.hfy("scout", "status"));
  assert.match(out, /WARNING: CLAUDE_CODE_SUBAGENT_MODEL_FORCE[^]*availableModels[^]*disableAllHooks/);
  rmSync(join(d.dir, ".claude/agents/checker.md"));
  assert.match(ok(d.hfy("scout", "status")), /checker\.md is missing/);
});

test("many on and off at the same moment end in one whole state", async () => {
  const d = desk();
  const before = all(d.dir);
  const ran = await Promise.all([1, 2, 3, 4, 5, 6].map((i) => d.later("scout", ...(i % 3 === 0 ? ["off"] : ["on", "--yes"]))));
  assert.deepEqual(ran.map((r) => r.status), [0, 0, 0, 0, 0, 0], ran.map((r) => r.stderr).join(""));
  ok(d.hfy("scout", "on", "--yes"));
  assert.equal(JSON.parse(read(d.dir, ".claude/settings.local.json")).hooks.SessionStart.length, 1);
  ok(d.hfy("scout", "off"));
  assert.deepEqual(all(d.dir), before);
});

test("a linked work folder is offered the helpers without their hooks: on says so, status there warns until on was run there", () => {
  const d = desk();
  const tree = join(d.base, "a tree");
  git(d.dir, "worktree", "add", "-q", "--detach", tree);
  const there = (command: string): string => ok(d.hfy("scout", command, "--repo", tree, "--yes"));
  assert.doesNotMatch(there("status"), /WARNING/, "off everywhere: there is no helper to warn of");
  for (const again of [/ is on in /, /already on/]) {
    const said = ok(d.hfy("scout", "on", "--yes"));
    assert.match(said, again);
    assert.match(said, /linked work folder[^\n]*git worktree add[^\n]*without the scout's hooks[^\n]*run `hfy scout on` in that folder/);
  }
  const warned = there("status");
  assert.match(warned, /is off in [^\n]*a tree\.\nWARNING: it is on in the main folder [^\n]*a project,[^\n]*Run `hfy scout on` here, in [^\n]*a tree\./);
  assert.doesNotMatch(there("on"), /linked work folder/);
  assert.match(there("status"), /is on in/);
  assert.doesNotMatch(there("status"), /WARNING/);
  there("off");
  ok(d.hfy("scout", "off"));
  assert.doesNotMatch(there("status"), /WARNING/);
  assert.doesNotMatch(ok(d.hfy("scout", "status")), /WARNING/);
});

test("scout on shows what it will do and asks: without a yes nothing is written", () => {
  const d = desk();
  const before = all(d.dir);
  const r = d.hfy("scout", "on");
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /sends the question[^]*What the helpers `reader` and `checker` cost is not counted[^]*make: [^\n]*reader\.md[^]*Nothing was changed\. Add --yes to do it\./);
  assert.match(r.stdout, /make: [^\n]*settings\.local\.json/);
  assert.doesNotMatch(r.stdout, /scout is on in/);
  assert.deepEqual(all(d.dir), before);
  ok(d.hfy("scout", "on", "--yes"));
  assert.match(ok(d.hfy("scout", "on")), /already on/, "nothing to do, so nothing is asked");
  assert.match(ok(d.hfy("scout", "status")), /At most \$1 a day is spent on questions to `hfy find`[^\n]*`reader` and `checker` cost is not counted/);
});

test("the home folder and the root of a disk are no project: scout on refuses there and writes nothing", () => {
  const d = desk();
  const refused = (folder: string, ...more: string[]): void => {
    const r = d.hfy("scout", "on", "--repo", folder, ...more);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stderr, /is your home folder or a whole disk[^]*cd \/d /);
  };
  refused(d.home, "--yes");
  assert.equal(existsSync(`${d.home}/.claude/agents`), false);
  refused(parse(d.dir).root); // without --yes: were it not refused, nothing would be written there either
  git(d.home, "init", "-q");
  mkdirSync(`${d.home}/code/inner`, { recursive: true });
  refused(`${d.home}/code/inner`, "--yes");
  assert.equal(existsSync(`${d.home}/.claude/agents`), false);
});

test("a rename that Windows refuses for a moment is tried again; one that is refused for good ends with its own error and changes nothing", () => {
  const d = desk();
  const was = process.env.XDG_STATE_HOME;
  process.env.XDG_STATE_HOME = d.env.XDG_STATE_HOME;
  try {
    const p = project(d.dir);
    const settings = join(p.root, ".claude/settings.local.json");
    const before = all(d.dir);
    assert.throws(() => refused(Infinity, settings, () => void on(p)), { code: "EPERM", message: /operation not permitted, rename/ });
    assert.deepEqual(all(d.dir), before);
    assert.equal(refused(3, settings, () => void on(p)), 4);
    assert.equal(JSON.parse(read(d.dir, ".claude/settings.local.json")).hooks.SessionStart.length, 1);
    off(p);
    assert.deepEqual(all(d.dir), before);
  } finally {
    if (was === undefined) delete process.env.XDG_STATE_HOME;
    else process.env.XDG_STATE_HOME = was;
  }
});
