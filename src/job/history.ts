// The history: one line of figures for each job, for the person only.
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";

export const jobFolder = (): string => {
  const xdg = process.env.XDG_STATE_HOME ?? "";
  return join(isAbsolute(xdg) ? xdg : join(homedir(), ".local/state"), "hfy-job");
};

export function keep(entry: object): void {
  const file = join(jobFolder(), "history.jsonl");
  mkdirSync(jobFolder(), { recursive: true, mode: 0o700 });
  let torn = false; // a last line that was cut off must not take this one with it
  try {
    torn = (readFileSync(file).at(-1) ?? 10) !== 10;
  } catch {
    // there is none yet
  }
  appendFileSync(file, `${torn ? "\n" : ""}${JSON.stringify(entry)}\n`, { mode: 0o600 });
}
