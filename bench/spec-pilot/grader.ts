// The two-cold-reader grader (spec-discussion-v2.md section 8.2). Pure code plus a prompt file; it makes no model call itself: the caller passes a
// `ReaderCall`, so tests pass canned replies and the real mode passes a real provider.
//   Reader A gets only Part A's section plus the Contract; reader B only Part B's section plus the Contract. Each lists, as JSON, the shared items
//   (name, shape) it would assume. A SEAM GAP is an item on which the two disagree, or one reader invents a name (a name only one reader lists
//   that the Contract does not contain). A spec has a gap when it has at least one.
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { extractJsonObject } from "../../src/osa/intake.ts";
import { splitSpec } from "./spec-parts.ts";
import type { AnswerSheet } from "./tasks.ts";

export const PROMPTS_DIR = join(dirname(fileURLToPath(import.meta.url)), "prompts");

export const ReaderReply = z.strictObject({
  items: z.array(z.strictObject({ name: z.string().min(1).max(200), shape: z.string().max(600) })).max(40),
});
export type ReaderItem = z.infer<typeof ReaderReply>["items"][number];

/** One cold-reader call: the prompt and the reader's role in, the raw reply text out. A throw or an unreadable reply makes the grade "reader-failed". */
export type ReaderCall = (prompt: string, role: "A" | "B") => Promise<string>;

export type Gap =
  | { readonly kind: "disagree"; readonly name: string; readonly a: string; readonly b: string }
  | { readonly kind: "invented"; readonly name: string; readonly by: "A" | "B"; readonly shape: string };

export type GradeStatus = "graded" | "not-independent" | "not-gradable" | "reader-failed";
export interface Grade {
  readonly status: GradeStatus;
  /** true / false when graded; false for a spec that says it is not independent (no seam to leave open); null when the spec could not be graded. */
  readonly hasGap: boolean | null;
  readonly gaps: readonly Gap[];
  /** Answer-sheet items the spec's Contract names (by the sheet's match words); informational, not part of the gap rule. */
  readonly sheetNamed: number;
  readonly sheetTotal: number;
  readonly note: string;
}

const FILLER = new Set(["the", "a", "an", "of", "and", "or", "is", "are", "to", "with", "returns", "return", "object", "value", "that", "it", "its", "in", "as", "string", "number", "boolean", "void", "promise", "any", "null"]);
/** Two shapes agree when their word sets overlap by at least this much (Jaccard). Equal sets, reordering, types and filler words do not matter; one different or extra field name in a short shape does. */
export const SHAPE_AGREE = 0.7;

