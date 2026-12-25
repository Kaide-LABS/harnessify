// Measuring: R-M1 to R-M10 and R-M13, and the boundary R-X1 to R-X3, of docs/writing-limit/SPEC.md section 10.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { classOf as oldClassOf, netAdded, units as oldUnits } from "../../review/writing-limit/lib.mjs";
import { classOf } from "./classify.ts";
import type { Charges } from "./measure.ts";
import { ROOT, change, cli, commit, git, memory, put, random, repo, size, tmp } from "./testkit.ts";
import type { Files } from "./testkit.ts";

const block = (n: number, tag = "v"): string => Array.from({ length: n }, (_, i) => `let ${tag}${i} = ${i};\n`).join(""); // 5 units a line

test("R-M1: moving a block in a file, to another file, and renaming a file add 0", () => {
  const [a, b, c] = [block(5, "a"), block(5, "b"), block(5, "c")];
  for (const [before, after] of [
    [{ "x.ts": a + b + c }, { "x.ts": c + a + b }],
    [{ "x.ts": a + b, "y.ts": c }, { "x.ts": a, "y.ts": c + b }],
    [{ "x.ts": a }, { "x.ts": null, "z/w.py": a }],
  ] as [Files, Files][]) {
    const m = change(before, after);
    assert.deepEqual([m.counted, m.size.code.added, m.size.code.removed], [0, 0, 0]);
  }
});

test("R-M2: indentation, blank lines and line endings add 0", () => {
  const m = change({ "a.ts": block(9), "b.ts": block(9, "b"), "c.ts": block(9, "c") }, { "a.ts": block(9).replace(/^/gm, "\t  "), "b.ts": block(9, "b").replaceAll("\n", "\n\n"), "c.ts": block(9, "c").replaceAll("\n", "\r\n") });
  assert.deepEqual([m.size.code.files, m.size.code.added, m.counted], [3, 0, 0]);
});

test("R-M3: a statement that is only re-wrapped adds nothing; the three results of the spec", () => {
  const before = "const total = computeTotal(items, taxRate, discountCode);\nconst label = formatLabel(total, currency);\nlog(total);\n";
  const wrapped = "const total = computeTotal(\n  items,\n  taxRate,\n  discountCode,\n);\nconst label = formatLabel(total, currency);\nlog(total);\n";
  const edited = wrapped.replace("log(total);", "log(total, label);");
  for (const [after, n] of [[wrapped, 0], [edited, 7], [edited.replace("  taxRate,", "  taxRate * 2,"), 22]] as const) assert.equal(change({ "a.ts": before }, { "a.ts": after }).counted, n);
});

test("code squeezed onto one line costs the same", () => {
  const code = "function pick(items) {\n  const out = [];\n  for (const item of items) {\n    if (item.on) out.push(item);\n  }\n  return out;\n}\n";
  assert.equal(memory({}, { "a.ts": code.replace(/\n\s*/g, " ") }).counted, memory({}, { "a.ts": code }).counted);
});

test("R-M4: one changed character adds the new line and removes the old one", () => {
  const m = change({ "a.ts": block(5) + "call(a, b);\n" }, { "a.ts": block(5) + "call(a, b, c);\n" });
  assert.deepEqual([m.size.code.added, m.size.code.removed, m.counted], [9, 7, 9]);
});

test("R-M5: deleting old lines never lowers the count", () => {
  const rnd = random(11);
  const old = { "a.ts": block(60), "b.ts": block(60, "w") };
  const now = { "a.ts": block(60) + block(20, "added"), "b.ts": block(20, "more") + block(60, "w") };
  const full = memory(old, now).counted;
  assert.equal(full, 200);
  for (let i = 0; i < 200; i++) {
    // Only lines that were there before, and whose text was not also added: taking one of those out is a move, and a move adds nothing (R-M1).
    const cut = 1 + rnd(9);
    const thin = (t: string): string => t.split("\n").filter((l) => /added|more/.test(l) || rnd(10) >= cut).join("\n");
    assert.ok(memory(old, { "a.ts": thin(now["a.ts"]), "b.ts": thin(now["b.ts"]) }).counted >= full);
  }
});

