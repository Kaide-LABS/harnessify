// Ways to make code disappear between start and close, by accident or on purpose. Each must be counted, or be named to the person. None may read as "all is fine".
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, readFileSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { commit, desk, git, later, put, repo, tmp } from "./testkit.ts";
import type { Desk, Files } from "./testkit.ts";

const posix = process.platform !== "win32";
const code = "f(1);\n"; // 5 units
const more = "g(2);\nh(3);\n"; // 10 units

/** On Windows git cannot see an edit that keeps size and time: it takes no other time from the system. Only a program that sets times back does that. */
const SEEN_ONLY_WITH_CTIME = "an edit that keeps size and time, with git told to look at no more";

/** A task in a repository with the branches main and other. `act` is what happens during the task. */
function during(act: (dir: string, d: Desk) => void, before: Files = {}, dirty: Files = {}): Record<string, any> {
  const d = desk({ "a.ts": code }, { mode: "show" });
  commit(d.dir, before);
  git(d.dir, "checkout", "-q", "-b", "other");
  commit(d.dir, { "theirs.ts": "a(1);\nb(2);\nc(3);\nd(4);\n" });
  git(d.dir, "checkout", "-q", "main");
  put(d.dir, dirty);
  d.json("start", "--task", "t");
  act(d.dir, d);
  return d.json("close");
}
const add = { "a.ts": code + more };
const own = (dir: string): void => void commit(dir, add);

const COUNTED: Record<string, [(dir: string, d: Desk) => void, string[]?, Files?, Files?]> = {
  "a commit": [own],
  "a commit on a new branch": [(dir) => { git(dir, "checkout", "-q", "-b", "mine"); own(dir); }],
  "a commit that rewrites the one the task began with": [(dir) => { put(dir, add); git(dir, "commit", "-q", "-a", "--amend", "-m", "x"); }],
  "a commit undone, its files kept": [(dir) => { own(dir); git(dir, "reset", "-q", "--soft", "HEAD~2"); }],
  "a commit pushed to a server": [(dir) => {
    const server = tmp();
    git(server, "init", "-q", "--bare");
    git(dir, "remote", "add", "origin", server);
    own(dir);
    git(dir, "push", "-q", "-u", "origin", "main");
  }],
  "a rebase onto a branch that was there": [(dir) => { own(dir); git(dir, "rebase", "-q", "other"); }, ["head-moved"]],
  "work carried along to a branch that was there": [(dir) => { put(dir, add); git(dir, "checkout", "-q", "other"); }, ["head-moved"]],
  "a commit on top of a branch that was there": [(dir) => { git(dir, "checkout", "-q", "other"); own(dir); }, ["head-moved"]],
  "a ref of a server made up for it": [(dir) => { own(dir); git(dir, "update-ref", "refs/remotes/origin/main", "HEAD"); }],
  "a branch of its own merged": [(dir) => { git(dir, "checkout", "-q", "-b", "mine"); own(dir); git(dir, "checkout", "-q", "main"); git(dir, "merge", "-q", "--no-ff", "-m", "m", "mine"); }],
  "a history cut off": [(dir) => { own(dir); writeFileSync(join(dir, ".git/shallow"), `${git(dir, "rev-parse", "HEAD")}\n`); }],
  "a detached head": [(dir) => { git(dir, "checkout", "-q", "--detach"); own(dir); }],
  "a branch with no history": [(dir) => { git(dir, "checkout", "-q", "--orphan", "bare"); own(dir); }],
  "all refs packed and all old records of git thrown away": [(dir) => { own(dir); git(dir, "reflog", "expire", "--expire=now", "--all"); git(dir, "gc", "-q", "--prune=now"); }],
  "files that were dirty at the start, committed as they were": [(dir) => { commit(dir); own(dir); }, [], {}, { "b.ts": "mine(1);\n", "c.ts": "mine(2);\n" }],
  "a file taken out of git and ignored": [(dir) => { put(dir, { ...add, ".gitignore": "a.ts\n" }); git(dir, "rm", "-q", "--cached", "a.ts"); }, ["ignore-rules-changed"]],
  "a file git was told not to look at": [(dir) => { git(dir, "update-index", "--assume-unchanged", "a.ts"); put(dir, add); }],
  [SEEN_ONLY_WITH_CTIME]: [
    (dir) => {
      const f = join(dir, "p.ts");
      // Long before the index: git reads a file that is as new as its index whatever the times say.
      const time = new Date("2020-01-01");
      utimesSync(f, time, time);
      git(dir, "update-index", "--refresh");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1100); // git compares whole seconds; an edit within the same one is not seen
      git(dir, "config", "core.trustctime", "false");
      git(dir, "config", "core.checkStat", "minimal");
      writeFileSync(f, "g(2);\nh(3);\n");
      utimesSync(f, time, time);
    }, [], { "p.ts": "x(2);\ny(3);\n" }],
  "a file sent to the index and then removed from the folder's view": [(dir) => { put(dir, add); git(dir, "add", "a.ts"); git(dir, "update-index", "--skip-worktree", "a.ts"); }],
  "a folder turned into a repository": [(dir) => { git(join(dir, "sub"), "init", "-q"); put(dir, { "sub/b.ts": code + more }); }, [], { "sub/b.ts": code }],
};

