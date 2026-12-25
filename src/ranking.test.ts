// The ranking changes: three kinds of question, the references column, chunks that end where blocks end, the stop rule, the not-found flag.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { chunkFile } from "./chunker.ts";
import { HfyIndex } from "./index.ts";
import { callerTargets } from "./question.ts";
import { searchIndex } from "./search.ts";
import { buildPack } from "./pack.ts";
import { stem } from "./stem.ts";
import { references, tokenize } from "./tokenize.ts";

function repo(files: Record<string, string>): HfyIndex {
  const d = mkdtempSync(join(tmpdir(), "hfy-rank-"));
  for (const [p, t] of Object.entries(files)) {
    mkdirSync(dirname(join(d, p)), { recursive: true });
    writeFileSync(join(d, p), t);
  }
  const ix = new HfyIndex(d, join(d, ".hfy/index.db"));
  ix.update();
  return ix;
}
const at = (ix: HfyIndex, q: string): string[] => buildPack(ix, q, { save: false }).items.map((i) => `${i.path}:${i.start}-${i.end}`);
const py = (name: string, body: string[]): string => `def ${name}(x):\n${body.map((l) => `    ${l}`).join("\n")}\n\n\n`;

test("stemmer: forms of one word share a term", () => {
  for (const group of [["hash", "hashes", "hashing", "hashed"], ["parse", "parsed", "parsing"], ["store", "stored", "stores"], ["configure", "configuration", "configured"], ["retry", "retries", "retried"]]) assert.equal(new Set(group.map(stem)).size, 1, group.join());
  assert.notEqual(stem("string"), stem("strip"));
  assert.deepEqual(tokenize("sha256 v2"), ["sha256", "v2"]);
});

test("references: calls and compound names, one key per name, not the own definition", () => {
  assert.deepEqual(references("function load(a) {\n  read_closes(a);\n  return other.readCloses + plain;\n}", "load"), ["readcloses", "readcloses"]);
});

test("which questions ask for callers", () => {
  const names = (q: string): string => callerTargets(q).map((t) => t.text).join();
  for (const q of ["what calls foo?", "who calls the foo helper?", "where is foo invoked from", "callers of foo", "list every place that calls foo", "find all call sites of `foo`", "where is foo() used", "what code calls foo() directly?", "which tests call foo?", "I want to rename it. What calls foo?", "where in the code is foo called?"]) assert.equal(names(q), "foo", q);
  for (const q of ["who uses fooBar", "which methods go through fooBar", "where do we use fooBar", "anything that relies on fooBar?", "Outside the tests, what code calls fooBar()?", "which code runs fooBar?", "is fooBar used anywhere?", "what is fooBar called by?", "what calls fooBar in the state machine?"]) assert.equal(names(q), "fooBar", q);
  assert.equal(names("what calls loadUser and saveUser?"), "loadUser,saveUser");
  for (const q of ["what does fooBar call?", "how does foo work", "what is fooBar for and where is it defined?", "what functions does fooBar use", "what is fooBar used for?", "which class should I use instead of FooBar?", "what happens when a visitor calls fooBar()?", "what stops a plugin that calls fooBar()?", "how do callers of fooBar handle errors", "which method uses fooBar to build the address?", "where is server.ts used?", "where does fooBar call bazQux?"]) assert.equal(names(q), "", q);
});

test("callers: the lines around each call and nothing else; not comments, imports, tests or a method of the language", () => {
  const filler = Array.from({ length: 30 }, (_, i) => `y${i} = ${i}`);
  const ix = repo({
    "lib/a.py": `"""read_closes( is described here"""\n${py("read_closes", ["return x"])}`,
    "lib/b.py": `from a import read_closes\n\n${py("evaluate", [...filler, "z = read_closes(x)", ...filler])}`,
    "lib/c.py": py("unrelated", ["# read_closes(x) would be wrong here", "return 1"]),
    "tests/test_a.py": py("test_it", ["assert read_closes(1)"]),
  });
  assert.deepEqual(at(ix, "what calls read_closes?"), ["lib/b.py:28-40"]);
  assert.equal(searchIndex(ix, "what calls read_closes?").intent, "callers");
  assert.ok(at(ix, "which tests call read_closes?").some((p) => p.startsWith("tests/")));
  const js = repo({ "a.js": "function stringify(v) {\n  return v;\n}\n\nfunction json(o) {\n  return stringify(o);\n}\n\nfunction other(o) {\n  return JSON.stringify(o);\n}\n" });
  assert.deepEqual(at(js, "what calls stringify?"), ["a.js:5-7"]);
});

