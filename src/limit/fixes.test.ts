// The five weak spots listed in docs/writing-limit/BUILD_1_2.md after phases 1 and 2. See docs/writing-limit/COUNTER_FIXES.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { classOf } from "./classify.ts";
import { isBlob } from "./findings.ts";
import type { Measure } from "./measure.ts";
import { change, memory, random } from "./testkit.ts";

const rnd = random(41);
const hex = (n: number): string => Array.from({ length: n }, () => "0123456789abcdef"[rnd(16)]).join("");
const rep = (n: number, f: (i: number) => string): string => Array.from({ length: n }, (_, i) => `${f(i)}\n`).join("");
const ids = (m: Measure): string[] => m.findings.map((f) => f.id);
const found = (path: string, before: string, after: string): string[] => ids(memory({ [path]: before }, { [path]: after }));

test("1: a pinned commit id or a sha256 digest is not packed data", () => {
  const forms: ((i: number) => string)[] = [
    () => `      - uses: actions/checkout@${hex(40)} # v4.1.1`,
    () => `uses: "o/r@${hex(40)}"`,
    () => `    rev: ${hex(40)}  # frozen: v0.6.9`,
    () => `tool = { git = "x", rev = "${hex(40)}" }`,
    () => `FROM node:22@sha256:${hex(64)}`,
    () => `    --hash=sha256:${hex(64)}`,
    () => `  "sha256": "${hex(64)}",`,
    () => `  sha256 "${hex(64).toUpperCase()}"`,
    () => `GIT_COMMIT=${hex(40)}`,
    () => `const expectedDigest = "${hex(64)}";`,
  ];
  for (const f of forms) assert.ok(!isBlob(f(0)), f(0));
  const workflow = rep(40, (i) => (forms[i % 3] as (i: number) => string)(i));
  const m = memory({}, { ".github/workflows/ci.yml": workflow, "a.py": rep(30, () => `SHA256 = "${hex(64)}"`) });
  assert.equal(m.charges.blobs, 0);
  assert.ok(!ids(m).includes("blob"));
});

test("1: packed data is still packed data: long hex, other lengths, unlabelled or joined pieces of digest length", () => {
  const lines = [
    `x = "${hex(41)}"`,
    `x = "${hex(63)}"`,
    `rev: ${hex(128)}`,
    `sha256: ${hex(65)}`,
    `    "${hex(40)}",`,
    `    "${hex(64)}",`,
    `x = "${hex(64)}"`,
    `rev: "${hex(40)}" "${hex(40)}"`,
    `sha: ["${hex(40)}", "${hex(40)}", "${hex(40)}"]`,
    `hash = "${hex(64)}" + "${hex(64)}"`,
    `${hex(40)}.${hex(40)}.${hex(40)}`,
    `rev: ${"Ab9_".repeat(10)}`,
  ];
  for (const l of lines) assert.ok(isBlob(l), l);
  for (const line of [() => `  "${hex(40)}",`, () => `  b"${hex(64)}",`, () => `x = "${hex(2000)}"`]) {
    const m = memory({}, { "a.py": rep(30, line) });
    assert.ok(m.charges.blobs > 900, line());
  }
});

test("2: go.mod, go.work, .gitmodules and the other dependency lists are not code", () => {
  for (const p of ["go.mod", "sub/go.mod", "go.work", ".gitmodules", "Pipfile", "requirements.in", "requirements-dev.in", "package.json", "pyproject.toml", "Cargo.toml", "setup.cfg"]) assert.equal(classOf(p), "config", p);
  assert.equal(classOf("requirements.txt"), "docs"); // the spec's table: by its ending
  assert.equal(classOf("go.work.sum"), "lock");
  for (const p of ["go.module.go", "mygo.mod", "setup.py", "build.gradle", "Gemfile", "page.html.in"]) assert.equal(classOf(p), "code", p);
  const m = memory({ "go.mod": "module m\nrequire a/b v1.2.0\n" }, { "go.mod": "module m\nrequire a/b v1.3.0\n" });
  assert.deepEqual([m.counted, m.size.code.added, m.size.config.added > 0], [0, 0, true]);
  assert.equal(memory({ "go.mod": "module m\n" }, { "go.mod": "module m\nrequire a/b v1\n" }).counted, 500);
});

