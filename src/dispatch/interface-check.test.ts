// The check after the combine (`build.parallel.interfaceSplit`): every declared export exists in the providing file under its name, and every cross-part import
// uses only declared names. The scanners are pure; the checker reads a real commit. No model.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { checkInterfaces, resolveRelativeImport, scanExports, scanImports, stripComments } from "./interface-check.ts";
import { checkInterfaceSplit } from "./part-interfaces.ts";
import type { PartDeclaration } from "./part-split.ts";

const GIT_ENV = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" };

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...GIT_ENV }, timeout: 60_000 }).trim();
}

/** A repository with one commit holding `files` (each file's content is its own, so no two commits are identical). */
async function repoWith(t: { after: (fn: () => Promise<void>) => void }, files: Record<string, string>): Promise<string> {
  const repo = await mkdtemp(join(tmpdir(), "osa-ic-"));
  t.after(() => rm(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  git(repo, "init", "-q", "-b", "main");
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(repo, path)), { recursive: true });
    await writeFile(join(repo, path), text, "utf8");
  }
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "merged");
  return repo;
}

const PARTS: PartDeclaration[] = [
  { letter: "A", files: ["src/store.js", "test/store.test.js"] },
  { letter: "B", files: ["src/cli.js", "test/cli.test.js"] },
];

const SPEC = [
  "# Phase 1",
  "## Part A (first agent)",
  "Files: src/store.js, test/store.test.js",
  "## Part B (second agent)",
  "Files: src/cli.js, test/cli.test.js",
  "## Contract between parts",
  "### Interface: Part A provides to Part B",
  "Provider: Part A",
  "Consumer: Part B",
  "File: src/store.js",
  "Relies on: signature only",
  "Exports:",
  "- `export function load(filePath: string): Promise<string[]>` throws: rejects with the file system error",
  "- `export function save(filePath: string, data: string[]): Promise<void>` throws: rejects with the file system error",
  "",
].join("\n");

function interfaces() {
  const out = checkInterfaceSplit(SPEC, PARTS);
  if (!out.ok) throw new Error(out.reason);
  return out.interfaces;
}

test("comments are blanked and strings are kept", () => {
  const stripped = stripComments('// export const gone = 1;\nconst a = "http://x"; /* export const gone2 = 2 */ export const kept = 3;');
  assert.doesNotMatch(stripped, /gone/);
  assert.match(stripped, /http:\/\/x/);
  assert.match(stripped, /export const kept/);
  assert.equal(stripped.length, '// export const gone = 1;\nconst a = "http://x"; /* export const gone2 = 2 */ export const kept = 3;'.length);
});

test("exports: declarations, lists with renames, re-exports, default, CommonJS", () => {
  const es = scanExports(
    [
      "export function load() {}",
      "export async function save() {}",
      "export class CorruptNotesError extends Error {}",
      "export const LIMIT = 1, OTHER = 2;",
      "export { a, b as c, type D } from './x.js';",
      "export * as ns from './y.js';",
      "export default function () {}",
      "// export const commented = 1;",
      "const s = 'export const inString = 1'; export interface Note { id: number }",
    ].join("\n"),
  );
  assert.deepEqual([...es.names].sort(), ["CorruptNotesError", "D", "LIMIT", "Note", "OTHER", "a", "c", "default", "load", "ns", "save"], "text inside a string or a comment is not an export");
  assert.equal(es.opaque, false);
  assert.deepEqual([...scanExports("export const { x, y: z = 1 } = obj;\nexport let [p, q] = pair;").names].sort(), ["p", "q", "x", "z"]);
  assert.equal(scanExports("export * from './x.js';").opaque, true);
  const cjs = scanExports("exports.one = 1;\nmodule.exports.two = 2;\nObject.defineProperty(exports, 'three', { value: 3 });");
  assert.deepEqual([...cjs.names].sort(), ["one", "three", "two"]);
  const lit = scanExports("module.exports = { load, save: saveImpl, async list() { return []; }, 'quoted': 1 };");
  assert.deepEqual([...lit.names].sort(), ["list", "load", "quoted", "save"]);
  assert.equal(lit.opaque, false);
  assert.equal(scanExports("module.exports = makeStore();").opaque, true);
  assert.equal(scanExports("module.exports = { ...base, load };").opaque, true);
});

