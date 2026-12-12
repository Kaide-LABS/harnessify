// Turns source text into tokens { type, value, position }. Types: num, str, ident, kw, op, eof.
export class ParseError extends Error {
  constructor(message, position) {
    super(`${message} (at position ${position})`);
    this.name = "ParseError";
    this.position = position;
  }
}

export const KEYWORDS = new Set(["let", "in", "fn", "true", "false", "null"]);
const SYMBOLS = ["**", "==", "!=", "<=", ">=", "&&", "||", "=>", "+", "-", "*", "/", "%", "<", ">", "!", "=", "?", ":", ",", "(", ")", "[", "]"];
const ESCAPES = { n: "\n", t: "\t", "\\": "\\", '"': '"' };
const isDigit = (c) => c >= "0" && c <= "9";
const isIdentStart = (c) => (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_";

function readString(source, start) {
  let value = "";
  let i = start + 1;
  while (i < source.length) {
    const c = source[i];
    if (c === '"') return { value, end: i + 1 };
    if (c === "\\") {
      const esc = ESCAPES[source[i + 1]];
      if (esc === undefined || i + 1 >= source.length) throw new ParseError("invalid escape sequence", i);
      value += esc;
      i += 2;
    } else {
      value += c;
      i += 1;
    }
  }
  throw new ParseError("unterminated string", start);
}

export function tokenize(source) {
  const tokens = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    if (c === " " || c === "\t" || c === "\n" || c === "\r") {
      i += 1;
    } else if (c === "#") {
      while (i < source.length && source[i] !== "\n") i += 1;
    } else if (isDigit(c)) {
      let j = i;
      while (isDigit(source[j] ?? "")) j += 1;
      if (source[j] === "." && isDigit(source[j + 1] ?? "")) {
        j += 1;
        while (isDigit(source[j] ?? "")) j += 1;
      }
      tokens.push({ type: "num", value: Number(source.slice(i, j)), position: i });
      i = j;
    } else if (c === '"') {
      const { value, end } = readString(source, i);
      tokens.push({ type: "str", value, position: i });
      i = end;
    } else if (isIdentStart(c)) {
      let j = i;
      while (j < source.length && (isIdentStart(source[j]) || isDigit(source[j]))) j += 1;
      const word = source.slice(i, j);
      tokens.push({ type: KEYWORDS.has(word) ? "kw" : "ident", value: word, position: i });
      i = j;
    } else {
      const sym = SYMBOLS.find((s) => source.startsWith(s, i));
      if (sym === undefined) throw new ParseError(`unexpected character ${JSON.stringify(c)}`, i);
      tokens.push({ type: "op", value: sym, position: i });
      i += sym.length;
    }
  }
  tokens.push({ type: "eof", value: "", position: source.length });
  return tokens;
}
