#!/usr/bin/env -S node --no-warnings
// The command hfy-limit (SPEC.md 9.1).
import { createRequire } from "node:module";
import { parseArgs } from "node:util";
import { measure } from "./measure.ts";
import type { Kind } from "./state.ts";
import type * as Switch from "./switch.ts";
import type * as Tasks from "./task.ts";
import { readChanges } from "./tree.ts";

function usage(problem: string): never {
  console.error(`${problem.split("\n")[0]} (usage: hfy-limit ${Object.hasOwn(COMMANDS, name) ? `${name} ${takes}` : Object.keys(COMMANDS).join("|")})`);
  process.exit(2);
}

const need = (option: string): string => one[option] ?? usage(`--${option} is needed`);
const whole = (option: string): number => (/^\d{1,9}$/.test(need(option)) ? Number(need(option)) : usage(`--${option} must be a whole number`));
/** Lines are turned into units by the task, which knows how many make a line in its project. */
const size = (): Tasks.Asked => {
  if (one.units !== undefined && one.lines !== undefined) usage("give --lines or --units, not both");
  const n = one.lines === undefined ? whole("units") : whole("lines");
  if (n < 1 || n > (one.lines === undefined ? 10_000_000 : 100_000)) usage("the size must be from 1 to 10,000,000 units, or 100,000 lines");
  return one.lines === undefined ? n : { lines: n };
};
const kind = (): Kind | undefined => (/^(fix|feature|refactor|new)?$/.test(one.kind ?? "") ? (one.kind as Kind | undefined) : usage("--kind must be one of fix, feature, refactor, new"));

/** What each command takes and does. Every option is in its usage line: `--name WORD` takes a value, `WORD...` several, `--name` alone none. All but `measure` also take --repo, and all but the switches --task. */
const COMMANDS: Record<string, readonly [string, (a: Tasks.At, t: typeof Tasks) => string | object]> = {
  measure: ["--base REV [--head REV] [--repo DIR] [--max-units N]", () => ""],
  plan: ["--lines N | --units N [--kind K] [--json]", (a, t) => t.plan(a, size(), kind() ?? "feature", flags.json === true)],
  replan: ['--lines N | --units N --reason "WHY" [--kind K]', (a, t) => t.replan(a, size(), kind(), need("reason"))],
  except: ['--reason "WHY"', (a, t) => t.except(a, need("reason"))],
  status: ["[--json]", (a, t) => t.status(a)[flags.json ? "json" : "text"]],
  start: ["--task T [--units N --kind K]", (a, t) => t.start(a, one.units === undefined ? undefined : { units: size(), kind: kind() ?? "feature" })],
  check: ["[--final]", (a, t) => t.check(a, flags.final === true)],
  close: ["", (a, t) => t.close(a)],
  raise: ['--lines N | --units N --reason "WHY"', (a, t) => t.raise(a, size(), need("reason"))],
  on: ["", () => ""],
  off: ["", () => ""],
  forgive: ["--paths P...", (a, t) => t.forgive(a, [need("paths"), ...more])],
};

const SWITCH = ["on", "off"];
const [name = "", ...args] = process.argv.slice(2);
if (!Object.hasOwn(COMMANDS, name)) usage(name === "" ? "no command" : `unknown command ${JSON.stringify(name)}`);
const [takes, run] = COMMANDS[name] as (typeof COMMANDS)[string];
const options = Object.fromEntries([...`${takes}${name === "measure" ? "" : ` --repo DIR${SWITCH.includes(name) ? "" : " --task T"}`}`.matchAll(/--([a-z-]+)( [A-Z"])?/g)].map(([, option, value]) => [option, { type: value === undefined ? "boolean" : "string" } as const]));
let flags: Record<string, unknown> = {};
let more: string[] = [];
try {
  ({ values: flags, positionals: more } = parseArgs({ args, options, allowPositionals: takes.endsWith("...") }));
} catch (e) {
  usage((e as Error).message);
}
const one = flags as Record<string, string | undefined>;

// These run in Claude Code without a question to the person. So there they reach no other folder and no other task.
if ((one.repo ?? one.task) !== undefined && process.env.CLAUDE_CODE_SESSION_ID !== undefined && ["plan", "replan", "except", "status"].includes(name)) usage("--repo and --task are not for a session of Claude Code");

/** A folder that was deleted under the shell has no name any more but the one the shell remembers. A task in it can still be closed. */
function here(): string {
  try {
    return process.cwd();
  } catch (e) {
    if (process.env.PWD === undefined) throw e;
    return process.env.PWD;
  }
}

try {
  const repo = one.repo ?? here();
  let out: string | object;
  if (name === "measure") {
    const max = one["max-units"] === undefined ? Infinity : whole("max-units");
    const result = measure(readChanges(repo, need("base"), one.head), { max });
    if (result.counted > max) process.exitCode = 1;
    out = result;
  } else if (SWITCH.includes(name)) {
    const change = createRequire(import.meta.url)("./switch.ts") as typeof Switch;
    out = change[name as "on" | "off"](repo);
  } else {
    if (name === "start") need("task");
    // Loaded only here: `measure` starts a third faster without.
    const tasks = createRequire(import.meta.url)("./task.ts") as typeof Tasks;
    const a = tasks.at(repo, one.task, name === "close");
    out = a === null ? { v: 1, enabled: false } : run(a, tasks);
    if ((out as { verdict?: string }).verdict === "send_back" && name === "check") process.exitCode = 3;
  }
  process.stdout.write(`${typeof out === "string" ? out : JSON.stringify(out)}\n`);
} catch (e) {
  const message = (e as Error).message.split("\n")[0] as string;
  console.error(message.startsWith("This command is for") ? message : `hfy-limit: ${message}`);
  process.exitCode = 2;
}
