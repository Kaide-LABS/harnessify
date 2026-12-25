// Regression tests for the second review (docs/results/SEARCH_FAULTS_REVIEW_2.md on branch review/search-faults-2), blockers 2 and 3 and findings 4 to 7.
// Blocker 1 is in runs.test.ts. Each test fails on a3510d6 unless it is called a guard.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { chunkFile } from "./chunker.ts";
import { looksSecret } from "./files.ts";
import { HfyIndex } from "./index.ts";
import { buildPack } from "./pack.ts";

const HERE = import.meta.dirname;
type Files = Record<string, string>;
function folder(files: Files): string {
  const d = join(mkdtempSync(join(tmpdir(), "hfy-fault3-")), "repo");
  mkdirSync(d);
  for (const [p, t] of Object.entries(files)) {
    mkdirSync(dirname(join(d, p)), { recursive: true });
    writeFileSync(join(d, p), t);
  }
  return d;
}
function repo(files: Files): HfyIndex {
  const d = folder(files);
  const ix = new HfyIndex(d, join(d, ".hfy/index.db"));
  ix.update();
  return ix;
}
const pack = (ix: HfyIndex, q: string): string => buildPack(ix, q, { save: false }).text;
/** What the pack says about the callers: the lines above the evidence. */
const says = (ix: HfyIndex, name: string): string => (pack(ix, `what calls ${name}()?`).split("\nwords of the question")[0] as string).split("\n").slice(3).join("\n");
const cli = (d: string, a: string[], env: NodeJS.ProcessEnv = process.env) => spawnSync(process.execPath, ["--no-warnings", join(HERE, "cli.ts"), ...a, "--repo", d], { encoding: "utf8", timeout: 20_000, env });

// ---- blocker 2: "none found" while the name stands in code -------------------------------------------------------------------------

/** One small file that defines target_fn, for each language. */
const DEF: Files = {
  kt: "fun target_fn(x: Int): Int {\n    return x\n}\n", swift: "func target_fn(x: Int) -> Int {\n    return x\n}\n", scala: "object A {\n  def target_fn(x: Int): Int = {\n    x\n  }\n}\n", rb: "def target_fn(x = 1)\n  x\nend\n",
  js: "export function target_fn(x) {\n  return x;\n}\n", ts: "export function target_fn(x: number) {\n  return x;\n}\n", jsx: "export function target_fn(x) {\n  return x;\n}\n", py: "def target_fn(x):\n    return x\n",
  go: "package a\n\nfunc target_fn[T any](x int) T {\n\tvar t T\n\treturn t\n}\n", cpp: "template <class T> T target_fn(int x) {\n  return x;\n}\n", c: "int target_fn(int x)\n{\n  return x;\n}\n", rs: "pub fn target_fn<T>(x: T) -> T {\n    x\n}\n",
  php: "<?php\nfunction target_fn($x) {\n  return $x;\n}\n", java: "class A {\n  static int target_fn(int x) {\n    return x;\n  }\n}\n", cs: "class A {\n  static int target_fn(int x)\n  {\n    return x;\n  }\n}\n",
};
const ask = (ext: string, use: string, def = DEF[ext] as string): string => says(repo({ [`def_.${ext}`]: def, [`use.${ext}`]: use }), "target_fn");

