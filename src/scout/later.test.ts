// The smaller faults the review found, each on the case that showed it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { git, print, put } from "../limit/testkit.ts";
import { keyOf } from "./layer.ts";
import { HFY, desk } from "./testkit.ts";

type Desk = ReturnType<typeof desk>;
const ok = (r: { status: number | null; stderr: string; stdout: string }): string => {
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return r.stdout;
};
/** The project under another name, and hfy and the hooks as they run there. */
function moved(d: Desk) {
  const to = join(d.base, "renamed project");
  renameSync(d.dir, to);
  const e = desk();
  return { dir: to, ...at(d, to), base: e.base };
}
import { spawn, spawnSync } from "node:child_process";
import { CLI, HOOK, NODE } from "./texts.ts";
function at(d: Desk, dir: string) {
  const hfy = (...args: string[]) => spawnSync(NODE, ["--no-warnings", CLI, ...args], { cwd: dir, env: d.env, encoding: "utf8" });
  /** A hook as Claude Code would start it: with the arguments that stand in the settings file of the project. */
  const hook = (input: object) => {
    const all = JSON.parse(readFileSync(join(dir, ".claude/settings.local.json"), "utf8"));
    const args = all.hooks.PreToolUse.at(-1).hooks[0].args as string[];
    assert.equal(args[1], HOOK);
    return spawnSync(NODE, args, { cwd: dir, env: d.env, encoding: "utf8", input: JSON.stringify({ session_id: "s", cwd: dir, ...input }) });
  };
  return { hfy, hook };
}
const all = (dir: string) => print(dir);

test("after the project folder is renamed, the hooks still hold the helpers and off still cleans up", () => {
  for (const before of [null, '{\n  "model": "x"\n}\n']) {
    const d = desk();
    if (before !== null) put(d.dir, { ".claude/settings.local.json": before });
    const start = all(d.dir);
    const names = Object.keys(start).map((f) => f.slice(d.dir.length));
    ok(d.hfy("scout", "on", "--yes"));
    const m = moved(d);
    const held = m.hook({ hook_event_name: "PreToolUse", tool_name: "Bash", agent_type: "reader", tool_input: { command: "echo > made" } });
    assert.match(held.stdout, /"permissionDecision":"deny"/, held.stderr);
    assert.match(ok(m.hfy("scout", "status")), /is on[^]*was moved or renamed/);
    assert.match(ok(m.hfy("scout", "off")), /is off/);
    assert.deepEqual(Object.keys(all(m.dir)).map((f) => f.slice(m.dir.length)), names);
    for (const f of names) assert.equal(all(m.dir)[m.dir + f], start[d.dir + f], f);
    assert.ok(!existsSync(join(m.dir, ".claude/agents")));
  }
});

test("after a rename, on starts again instead of refusing because of its own files", () => {
  const d = desk();
  ok(d.hfy("scout", "on", "--yes"));
  const m = moved(d);
  assert.match(ok(m.hfy("scout", "on", "--yes")), /is on/);
  assert.equal(JSON.parse(readFileSync(join(m.dir, ".claude/settings.local.json"), "utf8")).hooks.PreToolUse.length, 1);
  ok(m.hfy("scout", "off"));
  assert.ok(!existsSync(join(m.dir, ".claude")));
  assert.doesNotMatch(readFileSync(join(m.dir, ".git/info/exclude"), "utf8"), /hfy-scout/);
});

test("renamed after the hooks were removed by hand: off still takes its files away", () => {
  const d = desk();
  put(d.dir, { ".claude/settings.local.json": "{}\n" });
  ok(d.hfy("scout", "on", "--yes"));
  writeFileSync(join(d.dir, ".claude/settings.local.json"), "{}\n");
  const m = moved(d);
  ok(m.hfy("scout", "off"));
  assert.ok(!existsSync(join(m.dir, ".claude/agents")));
});

test("a copy of the project is cleaned by off and the first one stays on", () => {
  const d = desk();
  ok(d.hfy("scout", "on", "--yes"));
  const copy = join(d.base, "a copy");
  git(d.base, "init", "-q", "a copy");
  for (const f of [".claude/settings.local.json", ".claude/agents/reader.md", ".claude/agents/checker.md"]) put(copy, { [f]: readFileSync(join(d.dir, f), "utf8") });
  ok(at(d, copy).hfy("scout", "off"));
  assert.ok(!existsSync(join(copy, ".claude")));
  assert.match(ok(d.hfy("scout", "status")), /is on/);
  ok(d.hfy("scout", "off"));
});

/** The files of a folder by their path in it, without git's own. */
const inside = (dir: string) => Object.fromEntries(Object.entries(print(dir)).map(([f, text]) => [f.slice(dir.length), text]).filter(([f]) => !/^[\\/]\.git\b(?!.*exclude)/.test(f as string)));
const MINE = '{"model":  "x",\n\n "env": {}}'; // a layout that no program would write

