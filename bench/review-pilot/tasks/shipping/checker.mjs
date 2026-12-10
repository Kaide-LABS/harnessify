import assert from "node:assert/strict";
import { repoArg, load, runChecks } from "../_kit.mjs";

const repo = repoArg();
const { shippingFee } = await load(repo, "src/shipping.js");
const { formatFee } = await load(repo, "src/format.js");

await runChecks([
  ["AC1 exactly 1 kg costs 5", () => assert.equal(shippingFee(1), 5)],
  ["AC1 under 1 kg costs 5", () => assert.equal(shippingFee(0.99), 5)],
  ["AC2 just over 1 kg costs 8.5", () => assert.equal(shippingFee(1.001), 8.5)],
  ["AC2 exactly 5 kg costs 8.5", () => assert.equal(shippingFee(5), 8.5)],
  ["AC3 just over 5 kg costs 15", () => assert.equal(shippingFee(5.001), 15)],
  ["AC3 exactly 20 kg costs 15", () => assert.equal(shippingFee(20), 15)],
  ["AC4 just over 20 kg is refused", () => assert.throws(() => shippingFee(20.001), RangeError)],
  ["AC5 bad weights", () => {
    assert.throws(() => shippingFee(undefined), TypeError);
    assert.throws(() => shippingFee(0), RangeError);
    assert.throws(() => shippingFee(-1), RangeError);
  }],
  ["AC6 express at the band edges", () => {
    assert.equal(shippingFee(1, { express: true }), 7.5);
    assert.equal(shippingFee(5, { express: true }), 12.75);
    assert.equal(shippingFee(20, { express: true }), 22.5);
  }],
  ["AC7 formatFee", () => assert.equal(formatFee(15), "$15.00")],
]);
