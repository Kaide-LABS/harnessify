// The spec's own assumptions and risky items. The "Spec assumptions" section of the approved spec file is the list. Every item is tagged
// `[risky]`, `[safe]` or `[defaulted]`; an item with no valid tag counts as risky. The list the person decides on is read from the same bytes the
// spec-gate hashed, and checked against the list the run saved: a risky item missing from the file, or a changed file, refuses the approval.
// Model-written text is kept to one line before it is written into a spec, so it cannot start a heading or a second list.

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { repoRelToAbs } from "../util/paths.ts";
import { redactText } from "../util/redact.ts";
import { FROM_SPEC_DISPLAY } from "./assumptions.ts";
import { SpecGateRecord, specGateRecordPath } from "./spec-gate.ts";

/** The heading of the section that lists the spec's assumptions. */
export const SPEC_ASSUMPTIONS_HEADING = "## Spec assumptions";

/** The sentence under the heading, written by OSA before the list. */
export const SPEC_ASSUMPTIONS_INTRO = "Gaps found while writing this spec were resolved as follows (nobody was asked):";

/** The first line of the approval block that lists the spec's own risky assumptions. */
export const SPEC_RISKY_BLOCK_HEADING = "**Risky assumptions from the spec";

/** The line of the approval block that counts the spec's safe and defaulted items and names the file to read them in. */
export const SPEC_FOOTER_MARKER = "**Spec assumptions tagged safe or defaulted:**";

/** The tags a spec assumption must carry, and what "risky" means. Sent to the spec author, the architecture decision and the final writer. */
export const SPEC_TAG_RULES =
  "Start every assumption with exactly one tag: [risky], [safe] or [defaulted]. " +
  "[risky] = a wrong choice could lose data, weaken security or privacy, cost money, be hard to undo, or go against what the person asked. " +
  "[safe] = reversible and low-impact, with no such harm. " +
  "[defaulted] = a default filled in where the request was silent, and a wrong choice is easy to change.";

export type SpecTag = "risky" | "safe" | "defaulted";

/** One spec assumption: its tag (null when it has none, or more than one) and its text. */
export interface SpecAssumption {
  readonly tag: SpecTag | null;
  readonly text: string;
}

/** What the approved spec file says: the list, or why it cannot be read (the build is then refused). */
export type AssumptionsSectionRead =
  | { readonly kind: "missing" }
  | { readonly kind: "ok"; readonly items: readonly string[] }
  | { readonly kind: "unreadable"; readonly reason: string };

/** The list of the approved spec file, read from the bytes the spec-gate hashed. */
export interface ApprovedSpecAssumptions {
  readonly specPath: string;
  readonly sha256: string;
  /** The items in standard form, as the file lists them. */
  readonly items: readonly string[];
  /** The texts a person must decide on: the risky items and the untagged ones. */
  readonly risky: readonly string[];
  /** How many items are tagged safe or defaulted (not listed for a decision; the approval names the file). */
  readonly safeOrDefaulted: number;
}

export type ApprovedSpecRead = { readonly kind: "ok"; readonly value: ApprovedSpecAssumptions } | { readonly kind: "unreadable"; readonly reason: string };

const BULLET = /^\s*(?:[-*+]|\d{1,3}[.)])\s+(.*\S)\s*$/;
const TAG_WORD = "(risky|safe|defaulted)";
const TAG_LEAD = new RegExp(`^\\*{0,2}\\s*(?:\\[\\s*${TAG_WORD}\\s*\\]|\\(\\s*${TAG_WORD}\\s*\\)|${TAG_WORD}\\*{0,2}\\s*(?::|\\s[\\u2013\\u2014-]\\s))\\s*\\*{0,2}\\s*`, "i");
const CANDIDATE = /^\s*#{1,6}\s*spec assumptions\b/i;
const HEADING = /^\s{0,3}#{1,6}(\s|$)/;
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})/;
const FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})\s*$/;

/** Collapses a text to one line: line breaks (of any kind) become spaces, so the text cannot start a heading or a list item. */
export function oneLine(text: string): string {
  return text.replace(/[\r\n\u2028\u2029\v\f]+/g, " ").trim();
}