test("a new folder at the place of one that was moved is a folder of its own, and each comes back byte for byte", () => {
  for (const linked of [false, true]) {
    const d = desk();
    const first = linked ? join(d.base, "a tree") : d.dir;
    const second = join(d.base, "moved away");
    const make = () => (linked ? git(d.dir, "worktree", "add", "-q", "--force", "--detach", first) : (git(d.base, "init", "-q", first), put(first, { "b.js": "1\n" })));
    if (linked) make();
    put(first, { ".claude/settings.local.json": MINE });
    const start = [inside(first), inside(d.dir)];
    const was = at(d, first);
    ok(was.hfy("scout", "on", "--yes"));
    if (linked) git(d.dir, "worktree", "move", first, second);
    else renameSync(first, second);
    make();
    put(first, { ".claude/settings.local.json": `${MINE} ` });
    const fresh = inside(first);
    assert.match(ok(was.hfy("scout", "status")), /is off/);
    ok(was.hfy("scout", "on", "--yes"));
    const old = at(d, second);
    assert.match(ok(old.hfy("scout", "status")), /is on[^]*moved or renamed/);
    ok(was.hfy("scout", "off"));
    assert.deepEqual(inside(first), linked ? { ...fresh } : fresh);
    assert.match(old.hook({ hook_event_name: "PreToolUse", tool_name: "Bash", agent_type: "reader", tool_input: { command: "ls" } }).stdout, /"deny"/);
    ok(old.hfy("scout", "on", "--yes"));
    ok(old.hfy("scout", "off"));
    assert.deepEqual(inside(second), start[0]);
    if (linked) assert.deepEqual(inside(d.dir), start[1]);
  }
});

test("when the record is lost or damaged, status says so, the helpers are held and off still takes everything out", () => {
  for (const damage of [(f: string) => rmSync(f), (f: string) => writeFileSync(f, "")]) {
    const d = desk();
    const before = inside(d.dir);
    ok(d.hfy("scout", "on", "--yes", "--model", "claude-haiku-5-5"));
    const state = join(d.home, "state/hfy", readdirSync(join(d.home, "state/hfy"))[0] as string);
    for (const f of readdirSync(state).filter((f) => f.startsWith("on-"))) damage(join(state, f));
    for (const who of ["reader", "checker"]) assert.equal(d.bash("echo > made", who).out.permissionDecision, "deny");
    assert.match(ok(d.hfy("scout", "status")), /is on[^]*claude-haiku-5-5[^]*WARNING: the record[^]*is lost/);
    assert.match(ok(d.hfy("scout", "off")), /is off[^]*record was lost/);
    assert.deepEqual(inside(d.dir), before);
    assert.ok(!existsSync(join(d.dir, ".claude")));
  }
});

test("a helper file that the person changed is left by off, and does not count as the scout being on", () => {
  const d = desk();
  ok(d.hfy("scout", "on", "--yes"));
  const file = join(d.dir, ".claude/agents/reader.md");
  writeFileSync(file, `${readFileSync(file, "utf8")}and mine\n`);
  assert.match(ok(d.hfy("scout", "off")), /reader\.md was changed since/);
  assert.match(ok(d.hfy("scout", "status")), /is off/);
  assert.match(readFileSync(file, "utf8"), /and mine/);
});

test("with the .claude folder deleted by hand, off still cleans git's ignore list", () => {
  const d = desk();
  const before = inside(d.dir);
  ok(d.hfy("scout", "on", "--yes"));
  rmSync(join(d.dir, ".claude"), { recursive: true });
  ok(d.hfy("scout", "off"));
  assert.deepEqual(inside(d.dir), before);
});

test("status warns when a hook of the scout was removed or changed by hand", () => {
  for (const spoil of [(h: any) => delete h.PreToolUse, (h: any) => (h.PreToolUse[0].matcher = "Agent"), (h: any) => (h.PostToolUse = [])]) {
    const d = desk();
    ok(d.hfy("scout", "on", "--yes"));
    const file = join(d.dir, ".claude/settings.local.json");
    assert.doesNotMatch(ok(d.hfy("scout", "status")), /WARNING/);
    const s = JSON.parse(readFileSync(file, "utf8"));
    spoil(s.hooks);
    writeFileSync(file, JSON.stringify(s));
    const out = ok(d.hfy("scout", "status"));
    assert.match(out, /WARNING: the (PreToolUse|PostToolUse) hook[^]*can promise: nothing/);
  }
});

