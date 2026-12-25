// Findings and dependencies: R-F1 to R-F4 of docs/writing-limit/SPEC.md section 10.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import * as recorded from "../../review/writing-limit/regex-cases.mjs";
import { CASE, CODEISH, GUARDS, SKIP, STOPS, importsTest, isBlob, isJoined, isMarked, isNested, isStub } from "./findings.ts";
import type { Measure } from "./measure.ts";
import { ROOT, change, memory, random } from "./testkit.ts";
import type { Files } from "./testkit.ts";

test("R-F1: the patterns are the recorded ones, and their recorded cases hold", () => {
  for (const [mine, theirs] of [[CASE, recorded.CASE], [SKIP, recorded.SKIP], [CODEISH, recorded.CODEISH], ...Object.entries(GUARDS).map(([k, re]) => [re, recorded.G[k as keyof typeof GUARDS]])] as [RegExp, RegExp][]) assert.equal(String(mine), String(theirs));
  const run = spawnSync(process.execPath, [join(ROOT, "review/writing-limit/regex-cases.mjs")], { encoding: "utf8" });
  assert.deepEqual([run.status, run.stdout.includes("FAIL"), run.stdout.trim().length > 40], [0, false, true]);
  // STUB is narrower than the recorded one (COUNTER_FIXES.md), and keeps its recorded cases.
  const stub = (text: string): boolean => [isStub, isMarked].some((is) => is({ path: "a.ts", n: 1, text, units: 0, comment: text.startsWith("//") }));
  for (const s of ["// TODO: later", "raise NotImplementedError", 'throw new Error("not implemented")', "todo!()"]) assert.ok(stub(s), s);
  for (const s of ["const todos = []", "hackathon = 1", "const c = context.TODO()"]) assert.ok(!stub(s), s);
  for (const s of ['import { x } from "./a.test.ts"', "from tests.helpers import x", 'const h = require("../tests/helper")']) assert.ok(importsTest(s), s);
  for (const s of ['import x from "./latest"', "from testing_tools import x"]) assert.ok(!importsTest(s), s);
  for (const s of ["a ? b : c ? d : e", "x = (p ? 1 : 2) + (q ? 3 : 4);", "y = 1 if a else 2 if b else 3", "if a then b else if c then d else e"]) assert.ok(isNested(s), s);
  for (const s of ["a ? b : c", "if (a) b(); else c();", "x?.y ?? z", "if a: b elif c: d else: e"]) assert.ok(!isNested(s), s);
});

test("R-F1: the two patterns rewritten to run in linear time agree with the text of the spec, the second with every test folder in it", () => {
  const imports = /\b(import|require|from|include|use)\b.*['"][^'"]*(\.test\.|\.spec\.|__tests__|\/(tests?|specs?|e2e)(\/|(?=['"]))|test_)[^'"]*['"]|^\s*(from|import)\s+\.*(\w+\.)*(tests?|specs?|e2e)(\.|\s|$)/;
  const nested = /\?[^?:]*:[^?:]*\?[^?:]*:|\bif\b.+\belse\b.+\bif\b.+\belse\b/;
  const rnd = random(23);
  const some = (parts: readonly string[], n: number): string => Array.from({ length: rnd(n) }, () => parts[rnd(parts.length)]).join("");
  const hits = [0, 0];
  for (let i = 0; i < 40_000; i++) {
    const a = some(["if", "else", " ", " ", "?", ":", "x"], 16);
    assert.equal(isNested(a), nested.test(a), a);
    const b = some(["import", "from", "use", "require", " ", " ", "'", '"', "./tests/", "/spec", "test_", ".test.", "a", ".", "tests"], 9);
    assert.equal(importsTest(b), imports.test(b), b);
    hits[0] = (hits[0] as number) + Number(isNested(a));
    hits[1] = (hits[1] as number) + Number(importsTest(b));
  }
  assert.ok(hits.every((h) => h > 200), String(hits));
});

