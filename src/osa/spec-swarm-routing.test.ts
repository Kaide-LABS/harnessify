import { test } from "node:test";
import assert from "node:assert/strict";
import type { Seat } from "../domain/independence.ts";
import { routeSpecCritics } from "./spec-swarm-routing.ts";

const planner: Seat = { provider: "claude-code", model: null };
const pool: Seat[] = [
  { provider: "claude-code", model: null },
  { provider: "codex-cli", model: null },
  { provider: "antigravity-cli", model: null },
];
const slots = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `critic-${String(i + 1)}`, named: null }));

test("critics never run on the planner's provider while another pool provider exists", () => {
  const out = routeSpecCritics({ planner, pool, critics: slots(2) });
  assert.equal(out.length, 2);
  for (const c of out) {
    assert.notEqual(c.seat.provider, "claude-code");
    assert.equal(c.weak, false);
    assert.equal(c.warning, null);
    assert.equal(c.sharesPlannerProvider, false);
  }
});

test("critics are spread across the other providers in turn", () => {
  const two = routeSpecCritics({ planner, pool, critics: slots(2) }).map((c) => c.seat.provider);
  assert.notEqual(two[0], two[1], "two critics go to two different providers");
  const three = routeSpecCritics({ planner, pool, critics: slots(3) }).map((c) => c.seat.provider);
  assert.equal(three[2], three[0], "with two other providers the third critic wraps back to the first");
  assert.notEqual(three[0], three[1]);
});

test("a named agents.*Provider always wins, even when it is the planner's own provider", () => {
  const named: Seat = { provider: "claude-code", model: "named-model" };
  const out = routeSpecCritics({ planner, pool, critics: [{ name: "lateral", named }, { name: "red-team", named: null }] });
  assert.deepEqual(out[0]?.seat, named);
  assert.equal(out[0]?.sharesPlannerProvider, true);
  assert.equal(out[0]?.weak, true, "the seat's model is unverified against the writer's, so it is flagged as the lateral check flags it");
  assert.match(out[0]?.warning ?? "", /weakly independent/);
  assert.notEqual(out[1]?.seat.provider, "claude-code");
});

test("a critic on a seat that shares the writer's model is flagged weak, even when the operator named it", () => {
  const out = routeSpecCritics({ planner, pool, critics: [{ name: "architecture", named: { provider: "claude-code", model: null } }] });
  assert.equal(out[0]?.weak, true);
  assert.match(out[0]?.warning ?? "", /weakly independent/);
});

test("when only the planner's provider is left, the choice is flagged weak and a warning is given", () => {
  const out = routeSpecCritics({ planner, pool: [{ provider: "claude-code", model: null }], critics: slots(2) });
  for (const c of out) {
    assert.equal(c.seat.provider, "claude-code");
    assert.equal(c.sharesPlannerProvider, true);
    assert.equal(c.weak, true);
    assert.match(c.warning ?? "", /weakly independent/);
  }
});

test("a pool with only the planner's provider on another model picks that model and is still flagged weak", () => {
  const out = routeSpecCritics({ planner, pool: [{ provider: "claude-code", model: "other-model" }], critics: slots(1) });
  assert.equal(out[0]?.seat.model, "other-model");
  assert.equal(out[0]?.weak, true);
});

test("an empty pool falls back to the planner's own seat, flagged weak", () => {
  const out = routeSpecCritics({ planner, pool: [], critics: slots(1) });
  assert.deepEqual(out[0]?.seat, planner);
  assert.equal(out[0]?.weak, true);
});

test("the same inputs give the same routing", () => {
  const a = routeSpecCritics({ planner, pool, critics: slots(3) });
  const b = routeSpecCritics({ planner, pool, critics: slots(3) });
  assert.deepEqual(a, b);
});
