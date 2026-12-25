// Regression tests for the third review (docs/results/SEARCH_FAULTS_REVIEW_3.md on branch review/search-faults-3). "None found" rests on the plain text of all files, in no
// language in particular: the name stands in one place, which is shown, and everything was looked at. Each test fails on 02f556c unless it is called a guard.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { looksSecret } from "./files.ts";
import { HfyIndex } from "./index.ts";
import { lex } from "./lexer.ts";
import { buildPack } from "./pack.ts";
import { linesWith, spelling, wordsOf } from "./words.ts";

const HERE = import.meta.dirname;
type Files = Record<string, string | Buffer>;
function put(d: string, files: Files): void {
  for (const [p, t] of Object.entries(files)) {
    mkdirSync(dirname(join(d, p)), { recursive: true });
    writeFileSync(join(d, p), t);
  }
}
function folder(files: Files): string {
  const d = join(mkdtempSync(join(tmpdir(), "hfy-fault4-")), "repo");
  mkdirSync(d);
  put(d, files);
  return d;
}
const git = (d: string, ...a: string[]): void => void execFileSync("git", ["-c", "user.name=x", "-c", "user.email=x@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd: d, stdio: "ignore" });
function committed(files: Files): string {
  const d = folder(files);
  git(d, "init", "-q");
  git(d, "add", "-A");
  git(d, "commit", "-qm", "x");
  return d;
}
/** What the answer says about the callers of a name. */
function says(d: string, name = "target_fn", update = true): string {
  const ix = new HfyIndex(d, join(d, ".hfy/index.db"));
  if (update) ix.update();
  const t = buildPack(ix, `what calls ${name}()?`, { save: false }).text;
  ix.close();
  return (t.split("\nwords of the question")[0] as string).split("\n").slice(3).join("\n");
}
const NONE = /^calls of \w+: none found outside \S+:\d+, the only place of the name in the \d+ files? (?:that git does not ignore|of this folder)/m;
const WEAK = /^calls of \w+: no certain call/m;
const cli = (d: string, a: string[], env: NodeJS.ProcessEnv = process.env) => spawnSync(process.execPath, ["--no-warnings", join(HERE, "cli.ts"), ...a, "--repo", d], { encoding: "utf8", timeout: 20_000, env });

const PY = "def target_fn(x):\n    return x\n";
const JS = "export function target_fn(x) {\n  return x;\n}\n";

// ---- 1: the strong statement -------------------------------------------------------------------------------------------------------

test("rule 1: wherever else the name stands, in code, text or another kind of file, 'none found' is not said and the place is named", () => {
  const PLACES: [string, string, string | Buffer][] = [
    ["a comment", "b.py", "# see target_fn\n"], ["a string", "b.py", "x = 'target_fn'\n"], ["an import", "b.py", "from a import target_fn\n"], ["another definition", "b.py", PY], ["a string with an escape before it", "b.py", 'x = "a\\ntarget_fn"\n'],
    ["prose", "b.md", "Use target_fn here.\n"], ["settings", "b.yaml", "run: target_fn\n"], ["a page", "b.html", '<a onclick="target_fn()">x</a>\n'], ["JSON", "b.json", '{"f": "target_fn"}\n'], ["another spelling", "b.js", "a.targetFn;\n"], ["a template with hyphens", "b.html", "<target-fn></target-fn>\n"],
    ["a language that is not known", "b.lua", "target_fn(1)\n"], ["a file without an ending", "Makefile", "all:\n\ttarget_fn 1\n"], ["a template", "b.vue", "<x @a=\"target_fn\"/>\n"], ["a folder that is not indexed", "vendor/b.py", "target_fn(1)\n"], ["a file that is too large for the index", "b.js", `${"// x\n".repeat(90_000)}target_fn(1);\n`],
    ["UTF-16", "b.js", Buffer.from("\ufefftarget_fn(1);\n", "utf16le")], ["letters written as \\u", "b.js", "target\\u005ffn(1); targ\\u{65}t_fn(2);\n"], ["wide letters", "b.py", "ｔａｒｇｅｔ_fn(1)\n"], ["a character that can not be seen", "b.js", "target\u200d_fn(1);\n"], ["bytes that are no UTF-8", "b.py", Buffer.from("# \xe9 target_fn\n", "latin1")],
  ];
  for (const [name, path, text] of PLACES) {
    const t = says(committed({ "a.py": PY, [path]: text }));
    assert.doesNotMatch(t, NONE, name);
    assert.match(t, WEAK, name);
    assert.match(t, new RegExp(`${path.replace(".", "\\.")}:\\d+|1 found, shown|b\\.js \\(holds its letters`), `${name}: ${t}`);
    if (name !== "UTF-16") assert.match(t, /some of the places named here may be calls/, name);
  }
});

test("rule 1: the name used in its own definition is enough to weaken the answer", () => {
  assert.match(says(folder({ "a.py": "def target_fn(x):\n    return target_fn(x - 1)\n" })), /no certain call.*calls inside a definition of target_fn itself, not shown: a\.py:2/);
  assert.match(says(folder({ "a.rb": "def target_fn; target_fn; end\n" })), WEAK);
});

test("rule 1: marks that a call can drop, and names that a call spells in another way", () => {
  const CASES: [string, Files, string][] = [
    ["Ruby name= by assignment", { "a.rb": "def target_fn=(x)\n  @x = x\nend\n", "b.rb": "a.target_fn = 1\n" }, "target_fn"], ["Ruby name? without brackets", { "a.rb": "def target_fn?\n  1\nend\n", "b.rb": "x if a.target_fn?\n" }, "target_fn"], ["Ruby, short hash", { "a.rb": "def target_fn\n  1\nend\n", "b.rb": "bar(\n  target_fn:,\n)\n" }, "target_fn"],
    ["Kotlin property, set from Java", { "a.kt": "class A {\n    var targetBox: Int = 1\n}\n", "B.java": "class B { void go(A a) { a.setTargetBox(2); } }\n" }, "targetBox"], ["Java getter, read from Kotlin", { "A.java": "class A {\n  public int getTargetBox() {\n    return 1;\n  }\n}\n", "b.kt": "val x = a.targetBox\n" }, "getTargetBox"],
    ["Scala setter", { "a.scala": "class A {\n  def target_=(x: Int): Unit = {\n  }\n}\n", "b.scala": "object B {\n  a.target = 1\n}\n" }, "target_"], ["back quotes", { "a.kt": "fun target_fn(x: Int): Int {\n    return x\n}\n", "b.kt": "val x = `target_fn` { 1 }\n" }, "target_fn"], ["$name after another name", { "a.kt": "val target_fn: Int\n    get() = 1\n", "b.kt": 'val x = "$a$target_fn"\n' }, "target_fn"],
    ["C# attribute", { "a.cs": "class TargetBoxAttribute {\n  int a;\n}\n", "b.cs": "[TargetBox]\nclass B { }\n" }, "TargetBoxAttribute"], ["a name in another script", { "a.py": "def größe(x):\n    return x\n", "b.py": "# GRÖSSE, größe\n" }, "größe"],
  ];
  for (const [name, files, ask] of CASES) {
    const t = says(folder(files), ask);
    assert.doesNotMatch(t, /none found/, name);
    assert.match(t, /no certain call/, name);
  }
});

test("rule 1: what was not looked at is named, and 'none found' is not said", { skip: process.platform === "win32" }, () => {
  const CASES: [string, Files, (d: string) => void, RegExp][] = [
    ["a very large file", { "b.log": "x\n".repeat(3_000_000) }, () => {}, /b\.log \(too large\)/],
    ["a repository inside", {}, (d) => { put(d, { "in/b.py": "target_fn(1)\n" }); git(join(d, "in"), "init", "-q"); }, /in\/ \(a folder that is not searched\)/],
    ["a link that leads outside", {}, (d) => symlinkSync(tmpdir(), join(d, "b")), /b \(a link to something that is not searched\)/],
    ["a file that git knows and that is gone", { "b.py": "x = 1\n" }, (d) => rmSync(join(d, "b.py")), /b\.py \(missing or not readable\)/],
  ];
  for (const [name, files, then, want] of CASES) {
    const d = committed({ "a.py": PY, ...files });
    then(d);
    const t = says(d);
    assert.doesNotMatch(t, /none found/, name);
    assert.match(t, /no certain call.*the name was seen in one place only, but this was not looked at, or not clear, and may hold it: /, name);
    assert.match(t, want, name);
  }
  const d = folder({ "a.py": PY, "node_modules/b.js": "target_fn(1);\n" }); // no repository
  assert.match(says(d), /no certain call.*node_modules\/ \(a folder that is not searched\)/);
  const old = folder({ "a.py": PY });
  says(old);
  put(old, { "b.js": "target_fn(1);\n" });
  assert.match(says(old, "target_fn", false), /no certain call.*what changed since the last update/);
});

test("guard for rule 1: 'none found' is said where the name stands in one place, whatever other files there are", () => {
  const files: Files = { "b.md": "other_target_fn target_fns\n", "Makefile": "all:\n", "b.png": Buffer.from("\x89PNG\0 target_fn", "latin1"), "b.js": "x(1);\n" };
  const DEF: [string, string][] = [["a.py", PY], ["a.js", JS], ["a.rb", "def target_fn\n  1\nend\n"], ["a.go", "package a\n\nfunc target_fn(x int) int {\n\treturn x\n}\n"], ["a.rs", "pub fn target_fn(x: u8) -> u8 {\n    x\n}\n"], ["a.c", "int target_fn(int x)\n{\n  return x;\n}\n"], ["a.scala", "object A {\n  def target_fn: Int = 1\n}\n"], ["a.php", "<?php\nfunction target_fn($x) {\n  return $x;\n}\n"], ["A.java", "class A {\n  static int target_fn(int x) {\n    return x;\n  }\n}\n"], ["a.swift", "func target_fn() -> Int {\n    return 1\n}\n"]];
  for (const [path, def] of DEF) {
    const d = committed({ ...files, [path]: def });
    for (let i = 0; i < 2; i++) assert.match(says(d), NONE, path); // the second time what the other files hold comes from the index
  }
});

test("rule 1: a file outside the index that changes is read again", () => {
  const d = committed({ "a.py": PY, "Makefile": "all:\n\tother_f__\n" }); // the same size
  assert.match(says(d), NONE);
  put(d, { "Makefile": "all:\n\ttarget_fn\n" });
  assert.match(says(d), /no certain call.*1 in a file that is not read as code \(Makefile:2\)/);
});

test("rule 1: one place that uses what is defined elsewhere is not taken for its definition: it is shown, or named as a use", () => {
  const CASES: [string, string, string][] = [
    ["a.rb", "def target_fn.go\n  1\nend\n", "target_fn"], ["a.c", "static inline_it TARGET_FN(x)\n{\n}\n", "TARGET_FN"], ["a.cpp", "void go() {\n  struct target_fn x;\n}\n", "target_fn"], ["A.java", "class A {\n  final TargetBox x = go();\n}\n", "TargetBox"], ["a.js", "function target$fn(x) {\n  return x;\n}\n", "target$fn"], ["a.kt", "class A {\n    private val init by target_fn { 1 }\n}\n", "target_fn"],
  ];
  for (const [path, text, name] of CASES) {
    const t = says(folder({ [path]: text }), name);
    if (/none found/.test(t)) assert.match(t, new RegExp(`none found outside ${path}:\\d, `));
    else assert.match(t, /no certain call/, path);
    if (path === "a.js" || path === "a.kt") assert.doesNotMatch(t, /none found/, path); // "$" in a name, and a place that can be a call
  }
});

test("Scala: a name with a colon and a block is a call; $name in a string is listed first; a name after a one-line import is no import", () => {
  const D3 = "object A:\n  def target_fn(a: Int => Int): Int =\n    a(1)\n";
  for (const use of ["    target_fn:\n      1\n", "    target_fn: x =>\n      x\n", "    val y = a.target_fn: (x, y) =>\n      x\n"]) assert.match(says(folder({ "a.scala": D3, "b.scala": `object B:\n  def go =\n${use}` })), /^calls of target_fn: 1 found, shown$/m, use);
  const D = "object A {\n  def target_fn: Int = {\n    1\n  }\n}\n";
  assert.match(says(folder({ "a.scala": D, "b.scala": '// target_fn(1)\nobject B {\n  def go = s"a $target_fn b"\n}\n' })), /no certain call, but 2 other places .*: 1 put into a string with \$, which can run it \(b\.scala:3\), 1 in a comment/);
  assert.match(says(folder({ "a.scala": D, "b.scala": "object B {\n  def go: Int = {\n    import A.{other, more}\n    target_fn\n  }\n}\n" })), /uses without brackets \(in Scala these can be CALLS; .*: 1 found, shown/);
  assert.doesNotMatch(says(folder({ "a.scala": D, "b.scala": "class target_fn:\n  val x = 1\nxs.map { target_fn: Int =>\n  1\n}\n" })), /1 found, shown$/m); // guard: no calls
});

// ---- 2 and 3: secrets where nothing says what is private ---------------------------------------------------------------------------

const SECRETS: Files = { ".gitignore": ".env\nsecret.yaml\n", ".env": "TOKEN=hunter2\n", "secret.yaml": "password: hunter2\n", "a.py": "def alpha_fn():\n    return 1\n" };
function refuses(d: string, warning: RegExp, name: string): void {
  for (const p of [".env", "secret.yaml"]) {
    const r = cli(d, ["fetch", `${p}:1-1`]);
    assert.equal(r.status, 3, `${name}: ${p}`);
    assert.match(r.stdout, /looks like it holds secrets/, name);
    assert.doesNotMatch(r.stdout, /hunter2/, name);
  }
  const t = cli(d, ["pack", "password hunter2"]).stdout;
  assert.match(t, new RegExp(`^WARNING: ${warning.source}`, "m"), name);
  assert.doesNotMatch(t, /secret\.yaml|: hunter2/, name);
  assert.match(cli(d, ["pack", "alpha_fn"]).stdout, /a\.py:1-2/, name);
  assert.match(cli(d, ["index"]).stderr, warning, name);
}

test("finding 2 and 3: a folder that a repository around it ignores, a damaged repository inside another, and no repository: secrets are refused, with a warning", () => {
  for (const [rules, damage] of [["in/\n", false], ["in/\n", true], ["x\n", true]] as const) {
    const outer = committed({ ".gitignore": rules });
    put(outer, Object.fromEntries(Object.entries(SECRETS).map(([p, t]) => [`in/${p}`, t])));
    if (damage) {
      git(join(outer, "in"), "init", "-q");
      writeFileSync(join(outer, "in/.git/HEAD"), "");
    }
    refuses(join(outer, "in"), damage ? /git gives no answer/ : /the repository around this folder ignores all of it/, `${rules} ${damage}`);
  }
  const d = folder(SECRETS);
  refuses(d, /this folder is in no git repository/, "no repository");
  assert.doesNotMatch(cli(d, ["fetch", "a.py:1-2"]).stdout, /note:/);
});

test("guard for finding 2: no warning in a folder without a repository that holds no such file, nor in a healthy repository inside one that ignores it", () => {
  assert.doesNotMatch(cli(folder({ "a.py": PY }), ["pack", "target_fn"]).stdout, /WARNING/);
  const outer = committed({ ".gitignore": "in/\n" });
  put(outer, Object.fromEntries(Object.entries(SECRETS).map(([p, t]) => [`in/${p}`, t])));
  git(join(outer, "in"), "init", "-q");
  assert.doesNotMatch(cli(join(outer, "in"), ["pack", "alpha_fn"]).stdout, /WARNING/);
  assert.match(cli(join(outer, "in"), ["fetch", ".env:1-1"]).stdout, /git ignores this file/);
});

test("finding 4: more names of secret files", () => {
  for (const p of ["AuthKey_ABC.p8", "privkey.txt", "keystore.properties", "recovery-codes.txt", "wallet.dat", "logins.json"]) assert.equal(looksSecret(p), true, p);
  for (const p of ["src/wallet.ts", "docs/recovery.md", "login.html", "gradle.properties"]) assert.equal(looksSecret(p), false, p);
});

// ---- finding 7: damages that no test noticed (these are guards) --------------------------------------------------------------------

test("guard for finding 7: fetch refuses a file when git works but gives no answer about it", { skip: process.platform === "win32" }, () => {
  const d = committed({ "a.py": PY, ".gitignore": "b.py\n" });
  put(d, { "b.py": "x = 'hunter2'\n" });
  const real = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
  const bin = mkdtempSync(join(tmpdir(), "hfy-bin-"));
  writeFileSync(join(bin, "git"), `#!/bin/sh\ncase "$*" in *check-ignore*) exit 128;; esac\nexec ${real} "$@"\n`);
  chmodSync(join(bin, "git"), 0o755);
  const r = cli(d, ["fetch", "b.py:1-1"], { ...process.env, PATH: bin + delimiter + process.env.PATH });
  assert.equal(r.status, 3);
  assert.match(r.stdout, /git ignores this file/);
  assert.doesNotMatch(r.stdout, /hunter2/);
});

test("finding 7: an index of the format before is built again", () => {
  const d = folder({ "a.py": PY });
  says(d);
  const db = new DatabaseSync(join(d, ".hfy/index.db"));
  db.exec("UPDATE meta SET v = '10' WHERE k = 'schema'; DROP TABLE words; DELETE FROM chunks;"); // format 10 had no words
  db.close();
  assert.match(says(d), NONE);
  const now = new DatabaseSync(join(d, ".hfy/index.db"));
  assert.equal((now.prepare("SELECT count(*) AS n FROM chunks").get() as { n: number }).n, 1);
  now.close();
});

test("guard for finding 7: an element in a comment is not listed among the places that look like a call", () => {
  const t = says(folder({ "a.jsx": "export function TargetBox(x) {\n  return x;\n}\n", "b.jsx": "// <TargetBox /> is not used\n" }), "TargetBox");
  assert.doesNotMatch(t, /not counted as/);
  assert.match(t, /1 in a comment \(b\.jsx:1\)/);
});

test("guard for finding 7: a string without an end is not tried again and again, so nested ones stay within the limit on work", () => {
  assert.equal(lex("a.js", `${"`${".repeat(30)}${"}".repeat(30)}\\\``).limited, false);
});

test("guard: nothing is left behind in the folder but the index", () => {
  const d = committed({ "a.py": PY });
  says(d);
  assert.ok(existsSync(join(d, ".hfy/index.db")));
  assert.equal(execFileSync("git", ["status", "--porcelain"], { cwd: d, encoding: "utf8" }), "");
});

test("the plain text of a hostile file is read in time that grows with its size", () => {
  // in a process of its own this would be stopped; 40 KB of accents that have to be sorted took seconds, so a small size is enough
  for (const unit of ["\u0301\u0327", "ab ", "xab ", "ab____", "\\ab", "\\u0061b ", "a\0b\0 \0"]) {
    const t = unit.repeat(40_000 / unit.length);
    let ms = Infinity;
    for (let i = 0; i < 3 && ms > 250; i++) {
      const start = performance.now();
      wordsOf(Buffer.from(t), t);
      linesWith(t, [spelling("ab")]);
      ms = Math.min(ms, performance.now() - start);
    }
    assert.ok(ms <= 250, `${JSON.stringify(unit)}: ${ms.toFixed(0)} ms`);
  }
});