test("imports: named, default, namespace, side effect, re-export, dynamic and require, with their names", () => {
  const refs = scanImports(
    [
      "import { load, save as s, type Note } from './store.js';",
      "import def, { x } from './d.js';",
      "import * as everything from './ns.js';",
      "import './effect.js';",
      "import type { T } from './types.ts';",
      "export { r1, r2 as r3 } from './re.js';",
      "export * from './star.js';",
      "const lazy = await import('./lazy.js');",
      "const { p, q: renamed } = require('./cjs.js');",
      "const whole = require('./whole.js');",
      "import fs from 'node:fs';",
      "// import { gone } from './gone.js';",
    ].join("\n"),
  );
  const by = Object.fromEntries(refs.map((r) => [r.specifier, r.names]));
  assert.deepEqual(by["./store.js"], ["load", "save", "Note"]);
  assert.deepEqual(by["./d.js"], ["x", "default"]);
  assert.deepEqual(by["./ns.js"], ["*"]);
  assert.deepEqual(by["./effect.js"], []);
  assert.deepEqual(by["./types.ts"], ["T"]);
  assert.deepEqual(by["./re.js"], ["r1", "r2"]);
  assert.deepEqual(by["./star.js"], ["*"]);
  assert.deepEqual(by["./lazy.js"], ["*"]);
  assert.deepEqual(by["./cjs.js"], ["p", "q"]);
  assert.deepEqual(by["./whole.js"], ["*"]);
  assert.deepEqual(by["node:fs"], ["default"]);
  assert.equal(by["./gone.js"], undefined);
});

test("relative imports resolve against the file, with .js to .ts and index files; packages and built-ins do not resolve", () => {
  const tree = new Map(["src/store.ts", "src/lib/index.js", "src/Mixed.JS", "src/cli.js"].map((p) => [p.toLowerCase(), p]));
  assert.equal(resolveRelativeImport("src/cli.js", "./store.js", tree), "src/store.ts");
  assert.equal(resolveRelativeImport("src/cli.js", "./lib", tree), "src/lib/index.js");
  assert.equal(resolveRelativeImport("src/cli.js", "./mixed.js", tree), "src/Mixed.JS");
  assert.equal(resolveRelativeImport("test/cli.test.js", "../src/cli.js", tree), "src/cli.js");
  assert.equal(resolveRelativeImport("src/cli.js", "node:fs", tree), null);
  assert.equal(resolveRelativeImport("src/cli.js", "left-pad", tree), null);
  assert.equal(resolveRelativeImport("src/cli.js", "../../outside.js", tree), null);
  assert.equal(resolveRelativeImport("src/cli.js", "./missing.js", tree), null);
});

test("promises kept: the exports exist and the consumer imports only declared names", async (t) => {
  const repo = await repoWith(t, {
    "src/store.js": "export async function load(p) { return []; }\nexport async function save(p, d) {}\nexport const extra = 1;\n",
    "src/cli.js": "import { load, save } from './store.js';\nexport const main = () => load;\n",
    "test/cli.test.js": "import { main } from '../src/cli.js';\nmain();\n",
    "test/store.test.js": "import { load } from '../src/store.js';\nload();\n",
  });
  const result = await checkInterfaces({ repoDir: repo, commit: "HEAD", parts: PARTS, interfaces: interfaces() });
  assert.deepEqual(result.mismatches, []);
  assert.deepEqual(result.notChecked, []);
  assert.ok(result.filesRead >= 4);
});

test("a renamed export is a missing_export, naming the part, the file and the missing name, and what the file exports instead", async (t) => {
  const repo = await repoWith(t, {
    "src/store.js": "export async function loadAll(p) { return []; }\nexport async function save(p, d) {}\n",
    "src/cli.js": "import { load, save } from './store.js';\nexport const main = () => load;\n",
  });
  const { mismatches } = await checkInterfaces({ repoDir: repo, commit: "HEAD", parts: PARTS, interfaces: interfaces() });
  assert.equal(mismatches.length, 1);
  const m = mismatches[0]!;
  assert.equal(m.kind, "missing_export");
  assert.equal(m.provider, "A");
  assert.deepEqual(m.consumers, ["B"]);
  assert.equal(m.file, "src/store.js");
  assert.deepEqual(m.names, ["load"]);
  assert.match(m.detail, /does not export load/);
  assert.match(m.detail, /It exports: loadAll, save/);
});