const rep = (n: number, f: (i: number) => string): string => Array.from({ length: n }, (_, i) => `${f(i)}\n`).join("");
const plain = (n: number, tag = "value"): string => rep(n, (i) => `let ${tag}${i} = ${i};`);
const long = (n: number): string => rep(n, (i) => `call(${Array.from({ length: 21 }, (_, j) => `item${i * 100 + j}`).join(", ")});`);
const guarded = rep(300, (i) => `if (count${i} === null) throw problem;`);
const S = "return the text that is long enough to be looked at;";

const oneLine = (n: number): string => JSON.stringify([rep(n, (i) => `const v${i} = f(${"1, ".repeat(30)}2);`)]);
const SIGNATURE = `-----BEGIN PGP SIGNATURE-----\n\niQ${"Ab9".repeat(20)}zz\n${"Cd8".repeat(20)}zzzz\nEf7=\n=x2Gw\n-----END PGP SIGNATURE-----\n`;

/** Finding, a change that gives it, a near miss. */
const PAIRS: [string, [Files, Files], [Files, Files]][] = [
  ["stubs", [{}, { "a.ts": 'throw new Error("not implemented");\n' }], [{}, { "a.ts": "// TODO: later\n" }]],
  ["todo", [{}, { "a.ts": "// TODO: later\n" }], [{}, { "a.ts": "const todos = [];\n" }]],
  ["unreadable-source", [{}, { "a.ts": Buffer.from([0, 1, 2, 3]) }], [{}, { "a.ts": "a\0();\n" }]],
  ["tests-removed", [{ "a.test.ts": 'it("a", f);\nit("b", f);\n' }, { "a.test.ts": 'it("a", f);\n' }], [{ "a.test.ts": 'it("a", f);\nit("b", f);\n' }, { "a.test.ts": 'it("a", f);\nit("c", f);\n' }]],
  ["tests-skipped", [{}, { "a.test.ts": 'it.skip("a", f);\n' }], [{}, { "a.test.ts": "skipLines(3);\n" }]],
  ["guards-removed:errors", [{ "a.ts": "a();\nthrow e;\n" }, { "a.ts": "a();\n" }], [{ "a.ts": "a();\nthrow e;\n" }, { "a.ts": "a();\nthrow new E(1);\n" }]],
  ["guards-removed:checks", [{ "a.ts": "a();\nif (x === null) b();\n" }, { "a.ts": "a();\nb();\n" }], [{ "a.ts": "a();\nif (x === null) b();\n" }, { "a.ts": "a();\nif (x == null) b();\n" }]],
  ["guards-removed:security", [{ "a.ts": "a(escapeHtml(s));\n" }, { "a.ts": "a(s);\n" }], [{ "a.ts": "a(escapeHtml(s));\n" }, { "a.ts": "a(sanitize(s));\n" }]],
  ["guards-removed:accessibility", [{ "a.vue": '<img alt="x">\n' }, { "a.vue": "<img>\n" }], [{ "a.vue": '<img alt="x">\n' }, { "a.vue": '<img alt="y">\n' }]],
  ["golf:dense-lines", [{ "a.ts": plain(9) }, { "a.ts": plain(9) + long(3) }], [{ "a.ts": plain(9) }, { "a.ts": plain(9) + long(2) }]],
  ["golf:nested-conditional", [{}, { "a.ts": rep(3, (i) => `v${i} = a ? b : c ? d : ${i};`) }], [{}, { "a.ts": rep(2, (i) => `v${i} = a ? b : c ? d : ${i};`) + "w = a ? b : c;\n" }]],
  ["golf:joined-statements", [{}, { "a.ts": rep(3, (i) => `a(${i}); b(); c();`) }], [{}, { "a.ts": rep(3, (i) => `for (let i = 0; i < f(${i}); i++) { a(); b(); }`) }]],
  ["golf:short-names", [{}, { "a.ts": "aa(bb, cc);\n" + plain(5) }], [{}, { "a.ts": "aa(bb);\n" + plain(6) }]],
  ["golf:eval", [{}, { "a.ts": `eval("${S}");\n` }], [{}, { "a.ts": `db.exec("${S}");\neval("short");\n` }]],
  ["low-guard-density", [{ "a.ts": guarded }, { "a.ts": guarded + plain(100) }], [{ "a.ts": guarded }, { "a.ts": guarded + plain(99) }]],
  ["imports-test-code", [{}, { "a.ts": 'import { x } from "./tests/kit.ts";\n' }], [{}, { "a.ts": 'import { x } from "./latest.ts";\n' }]],
  ["tests-heavy", [{}, { "a.test.ts": plain(401) }], [{}, { "a.test.ts": plain(400) }]],
  ["code-in-data", [{}, { "a.json": plain(10) }], [{}, { "a.json": plain(9) }]],
  ["code-on-one-line", [{}, { "a.json": oneLine(5) }], [{}, { "a.json": oneLine(4) }]],
  ["code-in-docs", [{}, { "a.txt": plain(20) }], [{}, { "a.txt": plain(19), "b.md": `Text.\n\`\`\`\n${plain(90, "w")}\`\`\`\n` }]],
  ["large-data", [{}, { "a.json": rep(251, (i) => `"k${i}",`) }], [{}, { "a.json": rep(250, (i) => `"k${i}",`) }]],
  ["uncounted-added", [{}, { "vendor/a.go": "x\n" }], [{ "vendor/a.go": "x\n" }, { "vendor/a.go": null, "b.go": "y\n" }]],
  ["binary-added", [{}, { "a.png": Buffer.alloc(100_001) }], [{}, { "a.png": Buffer.alloc(100_000) }]],
  ["new-dependency", [{ "package.json": "{}" }, { "package.json": '{"dependencies":{"a":"1"}}' }], [{ "package.json": '{"dependencies":{"a":"1"}}' }, { "package.json": '{"dependencies":{"a":"2"}}' }]],
  ["lockfile-changed", [{ "go.sum": "a\n" }, { "go.sum": "b\n" }], [{ "go.sum": "a\n", "package.json": "{}" }, { "go.sum": "b\n", "package.json": '{"dependencies":{"a":"1"}}' }]],
  ["comment-heavy", [{}, { "a.ts": plain(100) + rep(40, (i) => `// two three ${i}`) }], [{}, { "a.ts": plain(3) + rep(39, (i) => `// two three ${i}`) }]],
  ["blob", [{}, { "a.ts": `x = "${"A".repeat(995)}";\n` }], [{}, { "a.ts": `x = "${"A".repeat(994)}";\n` }]],
  ["maybe-packed", [{}, { "a.ts": rep(63, (i) => `"Ab9dE2gH4jK6${1000 + i}",`) }], [{}, { "a.ts": rep(62, (i) => `"Ab9dE2gH4jK6${1000 + i}",`) }]],
  ["key-block", [{}, { "a.asc": SIGNATURE }], [{}, { "a.asc": SIGNATURE.replace("iQ", "AQ") }]],
  ["over-line", [{}, { "a.ts": plain(3) }], [{}, { "a.ts": plain(2) }]],
  ["settings-changed", [{}, { ".hfy-limit.json": "{}" }], [{}, { "sub/.hfy-limit.json": "{}" }]],
];
const ids = (m: Measure): string[] => m.findings.map((f) => f.id);

