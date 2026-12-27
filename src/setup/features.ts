// The one list of features. The commands know none of them by name, so a further feature is one more object here.

import { existsSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { settingsFile } from "../limit/state.ts";
import * as lean from "../lean/switch.ts";
import * as limit from "../limit/switch.ts";
import type { Changes } from "../limit/switch.ts";
import { keepCopy } from "./saved.ts";
import * as search from "./search.ts";

export interface Feature {
  readonly id: string;
  readonly does: string; // one sentence
  readonly scope: string; // what it applies to
  isOn(folder: string): boolean;
  planOn(folder: string): Changes & { readonly notes?: readonly string[] }; // notes: what to tell before the question
  planOff(folder: string | null): Changes; // null: everywhere, for `hfy remove`
  on(folder: string): string; // what to tell the person
  off(folder: string | null): string;
}

/** Is the limit's settings file, or the file a link there leads to, among what changes? */
function settingsChange({ change }: Changes): boolean {
  const file = settingsFile();
  return existsSync(file) && change.some((p) => p === file || p === realpathSync.native(file));
}
/** The plan with the copy that is made before the settings change. */
const withCopy = (plan: Changes): Changes => (settingsChange(plan) ? { ...plan, make: [...plan.make, `${settingsFile()}.before-hfy-<date-time>`] } : plan);
/** Keeps a copy of the settings if they are going to change; a switch that failed and left them as they were leaves no copy. */
function kept(plan: Changes, work: () => string): string {
  if (!settingsChange(plan)) return work();
  const file = settingsFile();
  const before = readFileSync(file);
  const copy = keepCopy(file);
  try {
    return work();
  } catch (e) {
    if (readFileSync(file).equals(before)) rmSync(copy, { force: true });
    throw e;
  }
}

export const FEATURES: readonly Feature[] = [
  {
    id: "limit",
    does: "Limits how much code Claude Code may write for a task; it has not been shown to save anything.",
    scope: "Switched per folder.",
    isOn: limit.isOn,
    planOn: (folder) => withCopy(limit.planOn(folder)),
    planOff: (folder) => withCopy(limit.planOff(folder)),
    on: (folder) => kept(limit.planOn(folder), () => limit.on(folder)),
    off: (folder) => {
      const plan = limit.planOff(folder);
      limit.mayOff(folder); // a refusal comes before the copy
      return kept(plan, () => (folder === null ? limit.offAll() : limit.off(folder)));
    },
  },
  {
    id: "search",
    does: "Lets Claude Code ask where something is and get the exact lines; without the scout, in our own tests the search did not meet its pass marks.",
    scope: "Every project in Claude Code.",
    isOn: search.isOn,
    planOn: search.planOn,
    planOff: search.planOff,
    on: search.on,
    off: search.off,
  },
  {
    id: "lean",
    does: "Leaves the descriptions of tools you do not use out of what Claude Code sends at every start; what it saves in whole jobs is not measured yet.",
    scope: "Switched per folder.",
    isOn: lean.isOn,
    planOn: lean.planOn,
    planOff: lean.planOff,
    on: lean.on,
    off: lean.off,
  },
];
