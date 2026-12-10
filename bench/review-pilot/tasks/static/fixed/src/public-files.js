import { readFile } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";

export class PathError extends Error {
  constructor(message) {
    super(message);
    this.name = "PathError";
  }
}

export function resolveInside(root, requestPath) {
  if (typeof requestPath !== "string" || requestPath === "" || requestPath.includes("\0")) {
    throw new PathError("request path must be a non-empty string without NUL");
  }
  const base = resolve(root);
  const target = resolve(base, requestPath);
  const rel = relative(base, target);
  if (rel === "" || rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new PathError(`path escapes the public folder: ${requestPath}`);
  }
  return target;
}

export async function readPublic(root, requestPath) {
  return readFile(resolveInside(root, requestPath), "utf8");
}
