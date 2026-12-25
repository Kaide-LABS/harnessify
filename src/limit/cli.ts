#!/usr/bin/env -S node --no-warnings
// The command hfy-limit (SPEC.md 9.1).
import { createRequire } from "node:module";
import { measure } from "./measure.ts";
import type { Kind } from "./state.ts";
import type * as Tasks from "./task.ts";
import type { At } from "./task.ts";
import { readChanges } from "./tree.ts";

/** Loaded only for the commands that need it: `measure` starts a third faster without. */
const tasks = (): typeof Tasks => createRequire(import.meta.url)("./task.ts") as typeof Tasks;
type Flags = ReadonlyMap<string, string[]>;
interface Command { readonly usage: string; readonly run: (a: At, f: Flags, t: typeof Tasks) => string | object }

const one = (f: Flags, name: string): string | undefined => f.get(name)?.[0];
const need = (f: Flags, name: string): string => one(f, name) ?? usage(`--${name} is needed`);
const reasonOf = (f: Flags): string => need(f, "reason");
const unitsOf = (f: Flags): number => {
  const units = asWhole(need(f, "units"), "units");
  return units >= 1 && units <= 10_000_000 ? units : usage("--units must be from 1 to 10,000,000");
};
const kindOf = (f: Flags): Kind | undefined => {
  const kind = one(f, "kind");
  return kind === undefined || /^(fix|feature|refactor|new)$/.test(kind) ? (kind as Kind | undefined) : usage("--kind must be one of fix, feature, refactor, new");
};
const asWhole = (text: string, name: string): number => (/^\d{1,9}$/.test(text) ? Number(text) : usage(`--${name} must be a whole number`));

/** Every option is in the usage line: `--name WORD` takes a value, `WORD...` several, `--name` alone none. All commands but `measure` also take --repo and --task. */
const COMMANDS: Record<string, Command> = {
  measure: { usage: "measure --base REV [--head REV] [--repo DIR] [--max-units N]", run: () => "" },
  plan: {
    usage: "plan --units N [--kind K] [--json]",
    run: (a, f, t) => {
      const p = t.plan(a, one(f, "task"), unitsOf(f), kindOf(f) ?? "feature");
      return f.has("json") ? p : p.message;
    },
  },
  replan: { usage: 'replan --units N --reason "WHY" [--kind K]', run: (a, f, t) => t.replan(a, one(f, "task"), unitsOf(f), kindOf(f), reasonOf(f)) },
  except: { usage: 'except --reason "WHY"', run: (a, f, t) => t.except(a, one(f, "task"), reasonOf(f)) },
  status: {
    usage: "status [--json]",
    run: (a, f, t) => {
      const s = t.status(a, one(f, "task"));
      return f.has("json") ? s.json : s.text;
    },
  },
  start: { usage: "start --task T [--units N --kind K]", run: (a, f, t) => t.start(a, need(f, "task"), f.has("units") ? { units: unitsOf(f), kind: kindOf(f) ?? "feature" } : undefined) },
  check: {
    usage: "check [--final]",
    run: (a, f, t) => {
      const v = t.check(a, one(f, "task"), f.has("final"));
      if (v.verdict === "send_back") process.exitCode = 3;
      return v;
    },
  },
  close: { usage: "close", run: (a, f, t) => t.close(a, one(f, "task")) },
  raise: { usage: 'raise --units N --reason "WHY"', run: (a, f, t) => t.raise(a, one(f, "task"), unitsOf(f), reasonOf(f)) },
  forgive: { usage: "forgive --paths P...", run: (a, f, t) => t.forgive(a, one(f, "task"), f.get("paths") ?? usage("--paths is needed")) },
  trust: { usage: "trust", run: (a, _f, t) => t.trust(a) },
};

const [name, ...rest] = process.argv.slice(2);
const command = Object.hasOwn(COMMANDS, name ?? "") ? (COMMANDS[name as string] as Command) : undefined;
function usage(problem: string): never {
  console.error(`${problem} (usage: hfy-limit ${command?.usage ?? Object.keys(COMMANDS).join("|")})`);
  process.exit(2);
}
if (command === undefined) usage(name === undefined ? "no command" : `unknown command ${JSON.stringify(name)}`);

const flags = new Map<string, string[]>();
const known = `${command.usage}${name === "measure" ? "" : " --repo DIR --task T"}`;
for (let i = 0; i < rest.length; i++) {
  const option = rest[i] as string;
  const form = /^--[a-z-]+$/.test(option) ? new RegExp(`(?<![\\w-])${option}(?![\\w-])( [A-Z"]+(\\.\\.\\.)?)?`).exec(known) : null;
  if (form === null) usage(`unknown option ${JSON.stringify(option)}`);
  const values: string[] = [];
  if (form[1] !== undefined) {
    if (rest[i + 1] === undefined) usage(`${option} needs a value`);
    values.push(rest[++i] as string);
    while (form[2] !== undefined && rest[i + 1] !== undefined && !(rest[i + 1] as string).startsWith("--")) values.push(rest[++i] as string);
  }
  flags.set(option.slice(2), values);
}

const repo = one(flags, "repo") ?? process.cwd();
try {
  if (name === "measure") {
    const base = need(flags, "base");
    const limit = one(flags, "max-units");
    const max = limit === undefined ? undefined : asWhole(limit, "max-units");
    const result = measure(readChanges(repo, base, one(flags, "head")), max === undefined ? {} : { max });
    process.stdout.write(`${JSON.stringify(result)}\n`);
    if (max !== undefined && result.counted > max) process.exitCode = 1;
  } else {
    const t = tasks();
    const a = t.at(repo);
    const out = a.settings.enabled ? command.run(a, flags, t) : { v: 1, enabled: false };
    process.stdout.write(`${typeof out === "string" ? out : JSON.stringify(out)}\n`);
  }
} catch (e) {
  const message = (e as Error).message.split("\n")[0] as string;
  console.error(message.startsWith("This command is for") ? message : `hfy-limit: ${message}`);
  process.exitCode = 2;
}
