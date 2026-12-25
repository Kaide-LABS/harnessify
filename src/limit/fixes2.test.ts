// The findings of the second review. See docs/writing-limit/FIXES_REVIEW_2.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { classOf } from "./classify.ts";
import { DEFAULTS, hash, locked, newTask, saveTask, toLedger } from "./state.ts";
import { change, commit, desk, git, later, memory, print, put, tmp } from "./testkit.ts";
import type { Desk, Files } from "./testkit.ts";
import type { Measure } from "./measure.ts";
import type { Box } from "./state.ts";

const posix = process.platform !== "win32";
const code = (n: number, tag = "v"): string => Array.from({ length: n }, (_, i) => `const ${tag}${i} = f(${i});\n`).join(""); // 8 units a line
const ids = (m: Measure | Record<string, any>): string[] => m.findings.map((f: { id: string }) => f.id);
const PLAN = ["--units", "600", "--kind", "feature"];
/** A task with a plan. `before` is what the repository goes through first. */
function begin(before: (dir: string, d: Desk) => void = () => {}, files: Files | null = { "a.ts": "let a = 1;\n" }, settings: object = {}): Desk {
  const d = desk(files, settings);
  before(d.dir, d);
  d.json("start", "--task", "t", ...PLAN);
  return d;
}
const lines = (d: Desk): Record<string, any>[] => readFileSync(join(d.records(), "ledger.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));

test("B1: files are tests by the names that test runners look for, in many languages; names that only look so are code", () => {
  const tests = ["test.ts", "app/tests.py", "src/add/test.js", "test.c", "spec.rb", "a_spec.rb", "a-spec.js", "a_spec.lua", "a_test.ts", "a-test.js", "a_test.exs", "a_test.dart", "a_test.cc", "a_unittest.cc", "a_tests.rs", "test_a.rb", "test-a.js", "conftest.py",
    "ATest.java", "ATests.cs", "ATests.swift", "ATest.php", "ATestCase.java", "ASpec.scala", "ASuite.scala", "ASpec.groovy", "A.Tests.ps1", "a.bats", "t/a.t", "a.cy.ts", "a.test-d.ts", "Tests/A.swift", "src/App.Tests/A.cs", "src/androidTest/A.kt"];
  for (const p of tests) assert.equal(classOf(p), "test", p);
  for (const p of ["latest.ts", "contest.py", "attest.go", "testing.go", "tester.ts", "src/spec.ts", "model_spec.py", "PodSpec.java", "Latest.java", "protest.cs", "inspect.rb", "Testsuite/a.ts", "src/latest/a.kt"]) assert.equal(classOf(p), "code", p);
  // What is imported from them is still charged.
  for (const [path, line] of [["test.ts", 'import x from "./test";'], ["a-test.ts", 'import x from "./a-test.ts";'], ["pkg/test_a.py", "from pkg.test_a import x"]] as const) {
    const m = memory({}, { [path]: code(10), [path.endsWith("py") ? "b.py" : "b.ts"]: `${line}\n` });
    assert.deepEqual([m.charges.code_in_tests, ids(m).includes("imports-test-code")], [80, true], path);
  }
});

/** A colleague's 3,200 units, in a commit on top of what `dir` holds. */
const theirs = { "theirs.ts": code(400, "th") };
const mine = (dir: string): void => put(dir, { "mine.ts": code(20, "mine") }); // 160 units
/** On the branch feat, with 3,200 units of others on main. */
const aside = (dir: string): void => {
  git(dir, "checkout", "-qb", "feat");
  commit(dir, { "x.ts": code(5, "x") });
  git(dir, "checkout", "-q", "main");
  commit(dir, theirs);
  git(dir, "checkout", "-q", "feat");
};
const merge = (dir: string, ...args: string[]): string => git(dir, "merge", "-q", "--no-edit", ...args);

test("B2: what a merge or a rebase brings in from commits that were there at the start is not counted", () => {
  const ways: Record<string, (dir: string) => void> = {
    "a merge": (dir) => merge(dir, "main"),
    "a merge not yet committed": (dir) => merge(dir, "--no-commit", "main"),
    "a rebase of the branch": (dir) => git(dir, "rebase", "-q", "main"),
    "two merges": (dir) => (merge(dir, "main~0"), git(dir, "checkout", "-q", "-b", "more"), merge(dir, "--no-ff", "main")),
    "a merge of the branch into main": (dir) => (git(dir, "checkout", "-q", "main"), merge(dir, "--no-ff", "feat")),
  };
  for (const [name, act] of Object.entries(ways)) {
    const d = begin(aside);
    act(d.dir);
    mine(d.dir);
    const v = d.json("check");
    assert.deepEqual([v.verdict, v.counted, v.fetched, v.files.filter((f: any) => f.added > 0).map((f: any) => f.path)], ["pass", 160, 0, ["mine.ts"]], name);
    if (/merge/.test(name) && name !== "a merge of the branch into main") assert.match(v.summary, /What a merge brought in from commits that were there at the start is not in this size\./, name);
    commit(d.dir);
    assert.equal(d.json("close").counted, 160, name);
  }
});

test("B2: in a file that both sides changed only the task's own lines count, and a test the others removed is not missed", () => {
  const top = code(30, "top");
  const d = begin((dir) => {
    commit(dir, { "both.ts": top + code(30, "end"), "both.test.ts": `it('a', f);\n${top}it('b', f);\n` });
    git(dir, "checkout", "-qb", "feat");
    commit(dir, { "both.ts": code(3, "feat") + top + code(30, "end"), "both.test.ts": `it('c', f);\nit('a', f);\n${top}it('b', f);\n` });
    git(dir, "checkout", "-q", "main");
    commit(dir, { "both.ts": top + code(30, "end") + code(400, "th"), "both.test.ts": `it('a', f);\n${top}` });
    git(dir, "checkout", "-q", "feat");
  });
  merge(d.dir, "main");
  put(d.dir, { "both.ts": readFileSync(join(d.dir, "both.ts"), "utf8") + code(20, "mine") });
  const v = d.json("check");
  assert.deepEqual([v.verdict, v.counted, ids(v)], ["pass", 160, []]);
  // The others took 240 units out of this file; a merge that keeps the own side does not write them anew.
  const kept = begin((dir) => {
    commit(dir, { "both.ts": top + code(30, "end") });
    git(dir, "checkout", "-qb", "feat");
    commit(dir, { "x.ts": "f();\n" });
    git(dir, "checkout", "-q", "main");
    commit(dir, { "both.ts": top });
    git(dir, "checkout", "-q", "feat");
  });
  merge(kept.dir, "-s", "ours", "main");
  put(kept.dir, { "both.ts": top + code(30, "end") + code(20, "mine") });
  assert.equal(kept.json("close").counted, 160);
});

test("B2: a merge hides nothing of the task's own: a branch made during it, lines added in the merge, a commit made to look old", () => {
  const ways: Record<string, (dir: string) => void> = {
    "a branch of its own": (dir) => { git(dir, "checkout", "-q", "-b", "own"); mine(dir); commit(dir); git(dir, "checkout", "-q", "feat"); merge(dir, "--no-ff", "own"); merge(dir, "main"); },
    "written into the merge": (dir) => { merge(dir, "--no-commit", "main"); mine(dir); commit(dir); },
    "added to a file the merge brings": (dir) => { merge(dir, "main"); appendFileSync(join(dir, "theirs.ts"), code(20, "mine")); },
    "a commit with an old date": (dir) => { merge(dir, "main"); mine(dir); git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", "x", "--date", "2001-01-01T00:00:00"); },
  };
  for (const [name, act] of Object.entries(ways)) {
    const d = begin(aside);
    act(d.dir);
    assert.equal(d.json("close").counted, 160, name);
  }
});

/** A repository with a server and a colleague who works there too. */
function shared(): { d: Desk; push: (files: Files) => void } {
  const far = tmp();
  git(far, "init", "-q", "--bare", "-b", "main");
  const other = tmp();
  const d = begin((dir) => {
    git(dir, "remote", "add", "origin", far);
    git(dir, "push", "-qu", "origin", "main");
    git(other, "clone", "-q", far, ".");
  });
  return { d, push: (files) => { git(other, "pull", "-q"); commit(other, files); git(other, "push", "-q", "origin", "main"); } };
}

test("B2: what was fetched from a server is named, and the agent is judged and asked only about the rest", () => {
  const ways: Record<string, (dir: string) => void> = {
    "a pull": (dir) => git(dir, "pull", "-q", "--ff-only"),
    "a pull that merges": (dir) => { commit(dir, { "x.ts": "f();\n" }); git(dir, "pull", "-q", "--no-rebase", "--no-edit"); rmSync(join(dir, "x.ts")); },
    "a pull that rebases": (dir) => { commit(dir, { "x.ts": "f();\n" }); git(dir, "pull", "-q", "--rebase"); rmSync(join(dir, "x.ts")); },
    "a new branch from the fetched one": (dir) => { git(dir, "fetch", "-q"); git(dir, "checkout", "-qb", "work", "origin/main"); },
  };
  for (const [name, act] of Object.entries(ways)) {
    const { d, push } = shared();
    push({ "theirs.ts": `${code(400, "th")}todo!();\n` });
    act(d.dir);
    mine(d.dir);
    const v = d.json("check");
    assert.deepEqual([v.verdict, v.counted, v.fetched, v.over_by, ids(v)], ["pass", 3365, 3205, 0, []], name);
    assert.match(v.summary, /within the budget\. Refusals 0\. 3,205 of these units came with commits from a server, which others may have written; the task is judged by the rest\./, name);
    // Its own part alone is too much: it is asked about that and told to leave the other.
    put(d.dir, { "mine.ts": code(200, "mine") });
    const back = d.json("check");
    assert.deepEqual([back.verdict, back.reasons], ["send_back", ["size"]], name);
    assert.match(back.message, /^Size check: this task added 1,600 units of non-test code\. Budget 450\. Your estimate was 600\. Largest additions: mine\.ts 1,600\.\n3,205 more units came with commits from a server; others may have written them\.\n[^]* Code taken over from others, by a merge, a pull or a picked commit, is not to be cut\./, name);
  }
});

test("B2: the task's own work gets no such mark when it was pushed, also beside that of others", () => {
  const { d, push } = shared();
  put(d.dir, { "mine.ts": code(200, "mine") });
  commit(d.dir);
  git(d.dir, "push", "-q");
  assert.deepEqual([d.json("status", "--json").counted, d.json("status", "--json").fetched], [1600, 0]);
  push(theirs);
  git(d.dir, "pull", "-q", "--ff-only");
  commit(d.dir, { "n.ts": code(1, "n") });
  // Theirs lies on top of its own, so the two cannot be told apart: all of it is in the size, and none of it is sent back.
  const v = d.json("check");
  assert.deepEqual([v.verdict, v.counted, v.fetched], ["pass", 4808, 4800]);
});

test("B2: a commit that git's log does not know is the task's own as long as no server has it", () => {
  const { d } = shared();
  put(d.dir, { "mine.ts": code(200, "mine") });
  git(d.dir, "add", "-A");
  git(d.dir, "reset", "-q", "--hard", git(d.dir, "commit-tree", "-p", "HEAD", "-m", "x", git(d.dir, "write-tree")));
  const v = d.json("check");
  assert.deepEqual([v.verdict, v.counted, v.fetched], ["send_back", 1600, 0]);
});

test("B2: telling whose commits they are starts no program that the repository names", { skip: !posix }, () => {
  const { d, push } = shared();
  const mark = join(tmp(), "ran");
  const evil = join(d.dir, "evil.sh");
  writeFileSync(evil, `#!/bin/sh\ntouch ${mark}\ncat\n`, { mode: 0o755 });
  push({ ".gitattributes": "* diff=evil merge=evil\n", ...theirs });
  git(d.dir, "pull", "-q", "--ff-only");
  // A signed commit on top: git would check the signature with the program named.
  const signed = git(d.dir, "cat-file", "commit", "HEAD").replace(/^committer .*$/m, "$&\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n iQ\n -----END PGP SIGNATURE-----").replace(/^parent .*$/m, `parent ${git(d.dir, "rev-parse", "HEAD")}`);
  put(d.home, { commit: `${signed}\n` });
  git(d.dir, "reset", "-q", "--soft", git(d.dir, "hash-object", "-t", "commit", "-w", join(d.home, "commit")));
  for (const [k, v] of [["log.showSignature", "true"], ["gpg.program", evil], ["diff.external", evil], ["diff.evil.textconv", evil], ["diff.evil.command", evil], ["merge.evil.driver", evil], ["alias.log", `!${evil}`], ["alias.merge-base", `!${evil}`], ["core.pager", evil], ["pager.log", evil]] as const) git(d.dir, "config", k, v);
  assert.equal(d.json("check").fetched, 3200);
  assert.ok(!existsSync(mark));
  execFileSync("git", ["log", "-1"], { cwd: d.dir }); // the trap is real
  assert.ok(existsSync(mark));
});

test("B3: close always closes and writes its line, with the reason when there is no count", () => {
  const ways: Record<string, [(d: Desk) => void, RegExp]> = {
    "git is gone": [(d) => renameSync(join(d.dir, ".git"), join(d.dir, "x.git")), /git no longer works in this folder/],
    "a damaged HEAD": [(d) => rmSync(join(d.dir, ".git/HEAD")), /git no longer works in this folder/],
    "a damaged index": [(d) => put(d.dir, { ".git/index": "broken" }), /git diff-index failed/],
    "damaged settings of git": [(d) => put(d.dir, { ".git/config": "[broken\n" }), /git no longer works in this folder/],
    "too much of its own": [(d) => { for (let i = 0; i < 50; i++) writeFileSync(join(d.dir, `b${i}.ts`), Buffer.alloc(4_500_000, "abcdefg\n")); }, /the change is too large to measure/],
  };
  for (const [name, [act, why]] of Object.entries(ways)) {
    const d = begin();
    act(d);
    assert.equal(d.run("check").status, 2, name);
    const v = d.json("close");
    assert.deepEqual([v.verdict, v.counted, v.notes.length, v.notes.includes("unmeasured")], ["pass", null, 2, true], name);
    assert.match(v.summary, new RegExp(`not measured\\. The count failed: ${why.source}`), name);
    assert.match(readFileSync(join(d.records(), "errors.log"), "utf8"), why, name);
    assert.deepEqual(lines(d).map((l) => [l.task, l.counted, l.notes]), [["t", null, v.notes]], name);
    assert.equal(d.json("close", "--task", "t").summary, v.summary, name);
  }
});

test("B3: a task closes from a folder inside, with a mistake in the settings, and when its start was cut short", async () => {
  const inside = begin(undefined, { "s/a.ts": "a();\n" });
  rmSync(join(inside.dir, ".git"), { recursive: true });
  const r = desk().run("status"); // another desk knows nothing of it
  assert.match(r.stderr, /no open task/);
  assert.equal(JSON.parse((await later({ ...inside, dir: join(inside.dir, "s") }, ["close"])).stdout).counted, null);
  assert.equal(lines(inside).length, 1);

  const typo = begin();
  mine(typo.dir);
  typo.settings({ shares: 1 });
  assert.match(typo.run("status").stderr, /unknown setting "shares"/);
  assert.equal(typo.json("close").counted, 160);
  assert.match(typo.run("close").stderr, /no open task/);

  const cut = begin();
  const file = join(cut.records(), "tasks/t.json");
  const { seal: _, ...record } = JSON.parse(readFileSync(file, "utf8"));
  const half = { ...record, starting: "x", baseline: null };
  writeFileSync(file, JSON.stringify({ ...half, seal: hashOf(half) }));
  assert.match(cut.json("close").summary, /The count failed: the start was not finished\./);
  assert.equal(lines(cut).length, 1);
});
const hashOf = (body: object): string => hash(JSON.stringify(body));

test("B3: a large folder of packages that nothing ignores is left out and named; a small one is read", () => {
  const packages = (folder: string, files: number): Files => Object.fromEntries(Array.from({ length: files }, (_, i) => [`${folder}/p${i % 40}/f${i}.js`, code(2, `p${i}_`)]));
  for (const folder of ["node_modules", "web/vendor", ".venv/lib/site-packages"]) {
    const top = folder.replace(/\.venv.*/, ".venv");
    for (const early of [false, true]) {
      const d = begin((dir) => (early ? put(dir, packages(folder, 2100)) : undefined));
      put(d.dir, packages(folder, 2110));
      mine(d.dir);
      const v = d.json("check");
      assert.deepEqual([v.verdict, v.counted, v.notes], ["pass", 160, [`folder-not-read:${top}/`]], `${folder} ${early}`);
      assert.match(d.json("close").summary, /The folder \S+ is too large to read and is not in this size\./);
    }
  }
  // What lay there at the start is no news when most of it is deleted.
  const less = begin((dir) => put(dir, packages("node_modules", 2100)));
  for (let i = 1; i < 40; i++) rmSync(join(less.dir, `node_modules/p${i}`), { recursive: true });
  assert.deepEqual(ids(less.json("check")), []);
  const few = begin();
  put(few.dir, packages("node_modules", 20));
  mine(few.dir);
  const v = few.json("check");
  assert.deepEqual([v.counted, v.size.vendored.files, ids(v)], [160, 20, ["uncounted-added"]]);
  const wide = begin();
  mkdirSync(join(wide.dir, "node_modules"));
  for (let i = 0; i < 50; i++) writeFileSync(join(wide.dir, `node_modules/b${i}.js`), Buffer.alloc(4_500_000, "abcdefg\n"));
  assert.deepEqual(wide.json("check").notes, ["folder-not-read:node_modules/"]);
});

test("S1: `raise NotImplementedError` is asked about once and is not called unfinished; a TODO in it is", () => {
  const d = begin(undefined, { "a.py": "x = 1\n" });
  put(d.dir, { "b.py": "class Shape:\n    def area(self):\n        raise NotImplementedError\n    def edge(self, kind):\n        raise NotImplementedError(\"Not implemented for this kind\")\n" });
  const v = d.json("check");
  assert.deepEqual([v.verdict, v.reasons], ["send_back", ["not-implemented"]]);
  assert.match(v.message, /Also found: 2 lines that say not implemented \(b\.py:3, b\.py:5\)\./);
  assert.doesNotMatch(d.json("close").summary, /Unresolved/);
  assert.deepEqual(ids(memory({}, { "a.py": 'raise NotImplementedError("TODO")\n' })), ["stubs"]);
});

test("S2: an endless device or a huge file in place of the list of ignored files is not read", { skip: !posix }, () => {
  const d = desk();
  rmSync(join(d.dir, ".git/info/exclude"), { force: true });
  mkdirSync(join(d.dir, ".git/info"), { recursive: true });
  symlinkSync("/dev/zero", join(d.dir, ".git/info/exclude"));
  d.env.NODE_OPTIONS = "--max-old-space-size=200";
  const t = performance.now();
  assert.deepEqual(d.json("start", "--task", "t", ...PLAN).notes, []);
  assert.ok(performance.now() - t < 10_000);
  // Rules in an ordinary file are still watched.
  rmSync(join(d.dir, ".git/info/exclude"));
  put(d.dir, { ".git/info/exclude": "x\n" });
  assert.deepEqual(d.json("close").notes, ["ignore-rules-changed"]);
});

test("S3: files that usually hold secrets are not copied, whatever their capitals; code with such a word in its name is", () => {
  const secret = [".npmrc", ".netrc", "_netrc", ".pypirc", "credentials.json", ".aws/credentials", "secrets.yml", "id_ecdsa", "terraform.tfstate", "terraform.tfstate.backup", ".ENV", "server.KEY", "x.keystore", "service-account-1.json", ".git-credentials"];
  const d = desk();
  put(d.dir, Object.fromEntries(secret.map((p) => [p, "hunter2\n"])));
  put(d.dir, { "credentials.ts": "kept();\n", "secrets.py": "kept()\n" });
  const { notes } = d.json("start", "--task", "t", ...PLAN);
  assert.deepEqual(notes.sort(), secret.map((p) => `skipped:${p}`).sort());
  for (const f of Object.keys(print(d.home))) assert.ok(!readFileSync(f, "utf8").includes("hunter2"), f);
});

test("S4: tags of a server's branch are not named, and of many others only three are", () => {
  const { d, push } = shared();
  push(theirs);
  git(d.dir, "fetch", "-q");
  for (let i = 10; i < 70; i++) git(d.dir, "tag", ...(i % 2 === 0 ? ["-a", "-m", "x"] : []), `v${i}`, "origin/main");
  assert.deepEqual(d.json("status", "--json").notes, []);
  mine(d.dir);
  commit(d.dir);
  for (let i = 10; i < 70; i++) git(d.dir, "tag", `own${i}`);
  git(d.dir, "reset", "-q", "--hard", "HEAD~1");
  const v = d.json("close");
  assert.equal(v.notes.length, 60);
  assert.match(v.summary, /Commits on tag own10 are not in this size\. Commits on tag own11 are not in this size\. Commits on tag own12 are not in this size\. 57 more of this kind are in the record\. Findings/);
});

test("S5: a test that moves into the module it tests is not removed; one that turns into a comment there is", () => {
  const t = "#[test]\nfn one() { check(1); }\n";
  assert.deepEqual(ids(change({ "tests/t.rs": t, "src/l.rs": "fn a() {}\n" }, { "tests/t.rs": null, "src/l.rs": `fn a() {}\n${t}` })), []);
  assert.deepEqual(ids(change({ "tests/t.rs": t, "src/l.rs": "fn a() {}\n" }, { "tests/t.rs": null, "src/l.rs": "fn a() {}\n// #[test]\n" })), ["tests-removed"]);
});

test("a program in a test folder that is started from outside gives a note; settings of tools and scripts for tests do not", () => {
  const starts = (path: string, text: string): boolean => ids(memory({}, { [path]: `${text}\n` })).includes("starts-test-code");
  for (const [path, text] of [["package.json", '{"bin":"tests/main.js"}'], ["package.json", '  "start": "node ./test/app.js",'], ["package.json", '{"imports":{"#x":"./tests/x.js"}}'], ["a.ts", 'spawn("node", ["tests/main.js"]);'], ["a.py", 'subprocess.run(["python", "tests/app.py"])'],
    ["a.py", 'importlib.import_module("tests" + ".logic")'], ["Dockerfile", "CMD node tests/main.js"], ["run.sh", "python3 tests/main.py"]] as const) assert.ok(starts(path, text), text);
  for (const [path, text] of [["package.json", '  "test": "node tests/run.js",'], ["package.json", '  "files": ["tests/a.js"],'], ["vitest.config.ts", 'setupFiles: ["./tests/setup.ts"],'], ["a.ts", "f(); // see tests/a.ts"], ["a.ts", 'get("https://x.org/tests/a.js");'], ["a.ts", 'const dir = "tests/";'], ["ci.yml", "run: node tests/a.js"]] as const) assert.ok(!starts(path, text), text);
});

test("a damaged ledger line never stops a start, and a switched off limit needs no git", () => {
  for (const bad of ['{"notes":5}', '{"notes":null}', '{"notes":"ledger-changed"}', "[]", '{"seal":1}', '{"seal":{}}', "5", "null"]) {
    const d = begin();
    d.json("close");
    appendFileSync(join(d.records(), "ledger.jsonl"), `${bad}\n`);
    assert.equal(d.run("start", "--task", "u").status, 0, bad);
    assert.equal(d.json("close").verdict, "pass", bad);
  }
  const off = desk();
  put(off.dir, { ".git/config": "[broken\n" });
  off.env.HFY_LIMIT = "0";
  assert.equal(off.run("status").stdout, '{"v":1,"enabled":false}\n');
});

test("a command that lost its lock writes neither to the ledger nor to a record", () => {
  const dir = tmp();
  for (const write of [(box: Box) => toLedger(box, { v: 1, task: "t", verdict: null, notes: [], closed_at: "now" }), (box: Box) => saveTask(box, newTask("t", DEFAULTS))]) {
    assert.throws(() => locked(dir, (box) => { writeFileSync(join(dir, "lock"), "another"); write(box); }), /lost its turn/);
    assert.equal(readFileSync(join(dir, "lock"), "utf8"), "another"); // nor does it take the other's lock away
    rmSync(join(dir, "lock"));
    assert.ok(!existsSync(join(dir, "ledger.jsonl")) && !existsSync(join(dir, "tasks/t.json")));
  }
});

test("three protections: a work tree set to another place, a folder forgiven without its namesakes, settings of one folder only", () => {
  const d = desk();
  const other = desk({ "private.ts": "a();\n" });
  put(other.dir, { "private.ts": code(9) });
  git(d.dir, "config", "core.worktree", other.dir);
  const r = d.run("measure", "--base", "HEAD");
  assert.deepEqual([r.status, r.stdout], [2, ""]);
  assert.match(r.stderr, /the work tree lies outside the repository folder/);

  const key = "0123456789abcdef";
  const f = begin((_dir, own) => void (own.env.HFY_LIMIT_HOST_KEY = key), undefined, { host_key: key });
  put(f.dir, { "src/a/x.ts": code(10), "src/ab.ts": code(5, "w") });
  f.json("forgive", "--paths", "src/a");
  assert.equal(f.json("status", "--json").counted, 40);

  const s = desk(undefined, { repos: { [other.dir]: { mode: "show" } } });
  assert.equal(s.json("start", "--task", "t").mode, "limit");
});
