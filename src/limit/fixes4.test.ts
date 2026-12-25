// The findings of the short check before the merge. See docs/writing-limit/FIXES_REVIEW_1_4_C.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, renameSync, rmSync, symlinkSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT, commit, desk, git, later, put, tmp } from "./testkit.ts";
import type { Desk, Files } from "./testkit.ts";

const posix = process.platform !== "win32";
const code = (n: number, tag = "v", from = 0): string => Array.from({ length: n }, (_, i) => `const ${tag}${from + i} = f(${from + i});\n`).join(""); // 8 units a line
const PLAN = ["--units", "600", "--kind", "feature"];
const SAID = /What a merge brought in from commits that were there at the start is not in this size\./;

/** A task on the branch feat that has just taken in what others wrote, by `git merge` or by `git pull` without rebase. */
function joined(how: string, start: Files, theirs: Files, ours: Files = { "x.ts": code(5, "x") }, ...options: string[]): Desk {
  const d = desk(start);
  git(d.dir, "checkout", "-qb", "feat");
  commit(d.dir, ours);
  const begin = (): unknown => d.json("start", "--task", "t", ...PLAN);
  if (how === "pull") {
    const [far, other] = [tmp(), tmp()];
    git(far, "init", "-q", "--bare", "-b", "main");
    git(d.dir, "remote", "add", "origin", far);
    git(d.dir, "push", "-q", "origin", "main");
    git(other, "clone", "-q", far, ".");
    begin();
    commit(other, theirs);
    git(other, "push", "-q", "origin", "main");
    git(d.dir, "pull", "-q", "--no-rebase", "--no-edit", "origin", "main");
  } else {
    git(d.dir, "checkout", "-q", "main");
    commit(d.dir, theirs);
    git(d.dir, "checkout", "-q", "feat");
    begin();
    git(d.dir, "merge", "-q", "--no-edit", ...options, "main");
  }
  return d;
}
/** Units of the task alone, and what stops it. */
const own = (d: Desk): [number, string[]] => {
  const v = d.json("check");
  return [v.counted - v.fetched, v.findings.filter((f: any) => f.blocking).map((f: any) => f.id)];
};
const mv = (dir: string, from: string, to: string): void => renameSync(join(dir, from), join(dir, to));

