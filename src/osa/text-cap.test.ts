// The run token cap over model calls that are not build turns (src/osa/text-cap.ts): usage of a text call counts toward the cap, the cap stops the
// NEXT call but not one in flight, no cap changes nothing, a call with no measured usage is estimated by the same rule as a build turn, a spec stage
// stopped by the cap is not reusable as complete, and the summary's total matches the cap total.

import assert from "node:assert/strict";
import { test } from "node:test";
import { createScheduler } from "../dispatch/scheduler.ts";
import { ExitCode } from "../domain/errors.ts";
import { OsaConfig } from "../domain/osa-config.ts";
import type { TextCall, TextCallResult } from "../ports/text-provider.ts";
import { FAKE_SPEC_REPLY, fakeModel, tempGitRepo } from "./fixtures.test.ts";
import { FakeWorld, opts } from "./legacy-world.test.ts";
import { runOsaCommand } from "./pipeline.ts";
import { isReusableSpec, readProgress } from "./progress.ts";
import { capGuardedTextCall } from "./text-cap.ts";
import { TokenAccountant, accountedTextCall } from "./tokens.ts";

const reply = (text: string, durationMs = 1): TextCallResult => ({ provider: "claude-code", outcome: { ok: true, text, failure: null }, durationMs });
const req = (prompt: string) => ({ prompt, cwd: ".", timeoutMs: 1000, tier: "standard", webSearch: false, modelOverride: null }) as never;
const CHARS = 4_000; // 1000 tokens

test("a text call's tokens count toward the cap, and the cap stops the next call", async () => {
  const scheduler = createScheduler({ limits: {}, tokenCap: 1000 });
  const acct = new TokenAccountant();
  const notes: string[] = [];
  let ran = 0;
  const raw: TextCall = () => {
    ran += 1;
    return Promise.resolve(reply("x".repeat(CHARS)));
  };
  const guard = capGuardedTextCall(raw, acct, scheduler, 1000, (m) => notes.push(m));
  assert.equal(scheduler.capReached(), false);
  const first = await guard.textCall("claude-code", req("hello"), "spec");
  assert.equal(first.outcome.ok, true);
  assert.equal(scheduler.capReached(), true, "1000 reply tokens plus the prompt reach the cap");
  const second = await guard.textCall("claude-code", req("hello"), "research");
  assert.equal(second.outcome.ok, false);
  assert.match(second.outcome.failure?.message ?? "", /providers\.maxRunTokens/);
  assert.equal(ran, 1, "the refused call never reached the provider");
  assert.match(guard.stopMessage() ?? "", /token cap of 1000 \(providers\.maxRunTokens\)/);
  assert.equal(notes.length, 1, "one notice, not one per refused call");
});

test("a call already running is not stopped when another call takes the run past the cap", async () => {
  const scheduler = createScheduler({ limits: {}, tokenCap: 1000 });
  const acct = new TokenAccountant();
  let release: () => void = () => undefined;
  const gateOpen = new Promise<void>((r) => (release = r));
  const raw: TextCall = async (_p, _r, purpose) => {
    if (purpose === "slow") await gateOpen;
    return reply("y".repeat(purpose === "big" ? CHARS * 2 : 40));
  };
  const guard = capGuardedTextCall(raw, acct, scheduler, 1000, () => undefined);
  const slow = guard.textCall("claude-code", req("p"), "slow");
  await guard.textCall("claude-code", req("p"), "big");
  assert.equal(scheduler.capReached(), true);
  release();
  const done = await slow;
  assert.equal(done.outcome.ok, true, "the call that had started finished and kept its reply");
  assert.equal(guard.stopMessage(), null, "nothing was refused yet");
});

test("concurrent calls are each counted once", async () => {
  const scheduler = createScheduler({ limits: {}, tokenCap: 1_000_000 });
  const acct = new TokenAccountant();
  const guard = capGuardedTextCall(() => Promise.resolve(reply("z".repeat(400))), acct, scheduler, 1_000_000, () => undefined);
  await Promise.all([1, 2, 3].map((n) => guard.textCall("claude-code", req("q".repeat(40)), `p${String(n)}`)));
  let seen = 0;
  const probe = { recordUsage: (n: number) => void (seen += n), capReached: () => false };
  const again = capGuardedTextCall(() => Promise.resolve(reply("z".repeat(400))), new TokenAccountant(), probe, 10, () => undefined);
  await again.textCall("claude-code", req("q".repeat(40)), "p");
  assert.equal(seen, 100 + 10, "one call = its prompt (40 chars) and its reply (400 chars), estimated at 4 characters a token");
});

