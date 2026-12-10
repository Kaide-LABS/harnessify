import test from "node:test";
import assert from "node:assert/strict";
import { PRICES, MEMBER_DISCOUNT_CENTS, ticketPriceCents } from "../src/tickets.js";

test("price bands", () => {
  assert.equal(ticketPriceCents(5), 500);
  assert.equal(ticketPriceCents(30), 1000);
  assert.equal(ticketPriceCents(80), 700);
});

test("band edges", () => {
  assert.equal(ticketPriceCents(0), 500);
  assert.equal(ticketPriceCents(11), 500);
  assert.equal(ticketPriceCents(12), 1000);
  assert.equal(ticketPriceCents(64), 1000);
  assert.equal(ticketPriceCents(65), 700);
  assert.equal(ticketPriceCents(150), 700);
});

test("members get a reduction", () => {
  assert.equal(MEMBER_DISCOUNT_CENTS, 200);
  assert.equal(ticketPriceCents(30, { member: true }), 800);
  assert.equal(ticketPriceCents(5, { member: true }), 300);
  assert.equal(ticketPriceCents(30, { member: "yes" }), 1000);
});

test("bad ages", () => {
  assert.throws(() => ticketPriceCents("30"), TypeError);
  assert.throws(() => ticketPriceCents(30.5), TypeError);
  assert.throws(() => ticketPriceCents(NaN), TypeError);
  assert.throws(() => ticketPriceCents(-1), RangeError);
  assert.throws(() => ticketPriceCents(151), RangeError);
});

test("PRICES is frozen", () => {
  assert.ok(Object.isFrozen(PRICES));
  assert.deepEqual(Object.keys(PRICES).sort(), ["adult", "child", "senior"]);
});
