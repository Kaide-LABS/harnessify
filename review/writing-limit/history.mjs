// How well can plain code guess the size of a change before it is written? A backtest on git history.
// usage: node history.mjs <repo> [<repo> ...]
// For every commit that is not a merge: the size of what it added (counted code only), and what four simple estimators,
// that see only EARLIER commits and the commit's subject line, would have guessed. No model is called.
import { execFileSync } from "node:child_process";
import { classOf, median, netAdded, nws, quantile, units } from "./lib.mjs";

const git = (repo, args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 1 << 30 });

function kindOf(subject) {
  const s = subject.toLowerCase();
  if (/^(docs?|readme|test plan)\b|^docs?[:,]/.test(s)) return "docs";
  if (/\b(fix|bug|repair|correct|regression|nit|nits)\b/.test(s)) return "fix";
  if (/\b(refactor|rename|move|extract|clean|simplif|split)\w*\b/.test(s)) return "refactor";
  if (/^(tests?|bench)\b/.test(s)) return "test";
  return "feature";
}

function commits(repo) {
  const out = [];
  const log = git(repo, ["log", "--no-merges", "--reverse", "--format=%H%x09%s"]).trim().split("\n");
  for (const row of log) {
    const [sha, subject] = row.split("\t");
    const diff = git(repo, ["show", "--format=", "--unified=0", "--no-renames", "--no-color", "--no-ext-diff", sha]);
    const by = new Map();
    let file = null;
    for (const l of diff.split("\n")) {
      if (l.startsWith("+++ ")) file = l === "+++ /dev/null" ? null : l.slice(6);
      else if (l.startsWith("--- ")) {
        if (l !== "--- /dev/null") file = l.slice(6);
      } else if (file !== null && (l.startsWith("+") || l.startsWith("-"))) {
        const f = by.get(file) ?? by.set(file, { added: [], removed: [] }).get(file);
        (l.startsWith("+") ? f.added : f.removed).push(l.slice(1));
      }
    }
    const sum = { code: { lines: 0, nws: 0, units: 0, gross: 0 }, test: { lines: 0, nws: 0, units: 0, gross: 0 }, files: 0 };
    const added = { code: [], test: [] };
    const removed = { code: [], test: [] };
    for (const [path, f] of by) {
      const c = classOf(path);
      if (c !== "code" && c !== "test") continue;
      if (c === "code") sum.files += 1;
      added[c].push(...f.added);
      removed[c].push(...f.removed);
    }
    for (const c of ["code", "test"]) {
      const net = netAdded(added[c], removed[c]).join("\n");
      sum[c] = { lines: net === "" ? 0 : net.split("\n").length, nws: nws(net), units: units(net), gross: units(added[c].join("\n")) };
    }
    out.push({ sha, subject, kind: kindOf(subject), ...sum });
  }
  return out;
}

const pct = (x) => `${(100 * x).toFixed(0)}%`;
const fmt = (x) => (Number.isFinite(x) ? x.toFixed(x < 10 ? 2 : 0) : "-");

function score(name, pairs) {
  // pairs: [guess, actual]; the error is the factor between them.
  const f = pairs.filter(([g, a]) => g > 0 && a > 0).map(([g, a]) => Math.max(g / a, a / g)).sort((x, y) => x - y);
  const over = pairs.filter(([g, a]) => g > 0 && a > 0 && a > g).length;
  const within = (k) => f.filter((x) => x <= k).length / f.length;
  console.log(`| ${name} | ${f.length} | ${fmt(quantile(f, 0.5))}x | ${fmt(quantile(f, 0.9))}x | ${pct(within(1.5))} | ${pct(within(2))} | ${pct(over / f.length)} |`);
}

