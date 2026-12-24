// Where the bench scripts write. --work DIR keeps index files and copies of repositories in DIR; without it a new temporary folder is used. --out FILE names the result.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

export const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] as string) : fallback;
};

let made = "";
export function workDir(...sub: string[]): string {
  if (made === "") made = arg("work", "") === "" ? mkdtempSync(join(tmpdir(), "hfy-bench-")) : resolve(arg("work", ""));
  const d = join(made, ...sub);
  mkdirSync(d, { recursive: true });
  return d;
}

/** Writes the result and prints where it is. */
export function writeResult(name: string, data: unknown): void {
  const file = arg("out", "") === "" ? join(workDir(), name) : resolve(arg("out", ""));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 1));
  console.log(`wrote ${file}`);
}