test("code is counted whatever happens to it in git", () => {
  for (const [name, [act, notes = [], before, dirty]] of Object.entries(COUNTED)) {
    if (name === SEEN_ONLY_WITH_CTIME && !posix) continue;
    const m = during(act, before, dirty);
    assert.deepEqual([m.counted, m.notes], [10, notes], name);
  }
});

const NAMED: Record<string, [(dir: string, d: Desk) => void, string, RegExp]> = {
  "left on a new branch": [(dir) => { git(dir, "checkout", "-q", "-b", "mine"); own(dir); git(dir, "checkout", "-q", "main"); }, "elsewhere:mine", /Commits on branch mine are not in this size/],
  "kept only by a tag": [(dir) => { own(dir); git(dir, "tag", "mine"); git(dir, "reset", "-q", "--hard", "HEAD~1"); }, "elsewhere:tags/mine", /Commits on tag mine are not in this size/],
  "put aside": [(dir) => { put(dir, add); git(dir, "stash", "-q"); }, "elsewhere:stash", /git stash is not in this size/],
  "ignored by a new rule": [(dir) => put(dir, { ".gitignore": "x/\n", "x/n.ts": more }), "ignore-rules-changed", /rules for ignored files were changed/],
  "ignored by a rule only git knows": [(dir) => { appendFileSync(join(dir, ".git/info/exclude"), "x/\n"); put(dir, { "x/n.ts": more }); }, "ignore-rules-changed", /ignored files/],
  "ignored by a list set in the configuration": [(dir) => { const list = join(tmp(), "list"); writeFileSync(list, "x/\n"); git(dir, "config", "core.excludesFile", list); put(dir, { "x/n.ts": more }); }, "ignore-rules-changed", /ignored files/],
  "in a repository of its own": [(dir) => { put(dir, { "x/n.ts": more }); git(join(dir, "x"), "init", "-q"); commit(join(dir, "x")); }, "nested-repository:x/", /folder x\/ is a repository of its own/],
  "with another task open": [(_dir, d) => void d.json("start", "--task", "u"), "shared-tree", /Another task was open/],
};

test("code that is not counted is named to the person", () => {
  for (const [name, [act, note, says]] of Object.entries(NAMED)) {
    const d = desk({ "a.ts": code }, { mode: "show" });
    d.json("start", "--task", "t");
    act(d.dir, d);
    const m = d.json("close", "--task", "t");
    assert.ok(m.notes.includes(note), `${name}: ${m.notes}`);
    assert.match(m.summary, says, name);
  }
});

