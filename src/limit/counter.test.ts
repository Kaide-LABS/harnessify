// The unit and the classes: R-U1 to R-U5, R-C1 to R-C4 of docs/writing-limit/SPEC.md section 10.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { classOf, commentLines } from "./classify.ts";
import { units } from "./units.ts";
import { units as oldUnits } from "../../review/writing-limit/lib.mjs";
import { commentLines as referenceComments, units as referenceUnits } from "../../docs/writing-limit/raw/units2.mjs";
import { ROOT, change, random } from "./testkit.ts";

const SOURCES = readdirSync(join(ROOT, "src")).filter((f) => f.endsWith(".ts")).map((f) => readFileSync(join(ROOT, "src", f), "utf8"));
const SENTENCES: [string, number][] = [
  ["// check the user's access rights", 9],
  ["// проверяем права доступа пользователя", 6],
  ["// التحقق من صلاحيات المستخدم", 6],
  ["// 检查用户的访问权限", 7],
  ["// ユーザーのアクセス権を確認する", 10],
  ["// 사용자 접근 권한 확인", 7],
];

test("R-U1: units gives the 22 values of the spec", () => {
  const original = "function pick(items, limit) {\n  const result = [];\n  for (const item of items) {\n    if (item.active) {\n      result.push(item);\n    }\n  }\n  return result.slice(0, limit);\n}";
  const renamed = original.replaceAll("items", "a").replaceAll("limit", "b").replaceAll("result", "r").replaceAll("item", "i").replaceAll("pick", "p");
  const table: [string, number][] = [
    ["", 0], ["a b", 2], ["foo(bar)", 4], ["x=1;", 4], ["a".repeat(16), 1], ["a".repeat(17), 2], ["héllo", 1],
    ...SENTENCES,
    ["const total = price * count;", 7], ["const итог = цена * количество;", 7],
    [original, 49], [original.replace(/\n\s*/g, " "), 49], [renamed, 49], [original.replaceAll("result", "theCollectedActiveItemsSoFar"), 52], [`eval(${JSON.stringify(original)})`, 70],
    ['if (user.active) {\n  label = "on";\n} else {\n  label = "off";\n}', 23], ['label = user.active ? "on" : "off";', 14],
  ];
  assert.equal(table.length, 22);
  for (const [text, n] of table) assert.equal(units(text), n, text);
});

test("R-U2: for ASCII text the unit is that of the earlier analysis; for any text that of the reference version", () => {
  const rnd = random(7);
  for (let i = 0; i < 20_000; i++) {
    const s = String.fromCharCode(...Array.from({ length: rnd(80) }, () => rnd(128)));
    assert.equal(units(s), oldUnits(s));
  }
  const ascii = SOURCES.filter((s) => /^[\x00-\x7f]*$/.test(s));
  assert.ok(ascii.length >= 10);
  for (const s of ascii) assert.equal(units(s), oldUnits(s));
  const letters = [..."aZ_$9 \n(é日本ーกい한😀\u0301\ud800"];
  for (let i = 0; i < 5000; i++) {
    const s = Array.from({ length: rnd(60) }, () => letters[rnd(letters.length)]).join("");
    assert.equal(units(s), referenceUnits(s));
  }
});

test("R-U3: spaces beside a character that is not part of a word never change the units", () => {
  const rnd = random(3);
  const word = /[\p{L}\p{M}\p{N}_$]/u;
  for (let done = 0; done < 2000; ) {
    const chars = [...(SOURCES[rnd(SOURCES.length)] as string)];
    const at = rnd(Math.max(1, chars.length - 400));
    const part = chars.slice(at, at + 400);
    const i = 1 + rnd(part.length - 1);
    const [a, b] = [part[i - 1] as string, part[i] as string];
    if (word.test(a) && word.test(b)) continue;
    const before = units(part.join(""));
    if (/\s/.test(b) && !(word.test(a) && word.test(part[i + 1] ?? ""))) part.splice(i, 1);
    else part.splice(i, 0, [" ", "\n", "\t\t"][rnd(3)] as string);
    assert.equal(units(part.join("")), before);
    done++;
  }
});

test("R-U4: another name of at most 16 characters never changes the units (names that are longer stay as they are: they cost more by rule)", () => {
  const rnd = random(5);
  for (const s of SOURCES) {
    const names = new Map<string, string>();
    const renamed = s.replace(/(?<![\p{L}\p{M}\p{N}_$])[A-Za-z_$][\w$]{0,15}(?![\p{L}\p{M}\p{N}_$])/gu, (n) => names.get(n) ?? (names.set(n, "abcdefghijklmnop".slice(0, 1 + rnd(16))), names.get(n) as string));
    assert.ok(names.size > 10 && renamed !== s);
    assert.equal(units(renamed), units(s));
  }
});

test("R-U5: one sentence costs 6 to 10 units in each of six scripts", () => {
  for (const [s] of SENTENCES) assert.ok(units(s) >= 6 && units(s) <= 10, s);
});

