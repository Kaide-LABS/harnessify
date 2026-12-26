// What a shell command does, as far as plain code can say it: one call of one program with these words, or anything. A helper's shell takes only a plain call of
// hfy, and a check can pass only as a plain call of a known test runner.

import { CLI, NODE } from "./texts.ts";

/** The words of a shell command, or null if the shell could do anything more than pass these words to one program. */
export function words(command: string): string[] | null {
  const out: string[] = [];
  let word: string | null = null;
  const text = command.trim();
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string;
    if (c === " " || c === "\t") {
      if (word !== null) out.push(word);
      word = null;
    } else if (c === "'" || c === '"') {
      const end = text.indexOf(c, i + 1);
      const inside = text.slice(i + 1, end);
      if (end < 0 || (c === '"' && /[$`\\!]/.test(inside))) return null;
      word = (word ?? "") + inside;
      i = end;
    } else if (c === "\\" && text[i + 1] === "'") {
      word = `${word ?? ""}'`;
      i++;
    } else if (/[\p{L}\p{N}_./:=@,+%-]/u.test(c)) word = (word ?? "") + c;
    else return null;
  }
  if (word !== null) out.push(word);
  return out;
}

/** What is asked of hfy, if the command is a call of this hfy by its full path and names no other folder or index: ["pack", ...] or ["scout", "check", ...]. */
export function hfyCall(command: string): string[] | null {
  const w = words(command);
  if (w === null || w[0] !== NODE || w[1] !== "--no-warnings" || w[2] !== CLI) return null;
  const rest = w.slice(3);
  return rest.some((a) => /^--(repo|db)(=|$)/.test(a)) ? null : rest;
}

/** The words of a check, if it starts one program and no more. File patterns are let through: they only add names. */
export function plainCall(command: string, bash: boolean): string[] | null {
  // the shell of Windows itself does not know single quotes, and puts variables in before it looks for "&"
  return !bash && /['%^]/.test(command) ? null : words(command.replace(/ 2>&1\s*$/, "").replace(/[*?[\]]/g, "x"));
}

const LAUNCHER = "(?:npx|yarn|pnpm exec|uv run|poetry run) ";
const NODE_OPTION = "(?: (?:-r|--(?:import|require|loader|test-reporter)) \\S+| --\\S+)*";
const RUNNER = new RegExp(`^(?:\\S*/)?(?:${LAUNCHER})?(?:pytest|jest|vitest|mocha|(?:python3?|py) -m (?:pytest|unittest)|(?:npm|pnpm|yarn) (?:t|test\\S*|run \\S+)|go test|cargo test|node${NODE_OPTION} --test)(?: |$)`);
/** Whether a plain call starts a runner whose result lines the judge reads. Any other program (a shell, `eval`, `node -e`, a script) decides its exit code by a text of its own. */
export function isRunner(call: readonly string[]): boolean {
  const from = call.findIndex((w) => !/^\w+=/.test(w)); // after `NAME=value`
  return RUNNER.test(call.slice(from).map((w) => (/^[\w@.:/+=,-]+$/.test(w) ? w : "?")).join(" "));
}
/** Mocha's --dry-run, in both spellings and also in a variable (MOCHA_OPTIONS), names each test as passed and runs none. */
export const isDryRun = (call: readonly string[]): boolean => call.some((w) => /(?:^|=|\s)--dry-?run/i.test(w));
