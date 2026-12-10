export function describe(summary) {
  if (summary.count === 0) {
    return "no data";
  }
  return `n=${summary.count} mean=${summary.mean.toFixed(2)}`;
}
