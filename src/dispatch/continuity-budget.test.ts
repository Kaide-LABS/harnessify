import { test } from "node:test";
import assert from "node:assert/strict";
import { slotsWithSpentRetry } from "./run-loop.ts";

const RUN = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const OTHER = "9b2f1c3e-0a4d-4f6e-8c11-5d7a2e9b3f40";

test("a slot with two ordinary attempts has spent its continuity retry; one attempt has not", () => {
  const spent = slotsWithSpentRetry(
    [
      { phase_run_id: RUN, slot_index: 1, purpose: undefined },
      { phase_run_id: RUN, slot_index: 1, purpose: undefined },
      { phase_run_id: RUN, slot_index: 0, purpose: undefined },
    ],
    RUN,
  );
  assert.deepEqual([...spent], [1]);
});

test("fix attempts and attempts of another phase run do not count toward the budget", () => {
  const spent = slotsWithSpentRetry(
    [
      { phase_run_id: RUN, slot_index: 2, purpose: "fix" },
      { phase_run_id: RUN, slot_index: 2, purpose: undefined },
      { phase_run_id: OTHER, slot_index: 2, purpose: undefined },
      { phase_run_id: OTHER, slot_index: 2, purpose: undefined },
    ],
    RUN,
  );
  assert.equal(spent.size, 0);
});

test("an empty ledger spends nothing", () => {
  assert.equal(slotsWithSpentRetry([], RUN).size, 0);
});
