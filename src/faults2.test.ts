// Regression tests for the second review (docs/results/SEARCH_FAULTS_REVIEW.md on branch review/search-faults). Each fails on c04d6dd unless it is called a guard.
// They use only what both versions have in common, so that they can be run against the old code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { chunkFile } from "./chunker.ts";
import { HfyIndex } from "./index.ts";
import { lex } from "./lexer.ts";
import { buildPack } from "./pack.ts";

const HERE = import.meta.dirname;
type Files = Record<string, string>;
function repo(files: Files, git = false): { d: string; ix: HfyIndex } {
  const d = join(mkdtempSync(join(tmpdir(), "hfy-fault2-")), "repo");
  mkdirSync(d);
  for (const [p, t] of Object.entries(files)) {
    mkdirSync(dirname(join(d, p)), { recursive: true });
    writeFileSync(join(d, p), t);
  }
  if (git) execFileSync("git", ["init", "-q"], { cwd: d });
  const ix = new HfyIndex(d, join(d, ".hfy/index.db"));
  ix.update();
  return { d, ix };
}
const pack = (ix: HfyIndex, q: string): string => buildPack(ix, q, { save: false }).text;
/** What the pack says about the callers: the lines above the evidence. */
const says = (ix: HfyIndex, name: string): string => pack(ix, `what calls ${name}()?`).split("\nwords of the question")[0]!.split("\n").slice(3).join("\n");
const cli = (d: string, a: string[], env: NodeJS.ProcessEnv = process.env) => spawnSync(process.execPath, ["--no-warnings", join(HERE, "cli.ts"), ...a, "--repo", d], { encoding: "utf8", timeout: 20_000, env });

// ---- blocker 1: no file may make the scanner slow ----------------------------------------------------------------------------------

