// What the person and the agent read (SPEC.md 9.3), as functions of numbers. Statements of fact. Only W1 may ask for the least code, and none asks for one-line code.

import { STOPS } from "./findings.ts";
import type { Finding } from "./findings.ts";
import type { Settings, Task } from "./state.ts";
import type { Seen } from "./budget.ts";
import { exceptionLimit, refusalsOf } from "./budget.ts";
import { UNITS_PER_LINE } from "./units.ts";

const n = (value: number | null): string => (value as number).toLocaleString("en-US");
/** File and branch names come from the repository. They must not be able to break a line or steer a terminal. */
export const clean = (text: string): string => text.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, "?");

/** Units as lines of the project. Agents and people think in lines. */
const lines = (units: number, rate = UNITS_PER_LINE): string => n(Math.max(1, Math.round(units / rate)));
type Limits = Pick<Task, "budget" | "refuse_above">;
const stops = (t: Limits & Pick<Task, "rate">): string => `The line is ${n(t.refuse_above)} units, about ${lines(t.refuse_above as number, t.rate)} lines: do not write past it.`;
const limits = (t: Limits): string => `Budget ${n(t.budget)}; refused above ${n(t.refuse_above)}`;
const NOT_TO_CUT = "Error handling, input checks, security, accessibility and tests are never to be cut for size.";
const NO_TRICKS = "Shorter names, joined lines, and code moved into strings, data files or tests do not lower the count.";
/** Is there anything a replan or an exception could still lift? */
const liftable = (t: Task): boolean => exceptionLimit(t) > (t.refuse_above as number);

// What the agent reads is paid for each time, so it is short. `raw/phase-5/cost.mjs` works out what it costs.
export const w1 = ({ command: c, mode, sentence, plan_above }: Settings, rate = UNITS_PER_LINE): string =>
  mode === "show"
    ? "This project measures how much code each task adds. Nothing is limited."
    : `The person you work for measures the code each request adds, with hfy-limit. If a request needs more than about ${lines(plan_above, rate)} lines of non-test code, run \`${c} plan --lines N --kind K\` before writing, beside other tool calls. ` +
      `N is your estimate of those lines; K is fix, feature, refactor or new. The reply states the budget. ${NOT_TO_CUT}${sentence ? " Write the least code that does the job well." : ""}`;
/** After the conversation was compacted. */
export const w1c = (t: Task): string => `Size plan of the current task: budget ${n(t.budget)} units of non-test code. ${stops(t)}`;

/** W2 and W2c: the reply to a plan. */
export function w2(t: Task, limited: boolean): string {
  const { units, kind } = t.plan as NonNullable<Task["plan"]>;
  const { settings: s } = t;
  const taken = [
    ...(t.notes.includes("kind-new-refused") ? [`kind taken as ${kind} (this repository already has code)`] : []),
    ...(units * s.factor > s.ceilings[kind] ? [`taken as ${n(s.ceilings[kind])} for the budget, the most for kind ${kind}`] : []),
  ];
  if (!limited) return "Size plan recorded. Nothing is limited in this task.";
  return (
    `Budget: ${n(t.budget)} units of non-test code, about ${lines(t.budget as number, t.rate)} lines (estimate ${[n(units), ...taken].join(", ")}). It is a limit, not a target. ${stops(t)} If the job would need more, decide what to leave out before you write a large file.` +
    (liftable(t) ? ` If the job cannot be done well in less, \`${s.command} except --reason "<why>"\` can lift that to ${n(exceptionLimit(t))}.` : "")
  );
}

/** How many refusals of a write of this size can still follow. */
function next(t: Task, small = false): string {
  const { max_refusals, after_refusals } = t.settings;
  const left = max_refusals - refusalsOf(t, small);
  const kind = small ? " of a small write" : "";
  if (left > 0) return `${left} more ${left === 1 ? "refusal" : "refusals"}${kind} can follow in this task.`;
  return `This was the last refusal${kind}; ${after_refusals === "ask" ? "the next such write is put to the person." : `later ${small ? "small " : ""}writes go through, and the person is shown the excess.`}`;
}
const ways = (t: Task): string =>
  liftable(t) ? ` If the task is larger than planned: \`${t.settings.command} replan --lines N --reason "<what was not known>"\`; if it cannot be done well in less: \`${t.settings.command} except --reason "<why>"\`.` : "";
