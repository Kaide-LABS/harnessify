// Regression tests for the findings of the final review (docs/results/PHASE1A_FINAL_REVIEW.md, section 2, on branch review/index-v2-quality). Each fails on c1e1351.
// They use only what both versions have in common, so that they can be run against the old code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { chunkFile } from "./chunker.ts";
import { HfyIndex } from "./index.ts";
import { searchIndex } from "./search.ts";
import { buildPack } from "./pack.ts";
import { fetchEvidence } from "./fetch.ts";

const CLI = new URL("./cli.ts", import.meta.url).pathname;
type Files = Record<string, string>;
function repo(files: Files, git = false): { d: string; ix: HfyIndex } {
  const d = join(mkdtempSync(join(tmpdir(), "hfy-fault-")), "repo");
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
/** Intent, ranges and head of the pack for a question. */
function ask(ix: HfyIndex, q: string, opts: object = {}): { intent: string; at: string[]; text: string } {
  const p = buildPack(ix, q, { save: false, ...opts });
  return { intent: p.search.intent, at: p.items.map((i) => `${i.path}:${i.start}-${i.end}`), text: p.text };
}
const cli = (d: string, ...a: string[]) => spawnSync(process.execPath, ["--no-warnings", CLI, ...a, "--repo", d], { encoding: "utf8", timeout: 15_000 });

// ---- 1. plain questions answered as "what calls X?" --------------------------------------------------------------------------------

test("finding 1: a plain question with 'used', 'uses' or 'runs' is searched, though one of its words is a symbol", () => {
  const files: Files = { "names.py": ["ledger", "invoice", "courier", "deadline"].map((n) => `def ${n}(x):\n    return x\n`).join("\n\n"), "calls.py": "def close_month():\n    ledger(1)\n    invoice(2)\n    courier(3)\n    deadline(4)\n" };
  for (let i = 0; i < 10; i++) files[`n${i}.py`] = `def noise_${i}(a):\n    return ${i}\n`;
  const { ix } = repo(files);
  for (const q of ["which ledger is used when a customer pays late", "what runs before the deadline passes", "who uses the courier we pay for express parcels", "which invoice layout is used by default"]) assert.equal(ask(ix, q).intent, "behaviour", q);
  assert.equal(ask(ix, "what calls ledger?").intent, "callers");
});

test("finding 1: a question that mentions a call without asking for callers is searched", () => {
  const { ix } = repo({ "a.py": "def close_month(x):\n    return x\n\n\ndef nightly():\n    close_month(1)\n" });
  for (const q of ["what happens when a user calls close_month()?", "which report is used after close_month has run", "what is close_month used for?"]) assert.notEqual(ask(ix, q).intent, "callers", q);
  assert.equal(ask(ix, "where is close_month called?").intent, "callers");
});

test("finding 1: an acronym in a question is not the function of that name", () => {
  const { ix } = repo({ "a.js": "exports.json = function (o) {\n  return o;\n};\n", "b.js": "function reply() {\n  return 'charset utf-8 for JSON';\n}\n" });
  assert.equal(ask(ix, "what charset has a JSON reply").intent, "behaviour");
  assert.equal(ask(ix, "what does json() do").intent, "name");
});

// ---- 2. strings, comments and doc strings ------------------------------------------------------------------------------------------
// [language, file with the definition, its text, file with one real call, its text, line of the call]. The other mentions stand in strings or comments.

const LANGUAGES: [string, string, string, string, string, number][] = [
  ["JavaScript, a path in quotes", "u.js", "function loadUser(id) {\n  return id;\n}\n", "r.js", "app.get('/api/*', cors);\nconst doc = \"loadUser(1)\";\n\n\n\n\n\n\n\n\n\nfunction profile(req) {\n  return loadUser(req.id);\n}\n", 13],
  ["TypeScript, a template", "u.ts", "export function loadUser(id: number) {\n  return id;\n}\n", "r.ts", "const glob = `src/**/*.ts loadUser(0)`;\nconst t = `\nloadUser(2)\n`;\n\n\n\n\n\n\n\nexport const profile = (id: number) => {\n  return `<b>${loadUser(id)}</b>`;\n};\n", 13],
  ["JavaScript, a regular expression", "u.js", "function loadUser(id) {\n  return id;\n}\n", "r.js", "const r = /[/*\"']loadUser(/;\nconst s = 'loadUser(1)';\n\n\n\n\n\n\n\n\n\nfunction profile(req) {\n  return loadUser(req.id);\n}\n", 13],
  ["Go, a MIME pattern", "u.go", "package a\n\n// LoadUser loads.\nfunc LoadUser(id int) int {\n\treturn id\n}\n", "r.go", "package a\n\nvar kinds = []string{\"text/*\", `LoadUser(0)`}\n\n\n\n\n\n\n\n\n// Profile.\nfunc Profile() int {\n\treturn LoadUser(1)\n}\n", 14],
  ["Python, // at the start of a line, and a doc string", "u.py", "def load_user(i):\n    return i\n", "r.py", "def size(a, b):\n    \"\"\"\n    // see load_user(x)\n    \"\"\"\n    note = \"load_user(1)\"\n\n\n\n\n\n\n\n    return (a\n        // load_user(b))\n", 14],
  ["Rust, a nested comment and a raw string", "u.rs", "pub fn load_user(id: u32) -> u32 {\n    id\n}\n", "r.rs", "/* a /* nested */ load_user(0) */\nconst S: &str = r#\"/* \" load_user(1)\"#;\n\n\n\n\n\n\n\n\n\npub fn profile<'a>(x: &'a str) -> u32 {\n    load_user(1)\n}\n", 13],
  ["Java, a text block", "U.java", "public class U {\n    public static int loadUser(int id) {\n        return id;\n    }\n}\n", "R.java", "public class R {\n    static final String S = \"\"\"\n        text/* loadUser(0)\n        \"\"\";\n\n\n\n\n\n\n\n    public int profile() {\n        return U.loadUser(1);\n    }\n}\n", 13],
  ["C, a string with /*", "u.c", "int load_user(int id)\n{\n    return id;\n}\n", "r.c", "const char *glob = \"src/*\";\nconst char *s = \"load_user(0)\";\n\n\n\n\n\n\n\n\n\nint profile(void) {\n    return load_user(1);\n}\n", 13],
  ["C#, a verbatim string", "U.cs", "public class U {\n    public static int LoadUser(int id) {\n        return id;\n    }\n}\n", "R.cs", "public class R {\n    string s = @\"c:\\*\\\"; string t = \"LoadUser(0) /*\";\n\n\n\n\n\n\n\n\n\n    public int Profile() {\n        return U.LoadUser(1);\n    }\n}\n", 13],
  ["PHP, a here-document", "u.php", "<?php\nfunction load_user($id) {\n  return $id;\n}\n", "r.php", "<?php\n$g = 'src/*';\n$t = <<<EOT\nload_user(0)\nEOT;\n\n\n\n\n\n\nfunction profile() {\n  return load_user(1);\n}\n", 13],
  ["Ruby, =begin and code in a string", "u.rb", "def load_user(id)\n  id\nend\n", "r.rb", "=begin\nload_user(0)\n=end\nS = 'load_user(1)'\n\n\n\n\n\n\n\ndef profile\n  \"<b>#{load_user(1)}</b>\"\nend\n", 13],
  ["Kotlin, code in a string", "u.kt", "fun loadUser(id: Int): Int {\n    return id\n}\n", "r.kt", "val g = \"src/*\"\nval s = \"loadUser(0)\"\n\n\n\n\n\n\n\n\n\nfun profile(): String {\n    return \"<b>${loadUser(1)}</b>\"\n}\n", 13],
];
for (const [name, defPath, def, usePath, use, line] of LANGUAGES) test(`finding 2: calls are told from strings and comments: ${name}`, () => {
  const { ix } = repo({ [defPath]: def, [usePath]: use });
  const r = ask(ix, `what calls ${/load_?user/i.exec(def)![0]}()?`);
  assert.equal(r.intent, "callers");
  assert.equal(r.at.length, 1, r.at.join(" "));
  const [, path, a, b] = /^(.+):(\d+)-(\d+)$/.exec(r.at[0]!)!;
  assert.ok(path === usePath && Number(a) <= line && line <= Number(b) && Number(a) >= line - 6, r.at[0]);
  assert.match(r.text, /^calls of \w+: 1 found, shown/m);
});

// ---- 3. caller lists that are not complete -----------------------------------------------------------------------------------------

test("finding 3: a cut caller list says how many calls were found and how many are shown", () => {
  const files: Files = { "core.py": "def save_item(x):\n    return x\n" };
  const body = Array.from({ length: 12 }, (_, i) => `    value_${i} = compute_something_long(${i})\n`).join("");
  for (let i = 0; i < 150; i++) files[`src/m${i}.py`] = `def go_${i}():\n${body}    return save_item(${i})\n`;
  const r = ask(repo(files).ix, "what calls save_item?");
  const m = /^calls of save_item: 150 found, (\d+) shown, (\d+) NOT shown/m.exec(r.text);
  assert.ok(m, r.text.split("\n").slice(0, 6).join("\n"));
  assert.equal(Number(m[1]), r.at.length);
  assert.equal(Number(m[1]) + Number(m[2]), 150);
});

test("finding 3: the search itself drops no caller (it kept 60)", () => {
  const files: Files = { "core.py": "def save_item(x):\n    return x\n" };
  for (let i = 0; i < 90; i++) files[`src/m${i}.py`] = `def go_${i}():\n    return save_item(${i})\n`;
  const r = searchIndex(repo(files).ix, "what calls save_item?");
  assert.equal(r.direct, 90);
  assert.equal(r.hits.slice(0, r.direct).length, 90);
});

test("finding 3: 450 calls in tests do not hide the one in the code; with none in the code, the tests are named", () => {
  const files: Files = { "src/core.py": "def save_item(x):\n    return x\n\n\ndef drop_item(x):\n    return x\n", "src/use.py": "def go_now():\n    return save_item(1)\n" };
  for (let i = 0; i < 450; i++) files[`__tests__/t${i}.py`] = `def test_${i}():\n    assert save_item(${i})\n    drop_item(${i})\n`;
  const { ix } = repo(files);
  const r = ask(ix, "what calls save_item?");
  assert.deepEqual([r.intent, r.at], ["callers", ["src/use.py:1-2"]]);
  assert.match(r.text, /450 test files with the name not read/);
  assert.match(ask(ix, "what calls drop_item?").text, /no certain call outside tests.*calls in tests, not shown: __tests__\/t0\.py:3.*and 445 more/);
});

test("finding 3: generic, optional and decorator calls, and a one-word function passed as a value", () => {
  const filler = "\n".repeat(12);
  const { ix } = repo({
    "a.ts": "export function parse<T>(x: T) {\n  return x;\n}\nexport function audit(x: any) {\n  return x;\n}\nexport function cached(x: any) {\n  return x;\n}\nexport function wrap(x: any) {\n  return x;\n}\n",
    "b.ts": "export function one() {\n  return parse<Map<string, () => void>>(1);\n}\n",
    "b2.ts": `export function many() {\n  return parse<\n    string\n  >(1);\n}\n`,
    "c.ts": "// audit everything\nexport function two(xs: any[]) {\n  return xs.map(audit);\n}\n",
    "d.ts": "export function three() {\n  return cached?.(1);\n}\n",
    "e.py": `def traced(f):\n    return f\n${filler}\n@traced\ndef job():\n    return 1\n`,
    "g.jsx": "export function Card(p) {\n  return <div>{p.t}</div>;\n}\n\nexport function App() {\n  return <Card t=\"it's\" />;\n}\n",
    "f.go": "package a\n\n// Pick picks.\nfunc Pick[T any](x T) T {\n\treturn x\n}\n\n// Four.\nfunc Four() int {\n\treturn Pick[int](4)\n}\n",
  });
  assert.deepEqual(ask(ix, "what calls parse()?").at, ["b.ts:1-3", "b2.ts:1-5"]);
  assert.deepEqual(ask(ix, "what calls cached()?").at, ["d.ts:1-3"]);
  assert.deepEqual(ask(ix, "what calls Pick()?").at, ["f.go:8-11"]);
  assert.deepEqual(ask(ix, "who uses the `Card` component?").at, ["g.jsx:5-7"]);
  assert.match(ask(ix, "what calls traced()?").text, /^calls of traced: 1 found, shown/m);
  const r = ask(ix, "what calls audit()?");
  assert.deepEqual([r.intent, r.at], ["callers", ["c.ts:1-4"]]);
  // the place is no call, but it is not certainly a definition or an import either (third review round, blocker 2)
  assert.match(r.text, /calls of audit: no certain call; every indexed code file .*uses without a call .*: 1 found, shown/);
  assert.doesNotMatch(r.text, /none found/);
});

test("finding 3: a call is found on a line where a variable of the same name comes first", () => {
  const { ix } = repo({ "a.go": "package a\n\n// Storage gives it.\nfunc (c Ctx) Storage() int {\n\treturn 1\n}\n", "b.go": "package a\n\n// Provision sets it.\nfunc Provision(c Ctx) int {\n\tstorage := c.Storage()\n\treturn storage\n}\n", "c.go": "package a\n\n// Other calls it.\nfunc Other(c Ctx) int {\n\treturn c.Storage()\n}\n" });
  assert.deepEqual(ask(ix, "what calls Storage()?").at, ["b.go:3-7", "c.go:3-6"]);
});

test("finding 3: calls inside a function of the same name are counted, not dropped without a word", () => {
  const { ix } = repo({ "a.py": "class Inner:\n    def flush_all(self):\n        return 1\n\n\nclass Outer:\n    def flush_all(self):\n        return self.inner.flush_all()\n" });
  assert.match(ask(ix, "what calls flush_all?").text, /calls inside a definition of flush_all itself, not shown: a\.py:8/);
});

test("finding 3: a call with a function as its last argument is not taken for a definition", () => {
  const { ix } = repo({ "a.js": "function hash(o, fn) {\n  fn(o);\n}\n", "b.js": "app.post('/login', function (req, res) {\n  hash(req.body.password, function (err, out) {\n    res.send(out);\n  });\n});\n" });
  assert.deepEqual(ask(ix, "what calls hash()?").at, ["b.js:1-5"]);
});

test("finding 3: when not everything was searched, the answer says so and does not say 'no call'", async () => {
  const files: Files = { "core.py": "def save_item(x):\n    return x\n" };
  for (let i = 0; i < 9; i++) files[`m${i}.py`] = `# save_item(${i}) is not called here\ndef other_${i}():\n    return ${i}\n`;
  const { ix } = repo(files);
  const { findCallers, describeCallers } = await import("./callers.ts");
  const { LiveFiles } = await import("./search.ts");
  const live = new LiveFiles(ix);
  const part = describeCallers(findCallers(ix, (p) => live.get(p), "save_item", "saveitem", () => false, 4), 0);
  // every file has "save_item(" in a comment: that is said, and "none found" is not (second review, blocker 2)
  assert.match(part, /no certain call in what was searched, but .*in a comment.*; searched 4 of 10 code files that hold the name, so there may be more/);
  assert.doesNotMatch(part, /none found|every indexed code file/);
  const all = describeCallers(findCallers(ix, (p) => live.get(p), "save_item", "saveitem", () => false), 0);
  assert.match(all, /no certain call, but 9 other places with "save_item\(" not counted as calls, .*: 9 in a comment \(m0\.py:1, .*and 4 more\); every indexed code file that holds the name was read \(10\)/);
  assert.doesNotMatch(all, /none found/);
});

// ---- 4. definitions cut short ------------------------------------------------------------------------------------------------------

const ENDS: [string, string, string, string, number][] = [
  ["Python, text at the left margin in a string", "a.py", "def make_sql(x):\n    q = \"\"\"\nSELECT 1\ndef fake(): pass\n\"\"\"\n    run(q)\n    return q\n\n\nLIMIT = 1\n", "make_sql", 7],
  ["Python, a comment at the left margin", "a.py", "def with_note(x):\n    a = 1\n# note\n    return a\n\n\n# about LIMIT\nLIMIT = 1\n", "with_note", 4],
  ["Python, brackets closed at the left margin", "a.py", "def table():\n    return dict(\na=1,\n)\n\n\nLIMIT = 1\n", "table", 4],
  ["JavaScript, a template", "a.js", "function makeHtml(x) {\n  const h = `\nHello ${x}\n}\n`;\n  return h;\n}\nconst LIMIT = 1;\n", "makeHtml", 7],
  ["Go, a label", "a.go", "package a\n\nfunc FindIt(x []int) int {\nouter:\n\tfor _, v := range x {\n\t\tif v > 1 {\n\t\t\tbreak outer\n\t\t}\n\t}\n\treturn 1\n}\n\nvar Limit = 1\n", "FindIt", 11],
  ["Go, a raw string", "a.go", "package a\n\nfunc Page() string {\n\treturn `\n<p>\n}\n`\n}\n\nvar Limit = 1\n", "Page", 8],
  ["C++, access labels", "a.cpp", "class Store {\npublic:\n  int a;\nprivate:\n  int b;\n};\nint limit = 1;\n", "Store", 6],
  ["Rust, a where clause", "a.rs", "fn pick<T>(x: T) -> T\nwhere\n    T: Copy,\n{\n    x\n}\n\nconst LIMIT: u32 = 1;\n", "pick", 6],
];
for (const [name, path, text, symbol, end] of ENDS) test(`finding 4: the end of a definition: ${name}`, () => {
  const c = chunkFile(path, text).find((x) => x.symbol === symbol);
  assert.equal(c?.symbolEnd ?? c?.endLine, end);
});

const method = (n: string, lines: number): string => `    def ${n}(self):\n${Array.from({ length: lines }, (_, i) => `        self.value_${i} = compute_something(${i})\n`).join("")}\n`;

test("finding 4: 'what does X do' gives the whole class", () => {
  const { ix } = repo({ "k.py": `class PriceBook:\n    """Prices."""\n\n${method("add_price", 2)}${method("drop_price", 2)}\nLIMIT = 1\n` });
  const r = ask(ix, "what does PriceBook do?");
  assert.deepEqual(r.at, ["k.py:1-10"]);
  assert.match(r.text, /^definitions of PriceBook: 1 found, shown$/m);
});

test("finding 4: a class that does not fit is shown from its start, with the other members and their lines, and is said to be cut", () => {
  const { ix } = repo({ "k.py": `class PriceBook:\n    """Prices."""\n\n${["one", "two", "three", "four", "five"].map((n) => method(`step_${n}`, 40)).join("")}` });
  const p = buildPack(ix, "what does PriceBook do?", { budget: 1500, save: false });
  assert.equal(p.items.length, 1);
  const i = p.items[0]!;
  assert.ok(i.start === 1 && i.end > 42 && i.end < 171, `${i.start}-${i.end}`);
  assert.match(p.text, new RegExp(`^CUT: lines 1-${i.end} of 1-212 shown\\. Not shown in full \\(line name\\): .*130 step_four, 172 step_five$`, "m"));
  assert.match(p.text, /^definitions of PriceBook: 1 found, shown, but CUT/m);
  assert.ok(p.text.length / 4 <= 1500);
});

test("finding 4: a long function does not stop at the function inside it", () => {
  const long = Array.from({ length: 60 }, (_, i) => `    a${i} = ${i}\n`).join("");
  const { ix } = repo({ "a.py": `def run_report(x):\n${long}    def inner_step(y):\n        return y\n${long}    return x\n\n\nLIMIT = 1\n` });
  assert.deepEqual(ask(ix, "what does run_report do?").at, ["a.py:1-124"]);
  assert.deepEqual(ask(ix, "what does inner_step do?").at, ["a.py:62-63"]);
});

test("finding 4: of many definitions of one name, the pack says how many are not shown", () => {
  const files: Files = {};
  for (let i = 0; i < 30; i++) files[`m${String(i).padStart(2, "0")}.py`] = `def apply_step(x):\n    return ${i}\n`;
  const r = ask(repo(files).ix, "what does apply_step do?");
  assert.match(r.text, /^definitions of apply_step: 30 found, 20 shown, 10 NOT shown/m);
  assert.equal(r.at.length, 20);
});

// ---- 5. an index path that is a symlink --------------------------------------------------------------------------------------------

test("finding 5: an index path that is a symlink, or passes through one, is refused and nothing is written", () => {
  const at = mkdtempSync(join(tmpdir(), "hfy-link-"));
  const victim = join(at, "victim");
  mkdirSync(victim);
  writeFileSync(join(victim, "app.db"), "");
  const make = (name: string, link: (d: string) => void): string => {
    const d = join(at, name);
    mkdirSync(d);
    writeFileSync(join(d, "a.py"), "x = 1\n");
    link(d);
    return d;
  };
  const hfy = (d: string): void => mkdirSync(join(d, ".hfy"));
  const repos = [
    make("dir", (d) => symlinkSync("../victim", join(d, ".hfy"))),
    make("file", (d) => (hfy(d), symlinkSync("../../victim/app.db", join(d, ".hfy/index.db")))),
    make("dangling", (d) => (hfy(d), symlinkSync("../../victim/new.db", join(d, ".hfy/index.db")))),
    make("wal", (d) => (hfy(d), symlinkSync("../../victim/app.db", join(d, ".hfy/index.db-wal")))),
  ];
  for (const d of repos) for (const cmd of [["index"], ["pack", "x"], ["fetch", "a.py:1-1"], ["stats"]]) {
    const r = cli(d, ...cmd);
    assert.equal(r.status, 2, `${d} ${cmd.join(" ")}`);
    assert.match(r.stderr, /refused: the index path .* symlink/);
  }
  // a link outside the repository is the user's own (second review, finding 7), but it does not carry the path past a link inside the repository
  symlinkSync("dir", join(at, "way"));
  assert.throws(() => new HfyIndex(repos[0]!, join(at, "way/.hfy/index.db")), /passes through a symlink/);
  symlinkSync("dir/.hfy", join(at, "way2"));
  assert.throws(() => new HfyIndex(repos[0]!, join(at, "way2/index.db")), /passes through a symlink/);
  assert.deepEqual(readdirSync(victim), ["app.db"]);
  assert.equal(readFileSync(join(victim, "app.db")).length, 0);
});

test("finding 5: .hfy/.gitignore is not written through a symlink; a repository opened through a symlink works", () => {
  const at = mkdtempSync(join(tmpdir(), "hfy-link-"));
  mkdirSync(join(at, "r/.hfy"), { recursive: true });
  writeFileSync(join(at, "r/a.py"), "x = 1\n");
  symlinkSync("../../written.txt", join(at, "r/.hfy/.gitignore"));
  symlinkSync("r", join(at, "alias"));
  assert.equal(new HfyIndex(join(at, "alias")).update().files, 1);
  assert.ok(!existsSync(join(at, "written.txt")) && lstatSync(join(at, "r/.hfy/index.db")).isFile());
});

// ---- 6. no verdict -----------------------------------------------------------------------------------------------------------------

test("finding 6: a pack states which words occur nowhere and draws no conclusion", () => {
  const { d, ix } = repo({ "a.py": "def close_ledger(x):\n    # settle every invoice\n    return x\n" });
  const r = ask(ix, "where are Zeppelins and invoices settled by close_everything");
  assert.match(r.text, /^words of the question that occur nowhere in the index: zeppelins$/m);
  for (const q of ["zeppelin mooring", "what does close_ledger do?", "what calls close_ledger?", "invoice"]) assert.doesNotMatch(ask(ix, q).text, /STRONG MATCH|^match:|weak/im);
  // "settle" occurs, though not as a function, and "or" is too common to index: neither may be said to occur nowhere
  assert.doesNotMatch(ask(ix, "what do settle() and or() do?").text, /^names in the question/m);
  const j = JSON.parse(cli(d, "pack", "zeppelin", "--json").stdout) as Record<string, unknown>;
  assert.deepEqual([j.notFound, "weak" in j], [["zeppelin"], false]);
});

// ---- 7 and 8. minor findings -------------------------------------------------------------------------------------------------------

test("finding 7: fetch of a named pipe is refused at once", { skip: process.platform === "win32" ? "no named pipes" : false }, () => {
  const { d } = repo({ "a.py": "x = 1\n" });
  execFileSync("mkfifo", [join(d, "pipe")]);
  const r = spawnSync(process.execPath, ["--no-warnings", CLI, "fetch", "pipe:1-1", "--repo", d], { encoding: "utf8", timeout: 5000 });
  assert.equal(r.error, undefined);
  assert.equal(r.status, 3);
});

test("finding 7: a deleted file with an identical copy is not called renamed; a renamed one is", () => {
  const t = "def alpha_fn():\n    return 1\n";
  const { d, ix } = repo({ "a.py": t, "b.py": t, "c.py": "def gamma_fn():\n    return 1\n" });
  const id = buildPack(ix, "alpha_fn", {}).items.find((i) => i.path === "a.py")!.id;
  const other = buildPack(ix, "gamma_fn", {}).items[0]!.id;
  rmSync(join(d, "a.py"));
  renameSync(join(d, "c.py"), join(d, "z.py"));
  const r = fetchEvidence(ix, id);
  assert.deepEqual([r.status, r.path], ["MOVED", "b.py"]);
  assert.match(r.reason, /a\.py was deleted; this is an identical copy that already existed/);
  assert.match(fetchEvidence(ix, other).reason, /c\.py is gone; this file, which was not there/);
});

test("finding 7: a file name in a question is not read as a symbol", () => {
  const { ix } = repo({ "o.ts": "export const ts = () => {\n  return 1;\n};\nexport function useTs() {\n  return ts();\n}\n", "res.json": "{}\n", "r.js": "exports.json = function (o) {\n  return o;\n};\nexports.write = function (o) {\n  return o;\n};\n" });
  for (const q of ["what does server.ts do?", "what does lib/o.ts do?", "what is in res.json?", "what is the read/write limit?"]) assert.equal(ask(ix, q).intent, "behaviour", q);
  assert.equal(ask(ix, "what does reply.json do?").intent, "name");
  assert.equal(ask(ix, "what does ts() do?").intent, "name");
});

test("finding 7: fetch refuses what git ignores, also through a symlink and by evidence id; tracked files are served", () => {
  const { d, ix } = repo({ ".gitignore": ".env\n*.secret.py\n", ".env": "TOKEN=abc\n", "a.py": "def alpha_fn():\n    return 1\n", "kept.secret.py": "x = 1\n" }, true);
  execFileSync("git", ["add", "-f", "kept.secret.py"], { cwd: d });
  symlinkSync(".env", join(d, "link.txt"));
  for (const s of [".env:1-1", "link.txt:1-1", "./.env:1-1"]) {
    const r = fetchEvidence(ix, s);
    assert.deepEqual([r.status, r.lines], ["STALE", null], s);
    assert.match(r.text, /git ignores this file/);
    assert.doesNotMatch(r.text, /TOKEN/);
  }
  assert.equal(fetchEvidence(ix, "kept.secret.py:1-1").status, "RAW");
  const id = buildPack(ix, "alpha_fn", {}).items[0]!.id;
  assert.equal(fetchEvidence(ix, id).status, "OK");
  writeFileSync(join(d, ".gitignore"), "a.py\n");
  assert.equal(fetchEvidence(ix, id).lines, null);
});

test("guard for finding 7 (passes on the old code too): files are still served where git does not decide what is indexed", () => {
  const { d } = repo({ ".gitignore": "sub/\n", "sub/a.py": "x = 1\n" }, true);
  const sub = new HfyIndex(join(d, "sub"), join(d, "x.db"));
  sub.update();
  assert.equal(fetchEvidence(sub, "a.py:1-1").status, "RAW");
  assert.equal(fetchEvidence(repo({ "a.py": "x = 1\n" }).ix, "a.py:1-1").status, "RAW");
});

test("finding 7: no script in bench/ has a fixed folder, and the build script runs without one", () => {
  const bench = new URL("../bench/", import.meta.url).pathname;
  for (const f of readdirSync(bench)) if (/\.(?:ts|sh)$/.test(f)) assert.doesNotMatch(readFileSync(join(bench, f), "utf8"), /\/home\/|\/Users\//, f);
  const { d } = repo({ "a.py": "x = 1\n" });
  const r = spawnSync(process.execPath, ["--no-warnings", join(bench, "build32.ts"), "--repos", `t=${d}`, "--runs", "1"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(/^wrote (.+)$/m.exec(r.stdout)?.[1] ?? ""));
});

test("finding 6: the scorer runs and reports the not-found measure as removed", () => {
  const { d } = repo({ "a.py": "def alpha_fn():\n    return 1\n" });
  const q = join(d, "../q.json");
  writeFileSync(q, JSON.stringify({ queries: [{ id: "1", repo: "t", kind: "exact-name", query: "alpha_fn", expect: [{ path: "a.py", startLine: 1, endLine: 2 }] }, { id: "2", repo: "t", kind: "not-in-repo", query: "zeppelin", expect: [] }] }));
  const r = spawnSync(process.execPath, ["--no-warnings", new URL("../bench/score.ts", import.meta.url).pathname, "--questions", q, "--root", `t=${d}`, "--db", join(d, "../db")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /not-found measure: REMOVED .*1 not-found question/);
  assert.match(r.stdout, /\| hfy \| 100\.0 .* removed \|/);
});

test("finding 8: an update by another process in the middle of a search does not change what the search sees", () => {
  const { d, ix } = repo({ "a.py": "def koala_one():\n    return 1\n", "b.py": "def koala_two():\n    return 2\n" });
  const other = new HfyIndex(d, join(d, ".hfy/index.db"));
  const reader = ix.reader as unknown as { read: (p: string) => Buffer | null };
  const read = reader.read.bind(ix.reader);
  let done = false;
  reader.read = (p) => {
    if (!done) {
      done = true;
      for (const [f, n] of [["a.py", "one"], ["b.py", "two"]]) writeFileSync(join(d, f as string), `def koala_${n}():\n    return 1\n\n\ndef walrus():\n    return 3\n`);
      other.update(); // every row of a.py and b.py now has another id
    }
    return read(p);
  };
  assert.deepEqual(searchIndex(ix, "koala").hits.map((h) => h.path).sort(), ["a.py", "b.py"]);
  assert.ok(searchIndex(ix, "walrus").hits.length === 2, "the next search sees the update");
});
