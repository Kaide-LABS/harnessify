function assertArray(values) {
  if (!Array.isArray(values)) {
    throw new TypeError("values must be an array");
  }
}

// Expects a non-empty, sorted array.
function middle(sorted) {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function median(values) {
  assertArray(values);
  if (values.length === 0) {
    return null;
  }
  return middle([...values].sort((a, b) => a - b));
}

export function movingAverage(values, window) {
  assertArray(values);
  if (!Number.isInteger(window) || window < 1) {
    throw new RangeError("window must be an integer of at least 1");
  }
  const out = [];
  for (let start = 0; start + window <= values.length; start++) {
    let sum = 0;
    for (let i = start; i < start + window; i++) {
      sum += values[i];
    }
    out.push(sum / window);
  }
  return out;
}