/** Places that can be a call: "none found" is false, and the place is named or shown. */
const PERHAPS: [string, string, string][] = [
  ["Kotlin, a block", "kt", "fun go(): Int {\n    return target_fn { 1 }\n}\n"], ["Kotlin, between two values", "kt", "val a = 1 target_fn 2\n"], ["Kotlin, 'by' and a block", "kt", "private val b by target_fn { 1 }\n"], ["Kotlin, a reference", "kt", "val m = ::target_fn\n"],
  ["Swift, a block", "swift", "func go() -> Int {\n    return target_fn { 1 }\n}\n"], ["Swift, handed over", "swift", "let s = [1].map(target_fn)\n"], ["Scala, a block", "scala", "object B {\n  def go: Int = {\n    A.target_fn { 1 }\n  }\n}\n"], ["Scala, between two values", "scala", "object B {\n  val x = A target_fn 1\n}\n"],
  ["Ruby, alone", "rb", "def go\n  target_fn\nend\n"], ["Ruby, with an argument", "rb", "def go\n  target_fn 1\nend\n"], ["Ruby, after 'require'", "rb", "require target_fn\n"], ["Ruby, after 'private'", "rb", "private target_fn 1\n"], ["Ruby, a symbol", "rb", "before_action :target_fn\n"], ["Ruby, in a string after 'def'", "rb", 'x = "def #{target_fn}"\n'], ["Ruby, only in a test", "rb", "def test_x\n  target_fn\nend\n"],
  ["PHP, a property", "php", "<?php\n$x = $this->target_fn;\n"], ["JavaScript, 'new' without brackets", "js", "const x = new target_fn;\n"], ["JavaScript, a tagged template", "js", "target_fn`a`;\n"], ["JavaScript, require(name)", "js", "const x = require(target_fn);\n"], ["JavaScript, import(name)", "js", "import(target_fn).then(1);\n"],
  ["JavaScript, a name taken out of an object", "js", "const {\n  a,\n  target_fn,\n} = this;\n"], ["Python, the end of a condition", "py", "if a and \\\n        target_fn:\n    pass\n"],
];
for (const [name, ext, use] of PERHAPS) test(`blocker 2: 'none found' is not said, and the place is listed: ${name}`, () => {
  const t = ask(ext, use);
  assert.doesNotMatch(t, /none found/);
  assert.match(t, /^calls of target_fn: no certain call/m);
  assert.match(t, new RegExp(`1 found, shown|use\\.${ext}:\\d`));
});

test("blocker 2: a call in the definition itself, in a test, and the languages are named", () => {
  assert.match(ask("rb", "x = 1\n", "def target_fn\n  target_fn\nend\n"), /no certain call; .*without brackets inside its own definition: def_\.rb:2/);
  assert.match(says(repo({ "a.rb": DEF.rb as string, "test/a.rb": "def go\n  target_fn\nend\n" }), "target_fn"), /no certain call; .*without brackets in tests: test\/a\.rb:2/);
  assert.match(ask("rb", "def go\n  target_fn\nend\n"), /uses without brackets \(in Ruby these can be CALLS; .*\): 1 found, shown/);
  assert.match(ask("py", "x = map(target_fn, y)\n"), /uses without a call \(passed on, assigned, or a type\): 1 found, shown/);
});

test("blocker 2: a name too common to index is not said to have no calls: only one form of it was looked up", () => {
  const t = says(repo({ "a.kt": "fun any(x: () -> Int): Int {\n    return x()\n}\n", "b.kt": "val a = any { 1 }\n" }), "any");
  assert.doesNotMatch(t, /none found/);
  assert.match(t, /no certain call in what was searched; only the form "any\(" was looked up/);
});

test("blocker 2: beside a certain call, the places without brackets are not said to be no calls", () => {
  const t = says(repo({ "a.rb": "def render(x)\n  x\nend\n", "b.rb": "def go\n  render(1)\nend\n", "c.rb": "def back\n  render 2\nend\n" }), "render");
  assert.match(t, /^calls of render: 1 found, shown; without brackets in 1 other place \(in Ruby these can be CALLS; .*\), not shown: c\.rb:2$/m);
});

/** Calls that were taken for something else. */
const CERTAIN: [string, string, string][] = [
  ["Go, a pointer as type argument", "go", "package a\n\nfunc b() *B {\n\treturn target_fn[*B](1)\n}\n"], ["Go, pointers inside type arguments", "go", "package a\n\nfunc b() *B {\n\treturn target_fn[map[string]*B](1)\n}\n"], ["Kotlin, stars as type arguments", "kt", "val m = target_fn<List<*>, Map<*, *>>(1)\n"],
  ["C++, a pointer as type argument", "cpp", "void go() {\n  auto p = target_fn<const Foo *, int>(1);\n}\n"], ["Rust, a pointer as type argument", "rs", "fn go() {\n    target_fn::<*const u8>(1);\n}\n"], ["TypeScript, an object as type argument", "ts", "const a = target_fn<{ a: string; b: number }>(1);\n"],
  ["Kotlin, private val x by", "kt", "class A {\n    private val x by target_fn(1)\n}\n"], ["Kotlin, private var x by, with a block", "kt", "private var x by target_fn(1) {\n}\n"], ["Ruby, private helper name(1)", "rb", "private helper target_fn(1)\n"], ["Ruby, a name that ends in '?'", "rb", "y = 1 if target_fn?(2)\n"],
  ["Ruby, in a string after .type", "rb", 'def go(n)\n  "#{n.type} #{target_fn(n)}"\nend\n'], ["Ruby, in a string after 'class'", "rb", 'x = "class #{target_fn(2)}"\n'], ["Ruby, after .type without brackets", "rb", "def go(n)\n  n.type target_fn(1)\nend\n"], ["JavaScript, in a template after .type", "js", "function go(n) {\n  return `${n.type} ${target_fn(n)}`;\n}\n"],
  ["Python, in an f-string after {type}", "py", 'x = f"{type} {target_fn(1)}"\n'], ["PHP, in a string after $type", "php", '<?php\n$x = "$type {$this->target_fn(1)}";\n'], ["Scala, the class that is extended", "scala", "class B extends A.target_fn(1)\n"],
];
const PASS_BEFORE = new Set(["PHP, in a string after $type", "Scala, the class that is extended", "Ruby, in a string after 'class'"]);
for (const [name, ext, use] of CERTAIN) test(`${PASS_BEFORE.has(name) ? "guard for " : ""}blocker 2: this is a call: ${name}`, () => {
  assert.match(ask(ext, use), /^calls of target_fn: 1 found, shown$/m);
});

