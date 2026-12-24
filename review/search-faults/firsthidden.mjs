// Shows where the scanner's reading of a file first goes wrong: the blanked stretch that covers a line. node firsthidden.mjs <src dir> <file> <line>
import { readFileSync } from "node:fs"; import { pathToFileURL } from "node:url";
const [src, f, n] = process.argv.slice(2); const { lex } = await import(pathToFileURL(`${src}/lexer.ts`).href);
const t = readFileSync(f, "utf8"), { code } = lex(f, t); let at = t.split("\n").slice(0, Number(n) - 1).join("\n").length + 1; while (code[at] === t[at]) at++;
let a = at; while (a > 0 && (code[a - 1] !== t[a - 1] || /\s/.test(t[a - 1]))) a--; const l = t.slice(0, a).split("\n").length; console.log(`${f.split("/").slice(-2).join("/")}: blank stretch over line ${n} starts at line ${l}: ${JSON.stringify(t.slice(a, a + 90))}`);