test("a provider file that is not in the merge is a missing_file", async (t) => {
  const repo = await repoWith(t, { "src/cli.js": "export const main = 1;\n" });
  const { mismatches } = await checkInterfaces({ repoDir: repo, commit: "HEAD", parts: PARTS, interfaces: interfaces() });
  assert.deepEqual(mismatches.map((m) => [m.kind, m.names]), [["missing_file", ["load", "save"]]]);
});

test("a consumer that imports a name nobody declared is an undeclared_name; a namespace import counts as every name", async (t) => {
  const repo = await repoWith(t, {
    "src/store.js": "export async function load(p) { return []; }\nexport async function save(p, d) {}\nexport function secret() {}\n",
    "src/cli.js": "import { load, secret } from './store.js';\nexport const main = () => [load, secret];\n",
    "test/cli.test.js": "import * as store from '../src/store.js';\nstore.load();\n",
  });
  const { mismatches } = await checkInterfaces({ repoDir: repo, commit: "HEAD", parts: PARTS, interfaces: interfaces() });
  assert.deepEqual(mismatches.map((m) => [m.kind, m.provider, m.consumers, m.names]), [
    ["undeclared_name", "A", ["B"], ["secret", "*"]],
  ]);
  assert.match(mismatches[0]!.detail, /imports secret from src\/store\.js \(Part A\), but the spec declares only load, save/);
});

test("an import of another part's file that no interface declares is an undeclared_dependency, also when the spec declared no interface at all", async (t) => {
  const repo = await repoWith(t, {
    "src/store.js": "export async function load(p) { return []; }\nexport async function save(p, d) {}\n",
    "src/cli.js": "import { load, save } from './store.js';\nexport const main = () => [load, save];\n",
    "test/store.test.js": "import { main } from '../src/cli.js';\nmain();\n",
  });
  const { mismatches } = await checkInterfaces({ repoDir: repo, commit: "HEAD", parts: PARTS, interfaces: interfaces() });
  assert.deepEqual(mismatches.map((m) => [m.kind, m.provider, m.consumers, m.file, m.names]), [["undeclared_dependency", "B", ["A"], "src/cli.js", ["main"]]]);
  const none = await checkInterfaces({ repoDir: repo, commit: "HEAD", parts: PARTS, interfaces: [] });
  assert.deepEqual(none.mismatches.map((m) => [m.kind, m.provider, m.consumers]).sort(), [["undeclared_dependency", "A", ["B"]], ["undeclared_dependency", "B", ["A"]]].sort());
});

test("a file that re-exports everything cannot list its names, so a name not found there is not checked, never a mismatch", async (t) => {
  const repo = await repoWith(t, {
    "src/store.js": "export * from './impl.js';\n",
    "src/cli.js": "export const main = 1;\n",
  });
  const out = await checkInterfaces({ repoDir: repo, commit: "HEAD", parts: PARTS, interfaces: interfaces() });
  assert.deepEqual(out.mismatches, []);
  assert.equal(out.notChecked.length, 1);
  assert.match(out.notChecked[0] ?? "", /src\/store\.js re-exports or assigns names the scan cannot list/);
});

test("imports inside a part's own files, and of packages, built-ins and unresolvable paths, are not cross-part", async (t) => {
  const repo = await repoWith(t, {
    "src/store.js": "import fs from 'node:fs';\nimport { helper } from './helper-not-here.js';\nexport async function load(p) { return fs; }\nexport async function save(p, d) {}\n",
    "src/cli.js": "import { load } from './store.js';\nimport x from 'left-pad';\nexport const main = [load, x];\n",
    "test/store.test.js": "import { load } from '../src/store.js';\nload();\n",
  });
  const out = await checkInterfaces({ repoDir: repo, commit: "HEAD", parts: PARTS, interfaces: interfaces() });
  assert.deepEqual(out.mismatches, [], "test/store.test.js is Part A's and imports Part A's own file");
});

test("a path with brackets or a short-name look in the merge is read as it is and does not make every part own it", async (t) => {
  const repo = await repoWith(t, {
    "src/store.js": "export async function load(p) { return []; }\nexport async function save(p, d) {}\n",
    "src/cli.js": "import { load } from './store.js';\nexport const main = load;\n",
    "src/[id].js": "import { x } from './store.js';\n",
  });
  const out = await checkInterfaces({ repoDir: repo, commit: "HEAD", parts: PARTS, interfaces: interfaces() });
  assert.deepEqual(out.mismatches, []);
});

// Review fixes (criteria 3 and 5): inputs on which the scans gave a false result.
const names = (source: string): string[] => [...scanExports(source).names].sort();