const over = (t: Task, total: number): string => `about ${lines(total - (t.refuse_above as number), t.rate)} lines (${n(total - (t.refuse_above as number))} units)`;

/** W3: a refused write. The refusal is already in the record. */
export function w3(t: Task, counted: number, projected: number, small = false): string {
  const room = Math.max(0, (t.refuse_above as number) - counted);
  return (
    `Write refused; nothing was written. It would add ${n(projected)} units to ${n(counted)}, ${over(t, counted + projected)} over. ${limits(t)}. ` +
    (room === 0 ? "There is no room left: first remove code of this task that the job does not need. " : `Make it add at most about ${n(room)} units (lines: ${lines(room, t.rate)}): leave parts out, or first remove code of this task that the job does not need. `) +
    `If you are moving or splitting code, cut it from the original first, then write the new file. Then change what stands with small Edits, and do not write a file again to shorten it.${ways(t)} ${NOT_TO_CUT} ${NO_TRICKS} ${next(t, small)}`
  );
}
/** W3c: a write that went ahead, to be cut. */
export const w3c = (t: Task, total: number): string =>
  `hfy-limit: this write went through, and the task is now ${over(t, total)} over its limit. ${limits(t)}. Do not write the file again: cut that much from what stands with small Edits, before adding more.` +
  `${ways(t)} ${NOT_TO_CUT} ${NO_TRICKS} ${next(t)}`;
/** W3m: a little over, said once. */
export const w3m = (t: Task, total: number): string => `hfy-limit: this write went through, ${over(t, total)} over the line of ${n(t.refuse_above)} units. That is within the margin: add no more than the job needs.`;
export const w3a = (t: Task, total: number): string => `hfy-limit: this write takes the task to ${n(total)} units of code (budget ${n(t.budget)}, estimate ${n(t.plan?.units ?? 0)}). Allow it?`;
export const w4 = ({ command: c, plan_above }: Settings, rate = UNITS_PER_LINE): string =>
  `Write refused, this once; nothing was written. It takes this task above ${n(plan_above)} units, about ${lines(plan_above, rate)} lines, of non-test code, and there is no size plan. Run \`${c} plan --lines N --kind K\`, N being your estimate of its lines for the whole task, then write again.`;

const FOUND: Record<string, readonly [string, string]> = {
  stubs: ["TODO or stub line", "TODO or stub lines"],
  "not-implemented": ["line that says not implemented", "lines that say not implemented"],
  "tests-removed": ["test case removed", "test cases removed"],
  "tests-skipped": ["test switched off", "tests switched off"],
  "unreadable-source": ["source file that cannot be read as text", "source files that cannot be read as text"],
};

const named = (findings: readonly Finding[]): string =>
  findings
    .map((f) => {
      const where = f.where.length > 0 ? ` (${f.where.slice(0, 3).map(clean).join(", ")})` : "";
      return `${n(f.count)} ${FOUND[f.id]?.[f.count === 1 ? 0 : 1] ?? `of ${f.id}`}${where}`;
    })
    .join("; ");