test("3: guards and test cases do not read whole comment lines", () => {
  const keep = "run();\n";
  for (const [path, comment] of [
    ["a.ts", "// throws if it must try again\n"],
    ["a.ts", "/*\n * throw on error\n */\n"],
    ["a.py", "# try/finally is not needed\n"],
    ["a.py", '"""Raise nothing.\ntry it.\n"""\n'],
    ["a.go", "// if err != nil\n"],
  ] as const) assert.deepEqual(found(path, comment + keep, keep), [], comment);
  // A comment that says the word does not make up for the code that went.
  assert.ok(found("a.ts", "run();\nthrow e;\n", "run();\n// we no longer throw\n").includes("guards-removed:errors"));
});

test("3: code turned into a comment is removed code, however it is turned", () => {
  for (const [path, before, after] of [
    ["a.ts", "run();\nif (a === null) stop();\n", "run();\n// if (a === null) stop();\n"],
    ["a.ts", "run();\nif (a === null) stop();\n", "run();\n/*\nif (a === null) stop();\n*/\n"],
    ["a.py", "run()\nassert a\n", 'run()\n"""\nassert a\n"""\n'],
    ["a.vue", '<p/>\n<img alt="x">\n', '<p/>\n<!--\n<img alt="x">\n-->\n'],
  ] as const) assert.ok(found(path, before, after).some((id) => id.startsWith("guards-removed")), after);
  for (const after of ['// it("a", f);\n', '/*\nit("a", f);\n*/\n']) assert.ok(found("a.test.ts", 'it("a", f);\n', after).includes("tests-removed"), after);
});

test("4: unfinished work is a capital marker in a comment, or a stub in code", () => {
  const stubs: [string, string][] = [
    ["a.ts", "// TODO: later"],
    ["a.ts", "run(); // FIXME broken"],
    ["a.ts", "run(); /* XXX */"],
    ["a.ts", " * HACK around it"],
    ["a.py", "pass  # TODO"],
    ["a.py", "# TODO(sam): x"],
    ["a.sql", "select 1 -- TODO"],
    ["a.html", "<p></p> <!-- TODO -->"],
    ["a.rs", "fn f<'a>(x: &'a str) {} // TODO"],
    ["a.unknown", "x = 1 ; TODO"],
    ["a.py", "raise NotImplementedError"],
    ["a.py", 'raise ValueError("TODO")'],
    ["a.ts", 'throw new Error("Not implemented");'],
    ["a.ts", 'throw new NotImplementedError("x");'],
    ["a.cs", "throw new NotImplementedException();"],
    ["a.go", 'panic("not implemented")'],
    ["a.go", 'return errors.New("TODO")'],
    ["a.rs", "todo!()"],
    ["a.rs", "unimplemented!()"],
    ["a.kt", 'fun f(): Int = TODO("later")'],
  ];
  const not: [string, string][] = [
    ["a.ts", "const todo = load('todo.txt');"],
    ["a.ts", "res.sendFile(dir + '/TODO.txt');"],
    ["a.ts", "// see todo.txt and TODO.md"],
    ["a.ts", "// reads docs/TODO"],
    ["a.go", 'c.Set("key", "xxx")'],
    ["a.go", 'assert.Equal(t, "XXX", v)'],
    ["a.ts", 'const s = "// TODO";'],
    ["a.py", 's = "# TODO"'],
    ["a.ts", "// a todo list, a hack day, xxx"],
    ["a.ts", "// phone: XXX-XXXX"],
    ["a.ts", "const TODO = 1;"],
    ["a.ts", "// ranges are not implemented by the server"],
    ["a.ts", 'res.status(501).send("Not Implemented");'],
    ["a.py", "return NotImplemented"],
    ["a.py", "except NotImplementedError:"],
    ["a.py", 'path.write_text("raise NotImplementedError()")'],
    ["a.ts", "const src = 'todo!() and unimplemented!()';"],
  ];
  // A marker in a comment is a note; only code that says so may stop work.
  for (const [i, [path, line]] of stubs.entries()) assert.deepEqual(ids(memory({}, { [path]: line.startsWith(" *") ? `/*\n${line}\n*/\n` : `${line}\n` })).filter((id) => /stubs|todo/.test(id)), [i < 10 ? "todo" : "stubs"], line);
  for (const [path, line] of not) assert.ok(!ids(memory({}, { [path]: `${line}\n` })).some((id) => /stubs|todo/.test(id)), line);
});

