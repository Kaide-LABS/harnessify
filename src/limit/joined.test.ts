// What was decided when phases 1 and 2 were joined with phases 3 and 4. See docs/writing-limit/JOINED_1_4.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { isReference, judge, plan } from "./budget.ts";
import type { Count } from "./budget.ts";
import { weigh } from "./measure.ts";
import { DEFAULTS, newTask } from "./state.ts";
import { change, desk, git, memory, put, tmp } from "./testkit.ts";

const posix = process.platform !== "win32";
const code = "f(1);\n"; // 5 units
const blocking = (before: Record<string, string>, after: Record<string, string>): [string, number][] => memory(before, after).findings.filter((f) => f.blocking).map((f) => [f.id, f.count]);

test("a finding marked once is sent back and then answered; one marked always is named as unresolved in the last line", () => {
  const count = (path: string, old: string, now: string): Count => ({ ...weigh({ changes: [{ path, old: { text: old, bytes: 1 }, now: { text: now, bytes: 1 } }], notes: [] }), notes: [], at: "" });
  const once = count("a.test.ts", "it('a');\n", "");
  const always = count("a.ts", "", "f();\ntodo!();\n");
  for (const [c, id, notes, says] of [[once, "tests-removed", [], /Refusals 0\. Sent back once\. Findings: tests-removed\.$/], [always, "stubs", ["findings-open"], / Unresolved: 1 TODO or stub line \(a\.ts:2\)\. Findings: stubs\.$/]] as const) {
    const t = newTask("t", DEFAULTS);
    plan(t, 1000, "feature", "agent");
    const first = judge(t, c, false);
    assert.deepEqual([first.verdict, first.reasons], ["send_back", [id]]);
    for (const final of [false, true]) {
      const v = judge(t, c, final);
      assert.deepEqual([v.verdict, v.notes], ["accept", notes]);
      assert.match(v.summary, says);
    }
  }
});

test("unfinished code stops work in the product only; in tests and in abstract classes of Python it is a note", () => {
  assert.deepEqual(blocking({}, { "a.ts": "todo!();\n" }), [["stubs", 1]]);
  const inTest = memory({}, { "a.test.ts": "todo!();\n" });
  assert.deepEqual(inTest.findings.map((f) => [f.id, f.blocking]), [["todo", false]]);
  const method = (n: number): string => `    def m${n}(self):\n        raise NotImplementedError\n`;
  for (const head of ["class A(ABC):", "class A(abc.ABC, B):", "class A(metaclass=ABCMeta):"]) assert.deepEqual(blocking({}, { "a.py": `${head}\n${method(1)}\n${method(2)}` }), [], head);
  // Only inside the class, and only there.
  assert.deepEqual(blocking({}, { "a.py": `class A(ABC):\n${method(1)}\nclass B(A):\n${method(2)}\ndef f():\n    raise NotImplementedError("x")\n` }), [["stubs", 2]]);
  assert.deepEqual(blocking({}, { "a.py": `class ABCs(Letters):\n${method(1)}` }), [["stubs", 1]]);
});

test("a test file that cannot be read is a note, a source file that cannot be read stops work", () => {
  const m = change({}, { "a.test.ts": Buffer.alloc(100), "b.ts": Buffer.alloc(100) });
  assert.deepEqual(m.findings.map((f) => [f.id, f.where]), [["unreadable-source", ["b.ts"]]]);
  assert.deepEqual(m.notes, ["source-not-counted:a.test.ts", "source-not-counted:b.ts"]);
});

test("every task gets its budget, until someone sets a reference rate", () => {
  for (let i = 1; i <= 60; i++) assert.ok(!isReference(i, 0, DEFAULTS.reference_rate));
});

test("a new link that leads out of the folder is named to the person, and one that was there is not", { skip: !posix }, () => {
  const out = join(tmp(), "x.ts");
  writeFileSync(out, code);
  for (const files of [{ "a.ts": code }, null]) {
    const d = desk(files, { mode: "show" });
    symlinkSync(out, join(d.dir, "old.ts"));
    d.json("start", "--task", "t");
    symlinkSync(out, join(d.dir, "new.ts"));
    symlinkSync("a.ts", join(d.dir, "inside.ts"));
    const m = d.json("status", "--json");
    assert.deepEqual([m.counted, m.notes], [0, ["link-outside:new.ts"]]);
    assert.match(m.summary, /new\.ts leads out of this folder; what it leads to is not in this size\./);
    // A link that becomes a file is code, also when it was there at the start.
    rmSync(join(d.dir, "old.ts"));
    put(d.dir, { "old.ts": code });
    assert.equal(d.json("close").counted, 5);
  }
});

/** A git that does its work but for one command, which it answers as told. It lies outside the measured folder, as a real one does. */
function faulty(command: string, answer: string): string {
  const bin = tmp();
  writeFileSync(join(bin, "git"), `#!/bin/sh\nPATH="$REAL_PATH"\nfor a in "$@"; do\n  if [ "$a" = "${command}" ]; then ${answer}; fi\ndone\nexec git "$@"\n`);
  chmodSync(join(bin, "git"), 0o755);
  return bin;
}

test("a git that fails or is stopped is an error; it is never read as no repository or as no filters", { skip: !posix }, () => {
  const refused = "echo \"fatal: detected dubious ownership in repository\" >&2; exit 128";
  for (const answer of [refused, "kill -9 $$", "exit 1"]) {
    const d = desk({ "a.ts": code }, { mode: "show" });
    const PATH = process.env.PATH as string;
    Object.assign(d.env, { REAL_PATH: PATH, PATH: [faulty("rev-parse", answer), PATH].join(delimiter) });
    const r = d.run("start", "--task", "t");
    assert.deepEqual([r.status, r.stdout], [2, ""], r.stderr);
    assert.match(r.stderr, /^hfy-limit: git rev-parse failed/);
  }
  for (const answer of [refused, "kill -9 $$"]) {
    const d = desk({ "a.ts": code }, { mode: "show" });
    d.json("start", "--task", "t");
    // The filter would run if the failed look at the settings passed for "none is set".
    const mark = join(tmp(), "ran");
    git(d.dir, "config", "filter.f.clean", `touch "${mark}"; cat`);
    put(d.dir, { ".gitattributes": "*.ts filter=f\n", "a.ts": "g(1);\n" });
    const PATH = process.env.PATH as string;
    Object.assign(d.env, { REAL_PATH: PATH, PATH: [faulty("config", answer), PATH].join(delimiter) });
    const r = d.run("status");
    assert.deepEqual([r.status, r.stdout, /^hfy-limit: git config failed/.test(r.stderr)], [2, "", true], r.stderr);
  }
});

test("a plain folder needs no git at all, and a repository without one is an error", () => {
  const PATH = tmp();
  const plain = desk(null, { mode: "show" });
  plain.env.PATH = PATH;
  plain.env.Path = PATH;
  plain.json("start", "--task", "t");
  put(plain.dir, { "a.ts": code });
  assert.equal(plain.json("close").counted, 5);
  const d = desk({ "a.ts": code }, { mode: "show" });
  d.env.PATH = PATH;
  d.env.Path = PATH;
  assert.match(d.run("start", "--task", "t").stderr, /git was not found/);
});
