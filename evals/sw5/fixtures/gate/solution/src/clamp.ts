export function clamp(value: number, min: number, max: number): number {
  if (min > max) throw new RangeError(`min ${String(min)} is greater than max ${String(max)}`);
  return Math.min(max, Math.max(min, value));
}