for (const repo of process.argv.slice(2)) {
  const all = commits(repo);
  const coding = all.filter((c) => c.code.units >= 20); // commits that wrote code at all
  console.log(`\n## ${repo.split("/").pop()}: ${all.length} commits that are not merges, ${coding.length} of them add at least 20 units of counted code\n`);

  console.log("Size of what a commit adds, counted code only (tests apart):\n");
  console.log("| measure | P10 | P25 | median | P75 | P90 | P90 / P10 |");
  console.log("|---|---:|---:|---:|---:|---:|---:|");
  for (const m of ["units", "nws", "lines"]) {
    const s = coding.map((c) => c.code[m]).sort((a, b) => a - b);
    console.log(`| ${m} | ${[0.1, 0.25, 0.5, 0.75, 0.9].map((q) => quantile(s, q)).join(" | ")} | ${fmt(quantile(s, 0.9) / quantile(s, 0.1))} |`);
  }
  const ratio = (f) => coding.map(f).filter(Number.isFinite).sort((a, b) => a - b);
  const r1 = ratio((c) => c.code.nws / c.code.units);
  const r2 = ratio((c) => c.code.units / c.code.lines);
  const r3 = ratio((c) => c.code.units / c.code.gross);
  const r4 = ratio((c) => c.test.units / c.code.units);
  console.log(`\n- characters without whitespace per unit: median ${fmt(median(r1))}, P10 ${fmt(quantile(r1, 0.1))}, P90 ${fmt(quantile(r1, 0.9))}`);
  console.log(`- units per line: median ${fmt(median(r2))}, P10 ${fmt(quantile(r2, 0.1))}, P90 ${fmt(quantile(r2, 0.9))}`);
  console.log(`- share of the added lines left after moved and re-indented lines are taken out: median ${pct(median(r3))}, P10 ${pct(quantile(r3, 0.1))}`);
  console.log(`- test units per code unit in the same commit: median ${fmt(median(r4))}, P75 ${fmt(quantile(r4, 0.75))}, P90 ${fmt(quantile(r4, 0.9))}`);

  console.log("\nBy kind (read from the subject line by keywords):\n");
  console.log("| kind | commits | P25 | median | P75 |");
  console.log("|---|---:|---:|---:|---:|");
  for (const k of ["fix", "feature", "refactor", "test", "docs"]) {
    const s = coding.filter((c) => c.kind === k).map((c) => c.code.units).sort((a, b) => a - b);
    if (s.length > 0) console.log(`| ${k} | ${s.length} | ${quantile(s, 0.25)} | ${quantile(s, 0.5)} | ${quantile(s, 0.75)} |`);
  }

  // Estimators. Each sees only the commits before the one it guesses. The first 20 coding commits are warm-up.
  const E = { global: [], kind: [], subject: [], files: [], oracle4: [], p75kind: [] };
  const cuts = (() => {
    const s = coding.map((c) => c.code.units).sort((a, b) => a - b);
    return [quantile(s, 0.25), quantile(s, 0.5), quantile(s, 0.75)];
  })();
  for (let i = 20; i < coding.length; i++) {
    const past = coding.slice(0, i);
    const c = coding[i];
    const actual = c.code.units;
    E.global.push([median(past.map((p) => p.code.units)), actual]);
    const same = past.filter((p) => p.kind === c.kind);
    const base = same.length >= 5 ? same : past;
    E.kind.push([median(base.map((p) => p.code.units)), actual]);
    E.p75kind.push([quantile(base.map((p) => p.code.units).sort((a, b) => a - b), 0.75), actual]);
    // log size against log length of the subject line, least squares on the past
    const xs = past.map((p) => Math.log(p.subject.length));
    const ys = past.map((p) => Math.log(p.code.units));
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    const slope = xs.reduce((a, x, j) => a + (x - mx) * (ys[j] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
    E.subject.push([Math.exp(my + slope * (Math.log(c.subject.length) - mx)), actual]);
    // if the number of files to be touched were known in advance: median units per file so far, times the files
    E.files.push([median(past.map((p) => p.code.units / Math.max(1, p.files))) * Math.max(1, c.files), actual]);
    // if the right one of four size classes (the quartiles of this repository) were known in advance: the median of that class
    const cls = (u) => cuts.filter((q) => u > q).length;
    const inClass = past.filter((p) => cls(p.code.units) === cls(actual));
    E.oracle4.push([median((inClass.length > 0 ? inClass : past).map((p) => p.code.units)), actual]);
  }
  if (E.global.length < 30) {
    console.log("\nToo few commits here to test an estimator.");
    continue;
  }
  console.log("\nGuessing the size of the next commit (units of counted code) from earlier commits only:\n");
  console.log("| estimator | commits guessed | median error | P90 error | within 1.5x | within 2x | actual above the guess |");
  console.log("|---|---:|---:|---:|---:|---:|---:|");
  score("median of all earlier commits", E.global);
  score("median of earlier commits of the same kind", E.kind);
  score("P75 of earlier commits of the same kind", E.p75kind);
  score("fitted on the length of the subject line", E.subject);
  score("CHEAT: number of files known in advance", E.files);
  score("CHEAT: the right one of four size classes known in advance", E.oracle4);
}
