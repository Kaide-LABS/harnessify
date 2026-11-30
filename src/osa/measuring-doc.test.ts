// The measurement documents: the comparison method and its defect sources, the changed-defaults list, and the rule that no decision code reads
// the measurement record. Reads the repository's own files; no provider, no git.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NOT_OBSERVABLE } from "./measurements.ts";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));

async function text(rel: string): Promise<string> {
  return readFile(join(ROOT, rel), "utf8");
}

test("docs/osa/MEASURING.md describes the fair before/after comparison, the record and what cannot be observed", async () => {
  const doc = (await text("docs/osa/MEASURING.md")).toLowerCase();
  for (const phrase of ["same task", "same models", "same starting commit", "repeated runs", "defects found", "measurements.json", "never committed", "one warning"]) {
    assert.ok(doc.includes(phrase), `MEASURING.md mentions "${phrase}"`);
  }
  const raw = await text("docs/osa/MEASURING.md");
  for (const statement of NOT_OBSERVABLE) {
    assert.ok(raw.includes(statement), `MEASURING.md states: ${statement.slice(0, 60)}...`);
  }
});

test("each defect measure in MEASURING.md names an artifact, and that artifact's name appears in the code that writes it", async () => {
  const doc = await text("docs/osa/MEASURING.md");
  const writers: [string, string][] = [
    ["build-turns.json", "src/util/paths.ts"],
    ["handoff", "src/util/paths.ts"],
    ["evidence.json", "src/agents/application.ts"],
    ["events.jsonl", "src/osa/events.ts"],
  ];
  for (const [artifact, file] of writers) {
    assert.ok(doc.includes(artifact), `MEASURING.md names ${artifact}`);
    assert.ok((await text(file)).includes(artifact), `${file} writes ${artifact}`);
  }
});

test("docs/osa/DEFAULT_CHANGES.md lists the Phase 1 changes with a justification for each", async () => {
  const doc = await text("docs/osa/DEFAULT_CHANGES.md");
  assert.match(doc, /^## Phase 1\b/m);
  assert.match(doc, /Justification/);
  assert.match(doc, /measurements\.json/);
  assert.match(doc, /self-report/);
  assert.match(doc, /no existing configuration default/i);
});

test("docs/osa/DEFAULT_CHANGES.md has a Phase 2 section that names tests.timeoutMs and the baseline run", async () => {
  const doc = await text("docs/osa/DEFAULT_CHANGES.md");
  assert.match(doc, /^## Phase 2\b/m);
  const phase2 = doc.slice(doc.search(/^## Phase 2\b/m));
  assert.ok(phase2.includes("tests.timeoutMs"), "Phase 2 names tests.timeoutMs");
  assert.ok(phase2.includes("baseline run"), "Phase 2 names the baseline run");
  assert.match(phase2, /Opt-out/);
});

test("docs/osa/DEFAULT_CHANGES.md has a Phase 3 section with previous behaviour, new behaviour, justification and opt-out for each change", async () => {
  const doc = await text("docs/osa/DEFAULT_CHANGES.md");
  assert.match(doc, /^## Phase 3\b/m);
  const phase3 = doc.slice(doc.search(/^## Phase 3\b/m));
  const entries = phase3.split(/^### /m).slice(1);
  assert.ok(entries.length >= 7, "Phase 3 lists its changes");
  for (const entry of entries) {
    for (const label of ["Previous behaviour", "New behaviour", "Justification", "Opt-out"]) {
      assert.ok(entry.includes(`**${label}**`), `"${entry.split("\n")[0] ?? ""}" has ${label}`);
    }
  }
  for (const phrase of ["TESTS_NOT_PASSED", "exit code 26", "suite-output/.gitignore", "Tests:", "once per code state", "tests.detect: false"]) {
    assert.ok(phase3.includes(phrase), `Phase 3 mentions "${phrase}"`);
  }
  const measuring = await text("docs/osa/MEASURING.md");
  for (const phrase of ["per_phase_full_suite", "stale", 'kind: "phase"']) assert.ok(measuring.includes(phrase), `MEASURING.md mentions ${phrase}`);
  assert.ok((await text("README.md")).includes("TESTS_NOT_PASSED"), "the README names TESTS_NOT_PASSED");
});

test("the README points to the measurement documents", async () => {
  const readme = await text("README.md");
  assert.ok(readme.includes("docs/osa/MEASURING.md"));
  assert.ok(readme.includes("docs/osa/DEFAULT_CHANGES.md"));
});

test("no decision code imports the measurement module: only the recorder, its tests and the pipeline that writes it", async () => {
  const allowed = new Set(["src/osa/measurements.ts", "src/osa/measurements.test.ts", "src/osa/measurements-compat.test.ts", "src/osa/measurements-e2e.test.ts", "src/osa/test-command-e2e.test.ts", "src/osa/phase3-e2e.test.ts", "src/osa/measuring-doc.test.ts", "src/osa/pipeline.ts"]);
  const files = (await readdir(join(ROOT, "src"), { recursive: true })).filter((f) => f.endsWith(".ts"));
  const importers: string[] = [];
  for (const file of files) {
    const rel = relative(ROOT, join(ROOT, "src", file)).split("\\").join("/");
    if (rel === "src/osa/measurements.ts") continue;
    const source = await readFile(join(ROOT, "src", file), "utf8");
    if (/from\s+["'][^"']*measurements\.ts["']/.test(source)) importers.push(rel);
  }
  const unexpected = importers.filter((f) => !allowed.has(f));
  assert.deepEqual(unexpected, [], "only the pipeline writes the measurement record");
});
