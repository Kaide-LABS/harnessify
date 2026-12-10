export function formatFee(amount) {
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    throw new TypeError("amount must be a finite number");
  }
  return `$${amount.toFixed(2)}`;
}
