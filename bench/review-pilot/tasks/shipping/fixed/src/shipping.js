export const MAX_WEIGHT_KG = 20;
export const EXPRESS_MULTIPLIER = 1.5;

// Each band covers weights up to and including maxKg.
const BANDS = [
  { maxKg: 1, fee: 5 },
  { maxKg: 5, fee: 8.5 },
  { maxKg: MAX_WEIGHT_KG, fee: 15 },
];

function round2(n) {
  return Math.round(n * 100) / 100;
}

export function shippingFee(weightKg, options = {}) {
  if (typeof weightKg !== "number" || !Number.isFinite(weightKg)) {
    throw new TypeError("weightKg must be a finite number");
  }
  if (weightKg <= 0) {
    throw new RangeError("weightKg must be greater than zero");
  }
  if (weightKg > MAX_WEIGHT_KG) {
    throw new RangeError(`weightKg is over the ${MAX_WEIGHT_KG} kg limit`);
  }
  const band = BANDS.find((b) => weightKg <= b.maxKg);
  const fee = band.fee;
  return options.express ? round2(fee * EXPRESS_MULTIPLIER) : fee;
}
