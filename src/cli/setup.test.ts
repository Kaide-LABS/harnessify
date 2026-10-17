// Implements PHASE_9_SPEC.md §1.5, §8.2 AC1, §8.3 AC2, §8.4 AC3
// Covers runSetupCommand end-to-end via injected deps, computeSetupExitCode, and
// renderSetupHumanReport.

import { test } from "node:test";
import assert from "node:assert/strict";
import type { RawInvocationResult } from "../domain/run.ts";
import type { RunProcessOptions } from "../util/exec.ts";
import type { SetupOutcome } from "../domain/setup.ts";
import { computeSetupExitCode, renderSetupHumanReport, runSetupCommand } from "./setup.ts";
import type { SetupReport } from "./setup.ts";
import { ExitCode } from "../domain/errors.ts";
import { SETUP_OUTCOMES } from "../domain/setup.ts";
import { DoctorReport } from "./doctor.ts";
import { DriveReport } from "./drive.ts";
import { RunReport } from "./run.ts";

const ENTRY_PATH = "/home/op/multi-loopr/dist/cli/main.js";

function fakeResult(overrides: Partial<RawInvocationResult> = {}): RawInvocationResult {
  return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false, ...overrides };
}

test("AC1-a: one setup run configures all three servers -- exact 6-call argv sequence, all registered", async () => {
  // No pre-check anymore: add is attempted directly, and only a successful add is followed by a
  // post-check get. All three adds succeed (exit 0) and all three post-checks report present.
  const runProcess = async (o: RunProcessOptions): Promise<RawInvocationResult> => {
    if (o.command === "uvx") return fakeResult({ exitCode: 0 });
    if (o.command === "node") return fakeResult({ exitCode: 0 });
    const sub = o.args[1];
    if (sub === "add") {
      return fakeResult({ exitCode: 0 });
    }
    if (sub === "get") {
      return fakeResult({ exitCode: 0 });
    }
    return fakeResult({ exitCode: 1 });
  };
  const recordedCalls: RunProcessOptions[] = [];
  const wrapped = async (o: RunProcessOptions): Promise<RawInvocationResult> => {
    recordedCalls.push(o);
    return runProcess(o);
  };

  const { report, exitCode } = await runSetupCommand(
    { json: false, entryPath: ENTRY_PATH },
    { runProcess: wrapped, checkProviderCli: async () => ({ found: true, version: "2.1.211" }) },
  );

  assert.equal(exitCode, ExitCode.OK);
  assert.equal(report.ok, true);
  assert.equal(report.scope, "user");
  assert.deepStrictEqual(
    report.servers.map((s) => s.outcome),
    ["registered", "registered", "registered"],
  );

  const allArgvs = recordedCalls.map((c) => [c.command, ...c.args].join(" "));
  assert.ok(allArgvs.includes("uvx --version"));
  assert.ok(allArgvs.includes("node --version"));

  // Since `probeLauncherFacts` always probes each optional server's python-module candidates
  // regardless of uvx's own availability (§6.3 step 4 is unconditional), only the `claude`-bound
  // calls are asserted for exact sequence here -- the launcher-probe calls (uvx/node/python) all
  // happen once, up front, before the per-server loop begins.
  const claudeArgvs = recordedCalls.filter((c) => c.command === "claude").map((c) => c.args.join(" "));
  const expectedNames = ["osa", "arxiv-mcp", "paper-search-mcp"];
  let i = 0;
  for (const name of expectedNames) {
    assert.ok(claudeArgvs[i]?.startsWith(`mcp add --scope user --transport stdio ${name} --`), `expected add for ${name}, got ${claudeArgvs[i]}`);
    assert.ok(claudeArgvs[i + 1]?.startsWith(`mcp get ${name}`), `expected post-check get for ${name}, got ${claudeArgvs[i + 1]}`);
    i += 2;
  }
  // 3 servers x (add, post-check), then one advisory probe for the legacy "multi-loopr" registration.
  assert.equal(claudeArgvs.length, 7);
  assert.equal(claudeArgvs[6], "mcp get multi-loopr");
  // That probe reported "present" (the fake answers every get with exit 0), so the migration note appears.
  assert.ok(report.notes.some((n) => n.includes('legacy MCP registration named "multi-loopr"') && n.includes("claude mcp remove multi-loopr")));
});