const K = 1024;
const rep = (s: string, n: number): string => s.repeat(Math.max(1, Math.floor(n / s.length)));
/** The samples of the review's lexer-time.mjs, and more of the same kind. */
const HOSTILE: Record<string, [string, (n: number) => string]> = {
  "/* never closed": ["a.js", (n) => rep("a /* ", n)],
  "nested /* never closed (Rust)": ["a.rs", (n) => rep("/* ", n)],
  "nested /*, a third of them closed": ["a.rs", (n) => rep("/* /* */ ", n)],
  "nested /*, closed at the very end": ["a.kt", (n) => rep("/* ", n) + "*/"],
  "one unclosed back quote with holes": ["a.js", (n) => "`" + rep("${a} ", n)],
  "nested open templates": ["a.js", (n) => rep("`${", n)],
  "nested open templates with a closing bracket": ["a.js", (n) => rep("`${a}${", n)],
  "nested templates that close in the wrong order": ["a.js", (n) => rep("`${", n / 2) + rep("`}", n / 2)],
  "unclosed holes in one template": ["a.js", (n) => "`" + rep("${ ", n) + "`"],
  "unclosed holes (Kotlin)": ["a.kt", (n) => '"""' + rep("${ ", n) + '"""'],
  "unclosed holes (Swift)": ["a.swift", (n) => rep('"\\(', n)],
  "unclosed holes (Swift, raw)": ["a.swift", (n) => rep('#"\\#(', n)],
  "unclosed holes (Ruby)": ["a.rb", (n) => rep('"#{', n)],
  "unclosed holes (PHP)": ["a.php", (n) => "<?php " + rep('"{$a', n)],
  "f-string with open braces": ["a.py", (n) => 'f"""' + rep("{ ", n) + '"""'],
  "quotes and braces in f-strings": ["a.py", (n) => rep("f'{", n)],
  "C# holes": ["a.cs", (n) => rep('$"{', n)],
  "C# raw strings of growing length": ["a.cs", (n) => { let s = ""; for (let i = 3; s.length < n; i++) s += '"'.repeat(i) + " "; return s; }],
  "Ruby here-documents never closed": ["a.rb", (n) => rep("x = <<~SQL\n", n)],
  "Ruby here-documents on one line": ["a.rb", (n) => "f(" + rep("<<~A, ", n) + ")\nA\n"],
  "Ruby here-documents, the end almost right": ["a.rb", (n) => rep("x = <<~SQL\nSQL x\n", n)],
  "Ruby =begin never closed": ["a.rb", (n) => rep("=begin\n", n)],
  "Ruby % literals never closed": ["a.rb", (n) => rep(" %w[", n)],
  "Ruby regular expressions never closed": ["a.rb", (n) => rep("= /#{", n)],
  "PHP here-documents, all different": ["a.php", (n) => "<?php " + Array.from({ length: n / 12 }, (_, i) => `<<<A${i}\n`).join("")],
  "PHP tags in quotes": ["a.php", (n) => rep("<?php ' ?>", n)],
  "comments before a slash": ["a.js", (n) => rep("/**/", n / 2) + rep("/ 1 ", n / 2)],
  "backslashes": ["a.js", (n) => "'" + rep("\\\\", n)],
  "Rust raw strings": ["a.rs", (n) => rep('r#"', n)],
  "C++ raw strings never closed": ["a.cpp", (n) => rep('R"(', n)],
  "C++ raw strings, all different": ["a.cpp", (n) => Array.from({ length: n / 8 }, (_, i) => `R"a${i}(`).join("")],
  "C comments carried on": ["a.c", (n) => rep("// \\\n", n)],
  "regular expressions never closed": ["a.js", (n) => rep("=/[", n)],
  "a regular expression with sets": ["a.js", (n) => "=" + rep("/a[b]c\\", n)],
  "very many short strings on one line": ["a.js", (n) => rep("''", n)],
};
/** Below half a second the time says little about how it grows. */
const SLOW = (six: number, one: number): boolean => one > 3000 || (one > 500 && one > six * 3);
test("blocker 1: every hostile file is scanned in time that grows with its size", () => {
  // in a process of its own, because the old code does not come back. One file of 384 KB against six of 64 KB: the same amount of text, so both take about as long, and a quadratic
  // scanner takes six times as long for the one. Counted is the time of the processor, not of the clock, and the least of all rounds: a busy machine makes a round longer, never
  // shorter. Below half a second one run is enough. Above it there are three rounds, and up to eight if it still looks slow then: what is slow stays so.
  const run = `import { lex } from ${JSON.stringify(new URL("./lexer.ts", import.meta.url).href)}; import { readFileSync } from "node:fs"; import { writeSync } from "node:fs";
    const time = (p, x, times) => { const a = process.cpuUsage(); for (let i = 0; i < times; i++) lex(p, x); const { user, system } = process.cpuUsage(a); return (user + system) / 1000; };
    let bad = 0;
    for (const [name, p, small, big] of JSON.parse(readFileSync(0, "utf8"))) {
      writeSync(1, name + "\\t");
      let six = Infinity, one = Infinity;
      for (let i = 0; i < 3 || (i < 8 && (${SLOW})(six, one)); i++) {
        one = Math.min(one, time(p, big, 1));
        if (one <= 500) break;
        six = Math.min(six, time(p, small, 6));
      }
      writeSync(1, six + "\\t" + one + "\\n");
      if ((${SLOW})(six, one) && ++bad === 3) break; // enough to see
    }`;
  const input = JSON.stringify(Object.entries(HOSTILE).map(([name, [p, make]]) => [name, p, make(64 * K), make(384 * K)]));
  const r = spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", run], { input, encoding: "utf8", timeout: 180_000 });
  const rows = r.stdout.trimEnd().split("\n").map((l) => l.split("\t"));
  const slow = rows.flatMap(([name, six, one]) => (one === undefined ? [`${name}: not finished`] : SLOW(Number(six), Number(one)) ? [`${name}: ${six} ms for six small files, ${one} ms for one of their size`] : []));
  assert.deepEqual(slow, []);
  assert.equal(rows.length, Object.keys(HOSTILE).length, r.stderr);
});