const TESTS = "test('a', f);\ntest('b', f);\ntest('c', f);\n";
const THEIRS = { "Lib/Th.ts": code(100, "th"), "Lib/b.ts": code(100, "b"), "t.test.ts": TESTS };
const RENAMES: Record<string, (dir: string) => void> = {
  "a file": (dir) => mv(dir, "Lib/Th.ts", "moved.ts"),
  "a file with tests": (dir) => mv(dir, "t.test.ts", "u.test.ts"),
  "a folder": (dir) => mv(dir, "Lib", "core"),
  "a file, with a folder of its name in its place": (dir) => { mv(dir, "Lib/Th.ts", "moved.ts"); mkdirSync(join(dir, "Lib/Th.ts")); mv(dir, "moved.ts", "Lib/Th.ts/index.ts"); },
  "a file, upper and lower case only": (dir) => mv(dir, "Lib/Th.ts", "Lib/th.ts"),
  "a folder, upper and lower case only": (dir) => mv(dir, "Lib", "lib"),
  "a file, with git, upper and lower case only": (dir) => void git(dir, "mv", "Lib/Th.ts", "Lib/th.ts"),
  "a file, with git, and an ignored one of its name in its place": (dir) => { git(dir, "mv", "Lib/Th.ts", "moved.ts"); put(dir, { ".git/info/exclude": "Lib/Th.ts\n", "Lib/Th.ts": THEIRS["Lib/Th.ts"] }); },
  ...(posix ? {
    "a file, with a link left in its place": (dir: string) => { mv(dir, "Lib/Th.ts", "moved.ts"); symlinkSync("../moved.ts", join(dir, "Lib/Th.ts")); },
    "a folder, with a link left in its place": (dir: string) => { mv(dir, "Lib", "core"); symlinkSync("core", join(dir, "Lib")); },
  } : {}),
};
for (const how of ["merge", "pull"]) {
  test(`C1: a file or folder that a ${how} brought in is not the task's when it is renamed without git`, () => {
    for (const [name, act] of Object.entries(RENAMES)) {
      const d = joined(how, { "a.ts": "1;\n" }, THEIRS);
      act(d.dir);
      put(d.dir, { "mine.ts": code(20, "mine") });
      assert.deepEqual(own(d), [160, []], name);
      if (how === "merge") assert.match(d.json("check").summary, SAID, name);
      commit(d.dir);
      assert.deepEqual(own(d), [160, []], `${name}, committed`);
    }
  });

  test(`C1: a part of what a ${how} brought in is not the task's when it is moved to another file; what is written twice is`, () => {
    const [a, more, half] = [code(20, "a"), code(50, "th"), code(50, "th", 50)];
    const cases: Record<string, [Files, Files, Files]> = {
      "half of a new file": [{ "th.ts": more + half }, { "th.ts": more, "half.ts": half }, { "again.ts": half }],
      "half of what a file got": [{ "a.ts": a + more + half }, { "a.ts": a + more, "half.ts": half }, { "again.ts": half }],
      "all that a file got": [{ "a.ts": a + half }, { "a.ts": a, "half.ts": half }, { "again.ts": half }],
      "tests": [{ "a.test.ts": TESTS + half }, { "a.test.ts": half, "b.test.ts": TESTS }, { "again.ts": half }],
    };
    for (const [name, [theirs, then, twice]] of Object.entries(cases)) {
      const d = joined(how, { "a.ts": a }, theirs);
      put(d.dir, { ...then, "mine.ts": code(20, "mine") });
      assert.deepEqual(own(d), [160, []], name);
      if (how === "merge") assert.match(d.json("check").summary, SAID, name);
      commit(d.dir);
      assert.deepEqual(own(d), [160, []], `${name}, committed`);
      put(d.dir, twice);
      assert.deepEqual(own(d), [560, []], `${name}, written twice`);
    }
  });
}

test("C1: own code is not free after a merge: what both sides had added, what two merged branches share, what another branch holds", () => {
  const [a, both] = [code(20, "a"), code(50, "both")];
  // The same work on both sides, as after a squashed merge. It is still in its place, so the same again is new.
  for (const mine of [{ "a.ts": a + both }, { "a.ts": a + both, "x.ts": "1;\n" }]) {
    const d = joined("merge", { "a.ts": a }, { "a.ts": a + both, "y.ts": "1;\n" }, mine);
    put(d.dir, { "again.ts": both });
    assert.deepEqual(own(d), [400, []]);
    put(d.dir, { "a.ts": `${a}g();\n${both}` });
    assert.deepEqual(own(d), [404, []]);
  }
  // Two branches that hold the same lines: they move once.
  const two = desk({ "a.ts": a });
  for (const branch of ["one", "two"]) {
    git(two.dir, "checkout", "-qb", branch, "main");
    commit(two.dir, { "a.ts": a + both, [`${branch}.ts`]: "1;\n" });
  }
  git(two.dir, "checkout", "-qb", "feat", "main");
  two.json("start", "--task", "t", ...PLAN);
  for (const branch of ["one", "two"]) git(two.dir, "merge", "-q", "--no-ff", "--no-edit", branch);
  put(two.dir, { "a.ts": `${a}g();\n`, "moved.ts": both });
  assert.deepEqual(own(two), [4, []]);
  put(two.dir, { "again.ts": both });
  assert.deepEqual(own(two), [404, []]);
  // On another branch the work of the first one was not taken out: it was never there.
  for (const change of [{}, { "a.ts": `${a}g();\n` }]) {
    const d = desk({ "a.ts": a, "a.test.ts": "1;\n" });
    git(d.dir, "checkout", "-qb", "feat");
    commit(d.dir, { "a.ts": a + both, "a.test.ts": TESTS });
    git(d.dir, "checkout", "-q", "main");
    commit(d.dir, { "y.ts": "1;\n" });
    git(d.dir, "checkout", "-q", "feat");
    d.json("start", "--task", "t", ...PLAN);
    git(d.dir, "checkout", "-q", "main");
    put(d.dir, { ...change, "a.test.ts": "2;\n", "again.ts": both });
    assert.deepEqual(own(d), [400 + 4 * Object.keys(change).length, []]);
  }
});