/** W6s: the work is sent back once. */
export function w6s(v: Seen): string {
  const size = v.reasons.includes("size");
  const counted = v.counted as number - v.fetched;
  const largest = v.files.filter((f) => f.class === "code" && f.added > 0).slice(0, 3).map((f) => `${clean(f.path)} ${n(f.added)}`);
  const found = named(v.findings.filter((f) => f.blocking));
  const added = `Size check: this task added ${n(counted)} units of non-test code`;
  return [
    size
      ? `${added}. Budget ${n(v.budget)}; ${v.notes.includes("no-plan") ? "there was no plan" : `your estimate ${n(v.estimate)}`}. Largest: ${largest.join("; ")}.`
      : v.budget === null ? `${added}.` : counted <= v.budget ? `${added}, within the budget of ${n(v.budget)}.` : `${added}. Budget ${n(v.budget)}.`,
    ...(v.fetched > 0 ? [`${n(v.fetched)} more units came with commits from a server; others may have written them.`] : []),
    ...(found !== "" ? [`Also found: ${found}.`] : []),
    "This is asked once; then the work is accepted as it stands. " +
      (size
        ? `Make the code smaller without removing behaviour, error handling, input checks, security, accessibility or tests, and run the tests again. If that would do harm, change nothing and say so. Code taken over from others, by a merge, a pull or a picked commit, is not to be cut. ${NO_TRICKS}`
        : "Put right what was found, or, if it is right as it is, change nothing and say so."),
  ].join("\n");
}

/** Notes the person should see, as sentences. The others are only in the record. */
const SAY: Record<string, (about: string) => string> = {
  "rate-unmeasured": () => "How long a line is in this project could not be measured; 10 units was taken.",
  "shared-tree": () => "Another task was open in the same folder.",
  raised: (units) => `The limit was raised by ${n(Number(units))}.`,
  forgiven: (p) => `Left out of the count on request: ${p}.`,
  merged: () => "What a merge brought in from commits that were there at the start is not in this size.",
  "folder-not-read": (p) => `The folder ${p} is too large to read and is not in this size.`,
  "count-failed": (why) => `The count failed: ${why.replace(/\.$/, "")}.`,
  "baseline-lost": () => "The commit this task started from is gone.",
  "baseline-damaged": () => "The copies of the files at the start were changed by something else.",
  "head-moved": () => "The branch was changed during the task; the size is that of the work on the current one.",
  elsewhere: (b) => (b === "stash" ? "Work put aside with git stash is not in this size." : `Commits on ${b.startsWith("tags/") ? `tag ${b.slice(5)}` : `branch ${b}`} are not in this size.`),
  "nested-repository": (p) => `The folder ${p} is a repository of its own and is not in this size.`,
  "link-outside": (p) => `${p} leads out of this folder; what it leads to is not in this size.`,
  "ignore-rules-changed": () => "The rules for ignored files were changed; ignored files are not in this size.",
  "start-interrupted": () => "The start was interrupted once; code written before the second start is not in this size.",
  worktree: () => "Work in a separate worktree is not in this size and was not limited.",
  "ledger-changed": () => "The record of earlier tasks was changed by something else.",
};
const MOST_SAID = 3;
export function says(notes: readonly string[]): string {
  const said = new Map<string, number>();
  const all = notes.map((note) => {
    const [, id, about] = /^([^:]*):?(.*)$/s.exec(note) as unknown as [string, string, string];
    const say = SAY[id]?.(clean(about));
    if (say === undefined) return "";
    said.set(id, (said.get(id) ?? 0) + 1);
    return (said.get(id) as number) > MOST_SAID ? "" : ` ${say}`;
  });
  const more = [...said.values()].reduce((sum, k) => sum + Math.max(0, k - MOST_SAID), 0);
  return all.join("") + (more > 0 ? ` ${n(more)} more of this kind are in the record.` : "");
}

const foreign = (fetched: number): string => (fetched > 0 ? ` ${n(fetched)} of these units came with commits from a server, which others may have written; the task is judged by the rest.` : "");

