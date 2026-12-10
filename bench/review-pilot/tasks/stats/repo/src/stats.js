function emptySummary() {
  return { count: 0, min: null, max: null, mean: null, median: null };
}

function medianOfSorted(sorted) {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function summarize(values) {
  if (!Array.isArray(values)) {
    throw new TypeError("values must be an array");
  }
  if (values.length === 0) {
    return emptySummary();
  }
  const nums = values.filter((v) => typeof v === "number" && Number.isFinite(v));
  const sorted = nums.sort((a, b) => a - b);
  const sum = sorted.reduce((total, v) => total + v, 0);
  return {
    count: sorted.length,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    mean: sum / sorted.length,
    median: medianOfSorted(sorted),
  };
}
