// The program as Claude Code runs it: the same files as plain JavaScript, beside the plugin. Node takes the types out once, when the limit is switched on, and not at every
// hook: that is about half of a hook's time. A copy can grow old, so it knows what it was made from.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { hash } from "./state.ts";

/** Every file we make says so. `on` and `off` touch no other. */
export const MARK = "Made by `hfy-limit on`, removed by `hfy-limit off`.";
const printed = (text: string): string => hash(text).slice(0, 16);
/** Puts a fingerprint of the text behind the first `mark` in it: `<mark> [<16 hex>]`. */
export function sign(text: string, mark: string): string {
  const at = text.indexOf(mark);
  return at < 0 ? text : `${text.slice(0, at + mark.length)} [${printed(text)}]${text.slice(at + mark.length)}`;
}
/** Holds the mark, and the fingerprint fits the text without it. A marked text without a fingerprint is from an older version and counts as intact. */
export function intact(text: string, mark: string): boolean {
  const at = text.indexOf(mark);
  if (at < 0) return false;
  const rest = text.slice(at + mark.length);
  const found = /^ \[([0-9a-f]{16})\]/.exec(rest);
  return found === null || printed(text.slice(0, at + mark.length) + rest.slice(found[0].length)) === found[1];
}

const HERE = fileURLToPath(new URL(".", import.meta.url));
const ORIGIN = "origin.json";

const sources = (dir: string): [string, string][] =>
  readdirSync(dir).filter((f) => /^[a-z]+\.ts$/.test(f) && f !== "testkit.ts").sort().map((f): [string, string] => [f, readFileSync(join(dir, f), "utf8")]).concat([["git.ts", readFileSync(join(dir, "..", "git.ts"), "utf8")]]);
const printOf = (all: readonly [string, string][]): string => hash(JSON.stringify(all));

/** The files of the copy, by the names that `on` has ever given them: a name stays here when its file is gone, so that the copy of an earlier version can still be removed. */
export const NAMES: readonly string[] = [...["budget", "classify", "cli", "copy", "deps", "findings", "git", "hook", "measure", "rate", "state", "stranded", "switch", "task", "text", "tree", "units"].map((n) => `${n}.mjs`), ORIGIN];

/** Name and text of each file of the copy. */
export function plain(): [string, string][] {
  if (existsSync(join(HERE, ORIGIN))) throw new Error("this is the copy that Claude Code runs; switch on with src/limit/cli.ts of the repository");
  const all = sources(HERE);
  process.removeAllListeners("warning"); // Node calls this way of taking types out "experimental"; that is not for the person
  return [
    ...all.map(([name, text]): [string, string] => [name.replace(/ts$/, "mjs"), `// ${MARK}\n${stripTypeScriptTypes(text.replace(/^#!.*/, "")).replace(/(["'])\.\.?(\/[a-z]+)\.ts\1/g, "$1.$2.mjs$1")}`]),
    [ORIGIN, JSON.stringify({ made: MARK, from: HERE, print: printOf(all) })],
  ];
}

/** Where this copy was made, if what is there now is something else. Reads some 15 small files, so it is asked once in a session. */
export function outdated(): string | null {
  if (!existsSync(join(HERE, ORIGIN))) return null;
  const { from, print } = JSON.parse(readFileSync(join(HERE, ORIGIN), "utf8")) as { from: string; print: string };
  try {
    return printOf(sources(from)) === print ? null : from;
  } catch {
    return from;
  }
}
