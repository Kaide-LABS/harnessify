// What the person and the agent read (SPEC.md 9.3), as functions of numbers. Statements of fact. Only W1 may ask for the least code, and none asks for one-line code.

import { STOPS } from "./findings.ts";
import type { Finding } from "./findings.ts";
import type { Settings, Task } from "./state.ts";
import type { Seen } from "./budget.ts";
import { exceptionLimit } from "./budget.ts";

const n = (value: number | null): string => (value as number).toLocaleString("en-US");
/** File and branch names come from the repository. They must not be able to break a line or steer a terminal. */
export const clean = (text: string): string => text.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, "?");

type Limits = Pick<Task, "budget" | "refuse_above">;
const refused = (t: Limits): string => `write that takes the count above ${n(t.refuse_above)} is refused`;
const limits = (t: Limits): string => `Budget ${n(t.budget)}; refused above ${n(t.refuse_above)}`;
const NOT_TO_CUT = "Error handling, input checks, security, accessibility";
const NO_TRICKS = "Shorter names, joined lines, and code moved into strings, data files or tests do not lower the count.";

export function w1({ command: c, mode, sentence }: Settings): string {
  if (mode === "show") return "This project measures how much code each task adds. Nothing is limited.";
  return [
    `This project measures how much code each task adds, with the command \`${c}\`. One unit is one word, number or symbol of code. Tests, docs, lock files and generated files are measured but not limited.`,
    `Before a task writes more than a few lines of non-test code, a size plan is expected: \`${c} plan --units N --kind K\`. N is your estimate of the units of non-test code the task needs. K is one of fix, feature, refactor, new. It can be run in the same step as any other command. The reply states the budget.`,
    `${NOT_TO_CUT}, tests and everything the task asks for are not to be left out to save units.`,
    ...(sentence ? ["Write the least code that does the job well."] : []),
  ].join("\n");
}
export const w1b = ({ command: c }: Settings): string => `A new task has started. A size plan is expected as before: ${c} plan --units N --kind K.`;
export const w1c = (t: Task, counted: number): string =>
  `Size plan of the current task: budget ${n(t.budget)} units of non-test code, ${n(counted)} counted so far; a ${refused(t)}.`;

/** W2, W2c and W2r: the reply to a plan. */
export function w2(t: Task, limited: boolean): string {
  const { units, kind } = t.plan as NonNullable<Task["plan"]>;
  const { settings: s } = t;
  const taken = [
    ...(t.notes.includes("kind-new-refused") ? [`kind taken as ${kind} (this repository already has code)`] : []),
    ...(units * s.factor > s.ceilings[kind] ? [`taken as ${n(s.ceilings[kind])}, the most for kind ${kind}`] : []),
  ];
  const start = `Size plan recorded: ${n(units)} units, ${taken.join(", ") || `kind ${kind}`}.`;
  if (!limited) return `${start} Nothing is limited in this task.`;
  const most = exceptionLimit(t);
  return (
    `${start} Budget for this task: ${n(t.budget)} units of non-test code. A ${refused(t)}. The budget is a limit, not a target. \`${s.command} status\` shows the count.` +
    (most > (t.refuse_above as number) ? ` If a write is refused and the job cannot be done well in less, \`${s.command} except --reason "<why>"\` can lift the limit to ${n(most)} and no higher.` : "")
  );
}

/** W3: a refused write. The refusal is already in the record. */
export function w3(t: Task, counted: number, projected: number): string {
  const { command: c, max_refusals, after_refusals } = t.settings;
  const line = n(t.refuse_above);
  const left = max_refusals - t.refusals;
  const next =
    left > 0
      ? `A write that takes the count above ${line} will be refused again (${left} ${left === 1 ? "refusal" : "refusals"} left for this task).`
      : after_refusals === "ask"
        ? `This was the last refusal for this task. A later write that takes the count above ${line} is put to the person.`
        : `This was the last refusal for this task. Later writes are not refused. Units above ${line} are recorded and shown to the person.`;
  return (
    `Write refused; nothing was written. It would add ${n(projected)} units and take this task to ${n(counted + projected)} units of non-test code. ` +
    `${limits(t)}; counted so far ${n(counted)}; room left ${n(Math.max(0, (t.refuse_above as number) - counted))}. ${next} ` +
    `Ways on: a smaller write; removing code this task added that the job does not need; \`${c} replan --units N --reason "<what was not known>"\` if the task is larger than planned; ` +
    `\`${c} except --reason "<why>"\` if the job cannot be done well in less. ${NOT_TO_CUT} and tests are not to be cut to fit. ${NO_TRICKS}`
  );
}
export const w3a = (t: Task, total: number): string => `hfy-limit: this write takes the task to ${n(total)} units of code (budget ${n(t.budget)}, estimate ${n(t.plan?.units ?? 0)}). Allow it?`;
export const w4 = ({ command: c, min_units }: Settings): string =>
  `Write refused; nothing was written. This task has passed ${n(min_units)} units of non-test code with no size plan. Run \`${c} plan --units N --kind K\`, with N your estimate of the units of non-test code the whole task needs, then write again. This refusal is given once.`;
