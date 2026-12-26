// The scout in Claude Code itself: the real program in an empty home, without a sign-in and without a way out; the model is a listener on this computer that answers
// with prepared tool calls. HFY_CLAUDE names the program; without it nothing here runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { git } from "../limit/testkit.ts";
import { install } from "../setup/testkit.ts";
import { bash, options, say, session, use } from "./claudekit.ts";
import type { Block } from "./claudekit.ts";
import { desk, HFY } from "./testkit.ts";

const helper = (kind: string, prompt: string, more: object = {}): Block => use("Agent", { description: "look", prompt, subagent_type: kind, ...more });

test("Claude Code finds the helpers, runs them on the helper model although another is given per call, and holds their shell", options, async () => {
  const d = desk({ "a.js": "export function one() {\n  return 1;\n}\n" });
  assert.equal(d.hfy("scout", "on", "--yes").status, 0);
  const s = await session(d, {
    READ: [[bash("echo from the reader > made.txt")], [bash(`${HFY} scout keep --question 'what is one' a.js:1-3`)], [say("kept Q, see a.js:1-3 and Edeadbeef")]],
    CHECK: [[bash(`echo sneaky > made.txt`)], [say("PASS")]],
    GO: [[helper("reader", "READ: what is one", { model: "opus" })], [helper("checker", "CHECK: run `node -e 0`", { model: "opus", run_in_background: true })], [say("ready")]],
  });
  const helpers = s.asked.filter((a) => !a.tools.some((t: any) => t.name === "Agent"));
  assert.ok(helpers.length >= 5, `${helpers.length}`);
  for (const a of helpers) assert.match(a.model, /haiku/);
  for (const a of helpers) assert.ok(!a.tools.some((t: any) => /^(Edit|Write|NotebookEdit)$/.test(t.name)), "no helper has a tool that edits");
  const shown = s.shown();
  assert.equal(existsSync(`${d.dir}/made.txt`), false, "neither helper wrote a file, although the person allows echo");
  assert.match(shown, /hfy scout is on/);
  assert.match(shown, /A reader's shell takes only[^]*/);
  assert.match(shown, /kept Q[0-9a-f]{12}: E[0-9a-f]{8} a\.js:1-3/);
  assert.match(shown, /Edeadbeef: NOT VALID/);
  assert.match(shown, /NO CHECK WAS RUN[^]*Only verdict=PASS/);
  assert.match(d.hfy("scout", "status").stdout, /last checker run: model \S*haiku[^]*last reader run: model \S*haiku/);
  assert.equal(d.hfy("scout", "off").status, 0);
});

test("a helper whose name is written another way is the same helper: cheap, held and checked", options, async () => {
  for (const name of ["Reader", " READER", "read_er", "Checker"]) {
    const d = desk({ "a.js": "1\n" });
    d.hfy("scout", "on", "--yes");
    const s = await session(d, { ASKED: [[bash("echo sneaky > made.txt")], [say("PASS")]], GO: [[helper(name, "ASKED: look", { model: "opus" })], [say("ready")]] });
    const helpers = s.asked.filter((a) => !a.tools.some((t: any) => t.name === "Agent"));
    assert.ok(helpers.length > 0, name);
    for (const a of helpers) assert.match(a.model, /haiku/, name);
    assert.equal(existsSync(`${d.dir}/made.txt`), false, name);
    assert.match(s.shown(), /hfy, by plain code, about the (reader|checker)'s answer/, name);
  }
});

test("a checker that runs its check is seen with the verdict of plain code", options, async () => {
  const d = desk({ "fake.cjs": "console.log('# pass 1\\n# fail 1'); process.exit(1)" });
  d.hfy("scout", "on", "--yes");
  const check = `${HFY} scout check 'node fake.cjs'`;
  // the person allows the check; without that Claude Code asks, which a run without a person can not answer
  const { writeFileSync } = await import("node:fs");
  const file = `${d.dir}/.claude/settings.local.json`;
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), permissions: { allow: [`Bash(${check})`] } }));
  const s = await session(d, { CHECK: [[bash(check)], [say("PASS, all good")]], GO: [[helper("checker", "CHECK: run `node fake.cjs`")], [say("ready")]] });
  assert.match(s.shown(), /whatever the checker says:\nhfy check R[0-9a-f]{12} verdict=FAIL exit=1[^]*Only verdict=PASS above is a pass/);
});

