// Tree-walking evaluator: evaluate(ast, env) returns the value of an AST built by the parser.
import { RuntimeError, builtins, truthy, typeName } from "./builtins.js";

export { RuntimeError };

const MAX_CALL_DEPTH = 200;
let depth = 0;

function lookup(scope, env, name) {
  for (let s = scope; s !== null; s = s.parent) if (s.vars.has(name)) return s.vars.get(name);
  if (Object.hasOwn(env, name)) return env[name];
  if (Object.hasOwn(builtins, name)) return builtins[name];
  throw new RuntimeError(`undefined variable ${name}`);
}

function equals(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, k) => equals(x, b[k]));
  return a === b;
}

function number(op, v) {
  if (typeof v !== "number") throw new RuntimeError(`operator ${op} needs numbers, got ${typeName(v)}`);
  return v;
}

function finite(n) {
  if (!Number.isFinite(n)) throw new RuntimeError("arithmetic result is not a finite number");
  return n;
}

function compare(op, l, r) {
  const ok = (typeof l === "number" && typeof r === "number") || (typeof l === "string" && typeof r === "string");
  if (!ok) throw new RuntimeError(`operator ${op} needs two numbers or two strings, got ${typeName(l)} and ${typeName(r)}`);
  return op === "<" ? l < r : op === "<=" ? l <= r : op === ">" ? l > r : l >= r;
}

function arithmetic(op, l, r) {
  if (op === "+") {
    if (typeof l === "number" && typeof r === "number") return finite(l + r);
    if (typeof l === "string" && typeof r === "string") return l + r;
    if (Array.isArray(l) && Array.isArray(r)) return [...l, ...r];
    throw new RuntimeError(`operator + cannot add ${typeName(l)} and ${typeName(r)}`);
  }
  const a = number(op, l);
  const b = number(op, r);
  if ((op === "/" || op === "%") && b === 0) throw new RuntimeError("division by zero");
  switch (op) {
    case "-": return finite(a - b);
    case "*": return finite(a * b);
    case "/": return finite(a / b);
    case "%": return finite(a % b);
    default: return finite(a ** b);
  }
}

function makeFunction(node, scope, env) {
  return (...args) => {
    if (args.length !== node.params.length) throw new RuntimeError(`function takes ${node.params.length} argument(s), got ${args.length}`);
    if (depth >= MAX_CALL_DEPTH) throw new RuntimeError("maximum call depth exceeded");
    depth += 1;
    try {
      const vars = new Map(node.params.map((p, k) => [p, args[k]]));
      return run(node.body, { vars, parent: scope }, env);
    } finally {
      depth -= 1;
    }
  };
}

function run(node, scope, env) {
  switch (node.type) {
    case "num":
    case "str":
    case "bool":
      return node.value;
    case "null":
      return null;
    case "ident":
      return lookup(scope, env, node.name);
    case "list":
      return node.items.map((item) => run(item, scope, env));
    case "unary": {
      const v = run(node.arg, scope, env);
      return node.op === "!" ? !truthy(v) : finite(-number("-", v));
    }
    case "binary": {
      if (node.op === "&&" || node.op === "||") {
        const l = run(node.left, scope, env);
        return truthy(l) === (node.op === "&&") ? run(node.right, scope, env) : l;
      }
      const l = run(node.left, scope, env);
      const r = run(node.right, scope, env);
      if (node.op === "==") return equals(l, r);
      if (node.op === "!=") return !equals(l, r);
      if (["<", "<=", ">", ">="].includes(node.op)) return compare(node.op, l, r);
      return arithmetic(node.op, l, r);
    }
    case "cond":
      return run(truthy(run(node.test, scope, env)) ? node.then : node.else, scope, env);
    case "let": {
      const inner = { vars: new Map(), parent: scope };
      // A function value sees its own name, so it can call itself; any other value does not.
      inner.vars.set(node.name, run(node.value, node.value.type === "fn" ? inner : scope, env));
      return run(node.body, inner, env);
    }
    case "fn":
      return makeFunction(node, scope, env);
    case "call": {
      const f = run(node.callee, scope, env);
      if (typeof f !== "function") throw new RuntimeError(`cannot call a ${typeName(f)}`);
      return f(...node.args.map((a) => run(a, scope, env)));
    }
    case "index": {
      const target = run(node.target, scope, env);
      const index = run(node.index, scope, env);
      if (typeof target !== "string" && !Array.isArray(target)) throw new RuntimeError(`cannot index a ${typeName(target)}`);
      if (typeof index !== "number" || !Number.isInteger(index)) throw new RuntimeError("index must be an integer");
      const at = index < 0 ? index + target.length : index;
      if (at < 0 || at >= target.length) throw new RuntimeError(`index ${index} out of range`);
      return target[at];
    }
    default:
      throw new RuntimeError(`unknown node type ${String(node.type)}`);
  }
}

export function evaluate(ast, env = {}) {
  return run(ast, null, env);
}
