// The findings of the third review. See docs/writing-limit/FIXES_REVIEW_3.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { admit } from "./budget.ts";
import { importsTest, isStub } from "./findings.ts";
import { measure } from "./measure.ts";
import { CLI, change, commit, desk, git, later, memory, print, put, tmp } from "./testkit.ts";
import type { Desk, Files } from "./testkit.ts";
import { storeOf } from "./state.ts";
import type { Task } from "./state.ts";
import { changesSince, placeOf } from "./tree.ts";
import type { Baseline, Change } from "./tree.ts";

const posix = process.platform !== "win32";
const code = (n: number, tag = "v"): string => Array.from({ length: n }, (_, i) => `const ${tag}${i} = f(${i});\n`).join(""); // 8 units a line
const PLAN = ["--units", "600", "--kind", "feature"];
const ids = (m: Record<string, any>): string[] => m.findings.map((f: { id: string }) => f.id);
const lines = (d: Desk): Record<string, any>[] => readFileSync(join(d.records(), "ledger.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));

const deps = Array.from({ length: 12 }, (_, i) => `dep${10 + i}`);
/** Each kind of list has something behind the packages, as real ones do. */
const LISTS: Record<string, (names: readonly string[]) => string> = {
  "Cargo.toml": (l) => `[package]\nname = "x"\n\n[dependencies]\n${l.map((x) => `${x} = "1"\n`).join("")}\n[features]\nf = []\n`,
  "pyproject.toml": (l) => `[project]\nname = "x"\ndependencies = [\n${l.map((x) => `  "${x}",\n`).join("")}]\n\n[tool.x]\na = 1\n`,
  "go.mod": (l) => `module x\n\nrequire (\n${l.map((x) => `\t${x} v1\n`).join("")})\n`,
  "package.json": (l) => `${JSON.stringify({ dependencies: Object.fromEntries(l.map((n) => [n, "1"])), license: "MIT" }, null, 2)}\n`,
  "requirements.txt": (l) => l.map((x) => `${x}\n`).join(""),
};
const cargo = LISTS["Cargo.toml"] as (names: readonly string[]) => string;

type Act = (dir: string) => void;
/** A task begun on the branch feat, after both it and main went on from the same files. */
function sides(files: Files, feat: Act, main: Act): Desk {
  const d = desk(files);
  git(d.dir, "checkout", "-qb", "feat");
  feat(d.dir);
  git(d.dir, "checkout", "-q", "main");
  main(d.dir);
  git(d.dir, "checkout", "-q", "feat");
  d.json("start", "--task", "t", ...PLAN);
  return d;
}
const merge: Act = (dir) => void git(dir, "merge", "-q", "--no-edit", "main");
const rebase: Act = (dir) => void git(dir, "rebase", "-q", "main");
const writes = (files: Files): Act => (dir) => void commit(dir, files);
const moves = (from: string, to: string): Act => (dir) => {
  mkdirSync(join(dir, to, ".."), { recursive: true });
  git(dir, "mv", from, to);
  commit(dir);
};
/** What a task is judged by: its own units, and the packages it is charged for. */
function own(d: Desk): [number, string[]] {
  const v = d.json("check");
  return [v.counted - v.fetched, v.fetched > 0 ? [] : v.new_dependencies.filter((x: any) => x.charged).map((x: any) => x.name)];
}
/** A server, and a colleague who pushes to it. */
function server(d: Desk): { push: (files: Files) => void } {
  const far = tmp();
  const other = tmp();
  git(far, "init", "-q", "--bare", "-b", "main");
  git(d.dir, "remote", "add", "origin", far);
  git(d.dir, "push", "-qu", "origin", "main");
  git(other, "clone", "-q", far, ".");
  return { push: (files) => { commit(other, files); git(other, "push", "-q", "origin", "main"); } };
}

for (const [path, list] of Object.entries(LISTS)) {
  test(`N1: a merge: packages of others in ${path} are never charged, the task's own always`, () => {
    const d = sides({ [path]: list(deps) }, writes({ [path]: list(["aaa", ...deps]) }), writes({ [path]: list([...deps, "zzz"]) }));
    merge(d.dir);
    put(d.dir, { "mine.ts": code(20) });
    assert.deepEqual(own(d), [160, []]);
    put(d.dir, { [path]: list(["aaa", ...deps.slice(0, 6), "own", ...deps.slice(6), "zzz"]) });
    assert.deepEqual(own(d), [660, ["own"]]);
    assert.ok(!d.json("status", "--json").notes.some((n: string) => n.startsWith("manifest-unreadable")));
  });

  test(`N1: a pull: the package of a colleague in ${path} is not charged, the task's own is`, () => {
    for (const how of ["--no-rebase", "--rebase"]) {
      const d = desk({ [path]: list(deps) });
      const { push } = server(d);
      d.json("start", "--task", "t", ...PLAN);
      push({ [path]: list([...deps, "zzz"]) });
      commit(d.dir, { [path]: list(["aaa", ...deps]) });
      git(d.dir, "pull", "-q", how, "--no-edit");
      put(d.dir, { "mine.ts": code(20) });
      const v = d.json("check");
      assert.deepEqual([v.counted, v.fetched, v.charges.dependencies], [1160, 500, 1000], how);
    }
  });
}
test("N1: a list of packages that one side moved to another folder is still known, and so is one that a merge brings whole", () => {
  const C = "Cargo.toml";
  const A = `app/${C}`;
  const [aaa, zzz] = [writes({ [C]: cargo(["aaa", ...deps]) }), writes({ [C]: cargo([...deps, "zzz"]) })];
  const cases: Record<string, [Desk, Act, Files, string]> = {
    "the branch had moved it": [sides({ [C]: cargo(deps) }, moves(C, A), zzz), merge, { [A]: cargo([...deps, "own", "zzz"]) }, "merge"],
    "main had moved it": [sides({ [C]: cargo(deps) }, aaa, moves(C, A)), merge, { [A]: cargo(["aaa", ...deps, "own"]) }, "merge"],
    "a rebase": [sides({ [C]: cargo(deps) }, aaa, zzz), rebase, { [C]: cargo(["aaa", ...deps, "own", "zzz"]) }, "rebase"],
    "a rebase onto a moved one": [sides({ [C]: cargo(deps) }, aaa, moves(C, A)), rebase, { [A]: cargo(["aaa", ...deps, "own"]) }, "rebase"],
    "a new one": [sides({}, writes({ "x.ts": "1;\n" }), zzz), merge, { [C]: cargo([...deps, "own", "zzz"]) }, "merge"],
  };
  for (const [name, [d, act, then]] of Object.entries(cases)) {
    act(d.dir);
    assert.deepEqual(own(d), [0, []], name);
    put(d.dir, then);
    assert.deepEqual(own(d), [500, ["own"]], name);
  }
});

test("N1: packages of two merged branches are both known, and a list that was moved says nothing about one of another kind", () => {
  const C = "Cargo.toml";
  const two = desk({ [C]: cargo(deps) });
  for (const [branch, names] of [["one", ["yyy", ...deps]], ["two", [...deps, "zzz"]]] as const) {
    git(two.dir, "checkout", "-qb", branch, "main");
    commit(two.dir, { [C]: cargo(names) });
  }
  git(two.dir, "checkout", "-qb", "feat", "main");
  two.json("start", "--task", "t", ...PLAN);
  git(two.dir, "merge", "-q", "--no-ff", "--no-edit", "one");
  git(two.dir, "merge", "-q", "--no-ff", "--no-edit", "two");
  put(two.dir, { [C]: cargo(["yyy", ...deps, "own", "zzz"]) });
  assert.deepEqual(own(two), [500, ["own"]]);

  const json = LISTS["package.json"] as (names: readonly string[]) => string;
  const other = sides({ [C]: cargo(deps), "package.json": json(deps) }, writes({ [C]: cargo(["aaa", ...deps]) }), moves(C, `app/${C}`));
  merge(other.dir);
  put(other.dir, { "package.json": json([...deps, "own"]) });
  assert.deepEqual(own(other), [500, ["own"]]);
});

test("N1: a write that is only planned knows the packages of others too: the old side carries all it takes", () => {
  const d = sides({ "Cargo.toml": cargo(deps) }, writes({ "Cargo.toml": cargo(["aaa", ...deps]) }), writes({ "Cargo.toml": cargo([...deps, "zzz"]) }));
  merge(d.dir);
  const record = JSON.parse(readFileSync(join(d.records(), "tasks/t.json"), "utf8")) as Task;
  const { changes } = changesSince(placeOf(d.dir), record.baseline as Baseline, storeOf(d.records(), "t"), d.home);
  const { path, old } = changes[0] as Change;
  const charged = (names: readonly string[]): number => measure({ changes: [{ path, old, now: { text: cargo(names), bytes: 1 } }], notes: [] }).charges.dependencies;
  assert.deepEqual([charged(["aaa", ...deps, "yes", "zzz"]), charged(["aaa", ...deps, "zzz"])], [500, 0]);
});

test("N1: files that were changed at the start and put aside for a pull: what the pull brought is not the task's", () => {
  const old = { "Cargo.toml": cargo(deps), "a.ts": code(20) };
  const dirty = { "Cargo.toml": cargo(["aaa", ...deps]), "a.ts": code(3, "d") + code(20) };
  const theirs = { "Cargo.toml": cargo([...deps, "zzz"]), "a.ts": code(20) + code(200, "th") };
  const d = desk(old);
  const { push } = server(d);
  put(d.dir, dirty);
  d.json("start", "--task", "t", ...PLAN);
  push(theirs);
  git(d.dir, "pull", "-q", "--rebase", "--autostash");
  put(d.dir, { "mine.ts": code(20) });
  const v = d.json("check");
  assert.deepEqual([v.counted, v.fetched], [160 + 1600 + 500, 1600 + 500]);

  const e = desk(old);
  git(e.dir, "branch", "feat");
  commit(e.dir, { ...theirs, "b.ts": code(10, "b") });
  git(e.dir, "checkout", "-q", "feat");
  put(e.dir, dirty);
  e.json("start", "--task", "t", ...PLAN);
  git(e.dir, "merge", "-q", "--autostash", "main");
  put(e.dir, { "mine.ts": code(20) });
  assert.deepEqual(own(e), [160, []]);
  // What the others wrote is theirs once. The same again, in a file that was not put aside, is the task's.
  put(e.dir, { "b.ts": code(10, "b") + code(10, "b") });
  assert.deepEqual(own(e), [240, []]);
});

test("N6: what others changed is not the task's when the file has another name by now", () => {
  const [old, more] = [code(20), code(20) + code(200, "th")];
  const cases: Record<string, [Desk, Act]> = {
    "the branch had renamed it": [sides({ "a.ts": old }, moves("a.ts", "b.ts"), writes({ "a.ts": more })), merge],
    "main had renamed it": [sides({ "a.ts": old }, writes({ "a.ts": more }), moves("a.ts", "b.ts")), merge],
    "the task renames what the merge brought": [sides({ "a.ts": old }, writes({ "x.ts": "1;\n" }), writes({ "t.ts": code(200, "th") })), (dir) => { merge(dir); git(dir, "mv", "t.ts", "moved.ts"); }],
    "the task renames what both sides changed": [sides({ "a.ts": old }, writes({ "a.ts": code(9, "own") + old }), writes({ "a.ts": more })), (dir) => { merge(dir); git(dir, "mv", "a.ts", "moved.ts"); }],
    "a rebase of a branch that had renamed it": [sides({ "a.ts": old }, moves("a.ts", "b.ts"), writes({ "a.ts": more })), rebase],
    "a rebase onto a main that had renamed it": [sides({ "a.ts": old }, writes({ "a.ts": more }), moves("a.ts", "b.ts")), rebase],
  };
  for (const [name, [d, act]] of Object.entries(cases)) {
    act(d.dir);
    put(d.dir, { "mine.ts": code(20, "mine") });
    const v = d.json("check");
    assert.deepEqual([v.counted, v.verdict, ids(v)], [160, "pass", []], name);
    if (!name.startsWith("a rebase")) assert.match(v.summary, /What a merge brought in from commits that were there at the start is not in this size\./, name);
  }
});

test("N6: a file that is not here has no new name: nobody is asked about its tests, and its code is not free", () => {
  const tests = (n: number): string => Array.from({ length: n }, (_, i) => `it('t${i}', f${i});\n`).join("");
  // The branch had tests more in a file that main has no longer. A change to main takes none away.
  const moved = sides({ "a.test.ts": tests(1), "a.ts": "1;\n" }, writes({ "a.test.ts": tests(4), "big.ts": code(20) }), (dir) => { put(dir, { "a.test.ts": null }); commit(dir); });
  git(moved.dir, "checkout", "-q", "main");
  assert.deepEqual(ids(moved.json("check")), []);
  put(moved.dir, { "again.ts": code(20) });
  assert.equal(moved.json("check").counted, 160);
  // A merge that keeps nothing of the other side.
  const kept = sides({ "a.ts": "1;\n" }, writes({ "x.ts": "1;\n" }), writes({ "b.test.ts": tests(3) }));
  git(kept.dir, "merge", "-q", "-s", "ours", "--no-edit", "main");
  assert.deepEqual(ids(kept.json("check")), []);
});

test("N2: close closes when the folder is gone, when git is gone inside another repository, and when a repository was made around it", async () => {
  const GONE = "the folder of this task is gone";
  const NO_GIT = "git no longer works in this folder";
  const inside = (): Desk => {
    const outer = desk();
    const d = { ...outer, dir: join(outer.dir, "in") };
    mkdirSync(d.dir);
    git(d.dir, "init", "-q", "-b", "main");
    commit(d.dir, { "a.ts": "1;\n" });
    return d;
  };
  const linked = (): Desk => {
    const outer = desk();
    git(outer.dir, "worktree", "add", "-q", "-b", "side", join(outer.dir, "in"));
    return { ...outer, dir: join(outer.dir, "in") };
  };
  const plain = (): Desk => {
    const outer = desk(null);
    mkdirSync(join(outer.dir, "in"));
    return { ...outer, dir: join(outer.dir, "in") };
  };
  const cases: Record<string, [Desk, (d: Desk) => void, string | null]> = {
    "the folder deleted": [desk(), (d) => rmSync(d.dir, { recursive: true }), GONE],
    "a plain folder deleted": [desk(null), (d) => rmSync(d.dir, { recursive: true }), GONE],
    "a linked work tree removed": [linked(), (d) => git(join(d.dir, ".."), "worktree", "remove", "--force", d.dir), GONE],
    "its own .git gone": [inside(), (d) => rmSync(join(d.dir, ".git"), { recursive: true }), NO_GIT],
    "its own .git damaged": [inside(), (d) => rmSync(join(d.dir, ".git/HEAD")), NO_GIT],
    "a repository around it": [plain(), (d) => { git(join(d.dir, ".."), "init", "-q"); commit(join(d.dir, "..")); }, null],
  };
  for (const [name, [d, act, why]] of Object.entries(cases)) {
    const run = async (...args: string[]) => await later(d, args);
    assert.equal((await run("start", "--task", "t", ...PLAN)).status, 0, name);
    put(d.dir, { "mine.ts": code(20) });
    act(d);
    const r = await run("close");
    assert.equal(r.status, 0, `${name}: ${r.stderr}`);
    const v = JSON.parse(r.stdout);
    assert.deepEqual([v.counted, v.notes], why === null ? [160, []] : [null, [`count-failed:${why}`, "unmeasured"]], name);
    assert.equal((await run("close", "--task", "t")).stdout, r.stdout, name);
    assert.equal((await run("close")).status, 2, name); // nothing is left to close
  }
});

test("N2: close closes a task after the limit was switched off, and finds one through a link or from the deleted folder itself", async () => {
  const off = desk();
  off.json("start", "--task", "t", ...PLAN);
  off.env.HFY_LIMIT = "0";
  assert.equal(off.json("close").verdict, "pass");
  assert.equal(lines(off).length, 1);
  assert.deepEqual([off.json("close"), off.json("check")], [{ v: 1, enabled: false }, { v: 1, enabled: false }]);

  // Another repository inside with no task of its own does not close the one around it.
  const outer = desk();
  outer.json("start", "--task", "t", ...PLAN);
  const dir = join(outer.dir, "in");
  mkdirSync(dir);
  git(dir, "init", "-q");
  put(outer.dir, { ".git/config": "[broken\n" });
  assert.match((await later({ ...outer, dir }, ["close"])).stderr, /no open task/);

  if (!posix) return;
  const d = desk();
  const link = join(tmp(), "link");
  symlinkSync(d.dir, link);
  d.json("start", "--task", "t", ...PLAN);
  d.json("start", "--task", "u", ...PLAN);
  rmSync(d.dir, { recursive: true });
  assert.equal((await later({ ...d, dir: link }, ["close", "--task", "t"])).status, 0);
  mkdirSync(d.dir);
  execFileSync("sh", ["-c", `cd "$1" && rmdir "$1" && "$2" --no-warnings "$3" close`, "sh", d.dir, process.execPath, CLI], { env: d.env });
  assert.deepEqual(lines(d).map((l) => l.task), ["t", "u"]);
});

test("N3: code in a file named like a test is charged with every usual way to import it in TypeScript and Python", () => {
  for (const [path, from, line] of [["src/a-test.ts", "b.ts", 'import x from "@/a-test";'], ["src/a-test.ts", "b.ts", 'import x from "src/a-test";'], ["src/a-test.ts", "b.ts", 'import x from "#a-test";'], ["p/tests.py", "p/b.py", "from . import tests"], ["p/tests.py", "p/b.py", "from p import a, tests as t"], ["p/a_test.py", "p/b.py", "from p import a_test"]] as const) {
    const m = memory({}, { [path]: code(10), [from]: `${line}\n` });
    assert.deepEqual([m.charges.code_in_tests, ids(m).includes("imports-test-code")], [80, true], line);
  }
  for (const s of ["from numpy import testing", "from x import latest, contest", "from . import a  # for the tests", 'import x from "@/latest"', 'import x from "#testing"']) assert.ok(!importsTest(s), s);
});

test("N4: a pattern at work in the product does not make up for a removed test; tests given to an object of the runner are tests", () => {
  const three = (name: string): string => ["a", "b", "c"].map((t) => `${name}('${t}', f);\n`).join("");
  const patterns = "if (/a/.test(x)) f();\nif (/b/.test(x)) f();\nif (re.test(x)) f();\n";
  for (const name of ["test", "it", "Deno.test", "QUnit.test", "t.test"]) {
    const m = change({ "a.test.ts": three(name), "b.ts": "1;\n" }, { "a.test.ts": "1;\n", "b.ts": patterns });
    assert.deepEqual(m.findings.filter((f) => f.blocking).map((f) => [f.id, f.count]), [["tests-removed", 3]], name);
  }
  assert.deepEqual(ids(change({ "a.test.ts": `${three("test")}${patterns}` }, { "a.test.ts": three("test") })), []);
});

test("N5: a TODO in a comment after code is a note, in a file of any language; code that says it is not written yet stops", () => {
  for (const path of ["a.ts", "a.gradle", "a.cxx", "a.kt"]) {
    assert.deepEqual(ids(memory({}, { [path]: "f(); // TODO(name): later\n" })), ["todo"], path);
    assert.deepEqual(ids(memory({}, { [path]: "f(); throw new NotImplementedError();\n" })), ["stubs"], path);
    assert.deepEqual(ids(memory({}, { [path]: "TODO(1); // f\n" })), ["stubs"], path);
  }
});

test("N3 and N5: the new patterns take time in step with the length of a hostile line", () => {
  const t = performance.now();
  for (const s of [`from a import${" ".repeat(200_000)}`, `from a import ${"test_".repeat(40_000)}`, `from a import ${"a ".repeat(100_000)}`, `import "${"src/".repeat(50_000)}"`]) importsTest(s);
  for (const text of [";".repeat(100_000), "a;b ".repeat(50_000), '";'.repeat(100_000)]) isStub({ path: "a.zz", n: 1, text, units: 0, comment: false });
  assert.ok(performance.now() - t < 5000);
});

test("N7: more files that hold secrets are not copied; code with such a word in its name is", () => {
  const secret = ["prod.env", "auth.json", "client_secret_1.json", "client_secret.json", "application_default_credentials.json", "token.json", ".kube/config", "kubeconfig", "terraform.tfvars", "x.tfvars.json", "key.ppk", "AuthKey.p8", "home.ovpn", ".vault-token", ".s3cfg", ".boto", ".my.cnf"];
  const d = desk();
  put(d.dir, Object.fromEntries(secret.map((p) => [p, "hunter2\n"])));
  put(d.dir, { "auth.ts": "kept();\n", "env.ts": "kept();\n", "client_secret.py": "kept()\n", "token.py": "kept()\n", "config": "kept\n" });
  assert.deepEqual(d.json("start", "--task", "t", ...PLAN).notes.sort(), secret.map((p) => `skipped:${p}`).sort());
  for (const f of Object.keys(print(d.home))) assert.ok(!readFileSync(f, "utf8").includes("hunter2"), f);
});

test("the part of a server is left out where a replan is judged and where a write is refused", () => {
  const d = desk({ "a.ts": "1;\n" });
  const { push } = server(d);
  d.json("start", "--task", "t", ...PLAN);
  push({ "theirs.ts": code(400, "th") });
  git(d.dir, "pull", "-q", "--ff-only");
  put(d.dir, { "mine.ts": code(20) });
  assert.deepEqual([d.json("check").counted, d.json("check").fetched], [3360, 3200]);
  const record = JSON.parse(readFileSync(join(d.records(), "tasks/t.json"), "utf8")) as Task;
  assert.equal(record.counted, 160);
  assert.equal(admit(record, 400).decision, "allow");
  // 160 units are less than half of the budget; with those of the server it would be granted.
  assert.match(d.run("replan", "--units", "800", "--reason", "there is more to it than was known").stdout, /^Replan refused: too-early\./);
});

test("which branch a task is on is told by the first parents alone, whichever branch was merged into the other", () => {
  for (const [on, merged, note] of [["other", "own", "head-moved"], ["own", "other", "merged"]] as const) {
    for (const order of [["own"], ["own", "other"], ["other", "own"]]) {
      const d = desk({ "a.ts": "1;\n" });
      git(d.dir, "checkout", "-qb", "other");
      commit(d.dir, { "theirs.ts": code(400, "th") });
      git(d.dir, "checkout", "-q", "main");
      d.json("start", "--task", "t", ...PLAN);
      git(d.dir, "branch", "own");
      for (const branch of order) {
        git(d.dir, "checkout", "-q", branch);
        commit(d.dir, { [`${branch}.ts`]: code(10, branch) });
      }
      git(d.dir, "checkout", "-q", on);
      git(d.dir, "merge", "-q", "--no-ff", "--no-edit", merged);
      const v = d.json("check");
      assert.deepEqual([v.counted, v.notes], [80 * order.length, [note]], `${merged} into ${on}, ${order}`);
    }
  }
});
