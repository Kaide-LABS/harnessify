// Reference implementation of the counting rule of docs/writing-limit/SPEC.md (section 5), with the worked examples the spec quotes.
// Plain Node, no dependencies, no model. usage: node docs/writing-limit/raw/units2.mjs > docs/writing-limit/raw/units2.txt
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { units as units1 } from "../../../review/writing-limit/lib.mjs";

const WORD = /[\p{L}\p{M}\p{N}_$]+|[^\s\p{L}\p{M}\p{N}_$]/gu;
const WORD_START = /^[\p{L}\p{M}\p{N}_$]/u;
/** Scripts written without spaces between words: counted per two characters, not per run. */
const DENSE = /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}\p{scx=Thai}\p{scx=Lao}\p{scx=Khmer}\p{scx=Myanmar}]+/gu;

/** Units, rule 2. Equal to rule 1 (review/writing-limit/lib.mjs) for every text that is pure ASCII. */
export function units(text) {
  let n = 0;
  for (const m of text.matchAll(WORD)) {
    if (!WORD_START.test(m[0])) { n += 1; continue; }
    let rest = 0, last = 0; // code points outside dense scripts, in pieces between dense pieces
    const piece = (s) => { const len = [...s].length; if (len > 0) n += Math.ceil(len / 16); };
    for (const d of m[0].matchAll(DENSE)) {
      piece(m[0].slice(last, d.index));
      n += Math.ceil([...d[0]].length / 2);
      last = d.index + d[0].length;
    }
    piece(m[0].slice(last));
  }
  return n;
}

const FAMILY = [
  [/\.(ts|tsx|js|jsx|mjs|cjs|mts|cts|java|kt|kts|swift|c|h|cc|cpp|hpp|cs|go|rs|scala|php|css|scss|less|dart|zig|proto)$/, { line: ["//"], block: [["/*", "*/"]] }],
  [/\.(py|pyi)$/, { line: ["#"], block: [['"""', '"""'], ["'''", "'''"]] }],
  [/\.(rb|sh|bash|zsh|pl|r|ex|exs|ya?ml|toml|tf|ps1)$|(^|\/)(Dockerfile|Makefile)$/, { line: ["#"], block: [] }],
  [/\.(sql|lua|hs|elm)$/, { line: ["--"], block: [] }],
  [/\.(html|htm|vue|svelte|xml)$/, { line: [], block: [["<!--", "-->"]] }],
];
/** For each line of a file: true if the whole line is comment. A comment after code on the same line is code. */
export function commentLines(path, text) {
  const fam = FAMILY.find(([re]) => re.test(path))?.[1];
  const lines = text.split("\n");
  if (!fam) return lines.map(() => false);
  let close = null;
  return lines.map((raw, i) => {
    const t = raw.trim();
    if (close !== null) { if (t.includes(close)) close = null; return true; }
    if (t === "") return false;
    if (i === 0 && t.startsWith("#!")) return false;
    if (fam.line.some((p) => t.startsWith(p))) return true;
    for (const [open, end] of fam.block) if (t.startsWith(open)) { if (!t.slice(open.length).includes(end)) close = end; return true; }
    return false;
  });
}

