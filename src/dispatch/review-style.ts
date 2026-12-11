// The adversarial review mode (`agents.reviewer.style`, default "adversarial"): the text added to a reviewer prompt, and the reading of the `DEFECT:` lines a
// reviewer writes. Pure: no file or process access. (The guard for a reviewer's throwaway scripts is in scratch-guard.ts.)
//
// ADVERSARIAL_SECTION is the section the review pilot used (`ADVERSARIAL_SECTION` in bench/review-pilot/lib/arms.ts on the branch bench/review-pilot), word
// for word. It is not to be tuned here: a change to it is a change to what the pilot measured (docs/osa/DEFAULT_CHANGES.md, "The reviewer is adversarial").
// ADVERSARIAL_REPORT_SECTION is the same hunt for a reviewer that must not edit code; only steps 5 and 6 differ, and the shared steps are the same constants.

const HEAD = "ADVERSARIAL REVIEW MODE";
const ASSUME =
  "Assume this code is broken and that the tests pass anyway. The builder wrote both the code and the tests, and a green test run says only that the two agree with each other. Your job is to find an input that proves the code wrong. Do not stop at a reading of the code that looks fine.";
const STEP_1 = "1. Read the acceptance criteria in the spec, and list them for yourself one by one.";
const STEP_2 =
  "2. Take the criteria in order. For each one, find the code that implements it. If you cannot find code that does what the criterion says, that is a defect (a requirement silently not implemented). Then look for an input that makes it fail: the exact limit and the values just below and just above it, zero, one, empty, missing, NaN, wrong type, repeated or concurrent calls, state kept from an earlier call, errors thrown by something the code calls, hostile text (path separators, quotes, `..`). Also compare what each test asserts with the wording of the criterion it claims to cover, not with what the code returns: a test can assert the wrong thing.";
const STEP_3 =
  "3. Demonstrate, do not guess. Run a throwaway script that calls the real code with the input and prints what comes back. Write the script in a temporary folder outside the repository (for example under `mktemp -d`), and leave nothing of it in the repository.";
const STEP_4 =
  "4. Report a defect only if you demonstrated it: you ran the script and its output contradicts the criterion. A suspicion, a style point, or a 'might fail' is not a defect, so leave it out. Behaviour the spec asks for is not a defect even if it looks odd.";

/** The form of one defect line. Shared by both sections and read back by {@link parseReviewFindings}. */
const DEFECT_FORM = "`DEFECT: <file> | <criterion number> | <the failing input> | <expected, then actual>`";

/** For a reviewer allowed to change code. */
export const ADVERSARIAL_SECTION = [
  HEAD,
  "",
  ASSUME,
  "",
  STEP_1,
  STEP_2,
  STEP_3,
  STEP_4,
  "5. For each demonstrated defect, fix the code, add a regression test that fails without the fix and passes with it, run the tests, and commit.",
  `6. In work_done and in your final reply, write one line per demonstrated defect in exactly this form: ${DEFECT_FORM}. If you went through every criterion and demonstrated none, say plainly \`NO DEFECTS FOUND\`, and change no source file.`,
].join("\n");

/**
 * For a reviewer that must not edit (the early review of one part): the same hunt and demonstration and the same line form, but it reports. The findings
 * go to the hand-over record's open_questions, which is where an early review already puts its problems and where the combined review reads them.
 */
export const ADVERSARIAL_REPORT_SECTION = [
  `${HEAD} (REPORT ONLY)`,
  "",
  ASSUME,
  "",
  STEP_1,
  STEP_2,
  STEP_3,
  STEP_4,
  "5. You must not edit code in this turn: do not fix a defect, do not add a test, and do not add or change any file. A later review fixes what you report.",
  `6. For each demonstrated defect, write one entry in the hand-over record's open_questions, in exactly this form: ${DEFECT_FORM}. Say in work_done how many you demonstrated. If you went through every criterion and demonstrated none, say plainly \`NO DEFECTS FOUND\` in work_done and leave open_questions empty.`,
].join("\n");