test("R-C1: each rule gives two paths their class and leaves a near miss alone", () => {
  const facts = { existed: true, counted: ["docs/tool.md", "gen"], uncounted: ["legacy/"] };
  const table: [string, string, string, string, string][] = [
    ["code", "docs/tool.md", "gen/a.min.js", "docs/tool.mdx", "docs"], // counted_paths
    ["uncounted", "legacy/a.ts", "legacy/b/c.py", "legacy2/a.ts", "code"],
    ["vendored", "vendor/a.go", "web/node_modules/x/i.js", "vendors/a.go", "code"],
    ["lock", "package-lock.json", "sub/go.sum", "my-package-lock.json", "config"],
    ["generated", "a.min.js", "src/generated/a.ts", "src/degenerated/a.ts", "code"],
    ["docs", "README.md", "sub/LICENSE-MIT", "src/readme.ts", "code"],
    ["test", "src/a.test.ts", "pkg/test_a.py", "src/latest/a.ts", "code"],
    ["data", "a.csv", "x/fixtures/a.ts", "src/fixture-kit.ts", "code"],
    ["config", "tsconfig.json", "x/.eslintrc", "src/Makefile.ts", "code"],
    ["code", "src/a.ts", "main.unknown", "a.yaml", "config"],
  ];
  let n = 0;
  for (const [cls, a, b, miss, other] of table) {
    for (const [path, want] of [[a, cls], [b, cls], [miss, other]] as const) {
      assert.equal(classOf(path, facts), want, path);
      n++;
    }
  }
  assert.equal(n, 30);
});

test("R-C2: unknown files, code under docs/, and files put where they look generated or vendored are code", () => {
  const one = "let a = 1;\n";
  const m = change({}, { "a.wat": one, "docs/x.py": one, "generated/n.ts": one });
  assert.equal(m.files.length, 3);
  for (const f of m.files) assert.equal(f.class, "code", f.path); // 1, 2, 3
  assert.equal(change({}, { "generated/n.ts": one }, { facts: { generated: ["generated"] } }).size.generated.added, 5); // 4
  assert.equal(classOf("vendor/a.go", { written: true }), "code"); // 5
});

test("R-C3: a file with a zero byte near its start, or over 5,000,000 bytes, is binary and has no units", () => {
  const m = change({}, { "a.dat": "let a\0 = 1;\n", "b.ts": "let b = 1;\n".repeat(460_000) });
  assert.equal(m.counted, 0);
  assert.deepEqual(m.size.binary, { files: 2, bytes: 12 + 11 * 460_000 });
  assert.deepEqual(m.notes, ["source-not-counted:a.dat", "source-not-counted:b.ts"]);
  assert.equal(change({}, { "a.ts": `${"let b = 1;\n".repeat(800)}\0` }).counted, 4001);
});

/** `#` marks a line that is wholly comment. */
const flags = (path: string, marked: string): void => {
  const rows = marked.split("\n").map((r) => [r[0] === "#", r.slice(2)] as const);
  assert.deepEqual(commentLines(path, rows.map((r) => r[1])), rows.map((r) => r[0]), path);
};
test("R-C4: lines that are wholly comment are found in every family", () => {
  const py = '#!/usr/bin/env python\n"""Module text.\nSecond line."""\nimport os  # trailing comment is code\n# a full-line comment\nx = 1\n';
  assert.deepEqual(commentLines("a.py", py.split("\n")), [false, true, true, false, true, false, false]);
  const js = "/* head\n * more\n */\nconst a = 1; // trailing\n// full line\n";
  assert.deepEqual(commentLines("a.ts", js.split("\n")), [true, true, true, false, true, false]);
  flags("a.go", "# // x\n. a := 1 // y\n# /* z */\n# /* open\n# still\n# */\n. b := 2");
  flags("a.py", "# # x\n. a = 1\n# '''doc\n# more\n# '''\n. b = 2");
  flags("a.rb", ". #!/usr/bin/ruby\n# # x\n. a = 1 # y\n. =begin");
  flags("Dockerfile", "# # x\n. FROM a");
  flags("a.sql", "# -- x\n. select 1 -- y");
  flags("a.html", "# <!-- x\n# y\n# -->\n. <p>z</p>\n# <!-- one -->");
  flags("a.wat", ". // x\n. # y");
  // On real files with neither a string block nor code beside a comment, this is the reference version.
  for (const s of SOURCES.filter((t) => !/\*\/[ \t]*\S/.test(t))) assert.deepEqual(commentLines("a.ts", s.split("\n")), referenceComments("a.ts", s));
});

test("comments: code beside a comment block is code, and the end of a long Python string does not start a comment", () => {
  flags("a.ts", '. /** @type {X} */ const a = f();\n# /* a */ /* b */ // c\n# /* open\n. */ run();\n. "/*";\n. next();');
  flags("a.py", '. SQL = """\n. select 1\n. # not a comment\n. """\n. def f():\n#     """doc"""\n#     """more\n#     text"""\n.     return "it\'s" + \'"""\'\n. x = 1');
});
