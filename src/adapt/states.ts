// The four states of A4, how results map to them, and the only sentences that may be shown for them.
// Plain code decides. Any doubt gives "incomplete" or "not scanned", never "passed".

import type { AutoRun, Finding, Mention, OwnResult, ScannerOutcome, Severity, State } from "./types.ts";

export const SCANNER_VERSION = "2.14.0";
export const RULES_VERSION = 4;
export const OWN_CHECKS = 11;

const RANK: Record<Severity, number> = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 };
export const rank = (s: Severity): number => RANK[s];
export const aboveLow = (s: Severity): boolean => RANK[s] > 0;
export const worst = (fs: readonly { severity: Severity }[]): Severity | null => fs.reduce<Severity | null>((m, f) => (m === null || RANK[f.severity] > RANK[m] ? f.severity : m), null);
export const bySeverity = (a: Finding, b: Finding): number => RANK[b.severity] - RANK[a.severity];

export interface Verdict {
  readonly state: State;
  /** Everything that kept the examination from being whole, also when the state is "findings". */
  readonly reasons: readonly string[];
  /** Whether Adapt could ever offer to switch this on. This command never does; the answer is shown and stored for later steps. */
  readonly mayEnable: "with-approval" | "after-accepting-findings" | "no";
}

/** Order: findings, then incomplete, then not scanned. A finding is never hidden behind a missing scanner, and a missing scanner is never hidden behind a finding (see `reasons`). */
export function verdict(own: OwnResult, scanner: ScannerOutcome, accepted: ReadonlySet<string> = new Set()): Verdict {
  const reasons: string[] = [...own.unfinished];
  if (own.hash === null && reasons.length === 0) reasons.push("no fingerprint of its files could be made");
  // a text that is absent may be passed with its name on the screen; a program that is absent may not
  const programs = own.mentions.filter((m) => m.runs && m.lies?.own !== true);
  for (const [ms, where] of [[programs.filter((m) => m.lies === undefined), "not in its folder"], [programs.filter((m) => m.lies !== undefined), "not in its folder; a file of the same name lies elsewhere in the same repository"]] as const)
    if (ms.length > 0) reasons.push(`it says to run ${ms.length === 1 ? "a program that is" : "programs that are"} ${where}: ${listOf(ms.map(lyingAt))}. Nobody has looked at ${ms.length === 1 ? "that program" : "those programs"}`);
  const ownWhole = reasons.length === 0;
  if (scanner.status !== "complete") reasons.push(scanner.reason);

  const serious = allFindings(own, scanner).filter((f) => aboveLow(f.severity));
  if (serious.length > 0 || own.autoRuns.length > 0) {
    const liftable = own.autoRuns.length === 0 && reasons.length === 0 && serious.every((f) => f.severity === "MEDIUM");
    return { state: "findings", reasons, mayEnable: liftable && serious.every((f) => accepted.has(f.fingerprint)) ? "after-accepting-findings" : "no" };
  }
  if (!ownWhole || scanner.status === "partial") return { state: "incomplete", reasons, mayEnable: "no" };
  if (scanner.status === "not_run") return { state: "not_scanned", reasons, mayEnable: "no" };
  return { state: "passed", reasons: [], mayEnable: "with-approval" };
}

/** `scripts/x.py` (`tools/x.py`): what the text says, and where a file of that name lies. */
const lyingAt = (m: Mention): string => (m.lies === undefined ? `\`${m.name}\`` : `\`${m.name}\` (\`${m.lies.path}\`)`);
/** Files in another place than the text says. One in its own folder was checked like the rest. */
export function lyingText(mentions: readonly Mention[]): string {
  const own = mentions.filter((m) => m.lies?.own === true);
  const near = mentions.filter((m) => m.lies?.own === false && !m.runs);
  return `${own.length === 0 ? "" : ` It names files that are not in the place it says; a file of the same name lies elsewhere in its own folder and was checked: ${listOf(own.map(lyingAt))}.`}${near.length === 0 ? "" : ` A file of the same name lies elsewhere in the same repository and was not checked: ${listOf(near.map(lyingAt))}.`}`;
}

const listOf = (all: readonly string[]): string => `${all.slice(0, 3).join(", ")}${all.length > 3 ? ` and ${all.length - 3} more (--details)` : ""}`;
const namesOf = (names: readonly string[]): string => listOf(names.map((n) => `\`${n}\``));
/** Texts the piece names and that nobody has looked at. Programs are a reason of their own, see `verdict`. */
export const unseen = (own: Pick<OwnResult, "mentions">, scanner: ScannerOutcome): string[] => {
  const programs = new Set(own.mentions.filter((m) => m.runs || m.lies?.own === true).map((m) => m.name));
  return [...new Set([...own.mentions.map((m) => m.name), ...(scanner.status === "complete" ? (scanner.absent ?? []) : [])])].filter((n) => !programs.has(n));
};
export const unseenText = (names: readonly string[], brief = false): string => brief && names.length > 0 ? ` It names ${names.length === 1 ? "a file that is" : `${names.length} files that are`} not in its folder (which: --details). Nobody has looked at ${names.length === 1 ? "that file" : "those files"}.` :
  names.length === 0 ? "" : names.length === 1 ? ` It names a file that is not in its folder: ${namesOf(names)}. Nobody has looked at that file.` : ` It names ${names.length} files that are not in its folder: ${namesOf(names)}. Nobody has looked at those files.`;

