// `osa doctor` and Kiro CLI: the install and sign-in checks come from preflight; the warnings about the project folder and the personal
// ~/.kiro files, and the model list, are added only when kiro-cli is installed. Every test injects a preflight, a home folder and a model
// lister: no real Kiro is run and the real home is never read.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { KiroListedModel } from "../adapters/kiro-cli.ts";
import type { PreflightReport } from "../ports/provider-adapter.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { runDoctor } from "./doctor.ts";

const kiro = (over: Partial<PreflightReport> = {}): PreflightReport => ({ provider: "kiro-cli", cliFound: true, version: "3.8.0", versionInRange: true, authenticated: true, authState: "authenticated", problems: [], ...over });
const listedModel = (id: string, kiroExcluded = false): KiroListedModel => ({ id, description: "", kiroExcluded });
const claude: PreflightReport = { provider: "claude-code", cliFound: true, version: "2.1.211", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] };

function summary(providers: PreflightReport[]): PreflightSummary {
  return { node: { found: true, version: "24.0.0", inRange: true }, git: { found: true, version: "2.54.0", inRange: true }, providers, ok: true, problems: [], warnings: [] };
}

async function fixtures(): Promise<{ home: string; repo: string }> {
  const home = await mkdtemp(join(tmpdir(), "osa-doctor-kiro-home-"));
  const repo = await mkdtemp(join(tmpdir(), "osa-doctor-kiro-repo-"));
  await mkdir(join(home, ".kiro", "steering"), { recursive: true });
  await writeFile(join(home, ".kiro", "steering", "mine.md"), "personal", "utf8");
  await mkdir(join(repo, ".kiro", "settings"), { recursive: true });
  await writeFile(join(repo, ".kiro", "settings", "mcp.json"), "{}", "utf8");
  return { home, repo };
}

test("doctor with kiro-cli installed: warns about the project's MCP servers, the personal steering files and lists the models", async () => {
  const { home, repo } = await fixtures();
  let listed = 0;
  const { report } = await runDoctor(repo, { json: true, only: "providers" }, {
    preflightFn: () => Promise.resolve(summary([claude, kiro()])),
    homeDir: home,
    kiroModels: () => {
      listed += 1;
      return Promise.resolve([listedModel("auto"), listedModel("claude-sonnet-5.5")]);
    },
  });
  assert.equal(listed, 1);
  const warnings = report.warnings ?? [];
  assert.ok(warnings.some((w) => /MCP servers listed there/.test(w)), warnings.join("\n"));
  assert.ok(warnings.some((w) => /~\/\.kiro\/steering\/mine\.md/.test(w)));
  assert.ok(warnings.some((w) => /kiro-cli models: auto, claude-sonnet-5\.5/.test(w)));
  assert.equal(report.providers.find((p) => p.provider === "kiro-cli")?.authState, "authenticated", "the sign-in check itself is unchanged");
  await rm(home, { recursive: true, force: true });
  await rm(repo, { recursive: true, force: true });
});

test("doctor: a Kiro Excluded Model stays in the model list, flagged, with the AWS output indemnity warning", async () => {
  const { home, repo } = await fixtures();
  const { report, exitCode } = await runDoctor(repo, { json: true, only: "providers" }, {
    preflightFn: () => Promise.resolve(summary([claude, kiro()])),
    homeDir: home,
    kiroModels: () => Promise.resolve([listedModel("auto"), listedModel("kimi-k3", true), listedModel("claude-sonnet-5.5")]),
  });
  const warnings = report.warnings ?? [];
  assert.ok(warnings.some((w) => /kiro-cli models: auto, kimi-k3 \(Excluded Model\), claude-sonnet-5\.5/.test(w)), warnings.join("\n"));
  assert.ok(warnings.some((w) => /Kiro marks kimi-k3 as an Excluded Model, so the AWS output indemnity may not cover it/.test(w)), warnings.join("\n"));
  assert.ok(!warnings.some((w) => /Kiro marks auto|Kiro marks claude-sonnet-5\.5/.test(w)), "only the flagged model gets the indemnity warning");
  assert.equal(exitCode, 0, "a warning does not fail the check");
  await rm(home, { recursive: true, force: true });
  await rm(repo, { recursive: true, force: true });
});

test("doctor without kiro-cli installed: no Kiro warning, no model listing, and the home folder is not read", async () => {
  const { home, repo } = await fixtures();
  let listed = 0;
  const notInstalled = kiro({ cliFound: false, version: null, versionInRange: false, authenticated: false, authState: "indeterminate", problems: ["kiro-cli is not installed."] });
  const { report } = await runDoctor(repo, { json: true, only: "providers" }, {
    preflightFn: () => Promise.resolve(summary([claude, notInstalled])),
    homeDir: home,
    kiroModels: () => {
      listed += 1;
      return Promise.resolve([listedModel("auto")]);
    },
  });
  assert.equal(listed, 0);
  assert.ok(!(report.warnings ?? []).some((w) => /kiro|MCP|\.kiro/i.test(w)));
  await rm(home, { recursive: true, force: true });
  await rm(repo, { recursive: true, force: true });
});

test("doctor: a failed model listing adds no model line and does not fail the check", async () => {
  const { home, repo } = await fixtures();
  const { report, exitCode } = await runDoctor(repo, { json: true, only: "providers" }, {
    preflightFn: () => Promise.resolve(summary([claude, kiro()])),
    homeDir: home,
    kiroModels: () => Promise.resolve(null),
  });
  assert.ok(!(report.warnings ?? []).some((w) => /kiro-cli models/.test(w)));
  assert.ok(report.warnings?.some((w) => /MCP servers/.test(w)));
  assert.equal(exitCode, 0);
  await rm(home, { recursive: true, force: true });
  await rm(repo, { recursive: true, force: true });
});