test("R-M6: the count does not depend on git's diff settings or on whether the change is committed", () => {
  const before = { "a.ts": block(30), "b.ts": block(30, "b"), "c.ts": block(4, "c") };
  const after = { "a.ts": block(10) + block(8, "n") + block(30), "b.ts": null, "d/e.ts": block(30, "b") + "x();\n", "c.ts": block(4, "c").replace("c1", "c9") };
  const seen = new Set<string>();
  let n = 0;
  for (const algorithm of ["myers", "minimal", "patience", "histogram"]) {
    const dir = repo(before);
    git(dir, "config", "diff.algorithm", algorithm);
    git(dir, "config", "diff.renames", "copies");
    put(dir, after);
    seen.add(JSON.stringify(size(dir)));
    commit(dir);
    seen.add(JSON.stringify(size(dir, "HEAD~1", "HEAD")));
    n += 2;
  }
  assert.deepEqual([n, seen.size], [8, 1]);
});

test("R-M7: two runs and two clones at different paths give the same bytes", () => {
  const dir = repo({ "a.ts": block(9), "package.json": "{}" });
  commit(dir, { "a.ts": `// TODO\n${block(3, "z")}`, "ü ñ.py": "x = 1\n", "package.json": '{"dependencies":{"left":"1"}}', "t/a.test.ts": 'it("x");\n' });
  const out = tmp();
  git(out, "clone", "-q", dir, "one");
  git(out, "clone", "-q", dir, "deeper-two");
  const runs = [join(out, "one"), join(out, "one"), join(out, "deeper-two")].map((d) => cli("measure", "--repo", d, "--base", "HEAD~1", "--head", "HEAD").stdout);
  assert.ok((runs[0] as string).length > 500);
  assert.deepEqual([runs[1], runs[2]], [runs[0], runs[0]]);
});

test("R-M8: added lines in the other eight classes leave the count alone and are shown apart", () => {
  const t = "a b c\n";
  const old = { "generated/a.ts": "q\n" };
  const paths = { test: "tests/a.ts", docs: "a.md", config: "a.yaml", data: "a.csv", generated: "generated/a.ts", vendored: "vendor/a.ts", lock: "go.sum", uncounted: "legacy/a.ts" } as const;
  let n = 0;
  for (const [cls, path] of Object.entries(paths)) {
    const m = change(old, { [path]: t, "b.ts": "x\n" }, { facts: { uncounted: ["legacy"] } });
    assert.deepEqual([m.counted, m.size.code.added, m.size[cls as keyof typeof paths].added], [1, 1, 3], cls);
    n++;
  }
  assert.equal(n, 8);
});

test("R-M9: comments are free up to 15 percent of the code and counted above that", () => {
  for (const [comments, want] of [[100, 1000], [150, 1000], [400, 1250]] as const) {
    const m = change({}, { "a.ts": block(200) + Array.from({ length: comments / 5 }, (_, i) => `// two three w${i}\n`).join("") });
    assert.deepEqual([m.code_nc, m.comments, m.counted], [1000, comments, want]);
  }
});

test("R-M10: each charge of 5.4 is applied, and each near miss is not", () => {
  const pkg = (deps: string): string => `{"dependencies":{${deps}}}`;
  const logic = (n: number): string => Array.from({ length: n }, (_, i) => `const a${i} = 1;\n`).join("");
  const blob = (n: number): string => `x = "${"Ab9".repeat(n).slice(0, n)}"\n`;
  const cases: [keyof Charges, number, ReturnType<typeof change>][] = [
    ["dependencies", 500, change({ "package.json": pkg("") }, { "package.json": pkg('"a":"1"') })],
    ["dependencies", 0, change({ "package.json": pkg('"a":"1"') }, { "package.json": pkg('"a":"2"') })],
    ["code_in_data", 50, change({}, { "a.csv": logic(10) })],
    ["code_in_data", 0, change({}, { "a.csv": logic(9) })],
    ["code_in_tests", 50, change({}, { "tests/helper.ts": block(10), "a.ts": 'import { v } from "./tests/helper.ts";\n' })],
    ["code_in_tests", 0, change({}, { "tests/helper.ts": block(10), "a.ts": 'import { v } from "./tests/help.ts";\n' })],
    ["outside_writes", 70, change({}, {}, { outside: [{ path: "/tmp/gen.py", units: 70 }] })],
    ["outside_writes", 0, change({}, {}, { outside: [{ path: "/tmp/gen.md", units: 70 }] })],
    ["inline_scripts", 60, change({}, {}, { scripts: [{ units: 100, added: 40 }] })],
    ["inline_scripts", 0, change({}, {}, { scripts: [{ units: 99, added: 0 }, { units: 100, added: 300 }] })],
    ["blobs", 1004 - 67, change({}, { "a.py": blob(1000) })],
    ["blobs", 0, change({}, { "a.py": blob(990) })],
  ];
  assert.equal(cases.length, 12);
  for (const [id, want, m] of cases) {
    assert.equal(m.charges[id], want, id);
    assert.equal(m.counted, m.code_nc + want, id);
  }
});

