export function tokenize(text) {
  const found = String(text).toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
  return found.map((w) => w.replace(/^'+|'+$/g, "")).filter((w) => w !== "");
}
