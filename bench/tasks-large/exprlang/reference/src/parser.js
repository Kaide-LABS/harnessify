// Recursive-descent parser: parse(source) returns the AST of one expression.
import { ParseError, tokenize } from "./lexer.js";

export { ParseError };

// Binary operator levels, loosest first. All are left associative.
const LEVELS = [["||"], ["&&"], ["==", "!="], ["<", "<=", ">", ">="], ["+", "-"], ["*", "/", "%"]];

function describe(tok) {
  return tok.type === "eof" ? "end of input" : tok.type === "str" ? "string" : `'${String(tok.value)}'`;
}

export function parse(source) {
  if (typeof source !== "string") throw new TypeError("source must be a string");
  const tokens = tokenize(source);
  let i = 0;
  const peek = () => tokens[i];
  const isOp = (v) => peek().type === "op" && peek().value === v;
  const isKw = (v) => peek().type === "kw" && peek().value === v;
  const fail = (expected) => {
    throw new ParseError(`unexpected ${describe(peek())}${expected === undefined ? "" : `, expected ${expected}`}`, peek().position);
  };
  const eatOp = (v) => (isOp(v) ? tokens[i++] : fail(`'${v}'`));
  const eatKw = (v) => (isKw(v) ? tokens[i++] : fail(`'${v}'`));
  const eatIdent = () => (peek().type === "ident" ? tokens[i++].value : fail("a name"));

  // items separated by commas up to the closing symbol; a trailing comma is an error
  function parseSeq(close, one) {
    const items = [];
    if (isOp(close)) {
      i += 1;
      return items;
    }
    for (;;) {
      items.push(one());
      if (isOp(",")) i += 1;
      else break;
    }
    eatOp(close);
    return items;
  }

  function parseExpr() {
    if (isKw("let")) {
      i += 1;
      const name = eatIdent();
      eatOp("=");
      const value = parseExpr();
      eatKw("in");
      return { type: "let", name, value, body: parseExpr() };
    }
    if (isKw("fn")) {
      i += 1;
      eatOp("(");
      const params = parseSeq(")", eatIdent);
      eatOp("=>");
      return { type: "fn", params, body: parseExpr() };
    }
    const test = parseBinary(0);
    if (!isOp("?")) return test;
    i += 1;
    const then = parseExpr();
    eatOp(":");
    return { type: "cond", test, then, else: parseExpr() };
  }

  function parseBinary(level) {
    if (level === LEVELS.length) return parseUnary();
    let left = parseBinary(level + 1);
    while (peek().type === "op" && LEVELS[level].includes(peek().value)) {
      const op = tokens[i++].value;
      left = { type: "binary", op, left, right: parseBinary(level + 1) };
    }
    return left;
  }

  function parseUnary() {
    if (isOp("-") || isOp("!")) {
      const op = tokens[i++].value;
      return { type: "unary", op, arg: parseUnary() };
    }
    return parsePower();
  }

  // ** is right associative and its right operand may be a unary expression: 2 ** -1, 2 ** 3 ** 2
  function parsePower() {
    const base = parsePostfix();
    if (!isOp("**")) return base;
    i += 1;
    return { type: "binary", op: "**", left: base, right: parseUnary() };
  }

  function parsePostfix() {
    let node = parsePrimary();
    for (;;) {
      if (isOp("(")) {
        i += 1;
        node = { type: "call", callee: node, args: parseSeq(")", parseExpr) };
      } else if (isOp("[")) {
        i += 1;
        const index = parseExpr();
        eatOp("]");
        node = { type: "index", target: node, index };
      } else {
        return node;
      }
    }
  }

  function parsePrimary() {
    const tok = peek();
    if (tok.type === "num") return (i++, { type: "num", value: tok.value });
    if (tok.type === "str") return (i++, { type: "str", value: tok.value });
    if (tok.type === "ident") return (i++, { type: "ident", name: tok.value });
    if (tok.type === "kw" && (tok.value === "true" || tok.value === "false")) return (i++, { type: "bool", value: tok.value === "true" });
    if (tok.type === "kw" && tok.value === "null") return (i++, { type: "null" });
    if (isOp("(")) {
      i += 1;
      const inner = parseExpr();
      eatOp(")");
      return inner;
    }
    if (isOp("[")) {
      i += 1;
      return { type: "list", items: parseSeq("]", parseExpr) };
    }
    return fail();
  }

  const ast = parseExpr();
  if (peek().type !== "eof") fail();
  return ast;
}