/** Notes are weaker than a finding and stand only in the details, so a state without findings says that there are some. A line that is a note only because it stands in quotes is named. */
export function notesText(findings: readonly Finding[]): string {
  const notes = findings.filter((f) => !aboveLow(f.severity));
  if (notes.length === 0) return "";
  const quoted = notes.filter((f) => f.quoted === true);
  const lines = quoted.slice(0, 3).map((f) => `${f.message} (${f.file}, line ${f.line})`).join("; ");
  const said = quoted.length === 0 ? "" : ` ${quoted.length === 1 ? "One would be a finding if it did not stand" : `${quoted.length} would be findings if they did not stand`} in quotes in a text about attacks: ${lines}${quoted.length > 3 ? " and more" : ""}.`;
  return ` There are notes on it, weaker signs that stand in the output with --details.${said}`;
}

export const allFindings = (own: OwnResult, scanner: ScannerOutcome): Finding[] => [...own.findings, ...(scanner.status === "not_run" ? [] : scanner.findings)].sort(bySeverity);

// ---- wording -------------------------------------------------------------------------------------------------------

/** Never in a state text. The one exception is NOT_PROOF, which the design prescribes word for word. */
export const FORBIDDEN_WORDS = ["safe", "secure", "verified", "trusted", "clean", "approved"] as const;
export const NOT_PROOF = "This is not proof that it is safe: the checks look for known patterns and can be evaded.";

export const STATE_LABEL: Record<State, string> = {
  passed: "Passed the checks that ran",
  findings: "Findings",
  incomplete: "Incomplete",
  not_scanned: "Not scanned",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const day = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "an unknown date" : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()] as string} ${d.getUTCFullYear()}`;
};

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

export interface TextInput {
  readonly state: State;
  readonly date: string;
  readonly reasons: readonly string[];
  readonly findings: readonly Finding[];
  readonly autoRuns: readonly AutoRun[];
  /** Only how many files are missing, and not which. */
  readonly brief?: boolean;
  /** Files it names that are not in its folder. */
  readonly unseen?: readonly string[];
  /** Words that only SkillSpector takes for a file. */
  readonly guessed?: readonly string[];
  /** Files it names that lie in another place. */
  readonly lying?: string;
}

/** The full text of a state. The reasons are our own fixed sentences; the only foreign words are the quoted finding, sanitised by the caller. */
export function stateText(i: TextInput): string {
  const why = i.reasons.length === 0 ? "" : ` ${i.reasons.map((r) => `${r[0]?.toUpperCase() ?? ""}${r.slice(1)}.`).join(" ")}`;
  const no = "Adapt will not switch this on.";
  const notes = notesText(i.findings);
  const names = unseenText(i.unseen ?? [], i.brief) + (i.lying ?? "") + ((i.guessed ?? []).length === 0 ? "" : ` SkillSpector takes ${namesOf(i.guessed ?? [])} for the name of a file that is not in its folder. If it is one, nobody has looked at it.`);
  switch (i.state) {
    case "passed":
      return `Passed the checks that ran (${OWN_CHECKS} of ours, SkillSpector ${SCANNER_VERSION} without AI) on ${day(i.date)}.${names}${notes} ${NOT_PROOF}`;
    case "findings": {
      const serious = i.findings.filter((f) => aboveLow(f.severity)).sort(bySeverity);
      const n = serious.length + i.autoRuns.length;
      const run = i.autoRuns[0];
      const top = serious[0];
      const first = top !== undefined && (run === undefined || RANK[top.severity] >= 2) ? `${top.message}${top.line > 0 ? ` (line ${top.line})` : ""}` : run !== undefined ? `this runs a command by itself ${run.when}${run.line > 0 ? ` (line ${run.line})` : ""}` : "";
      return `${plural(n, "finding")}. ${n === 1 ? "It is" : "The most serious"}: ${first}. Read ${n === 1 ? "it" : "them"} before deciding.${why === "" ? "" : ` Also not fully checked:${why}`}${names}${notes}`;
    }
    case "incomplete":
      return `Could not be fully checked.${why}${names}${notes} The part that was checked holds nothing above a note; the part that was not may hold anything, also a command that runs by itself. ${no}`;
    case "not_scanned":
      return `Not scanned.${why} Adapt's own ${OWN_CHECKS} checks ran and found nothing above a note.${names}${notes} ${no}`;
  }
}

/** For a piece that was never opened (a link, a missing folder): our own checks did not run either, and the text must not claim they did. */
export const unopenedText = (reason: string): string => `Not scanned. ${reason[0]?.toUpperCase() ?? ""}${reason.slice(1)}. No check ran on it. Adapt will not switch this on.`;