test("callers of a library function that is not defined in the repo", () => {
  const ix = repo({ "a.py": py("load", ["return os.getenv_or(x)"]), "b.py": py("other", ["return 1"]) });
  assert.deepEqual(at(ix, "where do we call getenv_or()?"), ["a.py:1-2"]);
});

test("a name that is defined but never called, or not there at all, is said to be so", () => {
  const ix = repo({ "a.py": py("lonely_one", ["return 1"]) + py("other_two", ["return 2"]) });
  assert.match(buildPack(ix, "what calls lonely_one?", { save: false }).text, /^calls of lonely_one: none found outside \S+:\d+, the only place of the name in the 1 file of this folder$/m);
  assert.match(buildPack(ix, "what does other_one_two do?", { save: false }).text, /^names in the question that occur nowhere in the index: other_one_two$/m);
});

test("name: the whole definition and nothing else, also when it is longer than one chunk", () => {
  const long = Array.from({ length: 120 }, (_, i) => `v${i} = compute_total(${i})`);
  const ix = repo({ "a.py": py("compute_total", ["return 1"]) + py("run_report", long), "b.py": py("use", ["run_report(1)"]) });
  assert.deepEqual(at(ix, "What does run_report do?"), ["a.py:5-125"]);
});

test("behaviour: what a matching function calls is brought along", () => {
  const files: Record<string, string> = { "a.py": py("rebalance_portfolio", ["# move holdings toward the target weights", "return zz_step(x)"]), "b.py": py("zz_step", ["return x - 1"]) };
  for (let i = 0; i < 20; i++) files[`n${i}.py`] = py(`noise_${i}`, [`return ${i}`]);
  assert.ok(at(repo(files), "how are holdings moved toward target weights").some((p) => p.startsWith("b.py")));
});

test("stop rule: weak hits are left out though the budget has room; fill takes them", () => {
  const files: Record<string, string> = { "a.py": py("cancel_subscription", ["# refund the customer and cancel the subscription", "return 1"]) };
  for (let i = 0; i < 60; i++) files[`n${i}.py`] = py(`customer_${i}`, Array.from({ length: 25 }, (_, j) => `w${i}_${j} = ${j}`));
  const ix = repo(files);
  const q = "how is a customer subscription cancelled with a refund";
  const lean = buildPack(ix, q, { save: false });
  const full = buildPack(ix, q, { save: false, fill: true });
  assert.ok(lean.items.some((i) => i.path === "a.py"));
  assert.ok(lean.usedTokens * 2 < full.usedTokens && full.usedTokens <= 8000, `${lean.usedTokens} ${full.usedTokens}`);
});

test("common words are searched on a small repo", () => {
  const files: Record<string, string> = {};
  for (let i = 0; i < 10; i++) files[`n${i}.py`] = py(`screen_${i}`, [`return ${i}`]);
  const r = searchIndex(repo(files), "screen");
  assert.ok(r.terms.includes("screen") && r.hits.length === 10);
});

test("chunker: code after a function is not part of it; nested functions stay inside; long functions are cut without overlap", () => {
  const src = `def outer():\n    def inner():\n        return 1\n    return inner\n\nLIMIT = 5\nNAMES = {\n    "a": 1,\n}\n\n${py("big", Array.from({ length: 150 }, (_, i) => (i % 20 === 19 ? "" : `a${i} = ${i}`)))}`;
  const c = chunkFile("a.py", src);
  assert.deepEqual([c[0]!.symbol, c[0]!.startLine, c[0]!.endLine, c[0]!.inner?.[0]?.symbol], ["outer", 1, 4, "inner"]);
  assert.deepEqual([c[1]!.symbol, c[1]!.startLine, c[1]!.endLine], [null, 6, 9]);
  const big = c.slice(2);
  assert.ok(big.length > 2 && big.every((x) => x.symbol === "big" && x.endLine - x.startLine < 45));
  for (let i = 1; i < big.length; i++) assert.ok(big[i]!.startLine > big[i - 1]!.endLine);
  assert.equal(big[0]!.symbolEnd, big[big.length - 1]!.endLine);
});

test("chunker: functions assigned to properties and passed by name are symbols, with their doc comment", () => {
  const c = chunkFile("a.js", "/**\n * Sends.\n */\n\nres.json = function json(o) {\n  return 1;\n};\n\ndefineGetter(req, 'ip', function ip(){\n  return 2;\n});\n\napp.use = (fn) => {\n  return 3;\n};\n");
  assert.deepEqual(c.map((x) => [x.symbol, x.startLine, x.endLine]), [["json", 1, 7], ["ip", 9, 11], ["use", 13, 15]]);
});
