import assert from "node:assert/strict";
import { test } from "node:test";
import type { RawInvocationResult, TurnRequest } from "../domain/run.ts";
import { assertAdapterConformance } from "./conformance.ts";
import { AntigravityCliAdapter } from "./antigravity-cli.ts";

function request(overrides: Partial<TurnRequest> = {}): TurnRequest {
  return { runId: "3fa85f64-5717-4562-b3fc-2c963f66afa6", phase: 11, turnIndex: 0, archetype: "executor", provider: "antigravity-cli", tier: "high-volume-low-effort", modelOverride: null, repoDir: "/repo", specRef: { path: "PHASE_11_SPEC.md", sha256: "a".repeat(64) }, priorRecord: null, prompt: "/loop\n\"quoted\"\\slash", timeoutMs: 1_800_000, babyPrdPath: "a.md", contextPath: "b.md", expectedArtifactPath: null, chatLogId: "run", chatLogGitignored: true, ...overrides };
}
function raw(overrides: Partial<RawInvocationResult> = {}): RawInvocationResult { return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false, ...overrides }; }

test("AntigravityCliAdapter conforms", () => assertAdapterConformance(new AntigravityCliAdapter(), request()));
test("preflight reports the Antigravity identity", async () => {
  const report = await new AntigravityCliAdapter().preflight();
  assert.equal(report.provider, "antigravity-cli");
});
test("buildInvocation uses NDJSON stdin and pinned flags", () => {
  const invocation = new AntigravityCliAdapter().buildInvocation(request());
  assert.deepStrictEqual(invocation.args, ["--input-format", "stream-json", "--output-format", "stream-json", "--disable-slash-commands", "--dangerously-skip-permissions", "--effort", "low", "--print-timeout", "1800000ms", "--print="]);
  assert.equal(invocation.args.at(-1), "--print=", "--print must carry an explicit empty attached value -- agy rejects both a bare --print and a --print with a non-empty value alongside --input-format stream-json");
  assert.deepStrictEqual(JSON.parse(invocation.stdin as string), { event: "user", message: { content: "/loop\n\"quoted\"\\slash" } });
});
test("interpretResult requires SUCCESS result event", () => {
  const adapter = new AntigravityCliAdapter();
  assert.equal(adapter.interpretResult(raw()).ok, false);
  assert.equal(adapter.interpretResult(raw({ stdout: JSON.stringify({ event: "result", status: "WAITING" }) })).ok, false);
  assert.equal(adapter.interpretResult(raw({ stdout: JSON.stringify({ event: "result", status: "SUCCESS" }) })).ok, true);
});