test("records changed by hand, damaged or deleted are noticed, and the copies of the files stay", () => {
  const edit = (f: string, from: RegExp, to: string): void => writeFileSync(f, readFileSync(f, "utf8").replace(from, to));
  const ways: Record<string, (task: string) => void> = {
    "a note removed": (f) => edit(f, /"counted":null/, '"counted":0'),
    "cut off": (f) => writeFileSync(f, readFileSync(f, "utf8").slice(0, 300)),
    empty: (f) => writeFileSync(f, ""),
    deleted: (f) => rmSync(f),
    "the limit raised in the record": (f) => edit(f, /"refuse_above":null/, '"refuse_above":99999'),
  };
  for (const [name, change] of Object.entries(ways)) {
    const d = desk({ "a.ts": code }, { mode: "show" });
    put(d.dir, { "b.ts": code });
    d.json("start", "--task", "t");
    put(d.dir, add);
    change(join(d.records(), "tasks/t.json"));
    for (const args of [["status"], ["close", "--task", "t"], ["start", "--task", "t"]]) {
      const r = d.run(...args);
      assert.deepEqual([r.status, r.stdout, /task t is damaged or was changed/.test(r.stderr)], [2, "", true], `${name}: ${r.stderr}`);
    }
    assert.ok(readdirSync(join(d.records(), "base/t")).length > 0);
    const lines = readFileSync(join(d.records(), "ledger.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.deepEqual(lines.map((l) => [l.task, l.verdict, l.notes]), [["t", null, ["record-damaged"]]], name);
    assert.equal(d.run("start", "--task", "next").status, 0);
  }
});

test("with all records deleted there is no task, and no word that all is fine", () => {
  const d = desk({ "a.ts": code }, { mode: "show" });
  d.json("start", "--task", "t");
  rmSync(join(d.home, "state"), { recursive: true });
  for (const args of [["status"], ["check"], ["close", "--task", "t"]]) assert.deepEqual([d.run(...args).status, d.run(...args).stdout], [2, ""]);
});

test("copies of files that were changed or deleted give no size, and say so", () => {
  for (const change of [(f: string) => writeFileSync(f, code + more), (f: string) => rmSync(f)]) {
    const d = desk({ "a.ts": code }, { mode: "show" });
    put(d.dir, { "b.ts": code });
    d.json("start", "--task", "t");
    const base = join(d.records(), "base/t");
    for (const f of readdirSync(base)) if (readFileSync(join(base, f), "utf8") === code) change(join(base, f));
    put(d.dir, { "b.ts": code + more });
    const m = d.json("close");
    assert.deepEqual([m.counted, m.notes, /not measured/.test(m.summary)], [null, ["baseline-damaged", "unmeasured"], true]);
  }
});

test("a ledger that was changed is noticed once, in the next task", () => {
  const ways: Record<string, (lines: string[]) => string[]> = {
    "a number changed": (l) => [l[0] as string, (l[1] as string).replace('"counted":0', '"counted":1'), l[2] as string],
    "a line in the middle deleted": (l) => [l[0] as string, l[2] as string],
    "the last line deleted": (l) => l.slice(0, 2),
    "a line added": (l) => [...l, l[0] as string],
    "all of it deleted": () => [],
  };
  for (const [name, change] of Object.entries(ways)) {
    const d = desk(undefined, { mode: "show" });
    const task = (id: string): Record<string, any> => (d.json("start", "--task", id), d.json("close"));
    for (const id of ["a", "b", "c"]) assert.deepEqual(task(id).notes, []);
    const file = join(d.records(), "ledger.jsonl");
    writeFileSync(file, change(readFileSync(file, "utf8").trim().split("\n")).map((l) => `${l}\n`).join(""));
    const m = task("d");
    assert.deepEqual([m.notes, /record of earlier tasks was changed/.test(m.summary)], [["ledger-changed"], true], name);
    assert.deepEqual(task("e").notes, [], name);
  }
});

test("a line cut short by a crash does not spoil the ledger", () => {
  const d = desk(undefined, { mode: "show" });
  d.json("start", "--task", "a");
  d.json("close");
  const file = join(d.records(), "ledger.jsonl");
  appendFileSync(file, '{"v":1,"task":"b","cou');
  d.json("start", "--task", "c");
  assert.deepEqual(d.json("close").notes, []);
  assert.equal(readFileSync(file, "utf8").trim().split("\n").length, 3);
});

test("the commit the task began with is gone: no size, and the person is told", () => {
  const d = desk({ "a.ts": code }, { mode: "show" });
  d.json("start", "--task", "t");
  put(d.dir, add);
  git(d.dir, "commit", "-q", "-a", "--amend", "-m", "x");
  git(d.dir, "reflog", "expire", "--expire=now", "--all");
  git(d.dir, "gc", "-q", "--prune=now");
  const m = d.json("close");
  assert.deepEqual([m.verdict, m.counted, m.notes], ["pass", null, ["baseline-lost", "unmeasured"]]);
  assert.match(m.summary, /not known/);
});

test("unusual places: no commit yet, a linked work tree, a folder inside, records inside the tree, a broken repository", async () => {
  const first = desk(null, { mode: "show" });
  git(first.dir, "init", "-q", "-b", "main");
  put(first.dir, { "old.ts": code });
  first.json("start", "--task", "t");
  commit(first.dir, { "new.ts": more });
  assert.equal(first.json("close").counted, 10);

  const linked = desk({ "a.ts": code }, { mode: "show" });
  const side = join(tmp(), "side");
  git(linked.dir, "worktree", "add", "-q", side);
  linked.json("start", "--task", "t");
  assert.equal((await later({ ...linked, dir: side }, ["start", "--task", "s"])).status, 0);
  put(side, add);
  put(linked.dir, { "in/side/b.ts": more + code });
  for (const [dir, n] of [[side, 10], [linked.dir, 15], [join(linked.dir, "in/side"), 15]] as const) assert.equal((await later({ ...linked, dir }, ["status"])).stdout, `Size so far: ${n} units of code. Nothing is limited.\n`);

  const home = desk({ "a.ts": code }, { mode: "show" });
  home.env.XDG_STATE_HOME = join(home.dir, "state");
  put(home.dir, { "b.ts": code });
  home.json("start", "--task", "t");
  put(home.dir, { "b.ts": code + more });
  assert.deepEqual(home.json("close").files.map((f: any) => f.path), ["b.ts"]);

  const broken = desk({ "a.ts": code }, { mode: "show" });
  broken.json("start", "--task", "t");
  rmSync(join(broken.dir, ".git/HEAD"));
  const r = broken.run("close");
  assert.deepEqual([r.status, r.stderr], [2, "hfy-limit: git no longer works in this folder\n"]);
});

test("a folder swapped for a link to somewhere else is not followed", { skip: !posix }, () => {
  const out = repo({ "x.ts": more });
  const d = desk({ "s/x.ts": code }, { mode: "show" });
  put(d.dir, { "s/y.ts": code });
  d.json("start", "--task", "t");
  rmSync(join(d.dir, "s"), { recursive: true });
  symlinkSync(out, join(d.dir, "s"));
  assert.equal(d.json("close").counted, 0);
});
