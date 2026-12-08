export function slugify(text, options = {}) {
  let s = String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (typeof options.maxLength === "number") s = s.slice(0, Math.max(0, options.maxLength)).replace(/-+$/, "");
  return s;
}
