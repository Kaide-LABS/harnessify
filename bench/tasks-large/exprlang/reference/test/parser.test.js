import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, ParseError } from "../src/parser.js";
import { tokenize } from "../src/lexer.js";

const num = (value) => ({ type: "num", value });
const id = (name) => ({ type: "ident", name });
const bin = (op, left, right) => ({ type: "binary", op, left, right });

test("tokenize reports positions and ends with eof", () => {
  const t = tokenize('let x = "a" # note');
  assert.deepEqual(t.map((x) => [x.type, x.value, x.position]), [["kw", "let", 0], ["ident", "x", 4], ["op", "=", 6], ["str", "a", 8], ["eof", "", 18]]);
});

test("literals", () => {
  assert.deepEqual(parse("12.5"), num(12.5));
  assert.deepEqual(parse('"a\\n\\"b\\\\"'), { type: "str", value: 'a\n"b\\' });
  assert.deepEqual(parse("true"), { type: "bool", value: true });
  assert.deepEqual(parse("null"), { type: "null" });
  assert.deepEqual(parse("x_1"), id("x_1"));
});

test("precedence and associativity", () => {
  assert.deepEqual(parse("1 + 2 * 3"), bin("+", num(1), bin("*", num(2), num(3))));
  assert.deepEqual(parse("1 - 2 - 3"), bin("-", bin("-", num(1), num(2)), num(3)));
  assert.deepEqual(parse("2 ** 3 ** 2"), bin("**", num(2), bin("**", num(3), num(2))));
  assert.deepEqual(parse("-2 ** 2"), { type: "unary", op: "-", arg: bin("**", num(2), num(2)) });
  assert.deepEqual(parse("2 ** -1"), bin("**", num(2), { type: "unary", op: "-", arg: num(1) }));
  assert.deepEqual(parse("a || b && c"), bin("||", id("a"), bin("&&", id("b"), id("c"))));
  assert.deepEqual(parse("a == b < c"), bin("==", id("a"), bin("<", id("b"), id("c"))));
  assert.deepEqual(parse("(1 + 2) * 3"), bin("*", bin("+", num(1), num(2)), num(3)));
  assert.deepEqual(parse("!!a"), { type: "unary", op: "!", arg: { type: "unary", op: "!", arg: id("a") } });
});

test("conditional, let and fn", () => {
  assert.deepEqual(parse("a ? 1 : b ? 2 : 3"), { type: "cond", test: id("a"), then: num(1), else: { type: "cond", test: id("b"), then: num(2), else: num(3) } });
  assert.deepEqual(parse("let x = 1 in x"), { type: "let", name: "x", value: num(1), body: id("x") });
  assert.deepEqual(parse("fn(a, b) => a"), { type: "fn", params: ["a", "b"], body: id("a") });
  assert.deepEqual(parse("fn() => 1"), { type: "fn", params: [], body: num(1) });
});

test("calls, indexing and lists chain left to right", () => {
  assert.deepEqual(parse("f(1)(2)[0]"), { type: "index", target: { type: "call", callee: { type: "call", callee: id("f"), args: [num(1)] }, args: [num(2)] }, index: num(0) });
  assert.deepEqual(parse("[1, [2]]"), { type: "list", items: [num(1), { type: "list", items: [num(2)] }] });
  assert.deepEqual(parse("[]"), { type: "list", items: [] });
});

test("comments and whitespace", () => {
  assert.deepEqual(parse("# lead\n 1 # tail\r\n + 2"), bin("+", num(1), num(2)));
});

test("errors carry the position of the offending token", () => {
  const at = (src) => {
    try {
      parse(src);
    } catch (e) {
      assert.ok(e instanceof ParseError);
      assert.equal(e.name, "ParseError");
      return e.position;
    }
    assert.fail(`no error for ${src}`);
  };
  assert.equal(at(""), 0);
  assert.equal(at("1 + @"), 4);
  assert.equal(at("1 +"), 3);
  assert.equal(at("(1 + 2"), 6);
  assert.equal(at("1 2"), 2);
  assert.equal(at('"abc'), 0);
  assert.equal(at('"a\\q"'), 2);
  assert.equal(at("[1, 2,]"), 6);
  assert.equal(at("let in = 1 in 2"), 4);
  assert.equal(at("1 + let x = 1 in x"), 4);
  assert.equal(at("a & b"), 2);
  assert.equal(at("a ? b"), 5);
});
