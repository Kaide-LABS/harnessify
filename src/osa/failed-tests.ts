// Reading which tests failed from a test run's output, and building the command that runs only those tests again (SS2, SS3). Only the repository's own
// `node --test` (directly, or through an `npm test` script that is `node --test ...`) can be narrowed to named tests; every other command reports
// "cannot select" and the caller records that instead of guessing. Pure: no I/O except the optional package.json read in {@link readTestScript}.

import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";

/** What could be read from a failed run: the failing test names, or null when the output has none that can be told apart; and the count the runner printed. */
export interface FailedTests {
  readonly names: readonly string[] | null;
  readonly count: number | null;
}

const MAX_NAMES = 200;
const MAX_NAME_LENGTH = 200;
const FILE_LIKE = /\.(?:[cm]?[jt]sx?|py|go|rs)$/i;

function clean(name: string): string {
  // eslint-disable-next-line no-control-regex
  return name.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_NAME_LENGTH);
}

/**
 * Failing test names from `node --test` output, TAP or spec reporter. A suite that failed only because a subtest in it failed is not listed (the subtest is).
 * A failure whose name is a file path (the file did not load) is not a test name: when any are present the names are `null`, because the failed set is not
 * known. Output with no failure lines gives `names: null` too.
 */
export function parseFailedTests(output: string): FailedTests {
  const lines = output.split(/\r?\n/);
  const names: string[] = [];
  let fileLevel = false;
  let sawFailureLine = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const tap = /^\s*not ok \d+ - (.+?)(?:\s+# (?:SKIP|TODO).*)?$/.exec(line);
    if (tap?.[1] !== undefined) {
      sawFailureLine = true;
      let parentOnly = false;
      for (let j = i + 1; j < lines.length && j < i + 40; j++) {
        const next = lines[j] as string;
        if (/^\s*\.\.\.\s*$/.test(next) || /^\s*(?:not )?ok \d+ /.test(next)) break;
        if (/failureType:\s*'subtestsFailed'/.test(next)) parentOnly = true;
      }
      const name = clean(tap[1]);
      if (FILE_LIKE.test(name) || name.includes("/") || name.includes("\\")) fileLevel = true;
      else if (!parentOnly && name !== "" && !names.includes(name)) names.push(name);
      continue;
    }
    const spec = /^\s*[✖✗×] (.+?)(?:\s+\(\d+(?:\.\d+)?ms\))?\s*$/.exec(line);
    if (spec?.[1] !== undefined && !/^failing tests:?$/i.test(spec[1])) {
      sawFailureLine = true;
      const name = clean(spec[1]);
      if (FILE_LIKE.test(name) || name.includes("/") || name.includes("\\")) fileLevel = true;
      else if (name !== "" && !names.includes(name)) names.push(name);
    }
  }
  const countMatch = /^(?:#|ℹ)\s+fail\s+(\d+)\s*$/m.exec(output);
  const count = countMatch?.[1] === undefined ? null : Number(countMatch[1]);
  if (!sawFailureLine || fileLevel || names.length === 0) return { names: null, count };
  return { names: names.slice(0, MAX_NAMES), count };
}

/** True when `name` is a program that runs Node (`node`, `node.exe`, `nodejs`). */
function isNodeProgram(program: string): boolean {
  return /^(?:node|nodejs)(?:\.exe)?$/i.test(basename(program.replace(/\\/g, "/")));
}

/** The `scripts.test` text of the repository's package.json, or null. */
export async function readTestScript(repoDir: string): Promise<string | null> {
  try {
    const pkg = JSON.parse(await readFile(join(repoDir, "package.json"), "utf8")) as { scripts?: { test?: unknown } };
    return typeof pkg.scripts?.test === "string" ? pkg.scripts.test : null;
  } catch {
    return null;
  }
}

function patternFlag(name: string): string {
  return `--test-name-pattern=^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`;
}

export type RerunPlan = { readonly argv: readonly string[]; readonly note: null } | { readonly argv: null; readonly note: string };

/**
 * The command that runs only the named tests again, or the reason it cannot be built. Supported: `node --test ...` and `npm test` / `npm run test` when
 * package.json's test script is `node ... --test ...`. The pinned argv itself is never changed; this builds a separate one.
 */
export function rerunCommand(argv: readonly string[], names: readonly string[], testScript: string | null): RerunPlan {
  if (names.length === 0) return { argv: null, note: "the failed tests could not be told apart in the output, so only the whole suite can be run again" };
  const flags = names.map(patternFlag);
  const [program, ...rest] = argv;
  if (program === undefined) return { argv: null, note: "there is no command to run again" };
  if (isNodeProgram(program)) {
    const at = rest.indexOf("--test");
    if (at === -1) return { argv: null, note: "this command is not `node --test`, so its failed tests cannot be selected" };
    return { argv: [program, ...rest.slice(0, at + 1), ...flags, ...rest.slice(at + 1)], note: null };
  }
  const isNpmTest = /^npm(?:\.cmd)?$/i.test(program) && ((rest.length === 1 && rest[0] === "test") || (rest.length === 2 && rest[0] === "run" && rest[1] === "test"));
  if (isNpmTest) {
    if (testScript !== null && /^\s*node\s/.test(testScript) && /(?:^|\s)--test(?:\s|$)/.test(testScript)) return { argv: [program, ...rest, "--", ...flags], note: null };
    return { argv: null, note: "the npm test script is not `node --test`, so its failed tests cannot be selected" };
  }
  return { argv: null, note: "this test command cannot select individual tests, so the failed ones were not run again" };
}

/** Failing names present in `current` and absent from `baseline`. Pure. */
export function newFailures(current: readonly string[], baseline: readonly string[]): string[] {
  const known = new Set(baseline);
  return current.filter((name) => !known.has(name));
}