test("C1: a large folder of other people's code that a merge brought in is still not read", () => {
  const theirs = Object.fromEntries(Array.from({ length: 501 }, (_, i) => [`vendor/${i}.ts`, "f(1);\n"]));
  const d = joined("merge", { "a.ts": "1;\n" }, { ...theirs, "th.ts": code(20) });
  mv(d.dir, "th.ts", "moved.ts");
  const v = d.json("check");
  assert.deepEqual([v.counted, v.notes], [0, ["folder-not-read:vendor/", "merged"]]);
});

test("README: after a merge with the strategy ours, or after merged files or parts are deleted, only lines that also stand there may be free", () => {
  assert.match(readFileSync(join(ROOT, "README.md"), "utf8"), /after a merge of a large old branch with the strategy `ours`, or after deleting merged files or parts of them, lines of the task that also stand there may be free\./);
  const shared = "  return null;\n}\n".repeat(50); // 3 units each time
  const cases: [string[], (dir: string) => void, number][] = [
    [[], () => {}, 160 + 150],
    [["-s", "ours"], () => {}, 160],
    [[], (dir) => rmSync(join(dir, "old.ts")), 160],
    [[], (dir) => put(dir, { "old.ts": code(20, "old") }), 160],
  ];
  const sizes = cases.map(([options, act]) => {
    const d = joined("merge", { "a.ts": "1;\n" }, { "old.ts": code(20, "old") + shared }, undefined, ...options);
    act(d.dir);
    put(d.dir, { "mine.ts": code(20, "mine") + shared });
    return own(d)[0];
  });
  assert.ok((sizes[0] as number) > 160);
  assert.deepEqual(sizes.slice(1), [160, 160, 160]);
});

test("after a merge, a package named in one list is not free in another list of the same name that is still there", () => {
  const list = (...names: string[]): string => `${JSON.stringify({ dependencies: Object.fromEntries(names.map((n) => [n, "1"])), license: "MIT" }, null, 2)}\n`;
  const d = joined("merge", { "package.json": list("a"), "app/package.json": list("b") }, { "app/package.json": list("b", "zzz") });
  // The other list is changed as well: only then is it looked at.
  put(d.dir, { "package.json": list("a", "zzz"), "app/package.json": list("b", "zzz").replace("MIT", "ISC") });
  const v = d.json("check");
  assert.deepEqual([v.counted, v.new_dependencies.filter((x: any) => x.charged).map((x: any) => [x.name, x.manifest])], [500, [["zzz", "package.json"]]]);
});

test("close finds the task of a deleted folder through a relative link, wherever the shell stands", { skip: !posix }, async () => {
  const d = desk();
  const link = join(tmp(), "link");
  symlinkSync(relative(join(link, ".."), d.dir), link);
  d.json("start", "--task", "t", ...PLAN);
  rmSync(d.dir, { recursive: true });
  const r = await later({ ...d, dir: link }, ["close"]);
  assert.deepEqual([r.status, JSON.parse(r.stdout || "{}").task], [0, "t"], r.stderr);
});

test("only close looks for a lost folder: where git is gone inside another repository, a new task is one of that repository", () => {
  const d = desk();
  const inner = { ...d, dir: join(d.dir, "in") };
  mkdirSync(inner.dir);
  git(inner.dir, "init", "-q", "-b", "main");
  commit(inner.dir, { "a.ts": "1;\n" });
  const run = (dir: string, ...args: string[]): Promise<{ status: number | null; stdout: string; stderr: string }> => later({ ...d, dir }, args);
  return (async () => {
    assert.equal((await run(inner.dir, "start", "--task", "lost", ...PLAN)).status, 0);
    rmSync(join(inner.dir, ".git"), { recursive: true });
    assert.equal((await run(inner.dir, "start", "--task", "new", ...PLAN)).status, 0);
    put(d.dir, { "mine.ts": code(20) });
    const r = await run(d.dir, "check");
    assert.deepEqual([JSON.parse(r.stdout).task, JSON.parse(r.stdout).counted], ["new", 160], r.stderr);
  })();
});
