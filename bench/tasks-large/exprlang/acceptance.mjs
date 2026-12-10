import { assert, runChecks } from "../../lib/accept-kit.mjs";

// AST builders (the interface in the goal)
const N = (value) => ({ type: "num", value });
const S = (value) => ({ type: "str", value });
const B = (value) => ({ type: "bool", value });
const NULL = { type: "null" };
const I = (name) => ({ type: "ident", name });
const U = (op, arg) => ({ type: "unary", op, arg });
const BIN = (op, left, right) => ({ type: "binary", op, left, right });
const COND = (test, then, els) => ({ type: "cond", test, then, else: els });
const LET = (name, value, body) => ({ type: "let", name, value, body });
const FN = (params, body) => ({ type: "fn", params, body });
const CALL = (callee, ...args) => ({ type: "call", callee, args });
const LIST = (...items) => ({ type: "list", items });
const IDX = (target, index) => ({ type: "index", target, index });

const parseOf = async (l) => (await l("src/parser.js")).parse;
const evalOf = async (l) => (await l("src/evaluator.js")).evaluate;
const ast = async (l, src) => (await parseOf(l))(src);
const ev = async (l, node, env) => (await evalOf(l))(node, env);
const run = async (l, src, env) => (await evalOf(l))((await parseOf(l))(src), env);
const named = (name, extra = () => true) => (e) => e instanceof Error && e.name === name && extra(e);

async function parseFails(l, src, position) {
  const parse = await parseOf(l);
  assert.throws(() => parse(src), named("ParseError", (e) => e.position === position), `${JSON.stringify(src)} should fail at ${position}`);
}
async function rtFails(l, node, env) {
  const evaluate = await evalOf(l);
  assert.throws(() => evaluate(node, env), named("RuntimeError"));
}
const inc = (x) => x + 1;
const sq = FN(["x"], BIN("*", I("x"), I("x")));

