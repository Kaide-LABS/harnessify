import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate, RuntimeError } from "../src/evaluator.js";

const num = (value) => ({ type: "num", value });
const str = (value) => ({ type: "str", value });
const id = (name) => ({ type: "ident", name });
const bin = (op, left, right) => ({ type: "binary", op, left, right });
const list = (...items) => ({ type: "list", items });
const call = (callee, ...args) => ({ type: "call", callee, args });
const bad = (ast, env) => assert.throws(() => evaluate(ast, env), (e) => e instanceof RuntimeError && e.name === "RuntimeError");

test("literals and variables", () => {
  assert.equal(evaluate(num(3)), 3);
  assert.equal(evaluate({ type: "null" }), null);
  assert.equal(evaluate(id("x"), { x: 5 }), 5);
  bad(id("nope"));
  bad(id("toString"));
});

test("arithmetic", () => {
  assert.equal(evaluate(bin("+", num(1), num(2))), 3);
  assert.equal(evaluate(bin("%", num(7), num(3))), 1);
  assert.equal(evaluate(bin("**", num(2), num(10))), 1024);
  assert.equal(evaluate(bin("+", str("a"), str("b"))), "ab");
  assert.deepEqual(evaluate(bin("+", list(num(1)), list(num(2)))), [1, 2]);
  bad(bin("+", str("a"), num(1)));
  bad(bin("/", num(1), num(0)));
  bad(bin("%", num(1), num(0)));
  bad(bin("**", num(10), num(400)));
  bad({ type: "unary", op: "-", arg: str("a") });
});

test("comparison and equality", () => {
  assert.equal(evaluate(bin("<", str("a"), str("b"))), true);
  assert.equal(evaluate(bin(">=", num(2), num(2))), true);
  bad(bin("<", num(1), str("a")));
  assert.equal(evaluate(bin("==", list(num(1), list()), list(num(1), list()))), true);
  assert.equal(evaluate(bin("==", num(1), str("1"))), false);
  assert.equal(evaluate(bin("!=", { type: "null" }, num(0))), true);
});

test("truthiness, short-circuit and conditional", () => {
  assert.equal(evaluate({ type: "unary", op: "!", arg: list() }), true);
  assert.equal(evaluate(bin("||", num(0), str("x"))), "x");
  assert.equal(evaluate(bin("&&", num(2), num(3))), 3);
  assert.equal(evaluate(bin("&&", num(0), id("missing"))), 0);
  assert.equal(evaluate(bin("||", num(1), id("missing"))), 1);
  assert.equal(evaluate({ type: "cond", test: str(""), then: id("missing"), else: num(2) }), 2);
});

test("let, closures and recursion", () => {
  const fact = { type: "fn", params: ["n"], body: { type: "cond", test: bin("<=", id("n"), num(1)), then: num(1), else: bin("*", id("n"), call(id("fact"), bin("-", id("n"), num(1)))) } };
  assert.equal(evaluate({ type: "let", name: "fact", value: fact, body: call(id("fact"), num(5)) }), 120);
  const adder = { type: "let", name: "a", value: num(10), body: { type: "fn", params: ["b"], body: bin("+", id("a"), id("b")) } };
  assert.equal(evaluate(adder)(5), 15);
  assert.equal(evaluate({ type: "let", name: "x", value: bin("+", id("x"), num(1)), body: id("x") }, { x: 1 }), 2);
  bad({ type: "let", name: "f", value: { type: "fn", params: ["n"], body: call(id("f"), id("n")) }, body: call(id("f"), num(0)) });
});

test("calls check the callee and the arity", () => {
  bad(call(num(1)));
  const f = { type: "fn", params: ["a"], body: id("a") };
  bad(call(f));
  bad(call(f, num(1), num(2)));
  assert.equal(evaluate(call(id("twice"), num(4)), { twice: (x) => x * 2 }), 8);
});

test("indexing", () => {
  assert.equal(evaluate({ type: "index", target: list(num(1), num(2)), index: num(-1) }), 2);
  assert.equal(evaluate({ type: "index", target: str("abc"), index: num(1) }), "b");
  bad({ type: "index", target: list(num(1)), index: num(1) });
  bad({ type: "index", target: list(num(1)), index: num(0.5) });
  bad({ type: "index", target: num(1), index: num(0) });
});

test("unknown node types are runtime errors, and the env array is not changed", () => {
  bad({ type: "wat" });
  const xs = [1];
  evaluate(call(id("append"), id("xs"), num(2)), { xs });
  assert.deepEqual(xs, [1]);
});