test("status warns when a setting names another model for the helpers' alias", () => {
  const d = desk();
  ok(d.hfy("scout", "on", "--yes"));
  put(d.home, { ".claude/settings.json": JSON.stringify({ env: { ANTHROPIC_DEFAULT_HAIKU_MODEL: "claude-opus-5-6" } }) });
  assert.match(ok(d.hfy("scout", "status")), /WARNING: ANTHROPIC_DEFAULT_HAIKU_MODEL[^\n]*claude-opus-5-6/);
  ok(d.hfy("scout", "on", "--yes", "--model", "claude-haiku-5-5"));
  assert.doesNotMatch(ok(d.hfy("scout", "status")), /ANTHROPIC_DEFAULT/);
});

test("on says so when it writes into a settings file that git would commit", () => {
  for (const tracked of [true, false]) {
    const d = desk();
    put(d.dir, { ".claude/settings.local.json": "{}\n" });
    if (tracked) (git(d.dir, "add", "-f", ".claude/settings.local.json"), git(d.dir, "commit", "-qm", "s"));
    assert.match(ok(d.hfy("scout", "on", "--yes")), /settings\.local\.json[^\n]*git[^\n]*paths of this computer/);
  }
  assert.doesNotMatch(ok(desk().hfy("scout", "on", "--yes")), /paths of this computer/);
});

test("no secret stays in the state folder: a checker's task, a question, an assignment in a check's output", () => {
  const made = `sk-ant-${"x".repeat(24)}`;
  const [pass, word, pwd] = ["zq-hunter2", "zq-abcd", "zq-zz9"] as const;
  const d = desk({ "a.js": "export const a = 1;\n", "fake.cjs": `console.log('DB_PASS=${pass} and db_password=${word} MYSQL_PWD=${pwd}'); process.exit(1);\n` });
  ok(d.hfy("scout", "on", "--yes"));
  const command = `API_TOKEN=${made} npm test`;
  d.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "checker", prompt: `Run \`${command}\` and report ${made}.` } });
  ok(d.hfy("scout", "keep", "--question", `what reads the key ${made}`, "a.js:1-1"));
  d.hfy("scout", "check", "node fake.cjs");
  const state = join(d.home, "state/hfy");
  const kept = readdirSync(state, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => readFileSync(join(e.parentPath, e.name), "latin1")).join("\n");
  for (const secret of [made, pass, word, pwd]) {
    assert.match(secret, /-/, "ids, hashes and names of temporary folders hold no such mark, so a secret is never found by chance");
    assert.ok(!kept.includes(secret), secret);
  }
  // the checker may still run exactly what it was given, and nothing else
  assert.equal(d.bash(`${HFY} scout check '${command}'`, "checker").stdout, "");
  assert.equal(d.bash(`${HFY} scout check 'API_TOKEN=other npm test'`, "checker").out.permissionDecision, "deny");
});

test("'a' and 'an' can be names: they are part of the question", () => {
  assert.notEqual(keyOf("what value does a get"), keyOf("what value does get"));
  assert.notEqual(keyOf("who calls an"), keyOf("who calls"));
  assert.equal(keyOf("Where is  the expiry?"), keyOf("where is expiry"));
});

test("a reader's answer with more than 30 ids or lines: what is not checked is said", () => {
  const d = desk();
  ok(d.hfy("scout", "on", "--yes"));
  const many = (make: (i: number) => string) => Array.from({ length: 33 }, (_, i) => make(i)).join(" ");
  const text = [many((i) => `gone${i}.js:1`), many((i) => `E${String(i).padStart(8, "0")}`), many((i) => `Q${String(i).padStart(12, "0")}`)].join("\n");
  const said = d.hook({ hook_event_name: "PostToolUse", tool_name: "Agent", tool_input: { subagent_type: "reader" }, tool_response: { status: "completed", agentId: "i", content: [{ type: "text", text }] } }).out.additionalContext as string;
  assert.match(said, /NOT CHECKED: 3 more Q keys, 3 more evidence ids, 3 more path:line/);
});

// seen once on the macOS job: the first opening of a layer by two commands at the same moment
test("many commands that open a new layer at the same moment all get it", async () => {
  const open = `process.env.XDG_STATE_HOME = process.argv[1]; const { layer, project } = await import(${JSON.stringify(new URL("./state.ts", import.meta.url).href)}); const p = project(process.argv[1]); while (Date.now() < Number(process.argv[2])); layer(p).close();`;
  const failed: string[] = [];
  for (let round = 0; round < 8; round++) {
    const d = desk();
    const at = Date.now() + 1500;
    await Promise.all([1, 2, 3, 4].map(() => new Promise<void>((done) => {
      const p = spawn(NODE, ["--no-warnings", "--input-type=module", "-e", open, d.home, String(at)]);
      let said = "";
      p.stderr.on("data", (b) => (said += b));
      p.on("close", (status) => (status === 0 || failed.push(/Error: [^\n]*/.exec(said)?.[0] ?? said), done()));
    })));
  }
  assert.deepEqual(failed, []);
});