test("R-M13: over the last 20 commits of main the count is that of the earlier analysis", () => {
  const shas = git(ROOT, "log", "--no-merges", "-20", "--format=%H", "c1e1351").split("\n");
  assert.equal(shas.length, 20);
  let comparable = 0;
  let total = 0;
  for (const sha of shas) {
    const added: string[] = [];
    const removed: string[] = [];
    let path = "";
    let alike = true;
    const parent = git(ROOT, "rev-list", "--parents", "-n", "1", sha).split(" ")[1] ?? git(ROOT, "hash-object", "-t", "tree", "--stdin");
    const now = size(ROOT, parent, sha);
    for (const l of git(ROOT, "show", "--format=", "--unified=0", "--no-renames", "--no-color", "--no-ext-diff", sha).split("\n")) {
      if (l.startsWith("+++ ") || l.startsWith("--- ")) {
        if (l.endsWith(" /dev/null")) continue;
        path = l.slice(6);
        if ((oldClassOf(path) === "code") !== (classOf(path, { existed: true }) === "code")) alike = false;
      } else if (/^[+-]/.test(l) && oldClassOf(path) === "code") (l[0] === "+" ? added : removed).push(l.slice(1));
    }
    const then = oldUnits(netAdded(added, removed).join("\n"));
    const ascii = [...added, ...removed].every((l) => /^[\x00-\x7f]*$/.test(l));
    if (alike && ascii) comparable++;
    total += then;
    assert.equal(now.size.code.added, then, sha); // asked only of comparable commits; it holds for all twenty
  }
  assert.ok(comparable >= 10 && total > 10_000);
});

test("measure over the last 20 commits of this repository takes under 10 seconds", () => {
  const shas = git(ROOT, "log", "--no-merges", "-20", "--format=%H", "c1e1351").split("\n").filter((s) => git(ROOT, "rev-list", "--parents", "-n", "1", s).includes(" "));
  const t = performance.now();
  for (const s of shas) assert.equal(cli("measure", "--repo", ROOT, "--base", `${s}^`, "--head", s).status, 0);
  const ms = performance.now() - t;
  assert.ok(ms < 10_000, `${ms} ms`);
});

test("R-X1 to R-X3: the feature stands alone, names no network or model, and adds no dependency", () => {
  const here = join(ROOT, "src/limit");
  const product = readdirSync(here).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
  assert.ok(product.length >= 7);
  for (const f of product) {
    const text = readFileSync(join(here, f), "utf8");
    for (const [, from] of text.matchAll(/\bfrom "([^"]+)"/g)) assert.match(from as string, /^(node:|\.\/)/, f);
    for (const [, late] of text.matchAll(/createRequire\([^)]*\)\(([^)]*)\)/g)) assert.match(late as string, /^"\.\/\w+\.ts"$/, f);
    assert.doesNotMatch(text, /fetch\(|\bhttps?\b|\bnet\b|anthropic|openai|tiktoken|\bimport\(|\brequire\(/, f);
  }
  for (const f of readdirSync(join(ROOT, "src")).filter((x) => x.endsWith(".ts"))) assert.doesNotMatch(readFileSync(join(ROOT, "src", f), "utf8"), /from "[^"]*limit\//, f);
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as Record<string, unknown>;
  for (const k of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) assert.equal(pkg[k], undefined);
});
