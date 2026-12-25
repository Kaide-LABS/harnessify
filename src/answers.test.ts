// "None found" says in one sentence what it covers: packed files and what git ignores are named there and do not weaken it. Answers stay short, and git is never started
// from the project (docs/results/SEARCH_ANSWERS.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { describeCallers } from "./callers.ts";
import { gitIgnores, gitVerdict, listFiles } from "./files.ts";
import { GIT_TIME, askGit, program } from "./git.ts";
import { HfyIndex } from "./index.ts";
import { buildPack } from "./pack.ts";
import { searchIndex } from "./search.ts";

const windows = process.platform === "win32";
type Files = Record<string, string | Buffer>;
const tmp = (): string => mkdtempSync(join(tmpdir(), "hfy-answers-"));
function put(d: string, files: Files): void {
  for (const [p, t] of Object.entries(files)) {
    mkdirSync(dirname(join(d, p)), { recursive: true });
    writeFileSync(join(d, p), t);
  }
}
const git = (d: string, ...a: string[]): void => void execFileSync("git", ["-c", "user.name=x", "-c", "user.email=x@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd: d, stdio: "ignore" });
/** A repository in which `files` are tracked, also those that git ignores, and `later` came afterwards. */
function repo(files: Files, later: Files = {}): string {
  const d = join(tmp(), "repo");
  mkdirSync(d);
  put(d, files);
  git(d, "init", "-q");
  git(d, "add", "-A", "-f");
  git(d, "commit", "-qm", "x");
  put(d, later);
  return d;
}
/** The first line of the answer, which is what an agent must be able to rely on. */
function says(d: string, name = "target_fn"): string {
  const ix = new HfyIndex(d, join(d, ".hfy/index.db"));
  ix.update();
  const t = buildPack(ix, `what calls ${name}()?`, { save: false }).text;
  ix.close();
  return t.split("\n").find((l) => l.startsWith("calls of ")) as string;
}
const PY = "def target_fn(x):\n    return x\n";
const JAR = Buffer.from("PK\x03\x04abc", "latin1");

test("decision 1: 'none found' names what git ignores and packed files in the same sentence, and counts the files", () => {
  const CASES: [string, Files, Files, string][] = [
    ["nothing left out", { "a.py": PY, "b.md": "x\n" }, {}, "2 files that git does not ignore"],
    ["a call in an ignored folder", { "a.py": PY, ".gitignore": "out/\n*.log\n" }, { "out/b.js": "target_fn(1);\n", "x.log": "target_fn\n" }, "2 files that git does not ignore; git ignores, so not looked at: out/, x.log"],
    ["an ignored file in a folder that is not tracked", { "a.py": PY, ".gitignore": "*.gen.js\n" }, { "new/b.gen.js": "target_fn(1);\n" }, "2 files that git does not ignore; git ignores, so not looked at: new/"],
    ["packed files", { "a.py": PY, "w/b.jar": JAR, "v/b.jar": JAR, "c.gz": Buffer.from([0x1f, 0x8b, 8]), "d.br": "x" }, {}, "5 files that git does not ignore; 4 packed files were not opened: d.br, c.gz, b.jar"],
    ["both, and a picture", { "a.py": PY, "b.zip": JAR, "c.png": Buffer.from("\x89PNG\0 target_fn", "latin1"), ".gitignore": "node_modules\n" }, { "node_modules/x/i.js": "target_fn(1);\n" }, "4 files that git does not ignore; 1 packed file was not opened: b.zip; 1 picture, sound or font was not searched; git ignores, so not looked at: node_modules/"],
    ["more than three", { "a.py": PY, ".gitignore": "/*/\n" }, Object.fromEntries("bcdef".split("").map((p) => [`${p}/x.js`, "1\n"])), "2 files that git does not ignore; git ignores, so not looked at: b/, c/, d/ and 2 more"],
  ];
  for (const [name, files, later, want] of CASES) {
    const d = repo(files, later);
    for (let i = 0; i < 2; i++) assert.equal(says(d).split("; ").map((p) => (p.includes("packed files") ? p.replace(/: .*/, `: ${(p.split(": ")[1] as string).split(", ").sort().reverse().join(", ")}`) : p)).join("; "), `calls of target_fn: none found in the ${want}`, name); // the second time from what the index keeps
  }
});

test("decision 1: a tracked file in an ignored or generated folder is looked at", () => {
  for (const path of ["dist/b.js", "node_modules/b/i.js", "target/b.txt"]) {
    const d = repo({ "a.py": PY, ".gitignore": "dist/\nnode_modules/\ntarget/\n", [path]: "target_fn(1);\n" }, { "dist/other.js": "1\n" });
    const t = says(d);
    assert.match(t, /no certain call/, path);
    assert.ok(t.includes(`${path}:1`), t);
  }
});

test("decision 1: with packed and ignored files about, everything else still weakens the answer", () => {
  const CASES: [string, (d: string) => void, RegExp][] = [
    ["a file that is gone", (d) => rmSync(join(d, "b.py")), /b\.py \(missing or not readable\)/],
    ["a file that is too large", (d) => put(d, { "b.log": "x\n".repeat(3_000_000) }), /b\.log \(too large\)/],
    ["a repository inside", (d) => { put(d, { "in/b.py": "target_fn(1)\n" }); git(join(d, "in"), "init", "-q"); }, /in\/ \(a folder that is not searched\)/],
    ["secret names left out", (d) => { put(d, { ".env": "x\n" }); renameSync(join(d, ".git"), join(d, "../git")); }, /names look like secrets/],
  ];
  for (const [name, then, want] of CASES) {
    const d = repo({ "a.py": PY, "b.py": "x = 1\n", "c.jar": JAR, ".gitignore": "out/\n" }, { "out/b.js": "1\n" });
    assert.match(says(d), /none found/, `${name}: guard`);
    then(d);
    assert.match(says(d), /no certain call/, name);
    assert.match(says(d), want, name);
  }
});

test("the only place of a name is a use of something from elsewhere: it is not called the definition (fourth review, finding 1)", () => {
  const CASES: [string, string][] = [
    ["A.java", "public class A extends TargetBox {\n}\n"], ["A.java", "class A implements B, TargetBox {\n}\n"], ["A.java", "interface A extends TargetBox {\n}\n"], ["A.java", "class A {\n  void go()\n      throws TargetBox {\n  }\n}\n"], ["A.java", "class A {\n  void go() {\n    assert TargetBox;\n  }\n}\n"],
    ["a.cpp", "class A {\n  friend class TargetBox;\n};\n"], ["a.cpp", "class TargetBox;\n"], ["a.cpp", "extern template class TargetBox;\n"], ["a.cpp", "enum class TargetBox : int;\n"], ["a.cpp", "class A : public B,\n          public TargetBox {\n};\n"], ["a.c", "static target_box(x) {\n  int a;\n}\n"],
    ["a.swift", "extension TargetBox: Other {}\n"], ["a.swift", "extension TargetBox {\n    func go() {}\n}\n"], ["a.kt", "fun TargetBox<Int>.go(x: Int): Int {\n    return x\n}\n"], ["a.kt", "fun TargetBox?.go(): Int {\n    return 1\n}\n"], ["a.py", "go(\ntarget_box=1)\n"], ["a.py", "go(\ntarget_box=1,\nb=2)\n"],
  ];
  for (const [path, text] of CASES) assert.match(says(repo({ [path]: text }), path.endsWith("c") || path.endsWith("py") ? "target_box" : "TargetBox"), /no certain call/, text);
  // guard: these do define it
  const DEFINED: [string, string][] = [["A.java", "class TargetBox extends B {\n}\n"], ["A.java", "class A {\n  private TargetA TargetBox = null;\n}\n"], ["a.cpp", "class TargetBox : public B {\n};\n"], ["a.cpp", "struct TargetBox { int a; };\n"], ["a.cpp", "class TargetBox\n{\n};\n"], ["a.swift", "class TargetBox: B {\n}\n"], ["a.kt", "class TargetBox<T>(x: T)\n"], ["a.py", "TargetBox = go(1)\n"]];
  for (const [path, text] of DEFINED) assert.match(says(repo({ [path]: text }), "TargetBox"), /none found in the 1 file that git/, text);
});

test("decision 1: a submodule that is not checked out is named", () => {
  const d = repo({ "a.py": PY });
  git(d, "update-index", "--add", "--cacheinfo", "160000,1234567890123456789012345678901234567890,lib/sub");
  mkdirSync(join(d, "lib/sub"), { recursive: true });
  assert.equal(says(d), "calls of target_fn: none found in the 2 files that git does not ignore; submodules that are not checked out: lib/sub");
});

test("decision 2: a name that stands everywhere gets a short answer, in which every certain call is counted", () => {
  const files: Files = { "a.py": PY };
  const long = (i: number): string => `a_long_folder_name/another_long_folder_name/module_number_${i}`;
  for (let i = 0; i < 40; i++) Object.assign(files, { [`${long(i)}.py`]: "x = target_fn\ny = 'target_fn(1)'\n# target_fn(2)\n", [`tests/${long(i)}.py`]: "target_fn(1)\ntarget_fn(2)\nx = target_fn\n", [`${long(i)}.md`]: "target_fn\n" });
  const d = repo(files);
  const ix = new HfyIndex(d, join(d, ".hfy/index.db"));
  ix.update();
  const t = describeCallers(searchIndex(ix, "what calls target_fn()?", {}).callers[0]!, 0);
  ix.close();
  assert.ok(t.length < 2000, `${t.length}`);
  assert.match(t, /no certain call outside tests.*: 40 in a string \(a_long\S+:2, .*, and 35 more\), 40 in a comment; .*40 found, 0 shown, 40 NOT shown; calls in tests, not shown: tests\/\S+:1,2, tests\/\S+:1, and 77 more; without brackets in tests: 40; .*some of the places named here may be calls/);
});

// ---- 3: git ------------------------------------------------------------------------------------------------------------------------

/** A program named git: a shell script, or on Windows C#, built with the compiler that every Windows has. */
function make(folder: string, sh: string, cs: string): void {
  mkdirSync(folder, { recursive: true });
  if (!windows) {
    writeFileSync(join(folder, "git"), `#!/bin/sh\n${sh}\n`);
    chmodSync(join(folder, "git"), 0o755);
    return;
  }
  const work = tmp();
  writeFileSync(join(work, "p.cs"), `class P { static int Main() { ${cs} return 1; } }`);
  execFileSync(join(process.env.SystemRoot ?? "C:\\Windows", "Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"), ["/nologo", `/out:${join(work, "p.exe")}`, join(work, "p.cs")]);
  for (const end of ["exe", "com"]) writeFileSync(join(folder, `git.${end}`), readFileSync(join(work, "p.exe")));
}
/** Programs named git that leave a mark when they are started, for each ending the system knows. As in the tests of the writing limit. */
function plant(folder: string, mark: string): void {
  make(folder, `echo x >> "${mark}"\nexit 1`, `System.IO.File.AppendAllText(@"${mark}", "x");`);
  if (windows) for (const end of ["cmd", "bat"]) writeFileSync(join(folder, `git.${end}`), `@echo x>>"${mark}"\r\n@exit /b 1\r\n`);
}

test("safe git: a program named git that lies in the project is never started, as the current folder or through the PATH", () => {
  const d = repo({ "a.py": PY, ".gitignore": "git\ngit.*\nnode_modules/\n.env\n", "sub/b.py": "x = 1\n" }, { ".env": "TOKEN=hunter2\n" });
  const mark = join(tmp(), "ran");
  const bin = join(d, "node_modules/.bin");
  for (const folder of [d, join(d, "sub"), bin]) plant(folder, mark);
  const path = process.env.PATH ?? "";
  spawnSync("git", ["--version"], { cwd: d, env: { ...process.env, PATH: ["", ".", path].join(delimiter) } });
  assert.ok(existsSync(mark), "the planted program works, so this test can fail");
  rmSync(mark);
  const cli = (cwd: string, PATH: string, ...a: string[]) => spawnSync(process.execPath, ["--no-warnings", join(import.meta.dirname, "cli.ts"), ...a], { cwd, env: { ...process.env, PATH }, encoding: "utf8", timeout: 60_000 });
  for (const PATH of [path, ["", ".", bin, join(d, "sub"), path].join(delimiter)]) for (const [cwd, more] of [[d, []], [tmp(), ["--repo", d]]] as const) {
    const t = cli(cwd, PATH, "pack", "what calls target_fn()?", ...more);
    assert.match(t.stdout, /none found in the 3 files that git does not ignore; git ignores, so not looked at: node_modules\/, /, t.stderr);
    assert.match(cli(cwd, PATH, "fetch", ".env:1-1", ...more).stdout, /git ignores this file/);
    assert.equal(existsSync(mark), false, `${PATH} ${cwd}`);
  }
  // only the planted ones are there: no git at all, and secrets are refused
  const none = cli(d, [".", bin].join(delimiter), "pack", "what calls target_fn()?");
  assert.match(none.stdout, /^WARNING: git gives no answer/m);
  assert.match(none.stdout, /no certain call/);
  assert.equal(existsSync(mark), false);
});

test("safe git: a monitor that the project names in the settings of its repository is not started", { skip: windows }, () => {
  const d = repo({ "a.py": PY });
  const mark = join(tmp(), "ran");
  plant(join(d, "x"), mark);
  git(d, "config", "core.fsmonitor", join(d, "x/git"));
  says(d);
  assert.equal(existsSync(mark), false);
});

test("safe git: git is stopped after a time, not waited for again, and never taken to say that nothing is ignored", () => {
  const d = repo({ "a.py": PY, ".gitignore": "b.py\n.env\n" }, { "b.py": "x = 1\n", ".env": "TOKEN=hunter2\n" });
  const bin = tmp();
  make(bin, "trap '' TERM\nsleep 20", "System.Threading.Thread.Sleep(20000);");
  const [path, ms] = [process.env.PATH, GIT_TIME.ms];
  try {
    process.env.PATH = bin + delimiter + path;
    GIT_TIME.ms = 500;
    const start = performance.now();
    assert.equal(program(d), join(bin, windows ? "git.exe" : "git"));
    assert.equal(gitIgnores(d), null);
    assert.match(listFiles(d).warning, /git gives no answer/);
    assert.ok(!listFiles(d).files.includes(".env"));
    assert.deepEqual([gitVerdict(d, ".env").ignored, askGit(d, ["check-ignore", "-q", "b.py"]).status], [true, null]);
    assert.ok(performance.now() - start < 2000, "it is waited for once, though it is asked many times");
  } finally {
    process.env.PATH = path;
    GIT_TIME.ms = ms;
  }
});

test("safe git: if git lists the files but fails, or warns, when it is asked what it ignores, 'none found' is not said", { skip: windows }, () => {
  const real = program(tmp());
  for (const script of ["exit 1", "exit 128", "echo 'warning: could not open directory' >&2", "kill -9 $$"]) {
    const d = repo({ "a.py": PY, ".gitignore": "out/\n" }, { "out/b.py": "target_fn(1)\n" });
    const bin = tmp();
    make(bin, `case "$*" in *--ignored*) ${script}; exit 0;; esac\nexec ${real} "$@"`, "");
    const path = process.env.PATH;
    try {
      process.env.PATH = bin + delimiter + path;
      assert.match(says(d), /no certain call.*files that git ignores \(it did not list them\)/, script);
    } finally {
      process.env.PATH = path;
    }
  }
});