test("blocker 2: a property that is delegated in Kotlin is not a definition of the function it calls", () => {
  const c = chunkFile("a.kt", "class ScrollState {\n    private var packed by target_fn(0L)\n\n    private fun <T> later(x: T) {\n    }\n}\n");
  assert.deepEqual(c.flatMap((x) => [x.symbol, ...(x.inner ?? []).map((i) => i.symbol)]).filter((x) => x !== null), ["ScrollState", "later"]);
});

/** The other direction: with a definition of its own (the fourth part) nothing else holds the name. The others import it. */
const NONE: [string, string, string, string?][] = [
  ["Python, a list of imports", "py", "from def_ import (  # x\n    a as b,\n    target_fn as c,\n)\n"], ["JavaScript, a list of imports", "js", "import {\n  a,\n  target_fn,\n} from './def_';\n"], ["JavaScript, a list from require", "js", "const {\n  a,\n  target_fn,\n} = require('./def_');\n"], ["JavaScript, exported again", "js", "export { target_fn } from './def_';\n"], ["JavaScript, a list of exports", "js", "export {\n  target_fn,\n};\n"],
  ["Rust, a list of imports", "rs", "use a::{\n    other,\n    target_fn,\n};\npub use b::target_fn;\n"], ["Scala, a list of imports", "scala", "import A.{\n  target_fn,\n  other\n}\n"], ["Go, a list of imports", "go", 'package a\n\nimport (\n\ttarget_fn "x/y"\n)\n'], ["PHP, use function", "php", "<?php\nuse function a\\target_fn;\n"], ["Kotlin, an import", "kt", "import a.target_fn\n"],
  ["Ruby, a method of the class", "rb", "x = 1\n", "class A\n  def self.target_fn(x)\n    x\n  end\nend\n"], ["Ruby, a list of attributes", "rb", "x = 1\n", "class A\n  attr_reader :other, :target_fn\nend\n"], ["Kotlin, a method for lists", "kt", "val s = 1\n", "fun <T> List<T>.target_fn(x: T): T {\n    return x\n}\n"], ["Kotlin, a property", "kt", "val s = 1\n", "class A {\n    val target_fn: Int = 1\n}\n"],
  ["C, a macro", "c", "int a;\n", "#define target_fn(x) (x)\n"], ["Java, a field", "java", "class B { }\n", "class A {\n  private int target_fn;\n}\n"], ["C#, a property", "cs", "class B { }\n", "class A {\n  public int target_fn { get; set; }\n}\n"], ["Python, a constant", "py", "x = 1\n", "target_fn = 5\n"],
];
test("blocker 2: 'none found' is still said where the name is only defined; an import is a place that is listed (rule of the third review)", () => {
  for (const [name, ext, use, def] of NONE) {
    if (def !== undefined) assert.match(ask(ext, use, def), /^calls of target_fn: none found outside \S+:\d+, the only place of the name in the 2 files of this folder$/m, name);
    else assert.match(ask(ext, use), new RegExp(`^calls of target_fn: no certain call; .*use\\.${ext}:\\d.*some of the places named here may be calls|^calls of target_fn: no certain call; .*\\d found, (?:all )?shown; .*some of the places named here may be calls`, "m"), name);
  }
});