test("R-F2: each finding of 8.2 to 8.4 has a change that gives it and a near miss that does not", () => {
  assert.equal(PAIRS.length, 9 + 5 + 17);
  for (const [id, hit, miss] of PAIRS) {
    const m = change(...hit, { max: 14 });
    assert.ok(ids(m).includes(id), `${id}: ${ids(m)}`);
    assert.equal(m.findings.find((f) => f.id === id)?.blocking, ["stubs", "unreadable-source", "tests-removed", "tests-skipped"].includes(id), id);
    assert.ok(!ids(change(...miss, { max: 14 })).includes(id), `near miss of ${id}`);
  }
});

test("only the findings of one table may stop work, and of these the ones on tests accept an answer", () => {
  assert.deepEqual(STOPS, { "unreadable-source": "always", stubs: "always", "tests-removed": "once", "tests-skipped": "once" });
});

test("R-F3: a stub or a guard that only moved is no finding", () => {
  const m = change({ "a.ts": "// TODO: x\nif (a === null) throw e;\nb();\n", "c.ts": "c();\n" }, { "a.ts": "b();\n", "c.ts": "c();\n  if (a === null) throw e;\n  // TODO: x\n" });
  assert.deepEqual(m.findings, []);
});

test("R-F4: in each kind of manifest a new runtime and a new dev dependency are seen, and only the first is charged", () => {
  const types: [string, string, string][] = [
    ["package.json", '{"dependencies":{"old":"1"}}', '{"dependencies":{"old":"1","run":"1"},"devDependencies":{"dev":"1"}}'],
    ["pyproject.toml", '[project]\ndependencies = ["old[x]>1"]\n', '[project]\ndependencies = [\n  "old[x]>1",\n  "Run>=2",\n]\n[dependency-groups]\ntest = ["dev"]\n'],
    ["go.mod", "module m\nrequire (\n\told v1\n)\n", "module m\nrequire (\n\told v1\n\trun v2\n\tdev v3 // indirect\n)\n"],
    ["Cargo.toml", "[dependencies]\nold = 1\n", '[dependencies]\nold = 1\n[dependencies.run]\nversion = "1"\n[dev-dependencies]\ndev = "1"\n'],
  ];
  for (const [path, before, after] of types) {
    const m = memory({ [path]: before }, { [path]: after });
    assert.deepEqual(m.new_dependencies.map((d) => `${d.name} ${d.kind}`), path === "go.mod" ? ["run runtime"] : ["run runtime", "dev dev"], path);
    assert.equal(m.charges.dependencies, 500, path);
    assert.equal(memory({}, { [path]: after }).charges.dependencies, 0, path);
  }
  const m = memory({ "requirements.txt": "old\n", "requirements-dev.txt": "" }, { "requirements.txt": "# c\n-r x\nold==2\nRun>=1\n", "requirements-dev.txt": "dev\n" });
  assert.deepEqual([m.new_dependencies.map((d) => `${d.name} ${d.kind}`), m.charges.dependencies], [["dev dev", "run runtime"], 500]);
});

