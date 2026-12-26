// The findings of the short check before the merge. See docs/writing-limit/FIXES_REVIEW_1_4_C.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT, commit, desk, git, later, put, tmp } from "./testkit.ts";
import { MAX_TEXT_BYTES } from "./classify.ts";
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

/** Functions with the short lines that real code repeats. */
const real = (n: number, tag: string): string => Array.from({ length: n }, (_, i) => `function ${tag}${i}(x) {\n  if (!x) {\n    return null;\n  }\n  return ${tag}v(${i});\n}\n`).join("");
/** A task whose branch and main had both added `both` to a.ts, which now takes in main by a merge or a rebase. */
function squashed(update: string, both: string, mine: string, theirs: string): Desk {
  const d = desk({ "a.ts": code(20, "a") });
  git(d.dir, "checkout", "-qb", "feat");
  commit(d.dir, { "a.ts": code(10, "a") + mine + code(10, "a", 10) + both, "x.ts": "1;\n" });
  git(d.dir, "checkout", "-q", "main");
  commit(d.dir, { "a.ts": theirs + code(20, "a") + both, "y.ts": "1;\n" });
  git(d.dir, "checkout", "-q", "feat");
  d.json("start", "--task", "t", ...PLAN);
  git(d.dir, update, "-q", ...(update === "merge" ? ["--no-edit"] : []), "main");
  return d;
}
const add = (d: Desk, file: string, text: string): void => put(d.dir, { [file]: readFileSync(join(d.dir, file), "utf8") + text });

for (const update of ["merge", "rebase"]) {
  test(`D1: own code is not free in a file to which both sides had added the same before a ${update}`, () => {
    const units = (text: string): number => { const d = desk(); d.json("start", "--task", "t", ...PLAN); put(d.dir, { "own.ts": text }); return own(d)[0]; };
    const more = real(40, "own");
    const all = units(more);
    for (const first of [5, 20, 60]) {
      const d = squashed(update, real(first, "p"), "", "");
      add(d, "a.ts", more);
      assert.equal(own(d)[0], all, `${first} functions`);
      commit(d.dir);
      assert.equal(own(d)[0], all, `${first} functions, committed`);
    }
    const again = squashed(update, code(50, "both"), "", "");
    add(again, "a.ts", code(50, "both"));
    assert.equal(own(again)[0], 400);
    // What main added besides is still not the task's, nor is what the branch had, also with short lines in all of them.
    const d = squashed(update, real(20, "p"), real(5, "mine"), real(10, "th"));
    assert.deepEqual(own(d), [0, []]);
    add(d, "a.ts", more);
    assert.equal(own(d)[0], all);
  });
}

test("D1: the same where the merge clashes and the branch's copy is indented; nothing stays in the folder for temporary files", async () => {
  const [a, p, mine, theirs, more] = [code(20, "a"), real(20, "p"), code(10, "mine"), code(10, "th"), real(40, "own")];
  const d = desk({ "a.ts": a });
  git(d.dir, "checkout", "-qb", "feat");
  const indented = p.replace(/^(?=.)/gm, "  ");
  commit(d.dir, { "a.ts": a + indented + mine });
  git(d.dir, "checkout", "-q", "main");
  commit(d.dir, { "a.ts": a + p + theirs });
  git(d.dir, "checkout", "-q", "feat");
  d.json("start", "--task", "t", ...PLAN);
  assert.throws(() => git(d.dir, "merge", "-q", "--no-edit", "main"));
  commit(d.dir, { "a.ts": a + indented + mine + theirs });
  const temporary = tmp();
  const checked = { ...d, env: { ...d.env, TMPDIR: temporary, TEMP: temporary, TMP: temporary } };
  const counted = async (): Promise<number> => JSON.parse((await later(checked, ["check"])).stdout).counted;
  assert.equal(await counted(), 0);
  add(d, "a.ts", more);
  const alone = desk();
  alone.json("start", "--task", "t", ...PLAN);
  put(alone.dir, { "own.ts": more });
  assert.equal(await counted(), own(alone)[0]);
  assert.deepEqual(readdirSync(temporary), []);
});

