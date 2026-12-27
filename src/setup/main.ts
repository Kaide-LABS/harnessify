// `hfy features`, `on`, `off` and `remove`: the plan first, then the question, then the work.

import { execSync } from "node:child_process";
import { homedir } from "node:os";
import { createInterface } from "node:readline";
import type { Changes } from "../limit/switch.ts";
import { FEATURES } from "./features.ts";
import { remove } from "./remove.ts";

export interface Io {
  out(text: string): void;
  err(text: string): void;
  /** null when stdin is not a terminal. */
  readonly ask: ((question: string) => Promise<string>) | null;
  /** Runs npm and gives its output; throws if npm fails or is missing. */
  npm(command: "root -g" | "uninstall -g harnessify"): string;
}

export const terminal = (): Io => ({
  out: (text) => void process.stdout.write(`${text}\n`),
  err: (text) => void process.stderr.write(`${text}\n`),
  ask: !process.stdin.isTTY ? null : (question) =>
    new Promise((done) => {
      const line = createInterface({ input: process.stdin, output: process.stdout });
      line.on("close", () => done("")); // end of input is no yes
      line.question(`${question} `, (answer) => {
        done(answer);
        line.close();
      });
    }),
  // One constant command string through a shell: on Windows npm is a `.cmd` file.
  npm: (command) => execSync(`npm ${command}`, { cwd: homedir(), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...(command === "root -g" && { timeout: 30_000 }) }),
});

export const isEmpty = ({ make, change, remove }: Changes): boolean => make.length + change.length + remove.length === 0;
/** A plugin manifest that stays is not just a file: said also where nothing is switched, so no `off` can say it. */
export const loads = (path: string): string => (/[\\/]\.claude-plugin[\\/]plugin\.json$/.test(path) ? " (Claude Code still loads it until you delete it)" : "");
export function show(plan: Changes, io: Io): void {
  const parts = [["make", plan.make], ["change", plan.change], ["delete", plan.remove], ["stays, it is yours", plan.stays]] as const;
  for (const [word, paths] of parts) for (const path of paths) io.out(`${word}: ${path}${word.startsWith("stays") ? loads(path) : ""}`);
}
/** null to go on, else the exit code. */
export async function agreed(yes: boolean, io: Io): Promise<number | null> {
  if (yes) return null;
  if (io.ask === null) io.out("Nothing was changed. Add --yes to do it.");
  else if (/^y(?:es)?$/i.test((await io.ask("Go on? [y/N]")).trim())) return null;
  else io.out("Nothing was changed.");
  return 1;
}

const USAGE = "usage: hfy features | on <id> [--yes] | off <id> [--yes] | remove [--data] [--yes]";

/** Gives the exit code. Without `io`: the real terminal and the real npm. */
export async function main(argv: readonly string[], io: Io = terminal()): Promise<number> {
  const [command = "", ...rest] = argv;
  const takes: Record<string, readonly string[]> = { features: [], on: ["--yes"], off: ["--yes"], remove: ["--data", "--yes"] };
  const flags = new Set(rest.filter((a) => a.startsWith("--")));
  const words = rest.filter((a) => !a.startsWith("--"));
  const one = command === "on" || command === "off";
  if (!Object.hasOwn(takes, command) || [...flags].some((f) => !takes[command]?.includes(f)) || words.length !== (one ? 1 : 0)) {
    io.err(USAGE);
    return 2;
  }
  try {
    const folder = process.cwd();
    if (command === "features") {
      for (const f of FEATURES) io.out(`${f.id}  ${f.isOn(folder) ? "on" : "off"}  ${f.does}  ${f.scope}`);
      return 0;
    }
    if (command === "remove") return await remove(flags.has("--data"), flags.has("--yes"), io);
    const feature = FEATURES.find((f) => f.id === words[0]);
    if (feature === undefined) {
      io.err(`There is no feature ${JSON.stringify(words[0])}; there are: ${FEATURES.map((f) => f.id).join(", ")}.`);
      return 2;
    }
    if (command === "on") io.out(`${feature.does}\n${feature.scope}`);
    const plan: ReturnType<typeof feature.planOn> = command === "on" ? feature.planOn(folder) : feature.planOff(folder);
    for (const line of plan.notes ?? []) io.out(line);
    if (isEmpty(plan)) {
      io.out("There is nothing to do.");
      show(plan, io);
      return 0;
    }
    show(plan, io);
    const stop = await agreed(flags.has("--yes"), io);
    if (stop !== null) return stop;
    io.out(command === "on" ? feature.on(folder) : feature.off(folder));
    return 0;
  } catch (e) {
    io.err((e as Error).message.split("\n")[0] as string);
    return 2;
  }
}
