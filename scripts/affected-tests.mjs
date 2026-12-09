#!/usr/bin/env node
// Select the slow test files affected by a change.
//   node scripts/affected-tests.mjs [--base <ref>] [--changed a,b,c] [--json] [--files-only]
// Default base: merge-base of HEAD and origin/main (else main). Prints each selected file with its reasons,
// the files selected "because unmappable", and the ignored ones.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { selectAffected, discoverTests, tierOf } from "./lib/tiers.mjs";
import { loadManifest } from "./test-tiers.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function git(args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

export function changedFiles(base) {
  let b = base;
  if (!b) {
    for (const ref of ["origin/main", "main"]) {
      try {
        b = git(["merge-base", "HEAD", ref]).trim();
        break;
      } catch {}
    }
  }
  if (!b) return null; // cannot determine: caller must fall back to the full slow tier
  const tracked = git(["diff", "--name-only", "--no-renames", `${b}...HEAD`]);
  const worktree = git(["diff", "--name-only", "--no-renames", "HEAD"]); // uncommitted edits count locally
  const untracked = git(["ls-files", "--others", "--exclude-standard"]);
  return [...new Set([tracked, worktree, untracked].join("\n").split(/\r?\n/).filter(Boolean))].sort();
}

export function plan({ base, changed } = {}) {
  const manifest = loadManifest();
  const tests = discoverTests(root);
  const list = changed ?? changedFiles(base);
  const slow = tests.filter((t) => tierOf(manifest, t) === "slow");
  if (list === null) {
    const selected = new Map(slow.map((t) => [t, ["full slow tier (could not determine the base commit)"]]));
    return { changed: [], selected, unmappable: [{ file: "(no base)", why: "base commit unknown" }], ignored: [], all: true, slow };
  }
  const r = selectAffected({ root, changed: list, manifest, testFiles: tests });
  return { changed: list, ...r, slow };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const val = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined);
  const changed = val("--changed") ? val("--changed").split(",").filter(Boolean) : undefined;
  const p = plan({ base: val("--base"), changed });
  const files = [...p.selected.keys()].sort();
  if (args.includes("--files-only")) {
    console.log(files.join("\n"));
  } else if (args.includes("--json")) {
    console.log(JSON.stringify({ changed: p.changed, all: p.all, files, unmappable: p.unmappable, ignored: p.ignored }, null, 2));
  } else {
    console.log(`changed files: ${p.changed.length}`);
    console.log(`slow tests selected: ${files.length} of ${p.slow.length}${p.all ? "  (FULL slow tier: unmappable change)" : ""}`);
    for (const f of files) console.log(`  ${f}\n      ${[...new Set(p.selected.get(f))].slice(0, 3).join("; ")}`);
    if (p.unmappable.length) {
      console.log("selected because unmappable:");
      for (const u of p.unmappable) console.log(`  ${u.file}: ${u.why}`);
    }
    if (p.ignored.length) {
      console.log("changed, no slow test affected:");
      for (const u of p.ignored) console.log(`  ${u.file}: ${u.why}`);
    }
  }
}