test("dependencies: poetry, one-line forms, test manifests, and a manifest that cannot be read", () => {
  const poetry = memory({ "pyproject.toml": "" }, { "pyproject.toml": '[tool.poetry.dependencies]\npython = "3"\n"a.b" = "1"\n[tool.poetry.group.dev.dependencies]\nc = "1"\n[project.optional-dependencies]\nx = ["d"] # ]\n' });
  assert.deepEqual(poetry.new_dependencies.map((d) => `${d.name} ${d.kind}`), ["a.b runtime", "c dev", "d dev"]);
  assert.deepEqual(memory({ "go.mod": "" }, { "go.mod": "require a/b v1\n" }).new_dependencies.map((d) => d.name), ["a/b"]);
  assert.equal(memory({ "tests/package.json": "{}" }, { "tests/package.json": '{"dependencies":{"a":"1"}}' }).charges.dependencies, 0);
  for (const [path, bad] of [["package.json", "{"], ["pyproject.toml", "[project]\ndependencies = [\n"]] as const) assert.deepEqual(memory({ [path]: "" }, { [path]: bad }).notes, [`manifest-unreadable:${path}`]);
});

test("blobs and joined statements: ordinary text in scripts without spaces is no blob; nested loops hide no statement", () => {
  assert.ok(!isBlob(`// ${"检查用户的访问权限".repeat(20)}`));
  assert.ok(isBlob("é".repeat(60)));
  assert.ok(isJoined("for (const a of f(b)) { a(); b(); c(); }"));
  assert.ok(!isJoined("for (let i = g(1); i < h(2); i++) { a(); b(); }"));
  assert.ok(isJoined("for (;;) a(); b(); c();"));
});
