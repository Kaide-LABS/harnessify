// The `history.runFiles` config section (OSA backlog item 7, step 3): "keep" by default, "tidy" opt-in, typos are loud; and the matching entry in
// `osa features` / `osa doctor`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { OsaConfig, defaultOsaConfig } from "./osa-config.ts";
import { UsageError } from "./errors.ts";
import { applyFeatureFlags, describeFeatures, describeHistoryFeatures, parseFeatureFlag, renderFeatures } from "../features/features.ts";
import { explicitFeatureKeys, loadOsaConfig } from "../util/config-file.ts";
import { featureReport } from "../cli/doctor.ts";

test("an absent history key and an absent runFiles both resolve to keep", () => {
  assert.equal(defaultOsaConfig().history.runFiles, "keep");
  assert.equal(OsaConfig.parse({}).history.runFiles, "keep");
  assert.equal(OsaConfig.parse({ history: {} }).history.runFiles, "keep");
  assert.equal(OsaConfig.parse({ process: { level: "auto" } }).history.runFiles, "keep");
});

test("tidy and keep are accepted; any other value is refused", () => {
  assert.equal(OsaConfig.parse({ history: { runFiles: "tidy" } }).history.runFiles, "tidy");
  assert.equal(OsaConfig.parse({ history: { runFiles: "keep" } }).history.runFiles, "keep");
  assert.throws(() => OsaConfig.parse({ history: { runFiles: "yes" } }));
  assert.throws(() => OsaConfig.parse({ history: { runFiles: true } }));
  assert.throws(() => OsaConfig.parse({ history: { runFiles: "TIDY" } }));
});

test("an unknown key under history, and an unknown key beside it, are a loud error", () => {
  assert.throws(() => OsaConfig.parse({ history: { runFile: "tidy" } }));
  assert.throws(() => OsaConfig.parse({ history: { runFiles: "tidy", extra: 1 } }));
  assert.throws(() => OsaConfig.parse({ histories: { runFiles: "tidy" } }));
});

test("the config file loader accepts history.runFiles and fails loudly on a typo", async () => {
  const dir = await mkdtemp(join(tmpdir(), "osa-hist-cfg-"));
  try {
    assert.equal((await loadOsaConfig(dir)).config.history.runFiles, "keep");
    await writeFile(join(dir, "osa.config.json"), JSON.stringify({ history: { runFiles: "tidy" } }), "utf8");
    const loaded = await loadOsaConfig(dir);
    assert.equal(loaded.config.history.runFiles, "tidy");
    assert.equal(loaded.explicit.historyRunFiles, true);
    await writeFile(join(dir, "osa.config.json"), JSON.stringify({ history: { runfiles: "tidy" } }), "utf8");
    await assert.rejects(() => loadOsaConfig(dir), UsageError);
    await writeFile(join(dir, "osa.config.json"), JSON.stringify({ history: { runFiles: "maybe" } }), "utf8");
    await assert.rejects(() => loadOsaConfig(dir), UsageError);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("explicitFeatureKeys sees whether the file itself sets history.runFiles", () => {
  assert.equal(explicitFeatureKeys({}).historyRunFiles, false);
  assert.equal(explicitFeatureKeys({ history: {} }).historyRunFiles, false);
  assert.equal(explicitFeatureKeys({ history: { runFiles: "keep" } }).historyRunFiles, true);
});

test("the feature list is unchanged for the plug-ins; history.runFiles is its own entry with a plain-language note", () => {
  const dflt = defaultOsaConfig();
  assert.deepEqual(describeFeatures(dflt).map((f) => f.id), ["index.engine", "trim.enabled", "intake.quoteStatedRules"]);
  const kept = describeHistoryFeatures(dflt);
  assert.equal(kept.length, 1);
  assert.deepEqual([kept[0]?.id, kept[0]?.value, kept[0]?.enabled, kept[0]?.source], ["history.runFiles", "keep", false, "default"]);
  assert.match(kept[0]?.note ?? "", /keep: today's behaviour/);
  assert.match(kept[0]?.setting ?? "", /history\.runFiles: "keep" \| "tidy"/);

  const file = OsaConfig.parse({ history: { runFiles: "tidy" } });
  const tidy = describeHistoryFeatures(file, { indexEngine: false, trim: false, quoteStatedRules: false, historyRunFiles: true });
  assert.deepEqual([tidy[0]?.value, tidy[0]?.enabled, tidy[0]?.source], ["tidy", true, "config"]);
  assert.match(tidy[0]?.note ?? "", /rewrite that run's local commits so runs\/<id>\/ is not in them/);
  assert.match(tidy[0]?.note ?? "", /refs\/osa\/runs\/<id>/);
});

test("--tidy-run-files and --no-tidy-run-files override the file, and describe it as set by flag", () => {
  assert.deepEqual(parseFeatureFlag(["--tidy-run-files"], 0), { patch: { tidyRunFiles: true }, last: 0 });
  assert.deepEqual(parseFeatureFlag(["--no-tidy-run-files"], 0), { patch: { tidyRunFiles: false }, last: 0 });
  const file = OsaConfig.parse({ history: { runFiles: "tidy" } });
  assert.equal(applyFeatureFlags(file, { tidyRunFiles: false }).history.runFiles, "keep");
  assert.equal(applyFeatureFlags(defaultOsaConfig(), { tidyRunFiles: true }).history.runFiles, "tidy");
  assert.equal(applyFeatureFlags(file, {}).history.runFiles, "tidy");
  const flags = { tidyRunFiles: true } as const;
  const state = describeHistoryFeatures(applyFeatureFlags(defaultOsaConfig(), flags), undefined, flags)[0];
  assert.deepEqual([state?.value, state?.source], ["tidy", "flag"]);
});

test("osa features and osa doctor list history.runFiles", async () => {
  const all = [...describeFeatures(defaultOsaConfig()), ...describeHistoryFeatures(defaultOsaConfig())];
  assert.match(renderFeatures(all), /tidy a finished run's files out of the git history[\s\S]*history\.runFiles: "keep" \| "tidy"/);

  const dir = await mkdtemp(join(tmpdir(), "osa-hist-doctor-"));
  try {
    await writeFile(join(dir, "osa.config.json"), JSON.stringify({ history: { runFiles: "tidy" } }), "utf8");
    const report = await featureReport(dir, {});
    assert.equal(report.features?.length, 3, "the plug-in list stays a fixed three");
    const entry = report.history?.find((f) => f.id === "history.runFiles");
    assert.deepEqual([entry?.value, entry?.enabled, entry?.source], ["tidy", true, "config"]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("the osa features command prints history.runFiles (text, and under its own json key) and honours --tidy-run-files", async () => {
  const { execFileSync } = await import("node:child_process");
  const main = new URL("../cli/main.ts", import.meta.url);
  const dir = await mkdtemp(join(tmpdir(), "osa-hist-features-"));
  try {
    const run = (...args: string[]): string => execFileSync(process.execPath, [fileURLToPath(main), "features", "--repo-dir", dir, ...args], { encoding: "utf8" });
    assert.match(run(), /tidy a finished run's files out of the git history[\s\S]*state:\s+disabled \(keep\), set by default[\s\S]*keep: today's behaviour/);
    const json = JSON.parse(run("--json", "--tidy-run-files")) as { features: { id: string }[]; history: { id: string; value: string; source: string }[] };
    assert.deepEqual(json.features.map((f) => f.id), ["index.engine", "trim.enabled", "intake.quoteStatedRules"]);
    assert.deepEqual(json.history.map((f) => [f.id, f.value, f.source]), [["history.runFiles", "tidy", "flag"]]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
