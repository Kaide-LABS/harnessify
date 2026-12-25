// What the person and the agent read (SPEC.md 9.3), as functions of numbers.

import type { Settings } from "./state.ts";
import type { Verdict } from "./task.ts";

export const n = (value: number): string => value.toLocaleString("en-US");
/** File and branch names come from the repository. They must not be able to break a line or steer a terminal. */
export const clean = (text: string): string => text.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, "?");

export function w1(_s: Settings): string {
  return "This project measures how much code each task adds. Nothing is limited.";
}

/** Notes the person should see, as sentences. The others are only in the record. */
const SAY: Record<string, (about: string) => string> = {
  "shared-tree": () => "Another task was open in the same folder, so nothing was limited.",
  "head-moved": () => "The branch was changed during the task; the size is that of the work on the current one.",
  elsewhere: (b) => (b === "stash" ? "Work put aside with git stash is not in this size." : `Commits on branch ${b} are not in this size.`),
  "nested-repository": (p) => `The folder ${p} is a repository of its own and is not in this size.`,
  "ignore-rules-changed": () => "The rules for ignored files were changed; ignored files are not in this size.",
  "start-interrupted": () => "The start was interrupted once; code written before the second start is not in this size.",
  "record-damaged": () => "The record of this task was damaged.",
  "ledger-changed": () => "The record of earlier tasks was changed by something else.",
};
export const says = (notes: readonly string[]): string =>
  notes.map((note) => {
    const [, id, about] = /^([^:]*):?(.*)$/s.exec(note) as unknown as [string, string, string];
    const say = SAY[id]?.(clean(about));
    return say === undefined ? "" : ` ${say}`;
  }).join("");

/** W6: the one line for the person. */
export function w6(v: Verdict): string {
  if (v.counted === null) return `hfy-limit: the size of this task is not known: not measured.${says(v.notes)}`;
  const { test, docs, data, config } = v.size;
  const apart = [[test.added, "in tests"], [docs.added, "in docs"], [data.added + config.added, "in data and config"]] as const;
  const free = apart.filter(([units]) => units > 0).map(([units, where], i) => `${n(units)} ${i === 0 ? "units " : ""}${where}`);
  return (
    `hfy-limit: ${n(v.counted)} units of code. Nothing was limited.` +
    (free.length > 0 ? ` Not limited: ${free.join(", ")}.` : "") +
    says(v.notes) +
    ` Findings: ${v.findings.length > 0 ? v.findings.map((f) => f.id).join(", ") : "none"}.`
  );
}

/** W7: there is no count. */
export const w7 = (reason: string, folder: string, closed = false): string =>
  `hfy-limit: the size count did not run (${clean(reason)}). ${closed ? "Writes are refused until it runs." : "This task is not limited."} Details in ${folder}/errors.log.`;

export const status = (v: Verdict): string =>
  (v.counted === null ? "Size so far: not measured." : `Size so far: ${n(v.counted)} units of code. Nothing is limited.`) + says(v.notes);
