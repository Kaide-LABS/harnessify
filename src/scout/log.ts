// `hfy log`: the person's own small log of the search. One line for a question: how it was answered, how long it took, how much text was given and what the scout
// cost. Never the question, code, or the name of a file or project. It lies on this computer, one file for a day; days older than a month go.

import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { logFolder } from "./state.ts";

/** `path`: 1 to 5 as in docs/FIND.md; 0 if the search could not answer. */
export interface Entry { readonly path: 0 | 1 | 2 | 3 | 4 | 5; readonly ms: number; readonly tokens: number; readonly usd: number }

const DAYS_KEPT = 31;
const OFF = "off";
/** The day by the clock of this computer. */
const day = (ago = 0, now = new Date()): string => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
};
const isOff = (): boolean => existsSync(join(logFolder(), OFF));

/** Adds one question. A log that can not be written must not cost the person an answer. */
export function note(e: Entry): void {
  try {
    if (isOff()) return;
    const folder = logFolder();
    const file = join(folder, `${day()}.jsonl`);
    if (!existsSync(file)) {
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      for (const f of readdirSync(folder)) if (/^\d{4}-\d\d-\d\d\.jsonl$/.test(f) && f < `${day(DAYS_KEPT)}.jsonl`) rmSync(join(folder, f), { force: true });
    }
    appendFileSync(file, `${JSON.stringify({ path: e.path, ms: Math.round(e.ms), tokens: e.tokens, usd: Number(e.usd.toFixed(6)) })}\n`, { mode: 0o600 });
  } catch {
    // no log today
  }
}

function read(from: number): Entry[] {
  const out: Entry[] = [];
  for (let ago = 0; ago < from; ago++) {
    let text = "";
    try {
      text = readFileSync(join(logFolder(), `${day(ago)}.jsonl`), "utf8");
    } catch {
      continue; // nothing was asked that day
    }
    for (const line of text.split("\n")) {
      try {
        const e = JSON.parse(line) as Entry;
        if ([e.path, e.ms, e.tokens, e.usd].every((n) => typeof n === "number")) out.push(e);
      } catch {
        // a line that was cut off, or the empty one at the end
      }
    }
  }
  return out;
}

const WAYS = ["not answered", "known from before", "by a name in the question", "so little code that all is shown", "by plain code alone", "with the cheap model"];
function said(title: string, all: readonly Entry[]): string {
  if (all.length === 0) return `${title}: no question.`;
  const sum = (of: (e: Entry) => number): number => all.reduce((n, e) => n + of(e), 0);
  const ways = WAYS.map((w, i): [string, number] => [w, all.filter((e) => e.path === i).length]).filter(([, n]) => n > 0).map(([w, n]) => `${w}: ${n}`);
  const seconds = (ms: number): string => (ms / 1000).toFixed(1);
  return `${title}: ${all.length} question${all.length === 1 ? "" : "s"} (${ways.join(", ")}). ${seconds(sum((e) => e.ms) / all.length)} s on average, ${seconds(Math.max(...all.map((e) => e.ms)))} s at most. About ${sum((e) => e.tokens)} tokens given. The cheap model cost $${sum((e) => e.usd).toFixed(4)} for these questions.`;
}
/** Today and the last seven days, today among them, in plain words. */
export function summary(): string {
  const state = isOff() ? "The log is switched off; nothing new is written down. To switch it on: hfy log on" : "Kept: numbers only, no question, no code, no file name; only on this computer. To stop it: hfy log off";
  return `The search, all projects together\n${said("Today", read(1))}\n${said("Last seven days", read(7))}\n${state}`;
}

export function main(argv: readonly string[]): number {
  const [word] = argv;
  if (argv.length > 1 || (word !== undefined && word !== "on" && word !== OFF)) {
    console.error("usage: hfy log [on|off]");
    return 2;
  }
  try {
    if (word === OFF) {
      mkdirSync(logFolder(), { recursive: true, mode: 0o700 });
      writeFileSync(join(logFolder(), OFF), "");
    } else if (word === "on") rmSync(join(logFolder(), OFF), { force: true });
  } catch (e) {
    console.error(`hfy log: ${(e as Error).message}`);
    return 2;
  }
  console.log(summary());
  return 0;
}