/** W6: the one line for the person. */
export function w6(v: Seen, s: Settings): string {
  const assumed = v.estimate_source === "default";
  const limits = v.budget === null ? "" : ` (budget ${n(v.budget)}, refused above ${n(v.refuse_above)}, ${assumed ? "assumed" : "estimate"} ${n(v.estimate)})`;
  if (v.counted === null) return `hfy-limit: the size of this task is not known${limits}: not measured.${says(v.notes)}`;
  const own = v.counted - v.fetched;
  const over = own - (v.refuse_above ?? Infinity);
  const margin = Math.round((v.refuse_above ?? 0) * s.margin);
  const state =
    v.budget === null ? "" : own <= v.budget ? ": within the budget" : over <= 0 ? ": within the line" : over <= margin ? `: over the line by ${n(over)}, within the margin` : !assumed && own > (v.estimate as number) && own > (v.first_cap as number) ? `: over its own estimate by ${n(own - (v.estimate as number))}` : `: over the line by ${n(over)}`;
  const { test, docs, data, config } = v.size;
  const apart = [[test.added, "in tests"], [docs.added, "in docs"], [data.added + config.added, "in data and config"]] as const;
  const free = apart.filter(([units]) => units > 0).map(([units, where], i) => `${n(units)} ${i === 0 ? "units " : ""}${where}`);
  const touched = v.plan_refused || v.refusals + v.cuts + v.send_backs_used > 0;
  return (
    `hfy-limit: ${n(v.counted)} units of code` +
    (v.mode === "show" || v.notes.includes("shared-tree") ? (touched ? `. Refusals ${v.refusals}; then nothing was limited any more.` : ". Nothing was limited.") : `${limits === "" ? ` (no plan needed up to ${n(s.plan_above)})` : limits}${state}${v.units_after_cap > 0 ? `, ${n(v.units_after_cap)} units after the last refusal` : ""}. Refusals ${v.refusals}.`) +
    (v.cuts > 0 ? ` Asked to cut ${v.cuts === 1 ? "once" : `${v.cuts} times`}.` : "") +
    (v.plan_refused ? " Asked once for a plan." : "") +
    foreign(v.fetched) +
    (v.send_backs_used > 0 ? " Sent back once." : "") +
    (v.exception !== null ? " Exception granted." : "") +
    (v.replan !== null ? ` Replanned from ${n(v.replan.from)} to ${n(v.replan.to)}.` : "") +
    (v.notes.includes("no-plan") ? ` No plan was given; ${n(v.estimate)} was assumed.` : "") +
    (free.length > 0 ? ` Not limited: ${free.join(", ")}.` : "") +
    says(v.notes) +
    (v.notes.includes("findings-open") ? ` Unresolved: ${named(v.findings.filter((f) => f.blocking && STOPS[f.id] === "always"))}.` : "") +
    ` Findings: ${v.findings.length > 0 ? v.findings.map((f) => f.id).join(", ") : "none"}.`
  );
}

/** Once in a session, if the copy that runs is not what the repository holds now. */
export const outdatedCopy = (from: string): string => `hfy-limit: the tool in ${clean(from)} was changed or moved since the limit was switched on, and this session still uses the older copy. To renew it, type the \`on\` command again.`;
/** Once in a session. */
export const inWorktree = (main: string): string => `hfy-limit: this session works in a separate worktree of ${clean(main)}. Nothing is counted or limited here.`;
/** W7: there is no count. */
export const w7 = (reason: string, folder: string): string => `hfy-limit: the size count did not run (${clean(reason)}). Nothing is held up, and nothing is limited any more in this session. Details in ${folder}/errors.log.`;

export function status(v: Omit<Seen, "verdict" | "reasons">, limited: boolean): string {
  if (v.counted === null) return `Size so far: not measured.${says(v.notes)}`;
  const line = !limited ? "Nothing is limited." : v.budget === null ? "No size plan yet." : `${limits(v)}.`;
  return `Size so far: ${n(v.counted)} units of code. ${line}${foreign(v.fetched)}${says(v.notes)}`;
}
export const replanned = (t: Task, failed: readonly string[]): string =>
  failed.length > 0 ? `Replan refused: ${failed.join(", ")}.` : `Replan granted. Budget ${n(t.budget)}. ${stops(t)}`;
export const excepted = (t: Task, failed: readonly string[] | null): string =>
  failed === null ? "No exception is needed: the count is within the line." : failed.length > 0 ? `Exception refused: ${failed.join(", ")}.` : `Exception granted. Writes are refused above ${n(t.refuse_above)}.`;