test("legacy MCP server name: an absent legacy registration produces no note, and never affects the exit code", async () => {
  const runProcess = async (o: RunProcessOptions): Promise<RawInvocationResult> => {
    if (o.command === "claude" && o.args[0] === "mcp" && o.args[1] === "get" && o.args[2] === "multi-loopr") return fakeResult({ exitCode: 1 });
    return fakeResult({ exitCode: 0 });
  };
  const { report, exitCode } = await runSetupCommand(
    { json: false, entryPath: ENTRY_PATH },
    { runProcess, checkProviderCli: async () => ({ found: true, version: "2.1.211" }) },
  );
  assert.equal(exitCode, ExitCode.OK);
  assert.ok(!report.notes.some((n) => n.includes("legacy MCP registration")));
});

test("AC1-b: osa's command/args reflect nodeOnPath true/false", async () => {
  async function run(nodeExitCode: number): Promise<SetupReport> {
    const runProcess = async (o: RunProcessOptions): Promise<RawInvocationResult> => {
      if (o.command === "uvx") return fakeResult({ exitCode: 1 });
      if (o.command === "node") return fakeResult({ exitCode: nodeExitCode });
      if (o.args[1] === "add") return fakeResult({ exitCode: 0 });
      if (o.args[1] === "get") return fakeResult({ exitCode: 0 });
      return fakeResult({ exitCode: 1 });
    };
    const { report } = await runSetupCommand(
      { json: false, entryPath: ENTRY_PATH },
      { runProcess, checkProviderCli: async () => ({ found: true, version: "2.1.211" }) },
    );
    return report;
  }

  const withNode = await run(0);
  const selfWithNode = withNode.servers.find((s) => s.id === "osa");
  assert.equal(selfWithNode?.command, "node");
  assert.deepStrictEqual(selfWithNode?.args, [ENTRY_PATH, "mcp"]);

  const withoutNode = await run(1);
  const selfWithoutNode = withoutNode.servers.find((s) => s.id === "osa");
  assert.equal(selfWithoutNode?.command, process.execPath);
});

test("AC1-c precondition: skipped-no-agent-cli when claude CLI is not found -- all three servers skipped, exit PREFLIGHT_FAILED", async () => {
  const { report, exitCode } = await runSetupCommand(
    { json: false, entryPath: ENTRY_PATH },
    { checkProviderCli: async () => ({ found: false, version: null }) },
  );
  assert.equal(exitCode, ExitCode.PREFLIGHT_FAILED);
  assert.equal(report.ok, false);
  assert.deepStrictEqual(
    report.servers.map((s) => s.outcome),
    ["skipped-no-agent-cli", "skipped-no-agent-cli", "skipped-no-agent-cli"],
  );
});

test("AC2-a: an isolated arxiv-mcp add failure is named, and the other two still register; exit_code is OK", async () => {
  const runProcess = async (o: RunProcessOptions): Promise<RawInvocationResult> => {
    if (o.command === "uvx") return fakeResult({ exitCode: 0 });
    if (o.command === "node") return fakeResult({ exitCode: 0 });
    if (o.args[1] === "get") return fakeResult({ exitCode: 0 });
    if (o.args[1] === "add") {
      const name = o.args[6] as string;
      if (name === "arxiv-mcp") return fakeResult({ exitCode: 1, stderr: "distinctive-arxiv-failure" });
      return fakeResult({ exitCode: 0 });
    }
    return fakeResult({ exitCode: 1 });
  };

  const { report, exitCode } = await runSetupCommand(
    { json: false, entryPath: ENTRY_PATH },
    { runProcess, checkProviderCli: async () => ({ found: true, version: "2.1.211" }) },
  );

  assert.equal(report.servers.length, 3);
  const arxiv = report.servers.find((s) => s.id === "arxiv-mcp");
  assert.equal(arxiv?.outcome, "failed");
  assert.ok(arxiv?.detail.includes("1"));
  assert.ok(arxiv?.detail.includes("distinctive-arxiv-failure"));
  const self = report.servers.find((s) => s.id === "osa");
  const paper = report.servers.find((s) => s.id === "paper-search-mcp");
  assert.equal(self?.outcome, "registered");
  assert.equal(paper?.outcome, "registered");
  assert.equal(exitCode, ExitCode.OK);
  assert.ok(report.notes.some((n) => n.includes("arxiv-mcp")));
  assert.equal(report.problems.length, 0);
});

