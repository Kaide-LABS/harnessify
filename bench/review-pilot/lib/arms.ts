// The two arms of the review pilot.
//
//   baseline     the harness's current reviewer prompt, built by the real prompt builder (`buildReviewerPrompt`). Nothing is copied from it.
//   adversarial  the same prompt with ONE section appended: ADVERSARIAL_SECTION below.
//
// The only difference between the arms is that section. It was written before any real review was run, and it is not to be tuned on the 12
// pilot tasks (docs/osa/REVIEW-PILOT.md). A change to this text starts a new pilot with a new task set.

import { buildReviewerPrompt } from "../../../src/dispatch/prompt.ts";
import type { BuildReviewerPromptParams } from "../../../src/dispatch/prompt.ts";

export const ARMS = ["baseline", "adversarial"] as const;
export type Arm = (typeof ARMS)[number];

export const ADVERSARIAL_SECTION = [
  "ADVERSARIAL REVIEW MODE",
  "",
  "Assume this code is broken and that the tests pass anyway. The builder wrote both the code and the tests, and a green test run says only that the two agree with each other. Your job is to find an input that proves the code wrong. Do not stop at a reading of the code that looks fine.",
  "",
  "1. Read the acceptance criteria in the spec, and list them for yourself one by one.",
  "2. Take the criteria in order. For each one, find the code that implements it. If you cannot find code that does what the criterion says, that is a defect (a requirement silently not implemented). Then look for an input that makes it fail: the exact limit and the values just below and just above it, zero, one, empty, missing, NaN, wrong type, repeated or concurrent calls, state kept from an earlier call, errors thrown by something the code calls, hostile text (path separators, quotes, `..`). Also compare what each test asserts with the wording of the criterion it claims to cover, not with what the code returns: a test can assert the wrong thing.",
  "3. Demonstrate, do not guess. Run a throwaway script that calls the real code with the input and prints what comes back. Write the script in a temporary folder outside the repository (for example under `mktemp -d`), and leave nothing of it in the repository.",
  "4. Report a defect only if you demonstrated it: you ran the script and its output contradicts the criterion. A suspicion, a style point, or a 'might fail' is not a defect, so leave it out. Behaviour the spec asks for is not a defect even if it looks odd.",
  "5. For each demonstrated defect, fix the code, add a regression test that fails without the fix and passes with it, run the tests, and commit.",
  "6. In work_done and in your final reply, write one line per demonstrated defect in exactly this form: `DEFECT: <file> | <criterion number> | <the failing input> | <expected, then actual>`. If you went through every criterion and demonstrated none, say plainly `NO DEFECTS FOUND`, and change no source file.",
].join("\n");

/** The prompt for one arm: the real reviewer prompt, plus (adversarial only) the added section. Pure. */
export function buildArmPrompt(arm: Arm, params: BuildReviewerPromptParams): string {
  const base = buildReviewerPrompt(params);
  return arm === "baseline" ? base : `${base}\n\n${ADVERSARIAL_SECTION}`;
}
