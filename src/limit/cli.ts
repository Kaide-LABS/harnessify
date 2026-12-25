#!/usr/bin/env -S node --no-warnings
// hfy-limit measure --base REV [--head REV] [--repo DIR] [--max-units N]
import { measure } from "./measure.ts";
import { readChanges } from "./tree.ts";

const OPTIONS = new Set(["repo", "base", "head", "max-units"]);

function usage(problem: string): never {
  console.error(`${problem} (usage: hfy-limit measure --base REV [--head REV] [--repo DIR] [--max-units N])`);
  process.exit(2);
}

const [command, ...rest] = process.argv.slice(2);
if (command !== "measure") usage(command === undefined ? "no command" : `unknown command ${JSON.stringify(command)}`);
const flags = new Map<string, string>();
for (let i = 0; i < rest.length; i += 2) {
  const name = (rest[i] as string).replace(/^--/, "");
  const value = rest[i + 1];
  if (!(rest[i] as string).startsWith("--") || !OPTIONS.has(name)) usage(`unknown option ${JSON.stringify(rest[i])}`);
  if (value === undefined) usage(`--${name} needs a value`);
  flags.set(name, value);
}
const base = flags.get("base");
if (base === undefined) usage("--base is needed");
const limit = flags.get("max-units");
if (limit !== undefined && !/^\d{1,9}$/.test(limit)) usage("--max-units must be a whole number");
const max = limit === undefined ? undefined : Number(limit);

try {
  const result = measure(readChanges(flags.get("repo") ?? process.cwd(), base, flags.get("head")), max === undefined ? {} : { max });
  process.stdout.write(`${JSON.stringify(result)}\n`);
  if (max !== undefined && result.counted > max) process.exitCode = 1;
} catch (e) {
  console.error(`hfy-limit: ${(e as Error).message.split("\n")[0]}`);
  process.exitCode = 2;
}