test("a line that a merge brought in is taken once: the short lines of own code in the same file are charged", () => {
  for (const indent of ["", "  "]) {
    const d = joined("merge", { "a.ts": real(12, "old") }, { "a.ts": real(4, "ext") + real(12, "old") });
    // With another indentation it is still what the merge brought.
    put(d.dir, { "a.ts": real(4, "ext").replace(/^(?=.)/gm, indent) + real(12, "old") });
    assert.equal(own(d)[0], 0);
    add(d, "a.ts", real(20, "own"));
    assert.equal(own(d)[0], 460);
  }
});

test("after a merge, a binary or very large file that both sides had added the same is no change", () => {
  const same = { "b.ts": Buffer.from([0, 1, 2, 255, 254, 0, 200]), "large.ts": "f(1);\n".repeat(MAX_TEXT_BYTES / 6 + 1) };
  const d = joined("merge", { "a.ts": "1;\n" }, { ...same, "y.ts": "1;\n" }, { ...same, "x.ts": "1;\n" });
  const v = d.json("check");
  assert.deepEqual([v.counted, v.notes, v.findings], [0, ["merged"], []]);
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

/** The person's own git settings, for this program alone. */
const personal = (d: Desk, text: string): void => { put(d.home, { ".gitconfig": text }); Object.assign(d.env, { HOME: d.home }); };
/** Both sides had added 20 functions, then each more at the same place. The task merges, keeps both and adds 40 functions: 920 units. */
function clashed(): Desk {
  const [a, p, mine, theirs] = [code(20, "a"), real(20, "p"), code(10, "mine"), code(10, "th")];
  const d = desk({ "a.ts": a });
  git(d.dir, "checkout", "-qb", "feat");
  commit(d.dir, { "a.ts": a + p + mine });
  git(d.dir, "checkout", "-q", "main");
  commit(d.dir, { "a.ts": a + p + theirs });
  git(d.dir, "checkout", "-q", "feat");
  d.json("start", "--task", "t", ...PLAN);
  assert.throws(() => git(d.dir, "merge", "-q", "--no-edit", "main"));
  commit(d.dir, { "a.ts": a + p + mine + theirs + real(40, "own") });
  return d;
}

for (const style of ["diff3", "zdiff3"]) {
  let known = true;
  try {
    const dir = tmp();
    put(dir, { a: "1\n" });
    git(dir, "-c", `merge.conflictStyle=${style}`, "merge-file", "-p", "a", "a", "a");
  } catch {
    known = false;
  }
  test(`D1: own code beside a conflict is not free with merge.conflictStyle = ${style}, set by the person or in the project`, { skip: known ? false : `this git does not know ${style}` }, () => {
    const d = clashed();
    const unset = own(d)[0];
    personal(d, `[merge]\n\tconflictStyle = ${style}\n`);
    const person = own(d)[0];
    personal(d, "");
    git(d.dir, "config", "merge.conflictStyle", style);
    assert.deepEqual({ unset, person, project: own(d)[0] }, { unset: 920, person: 920, project: 920 });
  });
}

test("D1: a zero byte late in a file that both sides had added to does not stop the check", () => {
  // Git and this program look for it in the first 8,000 bytes. Without its blanks the byte would stand there.
  const both = `${" ".repeat(9000)}\n${code(20, "both")}const z = "\0";\n`;
  const d = joined("merge", { "a.ts": code(5, "a") }, { "a.ts": code(5, "a") + both, "y.ts": "1;\n" }, { "a.ts": code(5, "a") + both, "x.ts": "1;\n" });
  assert.deepEqual(own(d), [0, []]);
  add(d, "a.ts", code(20, "own"));
  assert.deepEqual(own(d), [160, []]);
});

test("own commits that were pushed stay the task's when the person's git writes its log in another encoding", () => {
  const d = joined("pull", { "a.ts": "1;\n" }, { "th.ts": code(10, "th") });
  commit(d.dir, { "mine.ts": code(20, "mine") });
  git(d.dir, "push", "-q", "origin", "HEAD:main");
  assert.deepEqual(own(d), [160, []]);
  personal(d, "[i18n]\n\tlogOutputEncoding = UTF-16\n");
  assert.deepEqual(own(d), [160, []]);
});