test("AC2-b: a osa add failure is fatal (exit SETUP_FAILED), but both optional servers were still attempted and registered", async () => {
  const addCalls: string[] = [];
  const runProcess = async (o: RunProcessOptions): Promise<RawInvocationResult> => {
    if (o.command === "uvx") return fakeResult({ exitCode: 0 });
    if (o.command === "node") return fakeResult({ exitCode: 0 });
    if (o.args[1] === "get") return fakeResult({ exitCode: 0 });
    if (o.args[1] === "add") {
      const name = o.args[6] as string;
      addCalls.push(name);
      if (name === "osa") return fakeResult({ exitCode: 1, stderr: "self-failure" });
      return fakeResult({ exitCode: 0 });
    }
    return fakeResult({ exitCode: 1 });
  };

  const { report, exitCode } = await runSetupCommand(
    { json: false, entryPath: ENTRY_PATH },
    { runProcess, checkProviderCli: async () => ({ found: true, version: "2.1.211" }) },
  );

  assert.equal(exitCode, ExitCode.SETUP_FAILED);
  assert.equal(report.ok, false);
  assert.ok(report.problems.some((p) => p.includes("osa")));
  assert.ok(addCalls.includes("arxiv-mcp"));
  assert.ok(addCalls.includes("paper-search-mcp"));
  const arxiv = report.servers.find((s) => s.id === "arxiv-mcp");
  const paper = report.servers.find((s) => s.id === "paper-search-mcp");
  assert.equal(arxiv?.outcome, "registered");
  assert.equal(paper?.outcome, "registered");
});

test("AC2-c (FM-I7): computeSetupExitCode reads only the multi-loopr outcome, never the optional servers'", () => {
  const optionalOutcomes: SetupOutcome[] = [...SETUP_OUTCOMES];
  for (const a of optionalOutcomes) {
    for (const b of optionalOutcomes) {
      void a;
      void b;
    }
  }
  // computeSetupExitCode's signature does not even accept optional-server outcomes -- it is
  // structurally incapable of reading them. Assert its result depends only on selfOutcome/agentCliFound.
  for (const self of ["registered", "already-registered"] as const) {
    assert.equal(computeSetupExitCode({ agentCliFound: true, selfOutcome: self }), ExitCode.OK);
  }
  for (const self of ["failed", "registered-unverified", "skipped-launcher-unavailable", "indeterminate"] as const) {
    assert.equal(computeSetupExitCode({ agentCliFound: true, selfOutcome: self }), ExitCode.SETUP_FAILED);
  }
});

test("AC2-d (FM-I1): osa add ok but post-add get fails -> registered-unverified, exit SETUP_FAILED, distinct rendering", async () => {
  const runProcess = async (o: RunProcessOptions): Promise<RawInvocationResult> => {
    if (o.command === "uvx") return fakeResult({ exitCode: 0 });
    if (o.command === "node") return fakeResult({ exitCode: 0 });
    if (o.args[1] === "get") {
      const name = o.args[2] as string;
      if (name === "osa") {
        // post-add get fails to confirm.
        return fakeResult({ exitCode: 1 });
      }
      return fakeResult({ exitCode: 0 });
    }
    if (o.args[1] === "add") return fakeResult({ exitCode: 0 });
    return fakeResult({ exitCode: 1 });
  };

  const { report, exitCode } = await runSetupCommand(
    { json: false, entryPath: ENTRY_PATH },
    { runProcess, checkProviderCli: async () => ({ found: true, version: "2.1.211" }) },
  );

  const self = report.servers.find((s) => s.id === "osa");
  assert.equal(self?.outcome, "registered-unverified");
  assert.equal(exitCode, ExitCode.SETUP_FAILED);

  const registeredReport: SetupReport = { ...report, servers: report.servers.map((s) => (s.id === "osa" ? { ...s, outcome: "registered" as const } : s)) };
  const failedReport: SetupReport = { ...report, servers: report.servers.map((s) => (s.id === "osa" ? { ...s, outcome: "failed" as const } : s)) };
  const unverifiedRendered = renderSetupHumanReport(report);
  const registeredRendered = renderSetupHumanReport(registeredReport);
  const failedRendered = renderSetupHumanReport(failedReport);
  assert.notEqual(unverifiedRendered, registeredRendered);
  assert.notEqual(unverifiedRendered, failedRendered);
});

