// The spec discussion's reply formats (docs/osa/spec-discussion-v2.md section 4.5): one JSON object per step, checked by a zod strictObject, like the
// existing agents (red-team.ts, fidelity.ts, implication.ts). A reply is valid as a whole or it is retried once with the error; no line is ever
// dropped on its own. Pure: no model calls and no files.

import { z } from "zod";
import { extractJsonObject } from "./intake.ts";

/** The three points the debaters settle. Fixed ids, so the debaters and the code use the same names. Phase 1 only. */
export const POINTS = ["P1", "P2", "P3"] as const;
export type PointId = (typeof POINTS)[number];

/** What each point decides, as the prompts say it. */
export const POINT_TITLES: Readonly<Record<PointId, string>> = {
  P1: "Parts: one part or two; the files of each part; or 'Parts are not independent.' with a reason",
  P2: "Seams: every name, signature, format, flag or data shape that one part provides and the other uses",
  P3: "Tests and risks: which tests, owned by which part, what proves each acceptance criterion, the likeliest failure and the hard edge cases",
};

/** The five kinds of harm SPEC_TAG_RULES (spec-risky.ts) calls risky. A risky assumption must name one. */
export const RISK_CLASSES = ["data-loss", "security", "money", "hard-to-undo", "against-the-ask"] as const;
export type RiskClass = (typeof RISK_CLASSES)[number];

const PartLetter2 = z.enum(["A", "B"]);
export type DebatePart = z.infer<typeof PartLetter2>;

const text = (max: number) => z.string().trim().min(1).max(max);

/** One path of a `Files:` line. It is joined into a `Files:` line that code and the writer read, so it must be one entry on one line: no line break or other control character, no comma or semicolon (those separate entries). */
export const UNSAFE_FILE_ENTRY = /[\p{Cc}\u2028\u2029,;]/u;
const filePath = z.string().trim().min(1).max(200).refine((f) => !UNSAFE_FILE_ENTRY.test(f), { message: "a file path is one entry on one line: no line break, comma or semicolon in it" });

/** One shared item: a name, its shape, which part provides it and which part uses it. */
export const ContractItemSchema = z
  .strictObject({
    name: text(80),
    shape: text(200),
    owner: PartLetter2,
    usedBy: PartLetter2,
  })
  .refine((c) => c.owner !== c.usedBy, { message: "a shared item is provided by one part and used by the other: owner and usedBy must differ" });
export type ContractItem = z.infer<typeof ContractItemSchema>;

const PerPart = (max: number) => z.strictObject({ A: text(max), B: text(max) });

/**
 * One proposal for one point. Which extra fields it carries depends on the point (checked below):
 * P1 `parts` and either `files` or `notIndependent`; P2 `contract` (an empty list says "the parts share nothing"); P3 `tests`.
 */
export const ProposalSchema = z
  .strictObject({
    point: z.enum(POINTS),
    approach: text(1200),
    /** Why this is right for THIS project: cites an AC id or a repository fact. */
    why: text(300),
    /** What must stay true whatever else changes. */
    invariant: text(300),
    /** A test or command that would show the proposal holds. */
    proof: text(300),
    /** The sharpest way it could fail. */
    risk: text(300),
    parts: PerPart(600).optional(),
    files: z.strictObject({ A: z.array(filePath).min(1).max(20), B: z.array(filePath).min(1).max(20) }).optional(),
    notIndependent: z.strictObject({ reason: text(300) }).optional(),
    contract: z.array(ContractItemSchema).max(30).optional(),
    tests: PerPart(600).optional(),
  })
  .superRefine((p, ctx) => {
    const fail = (message: string): void => void ctx.addIssue({ code: "custom", message });
    const has = { parts: p.parts !== undefined, files: p.files !== undefined, notIndependent: p.notIndependent !== undefined, contract: p.contract !== undefined, tests: p.tests !== undefined };
    if (p.point === "P1") {
      if (!has.parts) fail("P1 needs `parts`: what Part A builds and what Part B builds");
      if (has.files === has.notIndependent) fail("P1 needs exactly one of `files` (the files of each part) or `notIndependent` (with a reason)");
      if (has.contract || has.tests) fail("P1 carries parts, files or notIndependent only");
    } else if (p.point === "P2") {
      if (!has.contract) fail("P2 needs `contract` (an empty list when the parts share nothing)");
      if (has.parts || has.files || has.notIndependent || has.tests) fail("P2 carries `contract` only");
    } else {
      if (!has.tests) fail("P3 needs `tests`: the tests Part A owns and the tests Part B owns");
      if (has.parts || has.files || has.notIndependent || has.contract) fail("P3 carries `tests` only");
    }
  });
export type Proposal = z.infer<typeof ProposalSchema>;

/** One thing a debater decided where the request was silent. The "common sense" items are these. */
export const DebateAssumptionSchema = z.strictObject({
  text: text(300),
  tag: z.enum(["risky", "safe", "defaulted"]),
  riskClass: z.enum(RISK_CLASSES).optional(),
});
export type DebateAssumption = z.infer<typeof DebateAssumptionSchema>;

const MAX_RISKY_PER_DEBATER = 3;