/** Splits one raw assumption (a bullet and a tag, in any common style) into its tag and text. Pure. */
export function splitAssumption(raw: string): SpecAssumption {
  const bullet = BULLET.exec(raw);
  const rest = oneLine(bullet?.[1] ?? raw.trim().replace(/^[-*+]$/, ""));
  const lead = TAG_LEAD.exec(rest);
  if (lead === null) return { tag: null, text: rest };
  const tag = (lead[1] ?? lead[2] ?? lead[3] ?? "").toLowerCase() as SpecTag;
  const after = rest.slice(lead[0].length).trim();
  if (after === "" || TAG_LEAD.test(after)) return { tag: null, text: rest };
  return { tag, text: after };
}

/** The standard form of an assumption: `[tag] text`, or the text alone when it has no tag. Pure. */
export function standardAssumption(tag: SpecTag | null, text: string): string {
  return tag === null ? text : `[${tag}] ${text}`;
}

/** An item is risky unless it is tagged safe or defaulted: an untagged item counts as risky. */
function isRisky(a: SpecAssumption): boolean {
  return a.tag !== "safe" && a.tag !== "defaulted";
}

/** The list as it is written in a spec: the items, or `- none` when there are none. */
export function renderAssumptionsSection(items: readonly string[]): string {
  const bullets = items.length === 0 ? ["- none"] : items.map((i) => `- ${oneLine(i)}`);
  return [SPEC_ASSUMPTIONS_HEADING, "", SPEC_ASSUMPTIONS_INTRO, "", ...bullets].join("\n");
}

/** The lines of a spec with a BOM and CRLF removed, and, per line, whether it is inside (or is) a code fence. Pure. */
function scanLines(specMd: string): { lines: string[]; fenced: boolean[]; unclosed: boolean } {
  const lines = specMd.replace(/^\uFEFF/, "").split(/\r?\n/);
  const fenced: boolean[] = [];
  let open: { ch: string; len: number } | null = null;
  for (const line of lines) {
    if (open === null) {
      const m = FENCE_OPEN.exec(line);
      if (m !== null) {
        open = { ch: (m[1] ?? "")[0] ?? "`", len: (m[1] ?? "").length };
        fenced.push(true);
      } else {
        fenced.push(false);
      }
      continue;
    }
    fenced.push(true);
    const close = FENCE_CLOSE.exec(line);
    if (close !== null && close[1]?.[0] === open.ch && (close[1]?.length ?? 0) >= open.len) open = null;
  }
  return { lines, fenced, unclosed: open !== null };
}

/**
 * Why the spec's assumptions heading cannot be read as it must be: a heading that is not written exactly as {@link SPEC_ASSUMPTIONS_HEADING} (a colon,
 * another case or level), or a subheading inside the section, whose items the list would leave out. Null when it can be read. Headings in a code fence
 * are ignored. Pure.
 */
export function assumptionsHeadingProblem(specMd: string): string | null {
  const { lines, fenced } = scanLines(specMd);
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i] === true || !CANDIDATE.test(lines[i] ?? "")) continue;
    if ((lines[i] ?? "").trimEnd() !== SPEC_ASSUMPTIONS_HEADING) return `the "${SPEC_ASSUMPTIONS_HEADING}" heading must be written exactly like that (line ${String(i + 1)}), not "${oneLine(lines[i] ?? "").slice(0, 80)}"`;
    for (let j = i + 1; j < lines.length; j++) {
      if (fenced[j] === true || !HEADING.test(lines[j] ?? "")) continue;
      if (/^\s{0,3}#{3,}/.test(lines[j] ?? "")) return `line ${String(j + 1)} is a subheading inside the "${SPEC_ASSUMPTIONS_HEADING}" section, so the items under it would be left out of the list`;
      break;
    }
  }
  return null;
}

/**
 * Reads the one "Spec assumptions" section of a spec. A spec must have it exactly once, written exactly as the heading above; a prose line, a
 * code block or a list item that is not readable inside it is refused. Headings in a code fence are ignored. Pure.
 */
