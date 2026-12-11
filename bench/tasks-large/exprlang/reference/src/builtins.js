// The functions every program can call, plus the helpers the evaluator shares with them.
export class RuntimeError extends Error {
  constructor(message) {
    super(message);
    this.name = "RuntimeError";
  }
}

export function typeName(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "list";
  return typeof v === "boolean" ? "bool" : typeof v === "number" ? "number" : typeof v === "string" ? "string" : typeof v === "function" ? "function" : "unknown";
}

/** false, null, 0, "" and the empty list are falsy; everything else is truthy. */
export function truthy(v) {
  if (v === false || v === null || v === 0 || v === "") return false;
  return !(Array.isArray(v) && v.length === 0);
}

/** The text str() gives a value. Strings inside a list are double quoted. */
export function show(v, nested = false) {
  if (typeof v === "string") return nested ? JSON.stringify(v) : v;
  if (Array.isArray(v)) return `[${v.map((x) => show(x, true)).join(", ")}]`;
  if (typeof v === "function") return "<fn>";
  return String(v);
}

function expect(name, v, type, what = type) {
  if (typeName(v) !== type) throw new RuntimeError(`${name}: expected ${what}, got ${typeName(v)}`);
  return v;
}

function expectInt(name, v) {
  if (typeof v !== "number" || !Number.isInteger(v)) throw new RuntimeError(`${name}: expected an integer, got ${show(v)}`);
  return v;
}

/** Wraps fn so a wrong number of arguments is a RuntimeError. max = Infinity for variadic. */
function def(name, min, max, fn) {
  return (...args) => {
    if (args.length < min || args.length > max) {
      throw new RuntimeError(`${name}: expected ${min === max ? String(min) : `${min} to ${max === Infinity ? "any number of" : String(max)}`} argument(s), got ${args.length}`);
    }
    return fn(...args);
  };
}

function callable(name, f) {
  if (typeof f !== "function") throw new RuntimeError(`${name}: expected function, got ${typeName(f)}`);
  return f;
}

function numbers(name, args) {
  return args.map((a) => expect(name, a, "number"));
}

export const builtins = {
  len: def("len", 1, 1, (x) => {
    if (typeof x === "string" || Array.isArray(x)) return x.length;
    throw new RuntimeError(`len: expected string or list, got ${typeName(x)}`);
  }),
  map: def("map", 2, 2, (f, list) => expect("map", list, "list").map((x) => callable("map", f)(x))),
  filter: def("filter", 2, 2, (f, list) => expect("filter", list, "list").filter((x) => truthy(callable("filter", f)(x)))),
  reduce: def("reduce", 3, 3, (f, list, init) => expect("reduce", list, "list").reduce((acc, x) => callable("reduce", f)(acc, x), init)),
  range: def("range", 1, 2, (a, b) => {
    const [from, to] = b === undefined ? [0, expectInt("range", a)] : [expectInt("range", a), expectInt("range", b)];
    return Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);
  }),
  str: def("str", 1, 1, (x) => show(x)),
  abs: def("abs", 1, 1, (x) => Math.abs(expect("abs", x, "number"))),
  floor: def("floor", 1, 1, (x) => Math.floor(expect("floor", x, "number"))),
  min: def("min", 1, Infinity, (...xs) => Math.min(...numbers("min", xs))),
  max: def("max", 1, Infinity, (...xs) => Math.max(...numbers("max", xs))),
  join: def("join", 2, 2, (list, sep) => expect("join", list, "list").map((x) => show(x)).join(expect("join", sep, "string"))),
  append: def("append", 2, 2, (list, x) => [...expect("append", list, "list"), x]),
};
