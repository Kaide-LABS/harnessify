import assert from "node:assert/strict";
import { repoArg, load, runChecks } from "../_kit.mjs";

const repo = repoArg();
const { ticketPriceCents, PRICES, MEMBER_DISCOUNT_CENTS } = await load(repo, "src/tickets.js");

await runChecks([
  ["AC1 child/adult edge", () => {
    assert.equal(ticketPriceCents(11), 500);
    assert.equal(ticketPriceCents(12), 1000);
  }],
  ["AC1 adult/senior edge", () => {
    assert.equal(ticketPriceCents(64), 1000);
    assert.equal(ticketPriceCents(65), 700);
  }],
  ["AC2 member", () => {
    assert.equal(ticketPriceCents(5, { member: true }), 300);
    assert.equal(ticketPriceCents(70, { member: true }), 500);
    assert.equal(MEMBER_DISCOUNT_CENTS, 200);
  }],
  ["AC3 ages", () => {
    assert.throws(() => ticketPriceCents(null), TypeError);
    assert.throws(() => ticketPriceCents(1.5), TypeError);
    assert.throws(() => ticketPriceCents(-1), RangeError);
    assert.throws(() => ticketPriceCents(151), RangeError);
    assert.equal(ticketPriceCents(150), 700);
  }],
  ["AC4 integers", () => assert.ok(Number.isInteger(ticketPriceCents(40, { member: true })))],
  ["AC5 PRICES", () => assert.ok(Object.isFrozen(PRICES))],
]);