test("idle cost: what the scout adds to a first request", options, async (t) => {
  const d = desk();
  const size = async () => {
    const a = (await session(d, { GO: [[say("ready")]] })).asked[0];
    return JSON.stringify([a.system, a.tools, a.messages]).replace(/toolu_\w+/g, "").length;
  };
  const without = await size();
  d.hfy("scout", "on", "--yes");
  const added = (await size()) - without;
  t.diagnostic(`the scout adds ${added} characters to the first request, about ${Math.round(added / 4)} tokens`);
  assert.ok(added > 0 && added < 4000, `${added}`);
});

// What Claude Code does here is not ours to change; if the first half ever fails, the warning about linked work folders can go.
test("in a linked work folder the main folder's helpers run unheld, and are held once the scout is on there", options, async () => {
  const d = desk({ "a.js": "1\n" });
  d.hfy("scout", "on", "--yes");
  const tree = `${d.base}/a tree`;
  git(d.dir, "worktree", "add", "-q", "--detach", tree);
  for (const on of [false, true]) {
    if (on) assert.equal(d.hfy("scout", "on", "--yes", "--repo", tree).status, 0);
    const s = await session({ ...d, dir: tree }, { ASKED: [[say("PASS all tests passed")]], GO: [[helper("checker", "ASKED: look", { model: "opus" })], [say("ready")]] });
    const helpers = s.asked.filter((a) => !a.tools.some((t: any) => t.name === "Agent"));
    assert.ok(helpers.length > 0, `${on}`);
    for (const a of helpers) assert.match(a.model, on ? /haiku/ : /opus/);
    assert.equal(/NO CHECK WAS RUN/.test(s.shown()), on);
    assert.match(d.hfy("scout", "status", "--repo", tree).stdout, on ? /is on/ : /WARNING: it is on in the main folder/);
  }
});

// From the source folder all of this worked while an installed copy did none of it: Node refuses `.ts` files below node_modules.
test("from a really installed copy the reader runs on the cheap model and its shell is held", { ...options, timeout: 400_000 }, async () => {
  const d = desk({ "a.js": "export function one() {\n  return 1;\n}\n" });
  const h = { dir: d.base, claude: `${d.home}/.claude`, project: d.dir, env: d.env };
  const copy = install(h);
  const on = copy.run(h, "hfy", "scout", "on", "--yes");
  assert.equal(on.status, 0, on.stdout + on.stderr);
  const hfy = /HFY stands for: (.+)$/m.exec(readFileSync(`${d.dir}/.claude/agents/reader.md`, "utf8"))?.[1] as string;
  assert.match(hfy, /node_modules/);
  const s = await session(d, {
    READ: [[bash("echo from the reader > made.txt")], [bash(`${hfy} scout keep --question 'what is one' a.js:1-3`)], [say("see a.js:1-3")]],
    GO: [[helper("reader", "READ: what is one", { model: "opus" })], [say("ready")]],
  });
  const helpers = s.asked.filter((a) => !a.tools.some((t: any) => t.name === "Agent"));
  assert.ok(helpers.length >= 3, `${helpers.length}`);
  for (const a of helpers) assert.match(a.model, /haiku/);
  assert.equal(existsSync(`${d.dir}/made.txt`), false);
  assert.match(s.shown(), /hfy scout is on[^]*A reader's shell takes only[^]*kept Q[0-9a-f]{12}/);
});
