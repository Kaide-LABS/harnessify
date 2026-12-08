import { test } from "node:test";
import assert from "node:assert/strict";
import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runForeground } from "./control.ts";
import { readRunSnapshot } from "./run-store.ts";
import { currentRunCancelled, runCancelScope } from "../../util/exec.ts";

const exists = (p: string): Promise<boolean> => access(p).then(() => true, () => false);
const RUN = "fg-run-1";

async function tempRuns(t: { after(fn: () => Promise<void>): void }): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "harnessify-fg-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

function sink(): { write(c: string): void; text(): string } {
  let s = "";
  return { write: (c) => void (s += c), text: () => s };
}

test("the wrapper writes cli-run.json before the first provider call and cli-result.json after the end", async (t) => {
  const runsDir = await tempRuns(t);
  const folder = join(runsDir, RUN);
  const seen: boolean[] = [];
  const fakeProvider = async (): Promise<string> => {
    seen.push(await exists(join(folder, "cli-run.json")), await exists(join(folder, "cli-result.json")));
    return "ok";
  };
  const report = await runForeground({
    runsDir, runId: RUN, pid: 4321, host: "h", pollIntervalMs: 10, err: sink(), now: () => new Date("2026-01-01T00:00:00Z"),
    run: (abort) => runCancelScope(abort.signal, async () => ({ ok: true, stage: "summary", provider: await fakeProvider() })),
  });
  assert.deepEqual(seen, [true, false]);
  assert.deepEqual(report, { ok: true, stage: "summary", provider: "ok" });
  const rec = JSON.parse(await readFile(join(folder, "cli-run.json"), "utf8")) as Record<string, unknown>;
  assert.deepEqual(rec, { runId: RUN, pid: 4321, host: "h", startedAt: "2026-01-01T00:00:00.000Z" });
  const res = JSON.parse(await readFile(join(folder, "cli-result.json"), "utf8")) as Record<string, unknown>;
  assert.deepEqual(res, { finished_at: "2026-01-01T00:00:00.000Z", report, error: null, cancelled: false });
  assert.equal((await readRunSnapshot(runsDir, RUN))?.status, "completed");
});

test("a cancel request written mid-run aborts the run and cli-result.json has cancelled: true", async (t) => {
  const runsDir = await tempRuns(t);
  const folder = join(runsDir, RUN);
  await assert.rejects(
    runForeground({
      runsDir, runId: RUN, pid: 1, host: "h", pollIntervalMs: 10, err: sink(), now: () => new Date(),
      run: (abort) =>
        runCancelScope(abort.signal, async () => {
          await writeFile(join(folder, "cancel-request.json"), JSON.stringify({ runId: RUN, requestedAt: "x" }), "utf8");
          const start = Date.now();
          while (!currentRunCancelled() && Date.now() - start < 2000) await new Promise((r) => setTimeout(r, 5));
          throw new Error(currentRunCancelled() ? "cancelled" : "never aborted");
        }),
    }),
    /cancelled/,
  );
  const res = JSON.parse(await readFile(join(folder, "cli-result.json"), "utf8")) as Record<string, unknown>;
  assert.equal(res["cancelled"], true);
  assert.equal(res["report"], null);
  assert.equal(res["error"], null);
  assert.equal((await readRunSnapshot(runsDir, RUN))?.status, "cancelled");
});

test("a pipeline error is rethrown after cli-result.json records it", async (t) => {
  const runsDir = await tempRuns(t);
  await assert.rejects(
    runForeground({ runsDir, runId: RUN, pid: 1, host: "h", pollIntervalMs: 10, err: sink(), now: () => new Date(), run: () => Promise.reject(new Error("boom")) }),
    /boom/,
  );
  const res = JSON.parse(await readFile(join(runsDir, RUN, "cli-result.json"), "utf8")) as Record<string, unknown>;
  assert.equal(res["error"], "boom");
  assert.equal((await readRunSnapshot(runsDir, RUN))?.status, "failed");
});

test("stdout is untouched by the wrapper: the run's own output is byte-identical with and without it", async (t) => {
  const runsDir = await tempRuns(t);
  const flow = async (out: { write(c: string): void }): Promise<number> => {
    out.write("Plan ready.\nrun report line\n");
    return 0;
  };
  let plain = "";
  await flow({ write: (c) => void (plain += c) });
  let wrapped = "";
  const err = sink();
  const writes: string[] = [];
  const origWrite = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((c: string | Uint8Array) => (writes.push(String(c)), true)) as typeof process.stdout.write;
  try {
    await runForeground({ runsDir, runId: RUN, pid: 1, host: "h", pollIntervalMs: 10, err, now: () => new Date(), run: () => flow({ write: (c) => void (wrapped += c) }) });
  } finally {
    process.stdout.write = origWrite;
  }
  assert.equal(wrapped, plain);
  assert.deepEqual(writes, []);
  assert.equal(err.text(), "");
});

test("a write failure prints a warning to err and does not change the result", async (t) => {
  const runsDir = await tempRuns(t);
  await writeFile(join(runsDir, RUN), "a file where the run folder should be", "utf8");
  const err = sink();
  const r = await runForeground({ runsDir, runId: RUN, pid: 1, host: "h", pollIntervalMs: 10, err, now: () => new Date(), run: async () => 5 });
  assert.equal(r, 5);
  assert.match(err.text(), /warning: could not write cli-run\.json/);
  assert.match(err.text(), /warning: could not write cli-result\.json/);
});