test("a regular expression literal that holds a quote or a backtick does not open a string, so the exports after it are still found", () => {
  assert.deepEqual(names("const re = /`/;\nexport const a = 1;\nexport function b(): void {}\nconst t = `y`;"), ["a", "b"]);
  assert.deepEqual(names("const re = /'/g;\nexport const a = 1;\nexport function b(): void {}\nconst s = 'x';"), ["a", "b"]);
  // The blanked text keeps every offset, so an import after the literal still reads its own specifier.
  assert.deepEqual(scanImports('const re = /"/;\nimport { a } from "./a";'), [{ specifier: "./a", names: ["a"] }]);
  assert.equal(stripComments('const re = /"/;\nimport { a } from "./a";', true).length, 'const re = /"/;\nimport { a } from "./a";'.length);
  assert.deepEqual(names("const a = b / c; export const y = d / e;"), ["y"]);
});

test("a long line of opening slashes does not make the regular expression scan quadratic", () => {
  for (const text of ["(/[".repeat(100_000), "= /[".repeat(100_000)]) {
    const started = Date.now();
    scanExports(text);
    scanImports(text);
    assert.ok(Date.now() - started < 3000, `took ${String(Date.now() - started)} ms`);
  }
});

test("export const lists and initialisers that span lines, hold arrow functions or objects, or use a const enum are read to the end", () => {
  assert.deepEqual(names("export const a = 1,\n  b = 2;"), ["a", "b"]);
  assert.deepEqual(names("export const a = {\n x: 1\n}, b = 2;"), ["a", "b"]);
  assert.deepEqual(names("export const f = (a: number) => { return a; }, g = 2;"), ["f", "g"]);
  assert.deepEqual(names("export const a = () =>\n  1;\nexport const b = 2;"), ["a", "b"]);
  assert.deepEqual(names("export const a = 1\nconst b = 2\nexport const c = 3"), ["a", "c"]);
  assert.deepEqual(names("export const a = `x, y`, b = 2;"), ["a", "b"]);
  assert.deepEqual(names("export const enum E { A }"), ["E"]);
});

test("exports written as export =, export import, exports['x'] or Object.assign(module.exports, ...) are not reported as missing", () => {
  assert.deepEqual(scanExports("const x = 1;\nexport = x;"), { names: new Set(), opaque: true });
  assert.deepEqual(names('export import a = require("./a");'), ["a"]);
  assert.deepEqual(names('exports["foo"] = 1;'), ["foo"]);
  assert.equal(scanExports("Object.assign(module.exports, { a: 1 });").opaque, true);
});

test("module.exports = { ... } reads every key when a value holds a brace or a comma inside a string, and no name from the inside of a string", () => {
  assert.deepEqual(names('module.exports = { a: "}", b: 2 };'), ["a", "b"]);
  assert.deepEqual(names('module.exports = { "k": 1, b: "x,y" };'), ["b", "k"]);
});

test("an import written inside a string or template literal is not an import; a dynamic import of a plain template is one", () => {
  assert.deepEqual(scanImports("const s = \"import { z } from './a'\";\nconst t = `import q from \"./b\"`;"), []);
  assert.deepEqual(scanImports("const s = `require(\"./b\")`;"), []);
  assert.deepEqual(scanImports("import(`./a`);"), [{ specifier: "./a", names: ["*"] }]);
});

test("a long run of 'import' or 'export {' words is scanned in near linear time", () => {
  for (const text of ["import ".repeat(60_000), "import a from ".repeat(60_000), "import {".repeat(60_000), "export {".repeat(60_000)]) {
    const started = Date.now();
    scanExports(text);
    scanImports(text);
    assert.ok(Date.now() - started < 3000, `took ${String(Date.now() - started)} ms`);
  }
});

test("a Windows separator in a relative import, and a trailing slash, resolve like the same path with '/'", () => {
  const tree = new Map([["src/a.ts", "src/a.ts"], ["src/dir/index.ts", "src/dir/index.ts"], ["x.ts", "x.ts"]]);
  assert.equal(resolveRelativeImport("src/b.ts", ".\\a", tree), "src/a.ts");
  assert.equal(resolveRelativeImport("src/sub/b.ts", "..\\a", tree), "src/a.ts");
  assert.equal(resolveRelativeImport("src/b.ts", "..\\x", tree), "x.ts");
  assert.equal(resolveRelativeImport("src/b.ts", "./dir/", tree), "src/dir/index.ts");
});
