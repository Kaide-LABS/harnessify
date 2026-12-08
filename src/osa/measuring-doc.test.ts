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

type Source = { readonly artifacts: readonly (readonly [string, string])[]; readonly fields: readonly (readonly [string, string])[] };

const DEFECT_SOURCES: Readonly<Record<number, Source>> = {
  1: {
    artifacts: [
      ["build-turns.json", "src/util/paths.ts"],
      ["handoff", "src/util/paths.ts"],
    ],
    fields: [
      ["turn_index", "src/dispatch/turn-ledger.ts"],
      ["slot_index", "src/dispatch/turn-ledger.ts"],
      ["continuity_verdict", "src/cli/run.ts"],
    ],
  },
  2: {
    artifacts: [["handoff", "src/util/paths.ts"]],
    fields: [
      ["status", "src/domain/relay.ts"],
      ["work_done", "src/domain/relay.ts"],
      ["open_questions", "src/domain/relay.ts"],
    ],
  },
  3: {
    artifacts: [
      ["measurements.json", "src/util/paths.ts"],
      ["suite-runs.json", "src/util/paths.ts"],
      ["osa_suite_runs", "src/osa/measurements.ts"],
    ],
    fields: [
      ["kind", "src/osa/test-runner.ts"],
      ["stale", "src/osa/measurements.ts"],
      ["result", "src/osa/measurements.ts"],
      ["passed", "src/osa/suite-results.ts"],
    ],
  },
  4: {
    artifacts: [
      ["evidence.json", "src/agents/application.ts"],
      ["events.jsonl", "src/osa/events.ts"],
      ["application_check", "src/osa/events.ts"],
    ],
    fields: [],
  },
  5: { artifacts: [], fields: [["starting_commit", "src/osa/measurements.ts"]] },
  6: { artifacts: [], fields: [] },
};

function defectItems(doc: string): Map<number, string> {
  const start = doc.indexOf("- **Defects found as well as speed**");
  const end = doc.indexOf("## Reading a record");
  assert.ok(start >= 0 && end > start, "MEASURING.md lists the defect measures");
  const items = new Map<number, string>();
  for (const m of doc.slice(start, end).matchAll(/^ {2}(\d)\. (.+)$/gm)) items.set(Number(m[1]), m[2] ?? "");
  return items;
}

test("each defect measure in MEASURING.md names its source, and every artifact or field it names is written by the code named for it", async () => {
  const items = defectItems(await text("docs/osa/MEASURING.md"));
  assert.deepEqual([...items.keys()], [1, 2, 3, 4, 5, 6], "six defect measures");
  for (const [n, source] of Object.entries(DEFECT_SOURCES)) {
    const item = items.get(Number(n)) ?? "";
    for (const [artifact, file] of source.artifacts) {
      assert.ok(item.includes(artifact), `measure ${n} names ${artifact}`);
      assert.ok((await text(file)).includes(artifact), `${file} writes ${artifact}`);
    }
    for (const [field, file] of source.fields) {
      assert.ok(item.includes(field), `measure ${n} names the field ${field}`);
      assert.ok((await text(file)).includes(field), `${file} holds the field ${field}`);
    }
    const covered = [...source.artifacts, ...source.fields];
    for (const m of item.matchAll(/`([^`]+)`/g)) {
      const token = m[1] ?? "";
      const ok = covered.some(([name, file]) => token.includes(name) || token === file);
      assert.ok(ok, `measure ${n} names \`${token}\`, which no source above accounts for`);
    }
  }
});

test("measure 5 is stated as not yet defined and names what it will read; measure 6 is counted by a person and Harnessify writes nothing for it", async () => {
  const items = defectItems(await text("docs/osa/MEASURING.md"));
  const five = items.get(5) ?? "";
  assert.ok(five.toLowerCase().includes("not yet defined"), "measure 5 says it is not yet defined");
  assert.ok(five.includes("`starting_commit`"), "measure 5 names the git history it will read");
  const six = items.get(6) ?? "";
  assert.ok(six.includes("a person"), "measure 6 is counted by a person");
  assert.ok(six.includes("Harnessify writes nothing"), "measure 6 says Harnessify writes no file or field for it");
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