await runChecks([
  // ---- part A: parser
  ["parse: number, string, boolean and null literals", async (l) => {
    assert.deepEqual(await ast(l, "12"), N(12));
    assert.deepEqual(await ast(l, "12.5"), N(12.5));
    assert.deepEqual(await ast(l, '"a\\n\\t\\\\\\"b"'), S('a\n\t\\"b'));
    assert.deepEqual(await ast(l, '""'), S(""));
    assert.deepEqual(await ast(l, "true"), B(true));
    assert.deepEqual(await ast(l, "false"), B(false));
    assert.deepEqual(await ast(l, "null"), NULL);
  }],
  ["parse: identifiers", async (l) => {
    assert.deepEqual(await ast(l, "x"), I("x"));
    assert.deepEqual(await ast(l, "_a1B2"), I("_a1B2"));
    assert.deepEqual(await ast(l, "letter"), I("letter"));
  }],
  ["parse: arithmetic precedence and left associativity", async (l) => {
    assert.deepEqual(await ast(l, "1 + 2 * 3"), BIN("+", N(1), BIN("*", N(2), N(3))));
    assert.deepEqual(await ast(l, "1 * 2 + 3"), BIN("+", BIN("*", N(1), N(2)), N(3)));
    assert.deepEqual(await ast(l, "8 - 3 - 2"), BIN("-", BIN("-", N(8), N(3)), N(2)));
    assert.deepEqual(await ast(l, "8 / 4 % 3"), BIN("%", BIN("/", N(8), N(4)), N(3)));
    assert.deepEqual(await ast(l, "(1 + 2) * 3"), BIN("*", BIN("+", N(1), N(2)), N(3)));
  }],
  ["parse: ** is right associative and interacts with unary operators", async (l) => {
    assert.deepEqual(await ast(l, "2 ** 3 ** 2"), BIN("**", N(2), BIN("**", N(3), N(2))));
    assert.deepEqual(await ast(l, "-2 ** 2"), U("-", BIN("**", N(2), N(2))));
    assert.deepEqual(await ast(l, "2 ** -1"), BIN("**", N(2), U("-", N(1))));
    assert.deepEqual(await ast(l, "2 * 3 ** 2"), BIN("*", N(2), BIN("**", N(3), N(2))));
  }],
  ["parse: unary operators nest and are not folded", async (l) => {
    assert.deepEqual(await ast(l, "-5"), U("-", N(5)));
    assert.deepEqual(await ast(l, "!!a"), U("!", U("!", I("a"))));
    assert.deepEqual(await ast(l, "- -a"), U("-", U("-", I("a"))));
    assert.deepEqual(await ast(l, "-a * b"), BIN("*", U("-", I("a")), I("b")));
  }],
  ["parse: logical, equality and comparison precedence", async (l) => {
    assert.deepEqual(await ast(l, "a || b && c"), BIN("||", I("a"), BIN("&&", I("b"), I("c"))));
    assert.deepEqual(await ast(l, "a && b || c"), BIN("||", BIN("&&", I("a"), I("b")), I("c")));
    assert.deepEqual(await ast(l, "a == b < c"), BIN("==", I("a"), BIN("<", I("b"), I("c"))));
    assert.deepEqual(await ast(l, "a + b >= c - d"), BIN(">=", BIN("+", I("a"), I("b")), BIN("-", I("c"), I("d"))));
    assert.deepEqual(await ast(l, "a != b != c"), BIN("!=", BIN("!=", I("a"), I("b")), I("c")));
  }],
  ["parse: conditional is right associative and loosest", async (l) => {
    assert.deepEqual(await ast(l, "a ? 1 : b ? 2 : 3"), COND(I("a"), N(1), COND(I("b"), N(2), N(3))));
    assert.deepEqual(await ast(l, "a || b ? c : d"), COND(BIN("||", I("a"), I("b")), I("c"), I("d")));
    assert.deepEqual(await ast(l, "a ? b ? 1 : 2 : 3"), COND(I("a"), COND(I("b"), N(1), N(2)), N(3)));
  }],
  ["parse: let", async (l) => {
    assert.deepEqual(await ast(l, "let x = 1 in x"), LET("x", N(1), I("x")));
    assert.deepEqual(await ast(l, "let x = 1 in x + 2"), LET("x", N(1), BIN("+", I("x"), N(2))));
    assert.deepEqual(await ast(l, "let a = let b = 1 in b in a"), LET("a", LET("b", N(1), I("b")), I("a")));
    assert.deepEqual(await ast(l, "(let x = 1 in x) + 2"), BIN("+", LET("x", N(1), I("x")), N(2)));
    assert.deepEqual(await ast(l, "c ? let x = 1 in x : 2"), COND(I("c"), LET("x", N(1), I("x")), N(2)));
  }],
  ["parse: fn", async (l) => {
    assert.deepEqual(await ast(l, "fn() => 1"), FN([], N(1)));
    assert.deepEqual(await ast(l, "fn(a, b) => a + b"), FN(["a", "b"], BIN("+", I("a"), I("b"))));
    assert.deepEqual(await ast(l, "fn(a) => fn(b) => a"), FN(["a"], FN(["b"], I("a"))));
    assert.deepEqual(await ast(l, "f(fn(x) => x, 2)"), CALL(I("f"), FN(["x"], I("x")), N(2)));
  }],
  ["parse: calls and indexing chain left to right", async (l) => {
    assert.deepEqual(await ast(l, "f()"), CALL(I("f")));
    assert.deepEqual(await ast(l, "f(1, 2)"), CALL(I("f"), N(1), N(2)));
    assert.deepEqual(await ast(l, "f(1)(2)[0]"), IDX(CALL(CALL(I("f"), N(1)), N(2)), N(0)));
    assert.deepEqual(await ast(l, "xs[i + 1]"), IDX(I("xs"), BIN("+", I("i"), N(1))));
    assert.deepEqual(await ast(l, "-xs[0]"), U("-", IDX(I("xs"), N(0))));
    assert.deepEqual(await ast(l, "[1][0]"), IDX(LIST(N(1)), N(0)));
  }],
  ["parse: list literals", async (l) => {
    assert.deepEqual(await ast(l, "[]"), LIST());
    assert.deepEqual(await ast(l, "[1, [2, 3], f(4)]"), LIST(N(1), LIST(N(2), N(3)), CALL(I("f"), N(4))));
  }],
  ["parse: comments and whitespace", async (l) => {
    assert.deepEqual(await ast(l, "# lead\n 1 # tail\r\n\t+ 2 # end"), BIN("+", N(1), N(2)));
    assert.deepEqual(await ast(l, '"# not a comment"'), S("# not a comment"));
  }],
  ["parse: empty source and an unexpected character are ParseErrors with positions", async (l) => {
    await parseFails(l, "", 0);
    await parseFails(l, "  # only a comment", 18);
    await parseFails(l, "1 + @", 4);
    await parseFails(l, "a & b", 2);
  }],
  ["parse: input that ends too early fails at the end of the source", async (l) => {
    await parseFails(l, "1 +", 3);
    await parseFails(l, "(1 + 2", 6);
    await parseFails(l, "f(1, 2", 6);
    await parseFails(l, "a ? b", 5);
  }],
  ["parse: leftover tokens and trailing commas fail", async (l) => {
    await parseFails(l, "1 2", 2);
    await parseFails(l, "1 )", 2);
    await parseFails(l, "[1, 2,]", 6);
    await parseFails(l, "f(1,)", 4);
  }],
  ["parse: bad strings fail at the quote or the backslash", async (l) => {
    await parseFails(l, '"abc', 0);
    await parseFails(l, '1 + "abc', 4);
    await parseFails(l, '"a\\q"', 2);
  }],
  ["parse: keywords are not names and let/fn are not operands", async (l) => {
    await parseFails(l, "let in = 1 in 2", 4);
    await parseFails(l, "1 + let x = 1 in x", 4);
    await parseFails(l, "-fn() => 1", 1);
  }],

  // ---- part B: evaluator, called with hand-built ASTs
  ["evaluate: literals, variables from env and unknown names", async (l) => {
    assert.equal(await ev(l, N(3)), 3);
    assert.equal(await ev(l, S("s")), "s");
    assert.equal(await ev(l, B(false)), false);
    assert.equal(await ev(l, NULL), null);
    assert.deepEqual(await ev(l, LIST(N(1), S("a"))), [1, "a"]);
    assert.equal(await ev(l, I("x"), { x: 5 }), 5);
    await rtFails(l, I("nope"));
    await rtFails(l, I("toString"));
    await rtFails(l, I("constructor"), {});
  }],
  ["evaluate: arithmetic, string and list concatenation", async (l) => {
    assert.equal(await ev(l, BIN("+", N(1), N(2))), 3);
    assert.equal(await ev(l, BIN("-", N(1), N(2))), -1);
    assert.equal(await ev(l, BIN("*", N(3), N(4))), 12);
    assert.equal(await ev(l, BIN("/", N(7), N(2))), 3.5);
    assert.equal(await ev(l, BIN("%", N(-7), N(3))), -1);
    assert.equal(await ev(l, BIN("**", N(2), N(10))), 1024);
    assert.equal(await ev(l, U("-", N(4))), -4);
    assert.equal(await ev(l, BIN("+", S("a"), S("b"))), "ab");
    assert.deepEqual(await ev(l, BIN("+", LIST(N(1)), LIST(N(2), N(3)))), [1, 2, 3]);
  }],
  ["evaluate: type errors, division by zero and non-finite results are RuntimeErrors", async (l) => {
    await rtFails(l, BIN("+", S("a"), N(1)));
    await rtFails(l, BIN("+", LIST(), N(1)));
    await rtFails(l, BIN("-", S("a"), S("b")));
    await rtFails(l, BIN("*", B(true), N(2)));
    await rtFails(l, U("-", S("a")));
    await rtFails(l, BIN("/", N(1), N(0)));
    await rtFails(l, BIN("%", N(1), N(0)));
    await rtFails(l, BIN("**", N(10), N(400)));
    await rtFails(l, BIN("**", U("-", N(1)), N(0.5)));
  }],
  ["evaluate: comparison and equality", async (l) => {
    assert.equal(await ev(l, BIN("<", N(1), N(2))), true);
    assert.equal(await ev(l, BIN(">=", N(2), N(2))), true);
    assert.equal(await ev(l, BIN("<", S("a"), S("b"))), true);
    assert.equal(await ev(l, BIN(">", S("b"), S("B"))), true);
    await rtFails(l, BIN("<", N(1), S("a")));
    await rtFails(l, BIN(">", NULL, NULL));
    assert.equal(await ev(l, BIN("==", LIST(N(1), LIST(S("a"))), LIST(N(1), LIST(S("a"))))), true);
    assert.equal(await ev(l, BIN("==", LIST(N(1)), LIST(N(1), N(2)))), false);
    assert.equal(await ev(l, BIN("==", N(1), S("1"))), false);
    assert.equal(await ev(l, BIN("!=", NULL, N(0))), true);
    assert.equal(await ev(l, BIN("==", NULL, NULL)), true);
    assert.equal(await ev(l, BIN("==", I("f"), I("f")), { f: () => 1 }), true);
    assert.equal(await ev(l, BIN("==", FN([], N(1)), FN([], N(1)))), false);
  }],
  ["evaluate: truthiness through !", async (l) => {
    for (const falsy of [B(false), NULL, N(0), S(""), LIST()]) assert.equal(await ev(l, U("!", falsy)), true);
    for (const truthy of [B(true), N(1), N(-1), S("a"), S("0"), LIST(N(0)), LIST(LIST())]) assert.equal(await ev(l, U("!", truthy)), false);
  }],
  ["evaluate: && || ?: short-circuit and return operands", async (l) => {
    assert.equal(await ev(l, BIN("||", N(0), S("x"))), "x");
    assert.equal(await ev(l, BIN("||", N(2), S("x"))), 2);
    assert.equal(await ev(l, BIN("&&", N(2), N(3))), 3);
    assert.equal(await ev(l, BIN("&&", S(""), N(3))), "");
    assert.equal(await ev(l, BIN("&&", N(0), I("missing"))), 0);
    assert.equal(await ev(l, BIN("||", N(1), I("missing"))), 1);
    assert.equal(await ev(l, COND(S(""), I("missing"), N(2))), 2);
    assert.equal(await ev(l, COND(LIST(N(0)), N(1), I("missing"))), 1);
  }],
  ["evaluate: let binds, shadows, and does not see itself unless the value is a fn", async (l) => {
    assert.equal(await ev(l, LET("x", N(2), BIN("*", I("x"), I("x")))), 4);
    assert.equal(await ev(l, LET("x", N(1), LET("x", N(2), I("x")))), 2);
    assert.equal(await ev(l, BIN("+", LET("x", N(5), I("x")), I("x")), { x: 1 }), 6);
    assert.equal(await ev(l, LET("x", BIN("+", I("x"), N(1)), I("x")), { x: 1 }), 2);
    await rtFails(l, LET("x", BIN("+", I("x"), N(1)), I("x")));
    assert.equal(await ev(l, LET("x", N(9), I("x")), { x: 1 }), 9);
  }],
  ["evaluate: fn gives a JavaScript closure, with recursion", async (l) => {
    const evaluate = await evalOf(l);
    const f = evaluate(FN(["a", "b"], BIN("-", I("a"), I("b"))));
    assert.equal(typeof f, "function");
    assert.equal(f(5, 2), 3);
    assert.equal(evaluate(LET("a", N(10), FN(["b"], BIN("+", I("a"), I("b")))))(5), 15);
    const fact = FN(["n"], COND(BIN("<=", I("n"), N(1)), N(1), BIN("*", I("n"), CALL(I("fact"), BIN("-", I("n"), N(1))))));
    assert.equal(evaluate(LET("fact", fact, CALL(I("fact"), N(5)))), 120);
    assert.equal(evaluate(CALL(FN(["x"], BIN("+", I("x"), I("y"))), N(1)), { y: 2 }), 3);
    assert.equal(evaluate(CALL(CALL(FN(["a"], FN(["b"], BIN("-", I("a"), I("b")))), N(9)), N(4))), 5);
  }],
  ["evaluate: calling a non-function or with the wrong argument count is a RuntimeError", async (l) => {
    await rtFails(l, CALL(N(1)));
    await rtFails(l, CALL(S("f"), N(1)));
    await rtFails(l, CALL(FN(["a"], I("a"))));
    await rtFails(l, CALL(FN(["a"], I("a")), N(1), N(2)));
    await rtFails(l, CALL(FN([], N(1)), N(1)));
    const f = (await evalOf(l))(FN(["a"], I("a")));
    assert.throws(() => f(), named("RuntimeError"));
    assert.throws(() => f(1, 2), named("RuntimeError"));
    assert.equal(await ev(l, CALL(I("twice"), N(4)), { twice: (x) => x * 2 }), 8);
  }],
  ["evaluate: recursion 100 deep works, unbounded recursion is a RuntimeError", async (l) => {
    const sum = FN(["n"], COND(BIN("==", I("n"), N(0)), N(0), BIN("+", I("n"), CALL(I("f"), BIN("-", I("n"), N(1))))));
    assert.equal(await ev(l, LET("f", sum, CALL(I("f"), N(100)))), 5050);
    await rtFails(l, LET("f", FN(["n"], CALL(I("f"), BIN("+", I("n"), N(1)))), CALL(I("f"), N(0))));
    assert.equal(await ev(l, LET("f", sum, CALL(I("f"), N(100)))), 5050);
  }],
  ["evaluate: indexing lists and strings", async (l) => {
    assert.equal(await ev(l, IDX(LIST(N(1), N(2), N(3)), N(0))), 1);
    assert.equal(await ev(l, IDX(LIST(N(1), N(2), N(3)), N(-1))), 3);
    assert.equal(await ev(l, IDX(LIST(N(1), N(2), N(3)), N(-3))), 1);
    assert.equal(await ev(l, IDX(S("abc"), N(1))), "b");
    assert.equal(await ev(l, IDX(S("abc"), N(-1))), "c");
    await rtFails(l, IDX(LIST(N(1)), N(1)));
    await rtFails(l, IDX(LIST(N(1)), N(-2)));
    await rtFails(l, IDX(S("abc"), N(3)));
    await rtFails(l, IDX(LIST(N(1)), N(0.5)));
    await rtFails(l, IDX(LIST(N(1)), S("0")));
    await rtFails(l, IDX(N(5), N(0)));
  }],
  ["builtins: len, abs, floor, min, max", async (l) => {
    assert.equal(await ev(l, CALL(I("len"), S("abc"))), 3);
    assert.equal(await ev(l, CALL(I("len"), LIST(N(1), N(2)))), 2);
    assert.equal(await ev(l, CALL(I("len"), LIST())), 0);
    assert.equal(await ev(l, CALL(I("abs"), N(-2.5))), 2.5);
    assert.equal(await ev(l, CALL(I("floor"), N(2.7))), 2);
    assert.equal(await ev(l, CALL(I("floor"), N(-2.1))), -3);
    assert.equal(await ev(l, CALL(I("min"), N(3), N(1), N(2))), 1);
    assert.equal(await ev(l, CALL(I("max"), N(3), N(1), N(2))), 3);
    assert.equal(await ev(l, CALL(I("max"), N(7))), 7);
  }],
  ["builtins: map, filter, reduce call user functions", async (l) => {
    assert.deepEqual(await ev(l, CALL(I("map"), sq, LIST(N(1), N(2), N(3)))), [1, 4, 9]);
    assert.deepEqual(await ev(l, CALL(I("map"), I("inc"), LIST(N(1))), { inc }), [2], "env functions work");
    assert.deepEqual(await ev(l, CALL(I("filter"), FN(["x"], BIN("%", I("x"), N(2))), LIST(N(1), N(2), N(3)))), [1, 3]);
    assert.deepEqual(await ev(l, CALL(I("filter"), FN(["x"], I("x")), LIST(N(0), S(""), NULL, N(5), S("a")))), [5, "a"]);
    assert.equal(await ev(l, CALL(I("reduce"), FN(["a", "x"], BIN("-", I("a"), I("x"))), LIST(N(1), N(2), N(3)), N(10))), 4);
    assert.equal(await ev(l, CALL(I("reduce"), I("inc"), LIST(), N(7)), { inc }), 7);
  }],
  ["builtins: range, append, join", async (l) => {
    assert.deepEqual(await ev(l, CALL(I("range"), N(3))), [0, 1, 2]);
    assert.deepEqual(await ev(l, CALL(I("range"), N(2), N(5))), [2, 3, 4]);
    assert.deepEqual(await ev(l, CALL(I("range"), N(0))), []);
    assert.deepEqual(await ev(l, CALL(I("range"), N(5), N(2))), []);
    assert.deepEqual(await ev(l, CALL(I("range"), N(-2), N(1))), [-2, -1, 0]);
    const xs = [1];
    assert.deepEqual(await ev(l, CALL(I("append"), I("xs"), N(2)), { xs }), [1, 2]);
    assert.deepEqual(xs, [1], "append does not change its argument");
    assert.equal(await ev(l, CALL(I("join"), LIST(N(1), S("a"), NULL, B(true)), S("-"))), "1-a-null-true");
    assert.equal(await ev(l, CALL(I("join"), LIST(), S(","))), "");
  }],
  ["builtins: str", async (l) => {
    assert.equal(await ev(l, CALL(I("str"), N(1.5))), "1.5");
    assert.equal(await ev(l, CALL(I("str"), N(-3))), "-3");
    assert.equal(await ev(l, CALL(I("str"), S("hi"))), "hi");
    assert.equal(await ev(l, CALL(I("str"), B(false))), "false");
    assert.equal(await ev(l, CALL(I("str"), NULL)), "null");
    assert.equal(await ev(l, CALL(I("str"), LIST(N(1), S("a"), LIST(), LIST(NULL)))), '[1, "a", [], [null]]');
  }],
  ["builtins: wrong argument counts or types are RuntimeErrors", async (l) => {
    await rtFails(l, CALL(I("len"), N(5)));
    await rtFails(l, CALL(I("len")));
    await rtFails(l, CALL(I("len"), S("a"), S("b")));
    await rtFails(l, CALL(I("range"), N(1.5)));
    await rtFails(l, CALL(I("range")));
    await rtFails(l, CALL(I("map"), N(1), LIST(N(1))));
    await rtFails(l, CALL(I("map"), sq, N(1)));
    await rtFails(l, CALL(I("min")));
    await rtFails(l, CALL(I("max"), N(1), S("a")));
    await rtFails(l, CALL(I("abs"), S("a")));
    await rtFails(l, CALL(I("join"), LIST(N(1)), N(2)));
    await rtFails(l, CALL(I("reduce"), sq, LIST(N(1))));
    await rtFails(l, CALL(I("append"), N(1), N(2)));
    await rtFails(l, CALL(I("str")));
  }],
  ["evaluate: env shadows built-ins and let shadows env", async (l) => {
    assert.equal(await ev(l, CALL(I("len"), S("abc")), { len: () => 99 }), 99);
    assert.equal(await ev(l, LET("len", N(1), I("len")), { len: () => 99 }), 1);
    assert.equal(await ev(l, CALL(I("len"), S("abc")), {}), 3);
  }],

  // ---- both parts together
  ["end to end: arithmetic precedence, ** and unary minus", async (l) => {
    assert.equal(await run(l, "1 + 2 * 3 - 8 / 2"), 3);
    assert.equal(await run(l, "-2 ** 2"), -4);
    assert.equal(await run(l, "2 ** 3 ** 2"), 512);
    assert.equal(await run(l, "(1 + 2) * 3 % 4"), 1);
    assert.equal(await run(l, "1 < 2 && 2 < 3 || false"), true);
  }],
  ["end to end: recursive functions, closures and comments", async (l) => {
    assert.equal(await run(l, "# factorial\nlet fact = fn(n) => n <= 1 ? 1 : n * fact(n - 1) in fact(6)"), 720);
    assert.equal(await run(l, "let fib = fn(n) => n < 2 ? n : fib(n - 1) + fib(n - 2) in fib(15)"), 610);
    assert.equal(await run(l, "let add = fn(a) => fn(b) => a + b in let add5 = add(5) in add5(add5(1))"), 11);
    assert.equal(await run(l, "let x = 1 in let x = x + 1 in x * 10"), 20);
  }],
  ["end to end: list and string programs", async (l) => {
    assert.equal(await run(l, 'join(map(fn(x) => str(x * x), filter(fn(x) => x % 2 == 1, range(1, 8))), ",")'), "1,9,25,49");
    assert.equal(await run(l, "reduce(fn(a, x) => a + x, range(101), 0)"), 5050);
    assert.deepEqual(await run(l, 'append([1, "a"], [2])[1] + "!" == "a!" ? [len("abc"), "abc"[-1]] : null'), [3, "c"]);
    assert.equal(await run(l, 'str([1, "a", [2]]) + str(null)'), '[1, "a", [2]]null');
  }],
]);
