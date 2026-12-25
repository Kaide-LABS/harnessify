#!/usr/bin/env -S node --no-warnings
// The command hfy-limit (SPEC.md 9.1).
import { measure } from "./measure.ts";
import { at, close, start, status } from "./task.ts";
import type { At } from "./task.ts";
import { readChanges } from "./tree.ts";

type Flags = ReadonlyMap<string, string[]>;
interface Command { readonly usage: string; readonly run: (a: At, f: Flags) => string | object }

const one = (f: Flags, name: string): string | undefined => f.get(name)?.[0];
const need = (f: Flags, name: string): string => one(f, name) ?? usage(`--${name} is needed`);
const asWhole = (text: string, name: string): number => (/^\d{1,9}$/.test(text) ? Number(text) : usage(`--${name} must be a whole number`));

/** Every option is in the usage line: `--name WORD` takes a value, `--name` alone does not. All commands but `measure` also take --repo and --task. */
const COMMANDS: Record<string, Command> = {
  measure: { usage: "measure --base REV [--head REV] [--repo DIR] [--max-units N]", run: () => "" },
  start: { usage: "start --task T", run: (a, f) => start(a, need(f, "task")) },
  status: {
    usage: "status [--json]",
    run: (a, f) => {
      const s = status(a, one(f, "task"));
      return f.has("json") ? s.json : s.text;
    },
  },
  close: { usage: "close", run: (a, f) => close(a, one(f, "task")) },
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
  const form = /^--[a-z-]+$/.test(option) ? new RegExp(`(?<![\\w-])${option}(?![\\w-])( [A-Z"]+)?`).exec(known) : null;
  if (form === null) usage(`unknown option ${JSON.stringify(option)}`);
  const values: string[] = [];
  if (form[1] !== undefined) {
    if (rest[i + 1] === undefined) usage(`${option} needs a value`);
    values.push(rest[++i] as string);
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
    const a = at(repo);
    const out = a.settings.enabled ? command.run(a, flags) : { v: 1, enabled: false };
    process.stdout.write(`${typeof out === "string" ? out : JSON.stringify(out)}\n`);
  }
} catch (e) {
  console.error(`hfy-limit: ${(e as Error).message.split("\n")[0]}`);
  process.exitCode = 2;
}
