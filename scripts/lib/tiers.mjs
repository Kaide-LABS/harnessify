// Tiered-testing core: discovery, manifest, import graph and affected-test selection.
// Dependency-free (Node built-ins only) and pure where possible so it can be unit tested on temp folders.
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, dirname, posix } from "node:path";

export const TEST_RE = /\.test\.(ts|mjs|js)$/;
const CODE_RE = /\.(ts|mts|mjs|js|cjs|ps1)$/;
const SKIP_DIRS = new Set(["node_modules", ".git", "dist"]);
export const DEFAULT_THRESHOLD_SECONDS = 10;

/** Forward-slash, repo-relative form of a path (Windows safe). */
export function norm(p) {
  return p.replace(/\\/g, "/").replace(/^\.\//, "");
}

function walk(root, rel, out) {
  let entries;
  try {
    entries = readdirSync(join(root, rel), { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (SKIP_DIRS.has(e.name)) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) walk(root, r, out);
    else out.push(r);
  }
}

/** Every repo file under the given top-level dirs, sorted, forward-slash relative. */
export function listFiles(root, dirs) {
  const out = [];
  for (const d of dirs) if (existsSync(join(root, d))) walk(root, d, out);
  return out.sort();
}

/** The test files the full suite runs: the same globs as `npm test` (src and bench, *.test.ts). */
export function discoverTests(root) {
  return listFiles(root, ["src", "bench"]).filter((f) => f.endsWith(".test.ts"));
}

// ---------------------------------------------------------------- manifest

export function emptyManifest() {
  return { thresholdSeconds: DEFAULT_THRESHOLD_SECONDS, overrides: {}, files: {} };
}

/**
 * Build the manifest. `timings` maps file -> seconds. A file's tier is: its override if any, else "slow" if
 * seconds >= threshold, else "fast". A file with no timing and no override is "unclassified" (runs in the
 * slow/full tier, and `checkManifest` fails until it is measured).
 */
export function buildManifest({ files, timings, overrides = {}, thresholdSeconds = DEFAULT_THRESHOLD_SECONDS }) {
  const out = {};
  for (const f of [...files].sort()) {
    const s = timings[f];
    const seconds = typeof s === "number" ? Math.round(s * 100) / 100 : null;
    let tier;
    let reason;
    if (overrides[f]) {
      tier = overrides[f];
      reason = "override";
    } else if (seconds === null) {
      tier = "slow";
      reason = "unmeasured";
    } else {
      tier = seconds >= thresholdSeconds ? "slow" : "fast";
      reason = "measured";
    }
    out[f] = { tier, seconds, reason };
  }
  const sortedOverrides = {};
  for (const k of Object.keys(overrides).sort()) sortedOverrides[k] = overrides[k];
  return { thresholdSeconds, overrides: sortedOverrides, files: out };
}

/** Returns { unclassified, stale, badTier }. CI fails when unclassified or badTier is non-empty. */
export function checkManifest(manifest, files) {
  const listed = manifest.files ?? {};
  const present = new Set(files);
  const unclassified = files.filter((f) => !listed[f] || listed[f].reason === "unmeasured").sort();
  const stale = Object.keys(listed).filter((f) => !present.has(f)).sort();
  const badTier = Object.keys(listed).filter((f) => listed[f].tier !== "fast" && listed[f].tier !== "slow");
  return { unclassified, stale, badTier };
}

/** Tier of a file for selection: unlisted files are treated as slow (the full tier) until classified. */
export function tierOf(manifest, file) {
  return manifest.files?.[file]?.tier ?? "slow";
}

// ---------------------------------------------------------------- import graph

const IMPORT_RES = [
  /\bfrom\s*["']([^"']+)["']/g, // import x from "y" / export * from "y"
  /\bimport\s*["']([^"']+)["']/g, // import "y"
  /\bimport\s*\(\s*["']([^"']+)["']/g, // import("y")
  /\brequire\s*\(\s*["']([^"']+)["']/g,
];
// Path-ish string literals ("../cli/main.ts", "scripts/x.mjs", "main.js"): tests reach code by spawning it.
const PATH_LITERAL_RE = /["'`]([A-Za-z0-9_@./\\-]*[A-Za-z0-9_-]\.(?:ts|mts|mjs|js|cjs|ps1|json))["'`]/g;

// Drop block comments that start a line (glob strings are safe) and `//` comments (not URLs) so prose is not scanned.
export function stripComments(text) {
  return text.replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, "").replace(/(^|[\s;,{}()])\/\/[^\n]*/g, "$1");
}

function resolveRelative(fromFile, spec, fileSet) {
  const base = posix.normalize(posix.join(posix.dirname(fromFile), spec));
  const cands = [base];
  const m = /^(.*)\.(js|mjs|cjs)$/.exec(base);
  if (m) cands.push(`${m[1]}.ts`, `${m[1]}.mts`);
  cands.push(`${base}.ts`, `${base}/index.ts`, `${base}.js`, `${base}/index.js`);
  return cands.find((c) => fileSet.has(c)) ?? null;
}

function stem(p) {
  const b = posix.basename(p);
  return b.replace(/\.(d\.)?(ts|mts|mjs|js|cjs|ps1)$/, "");
}

/**
 * Edges file -> files it depends on, over `codeFiles` (repo-relative). Three sources, all conservative:
 *  1. relative imports (static, export-from, dynamic);
 *  2. path-like string literals, matched exactly then by stem (a test that spawns "main.js" or "../cli/main.ts"
 *     depends on every code file with stem "main");
 *  3. a mention of `dist` (the compiled build) depends on every non-test file under src/ (a build input).
 */
export function buildImportGraph(root, codeFiles, readText = (f) => readFileSync(join(root, f), "utf8")) {
  const fileSet = new Set(codeFiles);
  const byStem = new Map();
  for (const f of codeFiles) {
    const s = stem(f);
    if (!byStem.has(s)) byStem.set(s, []);
    byStem.get(s).push(f);
  }
  const srcNonTest = codeFiles.filter((f) => f.startsWith("src/") && !TEST_RE.test(f));
  const deps = new Map();
  for (const f of codeFiles) {
    let text;
    try {
      text = readText(f);
    } catch {
      deps.set(f, new Set());
      continue;
    }
    text = stripComments(text);
    const set = new Set();
    for (const re of IMPORT_RES) {
      for (const m of text.matchAll(re)) {
        const spec = m[1];
        if (spec.startsWith(".")) {
          const r = resolveRelative(f, spec, fileSet);
          if (r) set.add(r);
        }
      }
    }
    for (const m of text.matchAll(PATH_LITERAL_RE)) {
      const lit = norm(m[1]);
      if (lit.endsWith(".json")) continue; // data files are handled by the mention scan, not as code
      if (fileSet.has(lit)) set.add(lit);
      const rel = lit.startsWith(".") ? resolveRelative(f, lit, fileSet) : null;
      if (rel) set.add(rel);
      // Stem matching is for tests only: they reach code by spawning it by name. In production code a literal
      // such as "main.js" in a message is just text.
      if (TEST_RE.test(f)) for (const c of byStem.get(stem(lit)) ?? []) set.add(c);
    }
    if (/\bdist\b/.test(text) && TEST_RE.test(f)) for (const c of srcNonTest) set.add(c);
    set.delete(f);
    // Production code never depends on a test file (a literal such as "registry.test.ts" in a fixture string is data).
    if (!TEST_RE.test(f)) for (const d of [...set]) if (TEST_RE.test(d)) set.delete(d);
    deps.set(f, set);
  }
  return deps;
}

/** All files that transitively depend on `start` (reverse reachability), excluding `start`. */
export function dependents(deps, start) {
  const rev = new Map();
  for (const [f, set] of deps) for (const d of set) (rev.get(d) ?? rev.set(d, []).get(d)).push(f);
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const cur = queue.pop();
    for (const n of rev.get(cur) ?? []) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  seen.delete(start);
  return seen;
}

// ---------------------------------------------------------------- selection

// Files whose change cannot be mapped to tests by imports: any change selects the whole slow tier.
const UNMAPPABLE_RES = [
  /^package(-lock)?\.json$/,
  /^tsconfig[^/]*\.json$/,
  /^\.github\//,
  /^\.node-version$|^\.nvmrc$|^\.npmrc$|^\.gitattributes$|^\.gitignore$/,
];
// Tooling for the tiers themselves: covered by its own fast tests, selects no slow tests.
const TIER_TOOLING_RES = [/^scripts\/test-tiers\./, /^scripts\/affected-tests\./, /^scripts\/run-tests\./, /^scripts\/lib\/tiers\./];
// Pure prose / assets that a test could only see by reading them by path; the mention scan decides.
const MENTION_ONLY_RES = [/\.md$/i, /^docs\//, /^examples\//, /^evals\//, /^runs\//, /^LICENSE$/, /^NOTICE$/];

/** The text of each test file, for the by-path mention scan. */
function mentions(text, path) {
  const base = posix.basename(path);
  const dir = posix.dirname(path);
  if (text.includes(path) || text.includes(base)) return true;
  const lastDir = posix.basename(dir);
  if (dir !== "." && lastDir.length >= 3 && (text.includes(`"${lastDir}"`) || text.includes(`'${lastDir}'`))) return true;
  return dir !== "." && text.includes(`${dir}/`);
}

/**
 * Select slow test files for a set of changed files.
 * Returns { selected: Map<testFile, reasons[]>, unmappable: [{file, why}], ignored: [{file, why}], all: bool }.
 * `all: true` means the full slow tier is selected.
 */
export function selectAffected({ root, changed, manifest, testFiles, readText = (f) => readFileSync(join(root, f), "utf8") }) {
  const tests = testFiles ?? discoverTests(root);
  const slow = tests.filter((t) => tierOf(manifest, t) === "slow");
  const slowSet = new Set(slow);
  const selected = new Map();
  const add = (t, why) => {
    if (!slowSet.has(t)) return;
    if (!selected.has(t)) selected.set(t, []);
    selected.get(t).push(why);
  };
  const unmappable = [];
  const ignored = [];
  let all = false;

  const codeFiles = listFiles(root, ["src", "bench", "scripts"]).filter((f) => CODE_RE.test(f));
  const deps = buildImportGraph(root, codeFiles, readText);
  const testText = new Map();
  const textOf = (t) => {
    if (!testText.has(t)) {
      try {
        testText.set(t, readText(t));
      } catch {
        testText.set(t, "");
      }
    }
    return testText.get(t);
  };

  // An unlisted (unclassified) test file always runs: it is slow until someone classifies it.
  for (const t of tests) if (!manifest.files?.[t]) add(t, "unclassified (not in manifest)");

  for (const raw of changed) {
    const f = norm(raw);
    if (!f) continue;
    if (TEST_RE.test(f) && f.match(/^(src|bench)\//)) {
      add(f, "test file changed");
      // A changed test may also import helpers; the helper is not changed, so nothing else to do.
      continue;
    }
    if (TIER_TOOLING_RES.some((re) => re.test(f))) {
      ignored.push({ file: f, why: "tier tooling (covered by its own fast tests)" });
      continue;
    }
    if (UNMAPPABLE_RES.some((re) => re.test(f))) {
      unmappable.push({ file: f, why: "config/workflow file that cannot be mapped" });
      all = true;
      continue;
    }
    if (CODE_RE.test(f) && /^(src|bench|scripts)\//.test(f)) {
      if (!deps.has(f)) {
        // Deleted or new-and-unreadable: treat as unmappable rather than guess.
        unmappable.push({ file: f, why: "code file not in the import graph (deleted or unreadable)" });
        all = true;
        continue;
      }
      const dep = dependents(deps, f);
      let hit = false;
      for (const d of dep) {
        if (TEST_RE.test(d) && /^(src|bench)\//.test(d)) {
          add(d, `imports ${f} (transitively)`);
          hit = true;
        }
      }
      // Tests that mention the file by path (read as data, e.g. a script spawned by name).
      for (const t of tests) if (textOf(t).includes(posix.basename(f)) && !dep.has(t)) add(t, `mentions ${posix.basename(f)}`);
      if (!hit) ignored.push({ file: f, why: "no test imports it" });
      continue;
    }
    // Data / prose / fixtures: select tests that refer to the file by path, else decide by kind.
    let hit = false;
    for (const t of tests) {
      if (mentions(textOf(t), f)) {
        add(t, `references ${f} by path`);
        hit = true;
      }
    }
    if (hit) continue;
    if (MENTION_ONLY_RES.some((re) => re.test(f))) {
      ignored.push({ file: f, why: "prose/asset not referenced by any test" });
      continue;
    }
    unmappable.push({ file: f, why: "unknown file kind (fixture, golden or data) not referenced by path" });
    all = true;
  }
  if (all) for (const t of slow) add(t, "full slow tier (unmappable change)");
  return { selected, unmappable, ignored, all };
}

// ---------------------------------------------------------------- sharding

/** Deterministic greedy balancing by recorded seconds (unmeasured = threshold). Returns the files of shard i of n. */
export function shardFiles(files, manifest, index, total) {
  if (total <= 1) return [...files].sort();
  const w = (f) => manifest.files?.[f]?.seconds ?? manifest.thresholdSeconds ?? DEFAULT_THRESHOLD_SECONDS;
  const sorted = [...files].sort((a, b) => w(b) - w(a) || (a < b ? -1 : 1));
  const loads = new Array(total).fill(0);
  const bins = Array.from({ length: total }, () => []);
  for (const f of sorted) {
    let k = 0;
    for (let i = 1; i < total; i++) if (loads[i] < loads[k]) k = i;
    loads[k] += w(f) + 0.5;
    bins[k].push(f);
  }
  return bins[index - 1].sort();
}