export function readAssumptionsSection(specMd: string): AssumptionsSectionRead {
  const { lines, fenced, unclosed } = scanLines(specMd);
  if (unclosed) return { kind: "unreadable", reason: "a code fence is never closed, so the spec's sections cannot be told apart" };
  const problem = assumptionsHeadingProblem(specMd);
  if (problem !== null) return { kind: "unreadable", reason: problem };
  const headings: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i] !== true && CANDIDATE.test(lines[i] ?? "")) headings.push(i);
  }
  if (headings.length === 0) return { kind: "missing" };
  if (headings.length > 1) return { kind: "unreadable", reason: `the spec has ${String(headings.length)} "${SPEC_ASSUMPTIONS_HEADING}" sections; it must have exactly one` };
  const start = (headings[0] ?? 0) + 1;
  let end = lines.length;
  for (let j = start; j < lines.length; j++) {
    if (fenced[j] !== true && HEADING.test(lines[j] ?? "")) {
      end = j;
      break;
    }
  }
  const items: string[] = [];
  let none = false;
  for (let j = start; j < end; j++) {
    const line = lines[j] ?? "";
    if (fenced[j] === true) return { kind: "unreadable", reason: `line ${String(j + 1)} is inside a code block in the "${SPEC_ASSUMPTIONS_HEADING}" section` };
    if (line.trim() === "" || line.trim() === SPEC_ASSUMPTIONS_INTRO) continue;
    const bullet = BULLET.exec(line);
    if (bullet === null) return { kind: "unreadable", reason: `line ${String(j + 1)} of the "${SPEC_ASSUMPTIONS_HEADING}" section is not a list item: "${oneLine(line).slice(0, 80)}"` };
    const a = splitAssumption(line);
    if (a.text === "") return { kind: "unreadable", reason: `line ${String(j + 1)} of the "${SPEC_ASSUMPTIONS_HEADING}" section has no text` };
    if (a.tag === null && a.text.toLowerCase() === "none") {
      none = true;
      continue;
    }
    items.push(standardAssumption(a.tag, a.text));
  }
  if (none && items.length > 0) return { kind: "unreadable", reason: `"- none" cannot be listed together with other assumptions` };
  return { kind: "ok", items };
}

/** The spec with every "Spec assumptions" section taken out (a lenient read, for a spec that is about to be rewritten), and the items those sections held. Pure. */
export function stripAssumptionsSections(specMd: string): { readonly specMd: string; readonly items: string[] } {
  const { lines, fenced } = scanLines(specMd);
  const out: string[] = [];
  const items: string[] = [];
  let inSection = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (fenced[i] !== true && CANDIDATE.test(line)) {
      inSection = true;
      continue;
    }
    if (fenced[i] !== true && HEADING.test(line)) inSection = false;
    if (!inSection) {
      out.push(line);
      continue;
    }
    const bullet = fenced[i] === true ? null : BULLET.exec(line);
    if (bullet === null) continue;
    const a = splitAssumption(line);
    if (a.text !== "" && !(a.tag === null && a.text.toLowerCase() === "none")) items.push(standardAssumption(a.tag, a.text));
  }
  return { specMd: out.join("\n").trimEnd(), items };
}

/** Tags every untagged item [risky] (the list then carries a warning). Returns the items and the texts that were tagged. Pure. */
export function tagUntagged(items: readonly string[]): { readonly items: string[]; readonly untagged: string[] } {
  const untagged: string[] = [];
  const tagged = items.map((raw) => {
    const a = splitAssumption(raw);
    if (a.tag !== null) return standardAssumption(a.tag, a.text);
    untagged.push(a.text);
    return standardAssumption("risky", a.text);
  });
  return { items: tagged, untagged };
}

/**
 * The saved list with a rewrite's added items. Every saved item stays, with its risk: a rewrite may add an item, or raise a safe one to risky,
 * but it cannot remove one or lower its risk. A copy of a saved item with a different tag is not added. Pure.
 */
export function mergeAssumptionLists(saved: readonly string[], added: readonly string[]): string[] {
  const out = [...saved];
  const savedParsed = saved.map(splitAssumption);
  for (const raw of added) {
    if (out.includes(raw)) continue;
    const m = splitAssumption(raw);
    const same = savedParsed.filter((s) => s.text === m.text);
    if (same.length > 0 && !(isRisky(m) && !same.some(isRisky))) continue;
    out.push(raw);
  }
  return out;
}

/** The spec's risky texts that the plan's risky list does not already carry (exact text), in the spec's order. Pure. */
export function specOnlyRisky(planRisky: readonly string[], specRisky: readonly string[]): string[] {
  const plan = new Set(planRisky);
  return specRisky.filter((text) => !plan.has(text));
}

/**
 * Reads the approved spec's list. The spec path comes from the spec-gate record (the one PHASE_1_SPEC.md it lists), and the list from the same bytes
 * whose hash the record holds. When `saved` is given, every saved item that is risky (or untagged) must still be listed as risky in the file, or the
 * read is refused. `saved` null (no saved state) uses only the file. Never throws.
 */