export const w5 = (t: Task, counted: number): string => `Size so far: ${n(counted)} of ${n(t.budget)} units.`;
export const w5b = (t: Task, counted: number): string =>
  `Size after that command: ${n(counted)} units of non-test code. ${limits(t)}. Further writes that add code are refused. One revision is asked for at the end if the count is above ${n(t.send_back_above)}.`;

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
      ? `${added}. Budget ${n(v.budget)}. Your estimate was ${n(v.estimate)}. Largest additions: ${largest.join("; ")}.`
      : v.budget === null ? `${added}.` : counted <= v.budget ? `${added}, within the budget of ${n(v.budget)}.` : `${added}. Budget ${n(v.budget)}.`,
    ...(v.fetched > 0 ? [`${n(v.fetched)} more units came with commits from a server; others may have written them.`] : []),
    ...(found !== "" ? [`Also found: ${found}.`] : []),
    "One revision is asked for. After it the work is accepted as it stands. " +
      (size
        ? `Either make the code smaller without removing behaviour, error handling, input checks, security, accessibility or tests, keep every file whole and valid, and run the tests again. Or, if it cannot be made smaller without harm, change nothing and say so in your final answer. Code taken over from others, by a merge, a pull or a picked commit, is not to be cut. ${NO_TRICKS}`
        : "Put right what was found, or, if it is right as it is, change nothing and say so in your final answer."),
  ].join("\n");
}

/** Notes the person should see, as sentences. The others are only in the record. */
const SAY: Record<string, (about: string) => string> = {
  "shared-tree": () => "Another task was open in the same folder, so nothing was limited.",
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
  const limits = v.budget === null ? "" : ` (budget ${n(v.budget)}, refused above ${n(v.refuse_above)}, estimate ${n(v.estimate)})`;
  if (v.counted === null) return `hfy-limit: the size of this task is not known${limits}: not measured.${says(v.notes)}`;
  const own = v.counted - v.fetched;
  const over = own - (v.refuse_above ?? Infinity);
  const state =
    own <= (v.budget ?? Infinity) ? "within the budget" : over <= 0 ? "within the line" : own > (v.estimate as number) && own > (v.first_cap as number) ? `over its own estimate by ${n(own - (v.estimate as number))}` : `over the line by ${n(over)}`;
  const { test, docs, data, config } = v.size;
  const apart = [[test.added, "in tests"], [docs.added, "in docs"], [data.added + config.added, "in data and config"]] as const;
  const free = apart.filter(([units]) => units > 0).map(([units, where], i) => `${n(units)} ${i === 0 ? "units " : ""}${where}`);
  return (
    `hfy-limit: ${n(v.counted)} units of code` +
    (v.mode === "show" ? ". Nothing was limited." : `${limits === "" ? ` (no plan needed up to ${n(s.min_units)})` : limits}: ${state}${v.units_after_cap > 0 ? `, ${n(v.units_after_cap)} units after the last refusal` : ""}. Refusals ${v.refusals}.`) +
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

/** W7: there is no count. */
export const w7 = (reason: string, folder: string, closed = false): string =>
  `hfy-limit: the size count did not run (${clean(reason)}). ${closed ? "Writes are refused until it runs." : "This task is not limited."} Details in ${folder}/errors.log.`;

export function status(v: Omit<Seen, "verdict" | "reasons">, limited: boolean): string {
  if (v.counted === null) return `Size so far: not measured.${says(v.notes)}`;
  const line = !limited ? "Nothing is limited." : v.budget === null ? "No size plan yet." : `${limits(v)}.`;
  return `Size so far: ${n(v.counted)} units of code. ${line}${foreign(v.fetched)}${says(v.notes)}`;
}
export const replanned = (t: Task, failed: readonly string[]): string =>
  failed.length > 0 ? `Replan refused: ${failed.join(", ")}.` : `Replan granted. Budget ${n(t.budget)}; a ${refused(t)}.`;
export const excepted = (t: Task, failed: readonly string[] | null): string =>
  failed === null ? "No exception is needed: the count is within the line." : failed.length > 0 ? `Exception refused: ${failed.join(", ")}.` : `Exception granted. Writes are refused above ${n(t.refuse_above)}.`;