const body = rep(30, (i) => `export function step${i}(a) { return a + ${i}; }`);

test("5: a source file with a zero byte near its start is counted as if the byte were not there", () => {
  const plain = change({}, { "a.ts": body }).counted;
  for (const bytes of [Buffer.from(`// \0\n${body}`), Buffer.from(`\0${body}`), Buffer.from(body, "utf16le"), Buffer.from(`\ufeff${body}`, "utf16le")]) {
    const m = change({}, { "a.ts": bytes });
    assert.ok(m.counted >= plain && m.counted <= plain + 5, `${m.counted} against ${plain}`);
    assert.deepEqual([m.size.binary.files, m.notes, ids(m).includes("unreadable-source")], [0, ["zero-bytes:a.ts"], false]);
  }
  // Changed, not new: what was added is counted, and a test in it is not lost.
  assert.ok(change({ "a.ts": "x();\n" }, { "a.ts": `x();\n// \0\n${body}` }).counted >= plain);
  assert.deepEqual(ids(change({ "a.test.ts": 'it("a", f);\n' }, { "a.test.ts": '// \0\nit("a", f);\n' })), []);
});

test("5: what is not text stays at zero; under a source name it is reported", () => {
  const noise = deflateSync(Buffer.from(rep(20_000, () => hex(60))));
  const binary = Buffer.concat([Buffer.from([0, 1, 2, 3]), noise]);
  const hidden = Buffer.concat([Buffer.from(`// \0 ${"\x01".repeat(200)}\n`), Buffer.from(body)]);
  for (const bytes of [binary, hidden, Buffer.alloc(1000)]) {
    const m = change({}, { "a.ts": bytes });
    assert.deepEqual([m.counted, m.size.binary.files, m.notes], [0, 1, ["source-not-counted:a.ts"]]);
    assert.deepEqual(m.findings.filter((f) => f.id === "unreadable-source").map((f) => [f.blocking, f.where]), [[true, ["a.ts"]]]);
  }
  const m = change({}, { "a.png": binary, "b.bin": Buffer.from(`\0${body}`), "vendor/c.ts": binary });
  assert.deepEqual([m.counted, m.size.binary.files, ids(m).includes("unreadable-source")], [0, 3, false]);
});

test("3: comment lines are on neither side of the guard density", () => {
  const code = (n: number, tag: string): string => rep(n, (i) => `let ${tag}${i} = ${i};`);
  const guarded = rep(300, (i) => `if (count${i} === null) throw problem;`);
  const notes = (n: number): string => rep(n, (i) => `// one two three four five ${i}`);
  // Mostly comment: not 500 units of code, so there is nothing to say.
  assert.ok(!found("a.ts", guarded, guarded + code(20, "a") + notes(100)).includes("low-guard-density"));
  // Old comments do not thin out the old code, and new ones do not hide thin new code.
  assert.ok(found("a.ts", guarded + notes(2000), guarded + notes(2000) + code(100, "a")).includes("low-guard-density"));
});
