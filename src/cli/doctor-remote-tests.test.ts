// `osa doctor` and tests.runner "github-actions": gh found and signed in, the remote exists, workflow files present. Nothing is pushed; gh is a fake.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { PreflightReport } from "../ports/provider-adapter.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { fakeGh, repoWithRemote } from "../osa/remote-suite-kit.test.ts";
import { runDoctor } from "./doctor.ts";

const claude: PreflightReport = { provider: "claude-code", cliFound: true, version: "2.1.211", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] };
const summary = (): PreflightSummary => ({ node: { found: true, version: "24.0.0", inRange: true }, git: { found: true, version: "2.54.0", inRange: true }, providers: [claude], ok: true, problems: [], warnings: [] });

test("doctor with the default local runner adds nothing about remote tests", async (t) => {
  const { repo } = await repoWithRemote(t);
  const { report } = await runDoctor(repo, { json: true, only: "providers" }, { preflightFn: () => Promise.resolve(summary()) });
  assert.equal(report.remote_tests, undefined);
  assert.ok(!(report.warnings ?? []).some((w) => w.includes("github-actions")));
});

test("doctor with tests.runner github-actions reports gh, login, the remote and workflows", async (t) => {
  const { repo, bare } = await repoWithRemote(t);
  const gh = await fakeGh(t, bare);
  await writeFile(join(repo, "osa.config.json"), JSON.stringify({ tests: { runner: "github-actions" } }), "utf8");
  await mkdir(join(repo, ".github", "workflows"), { recursive: true });
  await writeFile(join(repo, ".github", "workflows", "ci.yml"), "on: push\n", "utf8");
  const saved = process.env["FAKE_GH_CONFIG"];
  process.env["FAKE_GH_CONFIG"] = gh.env["FAKE_GH_CONFIG"] ?? "";
  t.after(() => {
    if (saved === undefined) delete process.env["FAKE_GH_CONFIG"];
    else process.env["FAKE_GH_CONFIG"] = saved;
  });
  const { report } = await runDoctor(repo, { json: true, only: "providers" }, { preflightFn: () => Promise.resolve(summary()), ghCommand: gh.command });
  assert.deepEqual(report.remote_tests, { runner: "github-actions", remote: "origin", branch_prefix: "osa-ci/", gh_found: true, gh_authenticated: true, remote_exists: true, workflows_found: true });
  const text = (report.warnings ?? []).join("\n");
  assert.match(text, /gh found; gh is logged in; remote "origin" exists/);
  assert.match(text, /osa-ci\/\*/);
  assert.doesNotMatch(text, /gho_/);
});

test("doctor says so when gh is missing and the remote does not exist", async (t) => {
  const { repo } = await repoWithRemote(t);
  await writeFile(join(repo, "osa.config.json"), JSON.stringify({ tests: { runner: "github-actions", remote: { remote: "nowhere" } } }), "utf8");
  const { report } = await runDoctor(repo, { json: true, only: "providers" }, { preflightFn: () => Promise.resolve(summary()), ghCommand: ["definitely-not-an-installed-gh-program"] });
  assert.equal(report.remote_tests?.gh_found, false);
  assert.equal(report.remote_tests?.remote_exists, false);
  assert.equal(report.remote_tests?.workflows_found, false);
  const text = (report.warnings ?? []).join("\n");
  assert.match(text, /NOT found/);
  assert.match(text, /does NOT exist/);
  assert.match(text, /No workflow file was found/);
});