/** Step 1: a debater alone. Exactly one proposal per point. */
export const BrainstormSchema = z
  .strictObject({
    proposals: z.array(ProposalSchema).length(3),
    assumptions: z.array(DebateAssumptionSchema).max(8),
  })
  .superRefine((b, ctx) => {
    const seen = new Set(b.proposals.map((p) => p.point));
    if (seen.size !== 3) ctx.addIssue({ code: "custom", path: ["proposals"], message: "give exactly one proposal for each of P1, P2 and P3" });
    const risky = b.assumptions.filter((a) => a.tag === "risky");
    if (risky.length > MAX_RISKY_PER_DEBATER) ctx.addIssue({ code: "custom", path: ["assumptions"], message: `at most ${String(MAX_RISKY_PER_DEBATER)} assumptions may be tagged risky` });
    b.assumptions.forEach((a, i) => {
      if (a.tag === "risky" && a.riskClass === undefined) ctx.addIssue({ code: "custom", path: ["assumptions", i], message: `a risky assumption needs a riskClass (${RISK_CLASSES.join(", ")})` });
    });
  });
export type Brainstorm = z.infer<typeof BrainstormSchema>;

export const SEVERITIES = ["blocker", "major", "minor"] as const;
export type Severity = (typeof SEVERITIES)[number];

const MAX_ATTACKS = 5;
const MAX_ATTACKS_PER_POINT = 3;

/** Step 3: one debater's attacks on the plan of the debater it was given. */
export const AttackSchema = z
  .strictObject({
    attacks: z
      .array(
        z.strictObject({
          point: z.enum(POINTS),
          severity: z.enum(SEVERITIES),
          /** A concrete input or build order that breaks the proposal. */
          scenario: text(500),
          /** A command, case or PRD/AC reading that would show it. */
          test: text(300),
        }),
      )
      .max(MAX_ATTACKS),
  })
  .superRefine((a, ctx) => {
    for (const point of POINTS) {
      if (a.attacks.filter((x) => x.point === point).length > MAX_ATTACKS_PER_POINT) ctx.addIssue({ code: "custom", path: ["attacks"], message: `at most ${String(MAX_ATTACKS_PER_POINT)} attacks on one point` });
    }
  });
export type AttackReply = z.infer<typeof AttackSchema>;

export const ANSWERS = ["accept", "rebut", "split"] as const;
export type AnswerKind = (typeof ANSWERS)[number];

/** Step 4: a debater's answers to the attacks on its plan. */
export const DefendSchema = z
  .strictObject({
    answers: z
      .array(
        z.strictObject({
          /** The id the attack was given in the prompt. */
          attack: text(20),
          answer: z.enum(ANSWERS),
          /** Required for `rebut` and `split`: an AC quote, a repository fact or a counter-case. A rebuttal without it counts as no answer. */
          evidence: z.string().trim().max(400).default(""),
          /** The proposal as it now stands, for the point this attack is on. One per point; see {@link defenceProblem}. */
          revised: ProposalSchema.optional(),
        }),
      )
      .max(MAX_ATTACKS),
  })
  .superRefine((d, ctx) => {
    const ids = d.answers.map((a) => a.attack);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", path: ["answers"], message: "answer each attack once" });
    d.answers.forEach((a, i) => {
      if (a.answer === "accept" && a.evidence !== "") ctx.addIssue({ code: "custom", path: ["answers", i], message: "an accepted attack needs no evidence; leave it empty" });
    });
    const revisedPoints = d.answers.flatMap((a) => (a.revised === undefined ? [] : [a.revised.point]));
    if (new Set(revisedPoints).size !== revisedPoints.length) ctx.addIssue({ code: "custom", path: ["answers"], message: "give at most one revised proposal for each point" });
  });
export type DefendReply = z.infer<typeof DefendSchema>;

/** The minimum length of the evidence that makes a rebuttal count. Code only checks that evidence is there; it cannot judge it. */
export const MIN_EVIDENCE_CHARS = 10;

/** A reply parsed, or the plain reason it was not (sent back to the debater on the one retry). Never throws. */
export type ParsedReply<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };

/** Reads the JSON object of a model reply and checks it against `schema`. */
export function parseReply<S extends z.ZodType>(replyText: string, schema: S): ParsedReply<z.infer<S>> {
  let raw: unknown;
  try {
    raw = extractJsonObject(replyText);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  const checked = schema.safeParse(raw);
  return checked.success ? { ok: true, value: checked.data } : { ok: false, error: z.prettifyError(checked.error) };
}

/**
 * A defence is checked against the attacks it answers: every answer names one of them; a revised proposal is for the point its attack is on; and every point
 * that has an accepted or split attack has exactly one revised proposal among its answers (several attacks on one point share it). Null when it is fine. Pure.
 */
export function defenceProblem(reply: DefendReply, attacks: readonly { readonly id: string; readonly point: PointId }[]): string | null {
  const pointOf = new Map(attacks.map((a) => [a.id, a.point]));
  for (const a of reply.answers) {
    const point = pointOf.get(a.attack);
    if (point === undefined) return `"${a.attack}" is not one of the attacks on your plan (they are: ${attacks.map((x) => x.id).join(", ") || "none"})`;
    if (a.revised !== undefined && a.revised.point !== point) return `the answer to ${a.attack} revises ${a.revised.point}, but that attack is on ${point}`;
  }
  const changed = new Set(reply.answers.filter((a) => a.answer !== "rebut").map((a) => pointOf.get(a.attack) as PointId));
  for (const point of changed) {
    const revised = reply.answers.filter((a) => a.revised !== undefined && pointOf.get(a.attack) === point).length;
    if (revised === 0) return `you accepted or split an attack on ${point} but gave no \`revised\` proposal for it (put it on one of the answers about ${point})`;
  }
  return null;
}