const key = (line) => line.replace(/\s+/g, "");
/** Joined keys of a run of lines, with the two layout differences formatters make most often taken out: a comma before a closing bracket, and the kind of quote. */
const joined = (lines) => lines.map(key).join("").replace(/,(?=[)\]}])/g, "").replace(/'/g, '"');
/** Added lines of one file (a pool of one): lines whose key occurs more often in the new text, minus runs that are only re-wrapped. Returns the lines that count. */
export function addedLines(oldText, newText) {
  const count = (lines) => { const m = new Map(); for (const l of lines) { const k = key(l); if (k) m.set(k, (m.get(k) ?? 0) + 1); } return m; };
  const oldL = oldText.split("\n"), newL = newText.split("\n");
  const surplus = (from, other) => { // indexes of the last surplus occurrences of each key
    const have = count(other), seen = new Map(), total = count(from), out = new Set();
    from.forEach((l, i) => { const k = key(l); if (!k) return; const n = (seen.get(k) ?? 0) + 1; seen.set(k, n); if (n > total.get(k) - Math.max(0, total.get(k) - (have.get(k) ?? 0))) out.add(i); });
    return out;
  };
  const add = surplus(newL, oldL), rem = surplus(oldL, newL);
  const runs = (lines, set) => { const out = []; let cur = null; lines.forEach((l, i) => { if (set.has(i)) { (cur ??= []).push(i); } else if (key(l) !== "" && cur) { out.push(cur); cur = null; } }); if (cur) out.push(cur); return out; };
  const removedRuns = new Map();
  for (const r of runs(oldL, rem)) { const j = joined(r.map((i) => oldL[i])); removedRuns.set(j, (removedRuns.get(j) ?? 0) + 1); }
  const out = [];
  for (const r of runs(newL, add)) {
    const j = joined(r.map((i) => newL[i]));
    if ((removedRuns.get(j) ?? 0) > 0) removedRuns.set(j, removedRuns.get(j) - 1); else out.push(...r.map((i) => newL[i]));
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const row = (...c) => console.log(`| ${c.join(" | ")} |`);
  console.log("## 1. Rule 2 against rule 1\n");
  const src = new URL("../../../src/", import.meta.url);
  let files = 0, same = 0, ascii = 0;
  for (const f of readdirSync(src)) {
    if (!f.endsWith(".ts")) continue;
    const text = readFileSync(new URL(f, src), "utf8");
    files += 1; if (units(text) === units1(text)) same += 1; if (/^[\x00-\x7f]*$/.test(text)) ascii += 1;
  }
  console.log(`Files in src/: ${files}. Pure ASCII: ${ascii}. Same count under both rules: ${same}.`);
  let fuzz = 0; const N = 20000; let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < N; i++) { let s = ""; const len = Math.floor(rnd() * 80); for (let j = 0; j < len; j++) s += String.fromCharCode(Math.floor(rnd() * 128)); if (units(s) === units1(s)) fuzz += 1; }
  console.log(`Random ASCII strings with the same count under both rules: ${fuzz} of ${N}.\n`);

  console.log("## 2. Comments in other scripts\n");
  row("text", "rule 1", "rule 2", "words or characters"); row("---", "---:", "---:", "---");
  for (const [t, note] of [
    ["// check the user's access rights", "6 words"],
    ["// проверяем права доступа пользователя", "4 words, Russian"],
    ["// التحقق من صلاحيات المستخدم", "4 words, Arabic"],
    ["// 检查用户的访问权限", "9 characters, Chinese"],
    ["// ユーザーのアクセス権を確認する", "15 characters, Japanese"],
    ["// 사용자 접근 권한 확인", "4 words, Korean"],
    ["const total = price * count;", "code, ASCII"],
    ["const итог = цена * количество;", "code with Cyrillic names"],
  ]) row("`" + t + "`", units1(t), units(t), note);

  console.log("\n## 3. Tricks\n");
  const original = `function pick(items, limit) {\n  const result = [];\n  for (const item of items) {\n    if (item.active) {\n      result.push(item);\n    }\n  }\n  return result.slice(0, limit);\n}`;
  const joined = original.replace(/\n\s*/g, " ");
  const renamed = original.replaceAll("items", "a").replaceAll("limit", "b").replaceAll("result", "r").replaceAll("item", "i").replaceAll("pick", "p");
  const long = original.replaceAll("result", "theCollectedActiveItemsSoFar");
  const inString = "eval(" + JSON.stringify(original) + ")";
  row("form", "units", "lines"); row("---", "---:", "---:");
  for (const [name, t] of [["original", original], ["all lines joined", joined], ["names cut to one letter", renamed], ["one name of 28 characters used 3 times", long], ["body in a string, run with eval", inString]]) row(name, units(t), t.split("\n").length);
  const ifelse = `if (user.active) {\n  label = "on";\n} else {\n  label = "off";\n}`;
  const ternary = `label = user.active ? "on" : "off";`;
  console.log("\nDense expressions are cheaper, and the rule does not hide it:\n");
  row("form", "units"); row("---", "---:");
  row("if / else over five lines", units(ifelse)); row("one conditional expression", units(ternary));
  const blob = "A".repeat(4000);
  console.log(`\nA base64 blob of 4,000 characters: ${units(blob)} units. A decoder plus a compressed blob is therefore cheaper than the code it unpacks; section 7 of the spec lists this as an accepted limit.`);

  console.log("\n## 4. Comment lines\n");
  const sample = `#!/usr/bin/env python\n"""Module text.\nSecond line."""\nimport os  # trailing comment is code\n# a full-line comment\nx = 1\n`;
  console.log("python sample, comment flags per line:", JSON.stringify(commentLines("a.py", sample)));
  const js = `/* head\n * more\n */\nconst a = 1; // trailing\n// full line\n`;
  console.log("javascript sample, comment flags per line:", JSON.stringify(commentLines("a.ts", js)));
  console.log("\n## 5. A formatter re-wraps lines in a file that also has a real edit\n");
  const before = `const total = computeTotal(items, taxRate, discountCode);\nconst label = formatLabel(total, currency);\nlog(total);\n`;
  const wrapOnly = `const total = computeTotal(\n  items,\n  taxRate,\n  discountCode,\n);\nconst label = formatLabel(total, currency);\nlog(total);\n`;
  const wrapAndEdit = wrapOnly.replace("log(total);", "log(total, label);");
  const editInside = wrapAndEdit.replace("  taxRate,", "  taxRate * 2,");
  const sum = (ls) => ls.reduce((a, l) => a + units(l), 0);
  row("case", "added lines that count", "units"); row("---", "---:", "---:");
  for (const [name, t] of [["only re-wrapped", wrapOnly], ["re-wrapped, and another line edited", wrapAndEdit], ["the same, and one more edit inside the re-wrapped statement", editInside]]) { const a = addedLines(before, t); row(name, a.length, sum(a)); }
  console.log(`\nWithout the re-wrap rule the first case would count ${sum(wrapOnly.split("\n").slice(0, 5))} units for a change in which nothing was written.`);
}