export async function readApprovedSpecAssumptions(repoDir: string, runId: string, saved: readonly string[] | null): Promise<ApprovedSpecRead> {
  let record: SpecGateRecord;
  try {
    record = SpecGateRecord.parse(JSON.parse(await readFile(specGateRecordPath(repoDir, runId), "utf8")));
  } catch {
    return { kind: "unreadable", reason: "the spec-gate record (spec-gate.json) cannot be read" };
  }
  const expected = `runs/${runId}/spec/PHASE_1_SPEC.md`;
  const entries = record.spec_files.filter((f) => f.path === expected);
  const entry = entries[0];
  if (entries.length !== 1 || entry === undefined) return { kind: "unreadable", reason: `the spec-gate record does not list exactly one ${expected}` };
  let bytes: Buffer;
  try {
    bytes = await readFile(repoRelToAbs(repoDir, entry.path));
  } catch {
    return { kind: "unreadable", reason: `the approved spec file ${entry.path} cannot be read` };
  }
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== entry.sha256) return { kind: "unreadable", reason: `the approved spec file ${entry.path} changed after it was approved` };
  const section = readAssumptionsSection(bytes.toString("utf8"));
  if (section.kind === "unreadable") return { kind: "unreadable", reason: `the approved spec file ${entry.path} cannot be read: ${section.reason}` };
  // A run that saved an empty list (an older spec wrote no section for none) has nothing to approve, so a missing section is an empty list for it.
  if (section.kind === "missing" && (saved === null || saved.length > 0)) return { kind: "unreadable", reason: `the approved spec file ${entry.path} has no "${SPEC_ASSUMPTIONS_HEADING}" section` };
  const items = section.kind === "ok" ? section.items : [];
  const parsed = items.map(splitAssumption);
  const risky = parsed.filter(isRisky).map((a) => a.text);
  if (saved !== null) {
    for (const s of saved) {
      const a = splitAssumption(s);
      if (!isRisky(a)) continue;
      // The saved list is written to resume-state.json with secret-shaped text redacted (the spec file keeps its own text, which the gate hashed), so a saved item matches
      // a spec item either as it is or as the same redactor would write it.
      if (!risky.includes(a.text) && !risky.some((r) => redactText(r) === a.text)) {
        return { kind: "unreadable", reason: `the approved spec file ${entry.path} no longer lists the risky assumption "${a.text}" that the run saved, so its list cannot be trusted` };
      }
    }
  }
  return { kind: "ok", value: { specPath: entry.path, sha256, items, risky, safeOrDefaulted: parsed.filter((a) => !isRisky(a)).length } };
}

/** The approval lines for the spec: its risky items (labelled from the spec, numbered after the plan's) and the footer. Pure. */
export function specApprovalLines(i: { readonly planCount: number; readonly specOnly: readonly string[]; readonly specPath: string; readonly safeOrDefaulted: number }): string[] {
  const out: string[] = [];
  if (i.specOnly.length > 0) {
    const after = i.planCount > 0 ? `, numbered after the plan's ${String(i.planCount)}` : "";
    out.push(`${SPEC_RISKY_BLOCK_HEADING} (${String(i.specOnly.length)})${after}:**`, ...i.specOnly.map((text, k) => `  - ${String(i.planCount + k + 1)}. ${FROM_SPEC_DISPLAY}${oneLine(text)}`));
  }
  out.push(
    `${SPEC_FOOTER_MARKER} ${String(i.safeOrDefaulted)} (not listed here; read them in ${i.specPath}). ` +
      "The tags were written by the spec author, and this check does not prove they are right.",
  );
  return out;
}

/**
 * The approval lines with the spec block at the end, built from the list as the file now says. A block saved with an earlier TL;DR (at the gate) is
 * taken out first, so an old list is never shown beside the current one. Pure and idempotent.
 */
export function withSpecApprovalLines(lines: readonly string[], i: { readonly planCount: number; readonly specOnly: readonly string[]; readonly specPath: string; readonly safeOrDefaulted: number }): string[] {
  return [...withoutSpecApprovalLines(lines), "", ...specApprovalLines(i)];
}

/** The lines with any spec block removed (used when the spec cannot be read, so no earlier list is shown). Pure. */
export function withoutSpecApprovalLines(lines: readonly string[]): string[] {
  const at = lines.findIndex((l) => l.startsWith(SPEC_FOOTER_MARKER) || l.startsWith(SPEC_RISKY_BLOCK_HEADING));
  const base = at < 0 ? [...lines] : lines.slice(0, at);
  while (base.length > 0 && base[base.length - 1] === "") base.pop();
  return base;
}