test("FM-I8: both optional servers skipped-launcher-unavailable -> zero problems, ok true, exit_code 0, two notes", async () => {
  const runProcess = async (o: RunProcessOptions): Promise<RawInvocationResult> => {
    if (o.command === "uvx") return fakeResult({ exitCode: 1 });
    if (o.command === "node") return fakeResult({ exitCode: 0 });
    if (o.command === "py" || o.command === "python" || o.command === "python3") return fakeResult({ exitCode: 1 });
    if (o.args[1] === "get") {
      // Only osa is ever resolved (the two optional servers never reach a `get`/`add` call at all,
      // since resolveServerLaunch returns "unavailable" for them first). The advisory legacy-name
      // probe is answered "absent" so it adds no note here.
      return fakeResult({ exitCode: o.args[2] === "multi-loopr" ? 1 : 0 });
    }
    if (o.args[1] === "add") return fakeResult({ exitCode: 0 });
    return fakeResult({ exitCode: 1 });
  };
  const { report } = await runSetupCommand(
    { json: false, entryPath: ENTRY_PATH },
    { runProcess, checkProviderCli: async () => ({ found: true, version: "2.1.211" }) },
  );
  assert.equal(report.problems.length, 0);
  assert.equal(report.ok, true);
  assert.equal(report.exit_code, ExitCode.OK);
  assert.equal(report.notes.length, 2);
});

test("FM-I6: an unexpected throw during one server's attempt converts to that server's own indeterminate outcome without stopping the loop", async () => {
  const runProcess = async (o: RunProcessOptions): Promise<RawInvocationResult> => {
    if (o.command === "uvx") return fakeResult({ exitCode: 0 });
    if (o.command === "node") return fakeResult({ exitCode: 0 });
    if (o.args[1] === "add" && o.args[6] === "arxiv-mcp") {
      throw new Error("simulated unexpected throw");
    }
    if (o.args[1] === "get") return fakeResult({ exitCode: 0 });
    if (o.args[1] === "add") return fakeResult({ exitCode: 0 });
    return fakeResult({ exitCode: 1 });
  };
  const { report } = await runSetupCommand(
    { json: false, entryPath: ENTRY_PATH },
    { runProcess, checkProviderCli: async () => ({ found: true, version: "2.1.211" }) },
  );
  assert.equal(report.servers.length, 3);
  const arxiv = report.servers.find((s) => s.id === "arxiv-mcp");
  assert.equal(arxiv?.outcome, "indeterminate");
  const self = report.servers.find((s) => s.id === "osa");
  const paper = report.servers.find((s) => s.id === "paper-search-mcp");
  assert.equal(self?.outcome, "registered");
  assert.equal(paper?.outcome, "registered");
});

test("FM-I12: an already-registered server (add fails with the scope-specific 'already exists' marker) issues no post-check get, and its detail is a verbatim stderr slice", async () => {
  // Regression test for the bug this fix addresses: `claude mcp get` cannot tell local/project
  // scope from user scope, so the idempotency signal now comes from `claude mcp add --scope
  // user`'s own scope-specific failure marker instead of a `get` pre-check.
  const getCalls: string[] = [];
  const runProcess = async (o: RunProcessOptions): Promise<RawInvocationResult> => {
    if (o.command === "uvx") return fakeResult({ exitCode: 0 });
    if (o.command === "node") return fakeResult({ exitCode: 0 });
    if (o.args[1] === "get") {
      getCalls.push(o.args[2] as string);
      return fakeResult({ exitCode: o.args[2] === "multi-loopr" ? 1 : 0 });
    }
    if (o.args[1] === "add") {
      const name = o.args[6] as string;
      return fakeResult({ exitCode: 1, stderr: `MCP server ${name} already exists in user config` });
    }
    return fakeResult({ exitCode: 1 });
  };
  const { report, exitCode } = await runSetupCommand(
    { json: false, entryPath: ENTRY_PATH },
    { runProcess, checkProviderCli: async () => ({ found: true, version: "2.1.211" }) },
  );
  // No post-check get for any registered server; the only get is the advisory legacy-name probe.
  assert.deepStrictEqual(getCalls, ["multi-loopr"]);
  assert.deepStrictEqual(
    report.servers.map((s) => s.outcome),
    ["already-registered", "already-registered", "already-registered"],
  );
  assert.equal(exitCode, ExitCode.OK);
  const self = report.servers.find((s) => s.id === "osa");
  assert.ok(self?.detail.includes("already exists in user config"));
});