/** Added after {@link ADVERSARIAL_SECTION} for the reviewer of ONE part, which may change only the files named in its prompt. */
export function partReviewerAdversarialNote(letter: string): string {
  return [
    `This turn is the review of Part ${letter}. The criteria to go through are the ones that apply to this part: the "## Part ${letter}" section of the spec and the "## Contract between parts" section. Your fix and its regression test may go only into the files named in the review-of-part paragraph above: a change to any other file is undone and the review does not count.`,
    `If a fix or its regression test would need a file that is not named there, do not make it. Report the defect as a \`DEFECT:\` line in work_done and as one entry in open_questions instead; the combined review fixes it.`,
  ].join("\n");
}

/**
 * Added after {@link ADVERSARIAL_SECTION} for the model seam check that follows a combine in which every part had its own reviewer. That turn may fix a problem
 * at a seam, so it gets the section; the note keeps its criteria to the seams.
 */
export function seamCheckAdversarialNote(): string {
  return [
    `This turn is the seam check of a combined build whose parts were each reviewed already. The criteria to go through are the ones that concern how the parts fit together: the "## Contract between parts" section of the spec and the acceptance criteria that need both parts. Do not re-review the inside of a part.`,
    `Fix a defect you demonstrate at a seam, with its regression test, and commit; the test suite then runs again on the new code.`,
  ].join("\n");
}

/** One `DEFECT:` line, read back. A field that is missing is the empty string. */
export interface ParsedDefect {
  readonly file: string;
  readonly criterion: string;
  readonly input: string;
  readonly outcome: string;
  /** False when the line did not have the four fields. */
  readonly wellFormed: boolean;
}

/** What a reviewer's text said about its defects. */
export interface ReviewFindings {
  readonly defects: readonly ParsedDefect[];
  /** True when the text has the sentence `NO DEFECTS FOUND`. */
  readonly noDefectsFound: boolean;
}

/** Leading list or quote marks and emphasis a model puts before or around the word: `- `, `> `, `* `, `1. `, `1) `, `**`, a backtick. */
const LINE_MARKS = /^(?:(?:[>*+\-\u2022`]|\d{1,3}[.)])\s*)*/;
const NO_DEFECTS = /\bNO DEFECTS FOUND\b/;
const FIELD_SEPARATOR = /\s\|\s/;

/**
 * The text after `DEFECT:` when the line is a defect line, else null. Linear in the length of the line (no nested or overlapping quantifier), because the line
 * is the reviewer's text and may be hostile: a regular expression with `\s*` beside `.*?` took seconds on a line of 50 000 spaces.
 */
function defectBody(line: string): string | null {
  const trimmed = line.trimStart();
  const rest = trimmed.slice(LINE_MARKS.exec(trimmed)?.[0].length ?? 0);
  if (!rest.startsWith("DEFECT:")) return null;
  const body = rest.slice("DEFECT:".length);
  // emphasis closed right after the colon (`**DEFECT:** a.ts | ...`) and at the end of the line (backticks, `**`); found by index, not by repeated slicing
  const isMark = (ch: string | undefined): boolean => ch === "*" || ch === "`" || (ch !== undefined && ch.trim() === "");
  let from = 0;
  let to = body.length;
  while (from < to && isMark(body[from])) from += 1;
  while (to > from && isMark(body[to - 1])) to -= 1;
  return body.slice(from, to);
}

/**
 * Reads the `DEFECT:` lines and the `NO DEFECTS FOUND` sentence out of the texts a reviewer wrote (work_done, and each open_questions entry). Pure. A line
 * may sit behind a bullet, a number or a quote mark, and inside backticks or bold. The failing input may itself contain ` | `: the first two fields are cut
 * off the front and the outcome from the end, so what is left in the middle is the input.
 */
export function parseReviewFindings(texts: readonly string[]): ReviewFindings {
  const defects: ParsedDefect[] = [];
  let noDefectsFound = false;
  for (const text of texts) {
    for (const line of text.split(/\r?\n/)) {
      const body = defectBody(line);
      if (body !== null) {
        const fields = body.split(FIELD_SEPARATOR).map((f) => f.trim());
        const wellFormed = fields.length >= 4 && fields.every((f) => f !== "");
        const [file = "", criterion = ""] = fields;
        const outcome = fields.length >= 3 ? (fields[fields.length - 1] ?? "") : "";
        const input = fields.length >= 4 ? fields.slice(2, -1).join(" | ") : "";
        defects.push({ file, criterion, input, outcome, wellFormed });
      } else if (NO_DEFECTS.test(line)) {
        noDefectsFound = true;
      }
    }
  }
  return { defects, noDefectsFound };
}