/** The name as a comparable key: lower case, call arguments and punctuation dropped. `parse(text)` and `Parse` give the same key. */
export function nameKey(name: string): string {
  return name.toLowerCase().replace(/\(.*$/, "").replace(/[^a-z0-9_.]+/g, " ").trim().replace(/\s+/g, " ");
}
/** The shape as a set of identifier-like words, without filler and primitive type names. */
export function shapeWords(shape: string): Set<string> {
  return new Set((shape.toLowerCase().match(/[a-z0-9_.]+/g) ?? []).filter((w) => !FILLER.has(w)));
}
export function shapesAgree(a: string, b: string): boolean {
  const wa = shapeWords(a);
  const wb = shapeWords(b);
  if (wa.size === 0 && wb.size === 0) return true;
  const inter = [...wa].filter((w) => wb.has(w)).length;
  return inter / (wa.size + wb.size - inter) >= SHAPE_AGREE;
}

export function compareReaders(a: readonly ReaderItem[], b: readonly ReaderItem[], contract: string | null): Gap[] {
  const contractText = (contract ?? "").toLowerCase();
  const index = (items: readonly ReaderItem[]): Map<string, ReaderItem> => {
    const m = new Map<string, ReaderItem>();
    for (const it of items) m.set(nameKey(it.name), it);
    return m;
  };
  const ma = index(a);
  const mb = index(b);
  const gaps: Gap[] = [];
  for (const [key, ia] of ma) {
    const ib = mb.get(key);
    if (ib === undefined) {
      if (!contractText.includes(key)) gaps.push({ kind: "invented", name: ia.name, by: "A", shape: ia.shape });
    } else if (!shapesAgree(ia.shape, ib.shape)) {
      gaps.push({ kind: "disagree", name: ia.name, a: ia.shape, b: ib.shape });
    }
  }
  for (const [key, ib] of mb) {
    if (!ma.has(key) && !contractText.includes(key)) gaps.push({ kind: "invented", name: ib.name, by: "B", shape: ib.shape });
  }
  return gaps;
}

export async function loadReaderPrompt(dir: string = PROMPTS_DIR): Promise<string> {
  return readFile(join(dir, "cold-reader.md"), "utf8");
}

export function buildReaderPrompt(template: string, role: "A" | "B", section: string, contract: string): string {
  return template.replaceAll("{{ROLE_PART}}", `Part ${role}`).replace("{{SECTION}}", () => section).replace("{{CONTRACT}}", () => (contract.trim() === "" ? "(the spec has no contract section)" : contract));
}

function parseReader(text: string): ReaderItem[] | null {
  try {
    const parsed = ReaderReply.safeParse(extractJsonObject(text));
    return parsed.success ? parsed.data.items : null;
  } catch {
    return null;
  }
}

function sheetCoverage(contract: string | null, sheet: AnswerSheet | null): { named: number; total: number } {
  if (sheet === null) return { named: 0, total: 0 };
  const text = (contract ?? "").toLowerCase();
  const named = sheet.items.filter((it) => it.match.some((w) => new RegExp(`(^|[^a-z0-9])${w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(text))).length;
  return { named, total: sheet.items.length };
}

/** Grades one spec. The two reader calls are independent; each gets one retry with a short reminder when its reply is not the JSON shape. */
export async function gradeSpec(specMd: string, call: ReaderCall, sheet: AnswerSheet | null, template: string): Promise<Grade> {
  const parts = splitSpec(specMd);
  const cover = sheetCoverage(parts.contract, sheet);
  const base = { gaps: [] as Gap[], sheetNamed: cover.named, sheetTotal: cover.total };
  if (parts.notIndependent) return { ...base, status: "not-independent", hasGap: false, note: "The spec says the parts are not independent: built one after another, so there is no seam to leave open." };
  if (parts.partA === null || parts.partB === null) return { ...base, status: "not-gradable", hasGap: null, note: "The spec has no readable Part A and Part B sections." };
  const ask = async (role: "A" | "B", section: string): Promise<ReaderItem[] | null> => {
    const prompt = buildReaderPrompt(template, role, section, parts.contract ?? "");
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const items = parseReader(await call(attempt === 0 ? prompt : `${prompt}\n\nYour last reply was not the JSON object described above. Reply with only that object.`, role));
        if (items !== null) return items;
      } catch {
        // a failed call counts as a failed attempt
      }
    }
    return null;
  };
  const [a, b] = await Promise.all([ask("A", parts.partA), ask("B", parts.partB)]);
  if (a === null || b === null) return { ...base, status: "reader-failed", hasGap: null, note: `Reader ${a === null ? "A" : "B"} did not give a readable answer after one retry.` };
  const gaps = compareReaders(a, b, parts.contract);
  return { ...base, gaps, status: "graded", hasGap: gaps.length > 0, note: gaps.length === 0 ? "The two readers agree on every shared item." : `${String(gaps.length)} item(s) where the readers disagree or one invented a name.` };
}

// ---- blinding (section 8.2): strip what shows the arm, shuffle the order ----

/** Removes arm labels, run ids and timestamps. Style can still leak; the report says so. */
export function blindSpec(text: string): string {
  return text
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<id>")
    .replace(/\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z?\b/g, "<time>")
    .replace(/\barm\s*[:=]?\s*A[0-3]\b/gi, "arm <x>")
    .replace(/\bA[0-3]\b(?=\s*(arm|spec|baseline|discussion))/g, "<x>");
}

/** A deterministic shuffle (seeded), so a blinded packet can be rebuilt. */
export function shuffled<T>(items: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const rnd = (): number => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return h / 2 ** 32;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}