test("FM-I12-b: a genuine (non-duplicate) add failure is still 'failed', not 'already-registered' -- exit code alone cannot distinguish the two, the marker string is load-bearing", async () => {
  const runProcess = async (o: RunProcessOptions): Promise<RawInvocationResult> => {
    if (o.command === "uvx") return fakeResult({ exitCode: 0 });
    if (o.command === "node") return fakeResult({ exitCode: 0 });
    if (o.args[1] === "get") return fakeResult({ exitCode: 0 });
    if (o.args[1] === "add") {
      // Verified live: a malformed name / missing commandOrUrl argument also exits 1, but with
      // stderr that does NOT contain "already exists in user config".
      return fakeResult({ exitCode: 1, stderr: "error: missing required argument 'commandOrUrl'" });
    }
    return fakeResult({ exitCode: 1 });
  };
  const { report } = await runSetupCommand(
    { json: false, entryPath: ENTRY_PATH },
    { runProcess, checkProviderCli: async () => ({ found: true, version: "2.1.211" }) },
  );
  assert.deepStrictEqual(
    report.servers.map((s) => s.outcome),
    ["failed", "failed", "failed"],
  );
});

test("renderSetupHumanReport never renders 'registered' as working/connected/ready/verified working", () => {
  const report: SetupReport = {
    schema_version: 1,
    generated_at: new Date().toISOString(),
    ok: true,
    exit_code: 0,
    scope: "user",
    agent_cli: { found: true, version: "2.1.211" },
    servers: [
      { id: "osa", required: true, outcome: "registered", launcher: "node", command: "node", args: [ENTRY_PATH, "mcp"], detail: "d", remediation: null },
      { id: "arxiv-mcp", required: false, outcome: "registered", launcher: "uvx", command: "uvx", args: ["arxiv-mcp-server"], detail: "d", remediation: null },
      { id: "paper-search-mcp", required: false, outcome: "already-registered", launcher: "uvx", command: "uvx", args: ["paper-search-mcp"], detail: "d", remediation: null },
    ],
    problems: [],
    notes: [],
  };
  const rendered = renderSetupHumanReport(report);
  for (const forbidden of ["working", "connected", "verified working", "is running"]) {
    assert.ok(!rendered.toLowerCase().includes(forbidden), `must not render "${forbidden}"`);
  }
  assert.ok(rendered.includes("registered"));
});

// PHASE_9_SPEC.md scope edge 3 ("no tool-schema change") bound Phase 9 only; PHASE_10_SPEC.md §2.3
// explicitly authorizes `DriveReport` gaining `warnings` (the driver path would otherwise silently
// discard every chat-log warning, PRD §9 FM14's anti-silence rule) -- `RunReport` and `DoctorReport`
// are untouched by Phase 10 and still assert their exact, unmodified key sets.
test("AC3-c: RunReport/DoctorReport key sets are exactly their literal, unmodified expected sets; DriveReport gains only 'warnings' (PHASE_10_SPEC.md §2.3)", () => {
  assert.deepStrictEqual(
    Object.keys(RunReport.shape).sort(),
    ["schema_version", "generated_at", "run_id", "phase", "ok", "exit_code", "turns", "halt", "problems", "warnings"].sort(),
  );
  assert.deepStrictEqual(
    Object.keys(DriveReport.shape).sort(),
    [
      "schema_version",
      "generated_at",
      "driver_run_id",
      "starting_phase",
      "target_total_phases",
      "max_phases",
      "ok",
      "exit_code",
      "final_state_id",
      "phases",
      "warnings",
      "problems",
    ].sort(),
  );
  assert.deepStrictEqual(
    Object.keys(DoctorReport.shape).sort(),
    ["schema_version", "generated_at", "ok", "exit_code", "toolchain", "providers", "boundary", "lock", "problems"].sort(),
  );
});
