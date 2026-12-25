// D1 again: the review's table and tasks around it. NEW=<tool> [CFG=k=v] node tasks.mjs
import { execFileSync } from "node:child_process"; import { readFileSync, readdirSync } from "node:fs"; import { join } from "node:path";
import { NEW, git, put, commit, repo, task, tmp, code } from "./kit.mjs";
const real = (n, t) => Array.from({ length: n }, (_, i) => `function ${t}${i}(x) {\n  if (!x) {\n    return null;\n  }\n  return ${t}v(${i});\n}\n`).join("");
const size = (t) => { const d = repo({ "r.ts": "1;\n" }), c = task(NEW, d); put(d, { "o.ts": t }); return c().own; };
const crlf = (t) => t.replace(/\n/g, "\r\n");
const [a, A, B] = [real(20, "a"), real(10, "a"), real(20, "a").slice(real(10, "a").length)];
let n = 0, bad = 0;
/** base: file before; feat: branch's; main: main's; end: what the task leaves; want: units. how: squash|merge|rebase|pick */
function t(name, { base, feat, main, end, want, how = "merge", clash = false, file = "a.ts", more = {}, commitIt = false }) {
  n++; let got, note = "";
  try {
    const d = repo({ "r.ts": "1;\n", ...(base === null ? {} : { [file]: base }) });
    for (const kv of (process.env.CFG ?? "").split(",").filter(Boolean)) git(d, "config", ...kv.split("="));
    git(d, "checkout", "-qb", "feat"); commit(d, { [file]: feat, "x.ts": "1;\n" });
    git(d, "checkout", "-q", "main");
    if (how.startsWith("squash")) { git(d, "merge", "-q", "--squash", "feat"); commit(d); if (main !== feat) commit(d, { [file]: main }); } else commit(d, { [file]: main, "y.ts": "1;\n", ...more });
    git(d, "checkout", "-q", "feat"); const c = task(NEW, d), w = how.includes("rebase") ? "rebase" : "merge";
    let hit = false; try { git(d, w, "-q", ...(w === "merge" ? ["--no-edit"] : []), "main"); } catch (e) { hit = true; }
    if (hit) { put(d, { [file]: typeof end === "function" ? end("") : end }); git(d, "add", "-A"); try { git(d, w, "--continue"); } catch {} }
    note = hit ? "clash" : "";
    const now = readFileSync(join(d, file));
    put(d, { [file]: typeof end === "function" ? end(now.toString("utf8")) : end });
    if (commitIt) commit(d);
    const v = c(); got = v.own;
  } catch (e) { got = e.message.slice(0, 160).replace(/\n/g, " "); }
  const ok = got === want; if (!ok) bad++;
  console.log(ok ? "right" : "WRONG", String(n).padStart(2), name, "| true", want, "| given", got, note);
}
const own = real(40, "own"), O = size(own), more = (s) => (t) => t + s;
for (const how of ["squash", "squash-rebase"]) for (const p of [5, 20, 60]) t(`table: ${how} ${p} functions`, { how, base: a, feat: a + real(p, "p"), main: a + real(p, "p"), end: more(own), want: O });
for (const how of ["squash", "squash-rebase"]) t(`table: ${how} the same 50 lines once more`, { how, base: a, feat: a + code(50, "b"), main: a + code(50, "b"), end: more(code(50, "b")), want: 400 });
const p = real(20, "p"), th = real(10, "th"), me = real(6, "me");
for (const how of ["merge", "rebase"]) {
  t(`${how}: main has more on top`, { how, base: a, feat: a + p, main: th + a + p, end: more(own), want: O });
  t(`${how}: nothing own`, { how, base: a, feat: a + p, main: th + a + p, end: (x) => x, want: 0 });
  t(`${how}: file new on both sides, same`, { how, base: null, feat: p, main: p, end: more(own), want: O });
  t(`${how}: file new on both sides, clash`, { how, base: null, feat: p + me, main: p + th, end: p + me + th + own, want: O });
  t(`${how}: clash, both kept`, { how, base: a, feat: a + p + me, main: a + p + th, end: a + p + me + th + own, want: O });
  t(`${how}: clash, both kept, main's first`, { how, base: a, feat: a + p + me, main: a + p + th, end: a + p + th + me + own, want: O });
  t(`${how}: clash, both kept, nothing own`, { how, base: a, feat: a + p + me, main: a + p + th, end: a + p + me + th, want: 0 });
  t(`${how}: clash, a line each`, { how, base: a, feat: a + p + "x(1);\n", main: a + p + "y(2);\n", end: a + p + "x(1);\ny(2);\n" + own, want: O });
  t(`${how}: no last line end`, { how, base: a, feat: a + p.trimEnd(), main: a + p.trimEnd(), end: more("\n" + own), want: O });
  t(`${how}: no last line end, on one side only`, { how, base: a, feat: a + p.trimEnd(), main: th + a + p, end: a.length ? th + a + p + own : "", want: O });
  t(`${how}: Windows line ends`, { how, base: crlf(a), feat: crlf(a + p), main: crlf(th + a + p), end: more(crlf(own)), want: O });
  t(`${how}: Windows line ends on main only`, { how, base: a, feat: a + p, main: crlf(th + a + p), end: crlf(th + a + p + own), want: O });
  t(`${how}: main put it at another place`, { how, base: a, feat: a + p, main: p + a, end: p + a + own, want: O });
  t(`${how}: own code in the middle`, { how, base: a, feat: a + p, main: th + a + p, end: (x) => x.replace(real(10, "a"), real(10, "a") + own), want: O });
  t(`${how}: committed`, { how, base: a, feat: a + p, main: th + a + p, end: more(own), want: O, commitIt: true });
}
const big = code(150000, "z"); // about 4 MB
t("large file, 150,000 lines", { base: big, feat: big + p, main: th + big + p, end: more(own), want: O });
t("very large file, over the limit of reading", { base: code(210000, "z"), feat: code(210000, "z") + p, main: th + code(210000, "z") + p, end: (x) => x, want: 0 });
const nul = "// " + "x ".repeat(4500) + "\0\n"; // a zero byte after the first 8,000 bytes, before them without blanks
t("a zero byte late in the file", { base: nul + a, feat: nul + a + p, main: nul + a + p, end: more(own), want: O });
t("binary file, the same on both sides", { file: "b.bin", base: null, feat: Buffer.from([0, 1, 2, 3]), main: Buffer.from([0, 1, 2, 3]), end: (x) => Buffer.from([0, 1, 2, 3]), want: 0 });
t("the same twice in both, the task adds it a third time", { base: a, feat: a + p + p, main: a + p + p, end: more(p), want: size(p) });
t("main took the first part changed", { base: a, feat: a + p, main: a + p.replaceAll("null", "0"), end: a + p.replaceAll("null", "0") + own, want: O });
console.log(`${n - bad} of ${n} right`);