/** The answer of the command line, stopped after 20 s: the old code would hang in this process. */
function answer(files: Files, q: string): string {
  const { d } = repo({});
  for (const [p, t] of Object.entries(files)) writeFileSync(join(d, p), t);
  const r = cli(d, ["pack", q]);
  assert.equal(r.status, 0, String(r.error ?? r.stderr));
  return r.stdout;
}
const TANGLED = `${"f(`${".repeat(20_000)}\n`;

test("blocker 1: the 121 bytes of the review do not stop index and pack, and the rest is still searched", () => {
  assert.match(answer({ "ok.py": "def ok_fn():\n    return 1\n", "note.js": "`${".repeat(40) + "\n" }, "what does ok_fn do?"), /ok\.py:1-2/);
});

test("blocker 1: a file beyond the limit is plain text, its calls are still found, and the answer says so", () => {
  assert.match(answer({ "a.js": "function target_fn(x) {\n  return x;\n}\n", "b.js": `function go() {\n  return target_fn(1);\n}\n${TANGLED}` }, "what calls target_fn()?"), /1 found, shown.*1 file too tangled to tell code from comments and strings, read as plain text.*b\.js/);
});

test("blocker 1: a definition in a file beyond the limit is not called complete", () => {
  assert.match(answer({ "b.js": `function go_now() {\n  return 1;\n}\n${TANGLED}` }, "what does go_now do?"), /^definitions of go_now: 1 found, shown, END UNCERTAIN/m);
});

// ---- blocker 2: "none found" though there is a call --------------------------------------------------------------------------------

const PHP_DEF = "<?php\nfunction target_fn($x) {\n  return $x;\n}\n";
const HIDDEN: [string, string, string, string][] = [
  ["PHP, '?>' in a string", "php", PHP_DEF, "<?php\nfunction a() {\n  return \"<?xml version=1 ?>\";\n}\n\nfunction b() {\n  return target_fn(1);\n}\n"],
  ["PHP, '?>' in a regular expression", "php", PHP_DEF, "<?php\nfunction a($s) {\n  return preg_match('/<br\\s*\\/?>/i', $s);\n}\n\nfunction b() {\n  return target_fn(1);\n}\n"],
  ["PHP, '?>' in a block comment", "php", PHP_DEF, "<?php\n/* <?php ?> it's */\nfunction b() {\n  return target_fn(1);\n}\n"],
  ["PHP, '?>' in a here-document", "php", PHP_DEF, "<?php\n$x = <<<EOT\n<?xml ?>\nEOT;\nfunction b() {\n  return target_fn(1);\n}\n"],
  ["PHP, code in a here-document", "php", PHP_DEF, "<?php\n$x = <<<EOT\n a {$this->target_fn(1)} b\nEOT;\n"],
  ["Rust, b'\"'", "rs", "pub fn target_fn(x: u8) -> u8 {\n    x\n}\n", "fn a(c: u8) -> bool {\n    c == b'\"'\n}\n\nfn b() -> u8 {\n    target_fn(1)\n}\n\nfn d(c: u8) -> bool {\n    c == b'\"'\n}\n"],
  ["Ruby, ?'", "rb", "def target_fn(x)\n  x\nend\n", "def a(c)\n  c == ?'\nend\n\ndef b\n  target_fn(1)\nend\n\nS = 'x'\n"],
  ["Ruby, a quote in %w[]", "rb", "def target_fn(x)\n  x\nend\n", "A = %w['a b]\n\ndef b\n  target_fn(1)\nend\n\nS = 'x'\n"],
  ["Ruby, a quote in a regular expression with code", "rb", "def target_fn(x)\n  x\nend\n", "def a(c)\n  c =~ /#{t(\"/\")}'/\nend\n\ndef b\n  target_fn(1)\nend\n\nS = 'x'\n"],
  ["Ruby, a regular expression as an argument without brackets", "rb", "def target_fn(x)\n  x\nend\n", "def a(c)\n  c.gsub /'/, ''\nend\n\ndef b\n  target_fn(1)\nend\n\nS = 'x'\n"],
  ["Ruby, a call beside a here-document", "rb", "def target_fn(x)\n  x\nend\n", "def b\n  run(<<~SQL, target_fn(1))\n    it's\n  SQL\nend\n"],
  ["JavaScript, a regular expression after if (...)", "js", "function target_fn(x) {\n  return x;\n}\n", "function a(s) {\n  if (s) /`/.test(s);\n}\n\nfunction b() {\n  return target_fn(1);\n}\n\nconst t = `x`;\n"],
];
for (const [name, ext, def, use] of HIDDEN) test(`blocker 2: a call is found: ${name}`, () => {
  const { ix } = repo({ [`def.${ext}`]: def, [`use.${ext}`]: use });
  assert.match(says(ix, "target_fn"), /^calls of target_fn: 1 found, shown/m);
});

test("blocker 2: PHP code ends at '?>', also in a line comment, and starts again at the next tag", () => {
  const { code } = lex("a.php", "<p>it's no(</p><?php yes(1); // it's ?> no( don't <?= yes(2) ?> no( <?xml no( ?>\n<?PHP yes(3); $a = '?>'; yes(4);");
  assert.equal((code.match(/yes\(/g) ?? []).length, 4, code);
  assert.equal((code.match(/no\(/g) ?? []).length, 0, code);
});

test("blocker 2: where the scanner still misreads a file, the place is listed and 'none found' is not said", () => {
  const { ix } = repo({ "a.jsx": "function target_fn(x) {\n  return x;\n}\n", "b.jsx": "const A = () => <p>press ` to open</p>;\n\nfunction b() {\n  return target_fn(1);\n}\n\nconst t = `x`;\n" });
  const t = says(ix, "target_fn");
  assert.doesNotMatch(t, /none found/);
  assert.match(t, /no certain call, but 1 other place with "target_fn\(".*1 in a string \(b\.jsx:4\)/);
});

test("blocker 2: in every language, 'name(' in a comment or a string is listed with what it is", () => {
  const LANG: [string, string, string, string][] = [
    ["js", "function target_fn(x) {\n  return x;\n}\n", "// target_fn(1)\n", "const s = 'target_fn(2)';\n"],
    ["ts", "export function target_fn(x: number) {\n  return x;\n}\n", "/* target_fn(1) */\n", "const s = `target_fn(2)`;\n"],
    ["py", "def target_fn(x):\n    return x\n", "# target_fn(1)\n", "S = 'target_fn(2)'\n"],
    ["go", "package a\n\nfunc target_fn(x int) int {\n\treturn x\n}\n", "// target_fn(1)\n", "var s = \"target_fn(2)\"\n"],
    ["rs", "pub fn target_fn(x: u8) -> u8 {\n    x\n}\n", "// target_fn(1)\n", "const S: &str = \"target_fn(2)\";\n"],
    ["java", "class A {\n  static int target_fn(int x) {\n    return x;\n  }\n}\n", "// target_fn(1)\n", "class B { String s = \"target_fn(2)\"; }\n"],
    ["cs", "class A {\n  static int target_fn(int x) {\n    return x;\n  }\n}\n", "// target_fn(1)\n", "class B { string s = \"target_fn(2)\"; }\n"],
    ["c", "static int target_fn(int x)\n{\n  return x;\n}\n", "/* target_fn(1) */\n", "char *s = \"target_fn(2)\";\n"],
    ["php", PHP_DEF, "<?php # target_fn(1)\n", "<?php\n$s = 'target_fn(2)';\n"],
    ["rb", "def target_fn(x)\n  x\nend\n", "# target_fn(1)\n", "S = 'target_fn(2)'\n"],
    ["kt", "fun target_fn(x: Int): Int {\n    return x\n}\n", "// target_fn(1)\n", "val s = \"target_fn(2)\"\n"],
    ["swift", "func target_fn(x: Int) -> Int {\n    return x\n}\n", "// target_fn(1)\n", "let s = \"target_fn(2)\"\n"],
  ];
  for (const [ext, def, comment, string] of LANG) {
    const { ix } = repo({ [`a.${ext}`]: def, [`c.${ext}`]: comment, [`s.${ext}`]: string });
    const t = says(ix, "target_fn");
    assert.doesNotMatch(t, /none found/, ext);
    assert.match(t, new RegExp(`2 other places with "target_fn\\(" .*1 in a string \\(s\\.${ext}:\\d\\), 1 in a comment \\(c\\.${ext}:1\\)`), `${ext}: ${t}`);
  }
});

test("blocker 2: a place beside the definition on the same line is listed too", () => {
  const { ix } = repo({ "a.js": "function target_fn(x) { return 'target_fn(' + x; }\n" });
  assert.match(says(ix, "target_fn"), /no certain call, but 1 other place .*1 in a string \(a\.js:1\)/);
});

test("blocker 2: comments and strings do not drown the calls", () => {
  const files: Files = { "core.py": "def save_item(x):\n    return x\n", "use.py": "def go_now():\n    return save_item(1)\n" };
  for (let i = 0; i < 300; i++) files[`n${i}.py`] = `# save_item(${i})\ndef other_${i}():\n    return "save_item(${i})"\n`;
  const { ix } = repo(files);
  const t = says(ix, "save_item");
  assert.match(t, /^calls of save_item: 1 found, shown; 600 other places .*: 300 in a string \(.*, and 295 more\), 300 in a comment$/m);
  assert.ok(t.length < 500, t);
  assert.deepEqual(buildPack(ix, "what calls save_item()?", { save: false }).items.map((i) => i.path), ["use.py"]);
});

test("guard for blocker 2 (passes on the old code too): 'none found' is still said where no other place holds 'name('", () => {
  const { ix } = repo({ "a.py": "def lonely_one(x):\n    return x\n", "b.py": "# lonely_one is not used\nx = 1\n" });
  // the comment is enough to weaken the answer (rule of the third review); without it the name stands nowhere else
  assert.match(says(ix, "lonely_one"), /^calls of lonely_one: no certain call; .*1 in a comment \(b\.py:1\)/m);
  assert.match(says(repo({ "a.py": "def lonely_one(x):\n    return x\n", "b.py": "x = 1\n" }).ix, "lonely_one"), /^calls of lonely_one: none found outside a\.py:1, the only place of the name in the 2 files of this folder$/m);
});

// ---- finding 3: calls taken for declarations ---------------------------------------------------------------------------------------

const CALLS: [string, string, string][] = [
  ["c", "int target_fn(int x)\n{\n  return x;\n}\n", "int go(int ok, int n)\n{\n  if (n > 1 &&\n      ok && target_fn(n))\n    return 1;\n  return 0;\n}\n"],
  ["c", "int target_fn(int x)\n{\n  return x;\n}\n", "int go(int n)\n{\n  return 1 +\n      n * target_fn(n);\n}\n"],
  ["c", "int target_fn(int x)\n{\n  return x;\n}\n", "int go(int n)\n{\n  for (int i = 0;\n      i < target_fn(n); i++)\n    ;\n  return 0;\n}\n"],
  ["cpp", "int target_fn(int x) {\n  return x;\n}\n", "int go(int n) {\n  switch (n) {\n    default: target_fn(n);\n  }\n  return f(1,\n    n, target_fn(n));\n}\n"],
  ["cs", "class A {\n  static int target_fn(int x) { return x; }\n}\n", "partial class A {\n  int Go(bool ok) {\n    return ok\n      ? target_fn(1)\n      : 0;\n  }\n}\n"],
  ["java", "class A {\n  static int target_fn(int x) { return x; }\n}\n", "class B extends A {\n  int go(boolean ok) {\n    return ok\n      ? 0\n      : target_fn(1);\n  }\n}\n"],
  ["java", "class A {\n  static int target_fn(int x) { return x; }\n}\n", "class B extends A {\n  int go(int n) {\n    int k =\n      n * target_fn(1);\n    return k;\n  }\n}\n"],
];
CALLS.forEach(([ext, def, use], i) => test(`finding 3: a call in an expression is not a declaration (${ext}, ${i + 1})`, () => {
  const { ix } = repo({ [`a.${ext}`]: def, [`b.${ext}`]: use });
  assert.match(says(ix, "target_fn"), /^calls of target_fn: [12] found, (?:all )?shown$/m);
}));

test("finding 3: a prototype is not counted as a call, and is listed as what it looks like", () => {
  const { ix } = repo({ "a.h": "struct item;\nextern struct item *target_fn(int x);\nstatic inline unsigned long target_two(void);\n", "a.c": "static struct item *target_fn(int x)\n{\n  return 0;\n}\n" });
  assert.match(says(ix, "target_fn"), /no certain call, but 1 other place .*1 looks like a declaration \(a\.h:2\)/);
  assert.match(says(ix, "target_two"), /1 looks like a declaration \(a\.h:3\)/);
});

test("finding 3: a generic method of an interface is a declaration", () => {
  const { ix } = repo({ "A.java": "interface A {\n  <T> Box<T> target_fn(Class<T> x, Box<T> y);\n}\n", "B.java": "class B {\n  int go(A a) {\n    return a.target_fn(1, 2);\n  }\n}\n" });
  assert.match(says(ix, "target_fn"), /^calls of target_fn: 1 found, shown; 1 other place .*1 looks like a declaration \(A\.java:2\)$/m);
});

test("a variable of an object in Ruby is not a decorator, and a call of a name that is also a keyword is not said to be missing", () => {
  const { ix } = repo({ "a.rb": "class A\n  def target_fn\n    1\n  end\n\n  def go\n    @target_fn = nil\n  end\nend\n", "a.rs": "pub fn with(x: u8) -> u8 {\n    x\n}\n\npub fn go() -> u8 {\n    with(1)\n}\n" });
  assert.doesNotMatch(says(ix, "target_fn"), /^calls of target_fn: 1 found/m);
  assert.match(says(ix, "with"), /^calls of with: not known, because "with" is also a keyword/m);
});

// ---- finding 4: definitions cut short ----------------------------------------------------------------------------------------------

const ENDS: [string, string, string, string, number][] = [
  ["Ruby, rescue and ensure", "a.rb", "class Job\n  def run_job\n    open_it\n  rescue IOError => e\n    log(e)\n  else\n    done\n  ensure\n    close_it\n  end\n\n  def later\n    1\n  end\nend\n", "run_job", 10],
  ["Ruby, a hash and a block in the method", "a.rb", "class Job\n  def run_job\n    opts = {\n      a: 1,\n    }\n    list.map { |x|\n      x\n    }.first\n    opts\n  end\n\n  def later\n    1\n  end\nend\n", "run_job", 10],
  ["Ruby, a here-document that begins with code at the margin", "a.rb", "def run_job(x)\n  t = <<EOS\n#{x}\n\ntext\nEOS\n  t\nend\n\nLIMIT = 1\n", "run_job", 8],
  ["Ruby, 'private' at the margin of the class", "a.rb", "class Job\n  def one\n    1\n  end\n\nprivate\n\n  def two\n    2\n  end\nprotected # note\n  def three\n    3\n  end\nend\n\nLIMIT = 1\n", "Job", 15],
  ["TypeScript, an expression that goes on after a closing bracket", "a.ts", "const pathOf = (list: P[]) =>\n  list\n    .map((c) => {\n      return c.x;\n    })\n    .join(\" \");\n\nconst x = 1;\n", "pathOf", 6],
  ["TypeScript, a class with type arguments over several lines", "b.ts", "export class TopBox extends Component<\n  any,\n  State\n> {\n  state = 1;\n  render() {\n    return 2;\n  }\n}\n\nconst x = 1;\n", "TopBox", 9],
  ["TypeScript, a function with type parameters over several lines", "c.ts", "export function meetLine<\n  P extends A,\n>(\n  a: P,\n): P[] {\n  const x = 1;\n  return [a];\n}\n\nconst x = 1;\n", "meetLine", 8],
  ["C#, #pragma among the base classes", "d.cs", "namespace N\n{\n    public class DefBinder :\n#pragma warning disable 618\n        Binder,\n#pragma warning restore 618\n        IBinder\n    {\n        int a;\n    }\n}\n", "DefBinder", 10],
  ["PHP, '?>' in a string", "e.php", "<?php\nfunction first_one() {\n  return \"<?xml ?>\";\n}\n\nfunction second_one() {\n  return 2;\n}\n", "first_one", 4],
];
const STILL: typeof ENDS = [
  ["Ruby, a method on one line before 'private'", "a.rb", "class Job\n  def one; 1; end\n  private\n\n  def two\n    2\n  end\nend\n", "one", 2],
  ["Ruby, a default value is not a method on one line", "a.rb", "def run_job(a, b = nil)\n  a\nend\n\nLIMIT = 1\n", "run_job", 3],
  ["Ruby, a method that is one expression", "a.rb", "class Job\n  def one(a, b = f(1)) = a + b\n  private\n\n  def two = 2\nend\n", "one", 2],
];
for (const [title, list] of [["finding 4", ENDS], ["guard for finding 4 (passes on the old code too)", STILL]] as const) for (const [name, path, text, symbol, end] of list) test(`${title}: the end of a definition: ${name}`, () => {
  const c = chunkFile(path, text).find((x) => x.symbol === symbol);
  assert.equal(c?.symbolEnd ?? c?.endLine, end);
});

test("finding 4: a definition whose end is a guess is said to be uncertain; one that is certain is not", () => {
  // the bracket in the #else branch does not match
  const { ix } = repo({
    "a.cs": "public class OpenBox\n{\n    public int first_step(int x)\n    {\n#if A\n        if (x > 1) {\n#else\n        if (x > 2) {\n#endif\n        }\n        return x;\n    }\n}\n",
    "b.rb": "def odd_one(x)\n  x\n",
    "d.rb": "class OpenJob\n  def step\n    1\n  end\nputs 1\n",
    "c.rb": "def good_one(x)\n  x\nend\n",
  });
  assert.match(pack(ix, "what does first_step do?"), /^definitions of first_step: 1 found, shown, END UNCERTAIN.*[^]*^END UNCERTAIN: where this definition ends/m);
  assert.match(pack(ix, "what does odd_one do?"), /1 found, shown, END UNCERTAIN/);
  assert.match(pack(ix, "what does OpenJob do?"), /1 found, shown, END UNCERTAIN/); // the last "end" belongs to the method inside
  assert.match(pack(ix, "what does good_one do?"), /^definitions of good_one: 1 found, shown$/m);
});

test("finding 4: functions inside functions, thousands of levels deep, do not make the index slow", () => {
  const k = 9000;
  const t = performance.now();
  chunkFile("a.js", Array.from({ length: k }, (_, i) => `function f${i}() {\n`).join("") + "}\n".repeat(k));
  const small = performance.now() - t;
  assert.ok(small < 1200, `${small.toFixed(0)} ms`);
});

test("finding 6: lines of a thousand spaces after a word do not make the index slow", () => {
  const t = performance.now();
  const c = chunkFile("a.java", `public class A {\n${`  public${" ".repeat(990)}\n`.repeat(100)}  public   static          int   target_fn(int x) {\n    return x;\n  }\n}\n`);
  assert.ok(performance.now() - t < 1500, `${(performance.now() - t).toFixed(0)} ms`);
  assert.ok(c.some((x) => x.symbol === "target_fn"));
});

// ---- finding 5: git gives no answer ------------------------------------------------------------------------------------------------

test("finding 5: if there is a repository but git gives no answer, secrets are refused and the answer warns", { skip: process.platform === "win32" }, () => {
  const { d } = repo({ ".gitignore": ".env\nsecret.yaml\nnotes.txt\n", ".env": "TOKEN=abc\n", "secret.yaml": "password: hunter2\n", "notes.txt": "hunter2 notes\n", "a.py": "def alpha_fn():\n    return 1\n" }, true);
  // a git that answers as it does for the repository of another user
  const bin = mkdtempSync(join(tmpdir(), "hfy-bin-"));
  writeFileSync(join(bin, "git"), "#!/bin/sh\necho 'fatal: detected dubious ownership in repository' >&2\nexit 128\n");
  chmodSync(join(bin, "git"), 0o755);
  const none = mkdtempSync(join(tmpdir(), "hfy-nobin-")); // no git at all
  for (const PATH of [bin + delimiter + process.env.PATH, none]) {
    const env = { ...process.env, PATH };
    for (const p of [".env", "secret.yaml"]) {
      const r = cli(d, ["fetch", `${p}:1-1`], env);
      assert.equal(r.status, 3, p);
      assert.doesNotMatch(r.stdout, /abc|hunter2/);
      assert.match(r.stdout, /looks like it holds secrets, and git gives no answer/);
    }
    assert.match(cli(d, ["index"], env).stderr, /warning: git gives no answer/);
    const t = cli(d, ["pack", "password hunter2"], env).stdout;
    assert.match(t, /^WARNING: git gives no answer for this repository/m);
    assert.doesNotMatch(t, /secret\.yaml/);
    assert.match(cli(d, ["fetch", "a.py:1-2"], env).stdout, /^RAW [^]*git gives no answer[^]*alpha_fn/);
  }
  assert.doesNotMatch(cli(d, ["pack", "alpha_fn"]).stdout, /WARNING/); // with git, nothing of this
});

// ---- finding 7: links outside the repository ---------------------------------------------------------------------------------------

test("finding 7: an index path that passes through a symlink outside the repository works, as on macOS", () => {
  const at = mkdtempSync(join(tmpdir(), "hfy-mac-"));
  mkdirSync(join(at, "real/p"), { recursive: true });
  writeFileSync(join(at, "real/p/a.py"), "x = 1\n");
  symlinkSync("real", join(at, "link"));
  symlinkSync(join(at, "real"), join(at, "absolute"));
  for (const db of ["link/x.db", "absolute/new/y.db", "link/p/.hfy/index.db"]) {
    assert.equal(new HfyIndex(join(at, "link/p"), join(at, db)).update().files, 1, db);
    assert.ok(existsSync(join(at, db)), db);
  }
  // the index file itself must not be a link, wherever it is
  symlinkSync("x.db", join(at, "real/z.db"));
  assert.throws(() => new HfyIndex(join(at, "real/p"), join(at, "link/z.db")), /is a symlink/);
});

// ---- finding 6: long lines ---------------------------------------------------------------------------------------------------------

test("finding 6: a question about a name that fills one very long line is answered quickly", () => {
  const { ix } = repo({ "b.js": `function target_fn(a) {\n  return a;\n}\n${"x=target_fn(a,b),y={k:target_fn};".repeat(11_000)}\n` });
  const t = performance.now();
  const s = says(ix, "target_fn");
  assert.ok(performance.now() - t < 3000, `${(performance.now() - t).toFixed(0)} ms`);
  assert.match(s, /^calls of target_fn: 1 found/m);
});

// ---- finding 9 and the note on .GIT ------------------------------------------------------------------------------------------------

test("finding 9: 'calls the view' speaks of a thing, 'calls view' and 'calls the view function' name one", () => {
  const { ix } = repo({ "a.py": "def ledger(x):\n    return x\n\n\ndef go():\n    return ledger(1)\n" });
  const intent = (q: string): string => buildPack(ix, q, { save: false }).search.intent;
  assert.notEqual(intent("which job calls the ledger"), "callers");
  for (const q of ["what calls ledger?", "what calls the ledger function?", "what calls the function ledger?", "what calls the `ledger`?", "what calls ledger()?"]) assert.equal(intent(q), "callers", q);
});

test("the git folder is off limits in any spelling (suspected in the review for macOS)", () => {
  const { ix } = repo({ ".GIT/config": "[remote]\n\turl = https://user:pw@example.com\n", "a.py": "x = 1\n" });
  assert.equal(ix.reader.read(".GIT/config"), null);
});
