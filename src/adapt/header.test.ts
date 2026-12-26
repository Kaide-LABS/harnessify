import assert from "node:assert/strict";
import { test } from "node:test";
import { HeaderDoubt, parseHeader, splitHeader } from "./header.ts";

const plainOf = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

test("header: the forms real skills use", () => {
  const h = parseHeader(`name: a-skill   # a comment
description: "Use when: the user asks # not a comment"
when_to_use: Use this when: something happens
long: >-
  one
  two

  three
literal: |
  a: 1
    b
folded plain: first
  second
allowed-tools: [Read, "Bash(git *)", 'it''s']
paths:
- a
- b
metadata: {x: {y: 1}, z: [1, 2]}
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: 'echo "hi" # kept'
        - {type: command, command: "x\\ny"}
empty:
`);
  assert.deepEqual(plainOf(h), {
    name: "a-skill", description: "Use when: the user asks # not a comment", when_to_use: "Use this when: something happens", long: "one two\nthree", literal: "a: 1\n  b", "folded plain": "first second",
    "allowed-tools": ["Read", "Bash(git *)", "it's"], paths: ["a", "b"], metadata: { x: { y: "1" }, z: ["1", "2"] },
    hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: 'echo "hi" # kept' }, { type: "command", command: "x\ny" }] }] }, empty: null,
  });
});

test("header: brackets and quotes over several lines", () => {
  assert.deepEqual(plainOf(parseHeader('hooks: {\n  Stop: [{hooks: [\n   {type: command, command: "a\n     b"}]}]\n  }\nname: x')), { hooks: { Stop: [{ hooks: [{ type: "command", command: "a b" }] }] }, name: "x" });
});

test("header: whatever is not understood is a doubt, never a guess", () => {
  for (const bad of ["a: &x 1\nb: *x", "<<: 1", "a: !!str x", "a: 1\na: 2", "a:\n\tb: 1", "? a\n: b", "a: 1\n---\nb: 2", "a: 1\n...\nb: 2", 'a: "open', "a: [1, 2", "a: 1\n   b: 2", "just words", "- a\n- b", 'a: "x" y', 'a: "\\q"', "%YAML 1.2", `a: ${"[".repeat(100)}${"]".repeat(100)}`, Array.from({ length: 60 }, (_, i) => `${" ".repeat(i)}k:`).join("\n"), "x".repeat(70_000)])
    assert.throws(() => parseHeader(bad), HeaderDoubt, JSON.stringify(bad.slice(0, 60)));
  assert.throws(() => splitHeader("---\nname: x\n"), HeaderDoubt);
  assert.equal(splitHeader("no header\n---\na: 1\n---\n"), null);
  assert.equal(splitHeader("\uFEFF---\r\nname: x\r\n---\r\nbody")?.header, "name: x\n");
});

test("header: odd key names do no harm", () => {
  const h = parseHeader("__proto__: x\nconstructor: y");
  assert.equal(h["__proto__"], "x");
  assert.equal(({} as Record<string, unknown>).x, undefined);
});

test("header: random text never hangs and only ever throws a doubt", () => {
  let seed = 7;
  const rnd = (n: number): number => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  const bits = ["a: ", "- ", "\n", "  ", '"', "'", "[", "]", "{", "}", ",", ": ", "#", "|", ">", "x", "\\", "hooks:", "\t", "é"];
  for (let i = 0; i < 20_000; i++) {
    const s = Array.from({ length: rnd(25) }, () => bits[rnd(bits.length)]).join("");
    try {
      parseHeader(s);
    } catch (e) {
      assert.ok(e instanceof HeaderDoubt, `${JSON.stringify(s)} ${String(e)}`);
    }
  }
});