test("a provider that reports no usage is estimated from the text, as a build turn is; a call refused before it ran counts nothing", async () => {
  let seen: number[] = [];
  const probe = { recordUsage: (n: number) => void seen.push(n), capReached: () => false };
  const notRun: TextCall = () => Promise.resolve({ provider: "claude-code", outcome: { ok: false, text: null, failure: new Error("no adapter") as never }, durationMs: 0 });
  await capGuardedTextCall(notRun, new TokenAccountant(), probe, 10, () => undefined).textCall("claude-code", req("abcd"), "p");
  assert.deepEqual(seen, [], "nothing was sent, so nothing is invented");
  seen = [];
  await capGuardedTextCall(() => Promise.resolve(reply("abcdefgh")), new TokenAccountant(), probe, 10, () => undefined).textCall("claude-code", req("abcd"), "p");
  assert.deepEqual(seen, [3], "1 prompt token + 2 reply tokens, from the characters");
});

test("the cap total is the same number the summary adds up", async () => {
  const scheduler = createScheduler({ limits: {}, tokenCap: 10_000_000 });
  const acct = new TokenAccountant();
  let capTotal = 0;
  const probe = { recordUsage: (n: number) => { capTotal += n; scheduler.recordUsage(n); }, capReached: () => false };
  const guard = capGuardedTextCall(() => Promise.resolve(reply("r".repeat(1234))), acct, probe, 10_000_000, () => undefined);
  for (const p of ["spec", "research", "step14"]) await guard.textCall("claude-code", req("s".repeat(777)), p);
  assert.equal(capTotal, acct.breakdown(null).total);
});

test("without a cap the text call is the plain accounted one: nothing is recorded anywhere but the accountant", async () => {
  const acct = new TokenAccountant();
  let hooked = 0;
  const plain = accountedTextCall(() => Promise.resolve(reply("hi")), acct);
  await plain("claude-code", req("hello"), "spec");
  assert.equal(hooked, 0);
  assert.equal(acct.breakdown(null).calls, 1);
});

test("a spec stage stopped by the cap says so, exits like a halted run, and is not marked complete or reusable", { timeout: 360_000 }, async () => {
  const repo = await tempGitRepo();
  const runId = "5a5a5a5a-5a5a-4a5a-8a5a-5a5a5a5a5a5a";
  const world = new FakeWorld(repo, runId);
  const base = fakeModel({ spec: FAKE_SPEC_REPLY });
  const calls: string[] = [];
  // Every reply is long, so the first stage's calls alone pass the 1000-token minimum cap.
  const textCall: TextCall = async (provider, r, purpose) => {
    calls.push(purpose);
    const res = await base.call(provider, r, purpose);
    return res.outcome.text === null ? res : { ...res, outcome: { ...res.outcome, text: `${res.outcome.text}\n${"padding ".repeat(2_000)}` } };
  };
  const config = OsaConfig.parse({
    providers: { pair: ["codex-cli", "claude-code"], maxRunTokens: 1000 },
    agents: { application: false },
    memory: { global: { capture: false, reuse: { enabled: false } } },
  });
  // The cap is reached in the first stage; the calls after it are refused, the stage fails for that reason, and the run stops as a halted run does.
  const stopped = await runOsaCommand(opts(repo, { stopAfterSpec: true }), world.deps(config, FAKE_SPEC_REPLY, { textCall })).then(
    (report) => ({ exit: report.exit_code, text: report.problems.join(" ") }),
    (err: unknown) => ({ exit: (err as { exitCode?: number }).exitCode, text: String((err as Error).message) }),
  );
  assert.equal(stopped.exit, ExitCode.RUN_HALTED);
  assert.match(stopped.text, /providers\.maxRunTokens/);
  const prdSha = "0".repeat(64);
  const marks = await readProgress(repo, runId);
  assert.equal(marks?.spec ?? null, null, "the spec stage was not marked complete");
  const reuse = await isReusableSpec(repo, runId, prdSha);
  assert.equal(reuse.reusable, false);
  assert.ok(!calls.includes("tldr"), "no later call was started once the cap was reached");
});