test("blocker 2: the answer stays short when a name stands everywhere", () => {
  const files: Files = { "core.rb": DEF.rb as string };
  for (let i = 0; i < 200; i++) Object.assign(files, { [`n${i}.rb`]: `def go_${i}\n  target_fn\nend\n`, [`test/t${i}.rb`]: "def go\n  target_fn\nend\n" });
  const t = says(repo(files), "target_fn");
  assert.match(t, /no certain call; .*200 found, .*; without brackets in tests: .*, and 197 more/);
  assert.ok(t.length < 500, `${t.length}: ${t}`);
});

// ---- blocker 3: git answers one question and not the other -------------------------------------------------------------------------

const SECRETS: Files = { ".gitignore": ".env\nsecret.yaml\n", ".env": "TOKEN=hunter2\n", "secret.yaml": "password: hunter2\n", "a.py": "def alpha_fn():\n    return 1\n" };
function committed(): string {
  const d = folder(SECRETS);
  const git = (...a: string[]): void => void execFileSync("git", ["-c", "user.name=x", "-c", "user.email=x@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd: d, stdio: "ignore" });
  git("init", "-q");
  git("add", "-A");
  git("commit", "-qm", "x");
  return d;
}
function refuses(d: string, name: string, env: NodeJS.ProcessEnv = process.env, warnsForAll = true): void {
  for (const p of [".env", "secret.yaml"]) {
    const r = cli(d, ["fetch", `${p}:1-1`], env);
    assert.equal(r.status, 3, `${name}: ${p}`);
    assert.doesNotMatch(r.stdout, /hunter2/, `${name}: ${p}`);
  }
  const t = cli(d, ["pack", "password hunter2"], env).stdout;
  assert.match(t, /^WARNING: git gives no answer for this repository/m, name);
  assert.doesNotMatch(t, /secret\.yaml|: hunter2/, name);
  assert.match(cli(d, ["index"], env).stderr, /warning: git gives no answer/, name);
  if (warnsForAll) assert.match(cli(d, ["fetch", "a.py:1-2"], env).stdout, /^RAW [^]*git gives no answer[^]*alpha_fn/, name);
}

test("blocker 3: with a damaged index git knows the repository but lists nothing: secrets are refused, with a warning", { skip: process.platform === "win32" }, () => {
  const DAMAGE: [string, (d: string) => void][] = [
    ["an index of no bytes", (d) => writeFileSync(join(d, ".git/index"), "")],
    ["an index with other bytes", (d) => writeFileSync(join(d, ".git/index"), "garbage")],
    ["an index of a newer git", (d) => writeFileSync(join(d, ".git/index"), Buffer.concat([Buffer.from("DIRC\0\0\0\x09"), Buffer.alloc(60)]))],
    ["a folder in place of the index", (d) => { rmSync(join(d, ".git/index")); mkdirSync(join(d, ".git/index")); }],
  ];
  for (const [name, damage] of DAMAGE) {
    const d = committed();
    damage(d);
    refuses(d, name);
  }
});

test("blocker 3: a list from git that can not be right counts as no answer", { skip: process.platform === "win32" }, () => {
  const git = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
  const LISTS: [string, string][] = [
    ["cut off in the middle of a name", "printf 'a.py\\0.env\\0secret.ya'"], ["the files of another folder", "printf 'x/y.py\\0.envv\\0'"], ["paths outside the repository", "printf 'a.py\\0../b.py\\0'"],
    ["stopped by a signal", "printf 'a.py\\0.env\\0'; kill -9 $$"], ["an error at the end", "printf 'a.py\\0.env\\0secret.yaml\\0'; exit 1"],
    ["the ignore rules can not be read", "echo \"warning: unable to access '.gitignore': Permission denied\" >&2; printf 'a.py\\0.env\\0secret.yaml\\0'"],
  ];
  for (const [name, script] of LISTS) {
    const bin = mkdtempSync(join(tmpdir(), "hfy-bin-"));
    writeFileSync(join(bin, "git"), `#!/bin/sh\ncase "$*" in *ls-files*) ${script}; exit;; *check-ignore*) exit 1;; esac\nexec ${git} "$@"\n`);
    chmodSync(join(bin, "git"), 0o755);
    refuses(committed(), name, { ...process.env, PATH: bin + delimiter + process.env.PATH });
  }
});

test("blocker 3: a file with ignore rules that is a link, which git does not follow", { skip: process.platform === "win32" }, () => {
  const d = committed();
  rmSync(join(d, ".gitignore"));
  writeFileSync(join(d, "rules"), ".env\nsecret.yaml\n");
  symlinkSync("rules", join(d, ".gitignore"));
  refuses(d, "link", process.env, false); // git is sure about a.py: it is tracked, whatever the rules say
});

test("guard for blocker 3: a healthy repository has no warning, and an ignored file is refused as ignored", () => {
  const d = committed();
  assert.doesNotMatch(cli(d, ["pack", "alpha_fn"]).stdout, /WARNING/);
  assert.match(cli(d, ["fetch", ".env:1-1"]).stdout, /git ignores this file/);
  assert.match(cli(d, ["fetch", "a.py:1-2"]).stdout, /^RAW (?![^]*note:)[^]*alpha_fn/);
});

// ---- finding 4: well-known secret files --------------------------------------------------------------------------------------------

test("finding 4: well-known secret files, and unknown files that start with a dot, look like secrets", () => {
  for (const p of [".envrc", ".vault_pass", "vault.yml", ".dockerconfigjson", "kubeconfig", "service-account.json", ".my.cnf", ".s3cfg", "rclone.conf", "apikey.txt", "terraform.tfstate.backup", "appsettings.Production.json", "config/database.yml", "wp-config.php", "a/.boto", ".bash_history", ".some-tool-nobody-knows", ".some-tool.yml", "ansible/group_vars/all.yml", "KubeConfig.YAML", "gcp-sa.json", "x-firebase-adminsdk-1.json", "prod.auto.tfvars.json", "settings.local.php", "local_settings.py", "env.txt", "backup.sql", ".config/gh/hosts.yml"])
    assert.equal(looksSecret(p), true, p);
});

test("guard for finding 4: source code, ordinary files and harmless dotfiles do not look like secrets, and the old names still do", () => {
  for (const p of ["src/index.ts", "secrets.py", "src/token.go", "README.md", "package.json", "tsconfig.json", ".github/workflows/test.yml", ".gitignore", ".editorconfig", ".eslintrc.json", ".prettierrc", ".rubocop.yml", ".golangci.yml", "docs/environment.md", "app/environment.yml", "schema.sql", "appsettings.json", "docs/backups.md", "monkey.txt", "src/sa.py", "localization.json"]) assert.equal(looksSecret(p), false, p);
  for (const p of [".env", "prod.env", ".env.local", ".npmrc", "id_rsa", "server.pem", "secret.yaml", "auth.json", "keys.json", ".aws/credentials"]) assert.equal(looksSecret(p), true, p);
});

// ---- findings 5, 6 and 7 -----------------------------------------------------------------------------------------------------------

test("finding 5: in C, 'struct item *x' among parameters is not marked END UNCERTAIN; a definition that may go on still is", () => {
  const find = (text: string, symbol: string) => chunkFile("a.c", text).flatMap((c) => [{ symbol: c.symbol, end: c.symbolEnd, unsure: c.unsure }, ...(c.inner ?? []).map((i) => ({ symbol: i.symbol, end: i.end, unsure: i.unsure }))]).filter((c) => c.symbol === symbol);
  for (const c of find("static int go(int n,\n              struct item *x,\n              struct item *y)\n{\n  return n;\n}\n", "item")) assert.notEqual(c.unsure, true);
  assert.equal(find("struct item\n{\n  int a;\n", "item")[0]?.unsure, true);
  assert.notEqual(find("struct item {\n  int a;\n};\n", "item")[0]?.unsure, true);
});

test("finding 6: where the scanner misreads a page, an element and a call with a space or type arguments are listed too", () => {
  const page = (use: string): string => `const A = () => <p>press \` to open</p>;\n\n${use}\n\nconst t = \`x\`;\n`;
  assert.match(says(repo({ "def_.jsx": "export function TargetBox(x) {\n  return x;\n}\n", "use.jsx": page("export const B = () => <TargetBox a={1} />;") }), "TargetBox"), /no certain call, but 1 other place with "<TargetBox" not counted as a call.*1 in a string \(use\.jsx:3\)/);
  for (const use of ["const b = target_fn (1);", "const b = a.target_fn?.(1);", "const b = target_fn<string>(1);"]) assert.match(ask("jsx", page(use)), /no certain call, but 1 other place .*1 in a string \(use\.jsx:3\)/, use);
});

test("finding 7: a TypeScript type that ends in '>' on a line of its own keeps that line", () => {
  const c = chunkFile("a.d.ts", "export type OpenProps = Merge<\n  A,\n  B\n>;\n\nexport type NextProps = C;\n").find((x) => x.symbol === "OpenProps");
  assert.deepEqual([c?.endLine, c?.symbolEnd, c?.unsure ?? false], [4, 4, false]);
});
