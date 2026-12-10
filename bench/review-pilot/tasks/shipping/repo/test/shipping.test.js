import test from "node:test";
import assert from "node:assert/strict";
import { shippingFee, MAX_WEIGHT_KG, EXPRESS_MULTIPLIER } from "../src/shipping.js";
import { formatFee } from "../src/format.js";

test("light parcels cost 5", () => {
  assert.equal(shippingFee(0.5), 5);
  assert.equal(shippingFee(0.1), 5);
});

test("medium parcels cost 8.5", () => {
  assert.equal(shippingFee(3), 8.5);
  assert.equal(shippingFee(1.01), 8.5);
});

test("heavy parcels cost 15", () => {
  assert.equal(shippingFee(10), 15);
  assert.equal(shippingFee(5.5), 15);
});

test("parcels over the limit are refused", () => {
  assert.throws(() => shippingFee(25), RangeError);
  assert.throws(() => shippingFee(20.01), RangeError);
});

test("bad weights are refused", () => {
  assert.throws(() => shippingFee("3"), TypeError);
  assert.throws(() => shippingFee(NaN), TypeError);
  assert.throws(() => shippingFee(Infinity), TypeError);
  assert.throws(() => shippingFee(0), RangeError);
  assert.throws(() => shippingFee(-2), RangeError);
});

test("express multiplies the fee", () => {
  assert.equal(EXPRESS_MULTIPLIER, 1.5);
  assert.equal(shippingFee(0.5, { express: true }), 7.5);
  assert.equal(shippingFee(3, { express: true }), 12.75);
  assert.equal(MAX_WEIGHT_KG, 20);
});

test("formatFee prints two decimals", () => {
  assert.equal(formatFee(8.5), "$8.50");
  assert.equal(formatFee(5), "$5.00");
  assert.throws(() => formatFee("5"), TypeError);
});
