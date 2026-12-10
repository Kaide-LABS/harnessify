# Spec pilot, slice A: tasks, grader, baseline

This is slice A of `docs/osa/spec-discussion-v2.md` (section 9). It contains **no discussion feature code**. Its one job is to answer: *does today's spec
have gaps at the seam between the two parts, or is there nothing to fix?* If it does not, the discussion design stops here (gate **G0**).

Everything lives in new files: `bench/spec-tasks/` (the three tasks), `bench/spec-pilot/` (grader, scoring, generator, runner, tests, control
fixtures) and this page. The existing swarm benchmark and its tests are untouched.

## What is in it

| Piece | Where | Plain words |
|---|---|---|
| Three harder tasks T6 to T8 | `bench/spec-tasks/t6markup`, `t7notes`, `t8jobs` | Same folder format as `bench/tasks` (`task.json`, `fixture/`, `reference/`, `acceptance.mjs`), plus `answer-sheet.json`. |
| Two-cold-reader grader | `bench/spec-pilot/grader.ts`, `prompts/cold-reader.md` | Pure code plus one prompt file. It makes no model call itself. |
| Six control fixtures | `bench/spec-pilot/fixtures/` | Three specs with a planted gap, three clean ones (with decoys), each with the canned answers of two readers. |
| M7 and the numeric lines | `bench/spec-pilot/m7.ts` | Pure functions: size and vagueness of a spec, and G0 plus P1 to P7 as PASS / FAIL / NO DATA. |
| Spec-only runner | `bench/spec-pilot/run.ts` (`pilot.ts`, `generate.ts`, `report.ts`) | Generates specs up to the spec gate (no build), grades them, scores them. Fake mode and real mode. |

## The three tasks and their answer sheets

The answer sheet is written by hand, sits outside `fixture/`, and is shown to no agent. In T6 and T7 the goal says *what* each part does and the names of
the entry points, but **not** the thing the two parts share.

* **T6, markup parser and HTML renderer.** `parse(text)` in Part A, `render(doc)` in Part B; the goal gives the markup and the exact HTML but not the
  tree between them. The sheet lists the seam a good spec must name: the root of the tree, the block kinds, how a heading's level is carried, how list items
  are held, the inline kinds, the link field names, who escapes `& < > "` and that only `parse` builds the tree. Right answer: **independent**.
* **T7, notes command line and its storage.** `main(argv, env)` in `src/cli.js`, a storage module in `src/store.js`; the goal gives the commands, the
  exit codes and the file name (`.notes.json`) but not the storage API, the record shape, the file format, who assigns ids or how a corrupt file crosses
  the seam. The sheet lists those. Right answer: **independent**.
* **T8, job state machine with retries and pause/cancel.** One class `Job` in `src/job.js`. Two required behaviours (retries; pause and cancel) both
  change the same transition table, and one rule needs both at once (a cancelled job is never retried). The sheet says the right answer is the line
  **"Parts are not independent."** with a one-line reason, core machine in Part A, what depends on it in Part B. A spec that splits the file between two
  builders, or invents a contract so both can edit the table at once, is wrong. Both parts name `src/job.js` in `task.json`, on purpose.

Each reference solution passes its own tests and every acceptance check, and the acceptance checks all fail on the empty fixture
(`spec-tasks.test.ts`). The acceptance checks call only the entry points the goal names (for T6 `render(parse(text))`, for T7 `main`), so they pass for any
sound seam.

## The grader (design section 8.2)

1. Split the spec into Part A, Part B and `## Contract between parts`.
2. Reader A gets Part A plus the Contract, reader B gets Part B plus the Contract. Nothing else: not the other part, not the goal, not the PRD. Each
   replies with JSON, `{"items":[{"name","shape"}]}`: what it would have to assume about things that cross between the parts.
3. Code compares the answers. A **seam gap** is an item on which the readers disagree (same name, shapes that overlap by less than 70 percent as sets of
   words) or one reader **invents** a name (only one lists it and the Contract text does not contain it). A spec with at least one is a gap spec.
   Leaving an item out is not a gap.
4. A spec that says "Parts are not independent." is not sent to readers: it is built one part after the other, so no seam is left open. A spec with no
   readable Part A and Part B, or a reader that fails twice, is graded **null** (not graded), never "no gap".
5. The answer sheet is used only to report how many of its seam items the Contract names. It does not create gaps.
6. Blinding (`blindSpec`, `shuffled`) strips run ids, timestamps and arm labels and shuffles the order. Style can still leak the arm.

**Control bar.** The grader runs on the six fixtures first. It passes only if it finds **3 of 3** planted gaps and flags **at most 1** of the 3 clean specs.
Otherwise every gap-based line is NO DATA. Result with the canned answers: 3 of 3 found, 0 of 3 false alarms, PASS. Tests also prove the bar can fail: a
grader that flags everything fails, one that flags nothing fails, a reader that cannot be read fails.

## M7 and the lines (design section 8.4)

`specMetrics(spec)` gives bytes, backticked identifiers + paths + numbers per 1,000 characters, hedge words per 1,000, `[risky]` count, whether it declares
"not independent", whether `Files:` parse and do not overlap, whether a contract section exists. `scorePilot(...)` gives G0, P1 to P7 and a decision.

**A missing number is NO DATA, never a pass.** A line is PASS only if every number it needs is there and meets its bar; a failing part still gives FAIL.
In slice A only G0 can have data (the discussion arms A1 and A2 do not exist yet), so P1 to P7 print NO DATA. Choices the design left open, stated here:
arms are compared by **median**; G0 passes as soon as 6 gaps are seen but fails only when all 18 specs are graded; P1's "add 6 repeats once" is an
`action` on a FAIL when the gap rate halved and p is 0.10 to 0.25; one-sided Fisher is checked against the design's figures (0.01, 0.04, 0.06, 0.11).

## Run it: fake mode (anywhere, free)

```
npm run build   # not needed for fake mode, needed for real mode
node bench/spec-pilot/run.ts                                 # profile typical, 6 repeats, 3 tasks
node bench/spec-pilot/run.ts --fake-profile clean            # every spec leaves no gap: G0 FAILS, "STOP"
node bench/spec-pilot/run.ts --fake-profile gappy            # every spec leaves a gap: G0 PASSES
node bench/spec-pilot/run.ts --tasks t8jobs --repeats 1 --out /tmp/x
```

Fake mode runs the **real pipeline** (`runOsaCommand` with `stopAfterSpec`, research off, no agents) with a scripted text call that answers intake and the spec,
and scripted cold readers. It proves the plumbing: the spec stage reaches the spec gate with no build, the spec is read back, the grader, the control
check, M7 and the lines work, a failed control voids the grades. It proves **nothing** about whether real specs have gaps. The report says so on its first
lines. Output goes to `bench/results/spec-pilot-fake/` (git-ignored).

## Run it: real mode (a person, on their machine)

```
npm run build
node bench/spec-pilot/run.ts --mode real --providers claude-code,codex-cli --grader codex-cli                  # prints the estimate, refuses
node bench/spec-pilot/run.ts --mode real --providers claude-code,codex-cli --grader codex-cli --confirm-spend   # the G0 run: 3 tasks x 6 = 18 specs
```

* `--providers a,b`: two different, signed-in providers (the spec is written by the planner seat of this pair, as `osa` does today). The cloud
  environment this repo was developed in has one provider, so real mode must be run on a machine with two (`docs/bench/CAPABILITIES.md`).
* `--grader x`: the provider that plays the cold readers; pick one that did **not** write the specs if you can (design 8.2). The controls run on it first (12 reader calls).
* `--seats N` (1 to 4): turns each provider may run at once (`providers.pool`), the same option as `bench/run.ts`. **Leave it at 1 for the G0 baseline.**
  With more than 1 the pipeline uses its spec swarm (critics plus a merge writer), which is not "today's single planner call".
* `--repeats N` (default 6), `--tasks a,b`, `--timeout-min N`, `--usd-per-mtok N`, `--out DIR`.
* Cost: the design's paper figure for A0 is about 45k tokens a spec (unverified) and about 26k for grading, so **about 1.3 million tokens for the 18-spec G0 run**
  (the tool prints a more cautious ceiling of about 2.5 million). The whole 54-spec pilot is 7 to 10 million, after slice B and C exist. Subscription plans
  show it as usage, not dollars. Real mode refuses to start without `--confirm-spend`.

## What is saved, and what a failed spec does

* After the grader controls and after **every spec**, `--out` gets `results.md` and `results.json` again (written whole, then renamed). Each generated spec is saved as `specs/<task>-<n>.md` and the control result as `controls.json` when it is produced. A crash or a shutdown keeps everything finished so far. A file saved before the end says `UNFINISHED: n of 18 specs are done` at the top.
* A spec whose generation fails (a provider error, or `osa --spec-only` exiting non-zero) becomes a **failed row**: task, repeat and the first line of the error. The pilot goes on with the rest. A failed row is NOT graded (gap `null`), never "no gap". The G0 rules are unchanged: PASS as soon as 6 gaps are seen, FAIL only when all 18 specs are graded, otherwise NO DATA. So one failed spec leaves G0 at NO DATA unless 6 gaps are already seen. Re-run the missing task and repeat to complete the set. The exit code is 1 when any spec failed.

## How to read the output

`results.md` (and `results.json`) has, in order:

1. **FAKE or real** on the first line. Never read a fake result as evidence.
2. **Grader controls: PASS or FAIL.** If FAIL, every later grade is void and the lines say NO DATA. Fix the grader prompt or switch the grader provider; do not read the table.
3. **A table of specs**: GAP, none, or not graded; whether the spec declared "not independent" (T8 should, T6 and T7 should not); how many answer-sheet items the contract names; size; tokens; a hash.
4. **Lines.** `G0 PASS` means at least 6 of 18 of today's specs have a gap: there is something to fix, go on to slice B. `G0 FAIL` means fewer: today's spec already works at
   the seams (or the tasks cannot show a gap), so **stop and record it**. NO DATA means a number is missing, not that it passed.

Also look at the T8 rows. If today's spec writes a Contract and two `Files:` lines for T8 it has missed the one case where the answer is "build one after the other".

## Where the design and the code disagreed

* The design says "new bench task folders" for T6 to T8. They cannot go in `bench/tasks`: `bench.test.ts` asserts exactly five tasks there and `bench/run.ts`
  loads every folder in it, so adding three would change the existing benchmark. They are in `bench/spec-tasks/`.
* The design says A0 "needs the contract branch merged". It is already in this branch (`hasContractSection`, the contract rules in `FILES_DECLARATION_RULES`), so A0 is the pipeline as it stands.
* The design calls A0 "a single-agent spec". With `providers.pool` set (`--seats` above 1) the pipeline runs its spec swarm instead (`pipeline.ts` `swarmWanted`). Use 1 seat for A0.
* The design says the pilot generates specs "on a fixed locked PRD". The pipeline has no way to start from a locked PRD file, so each real run runs intake on the task goal and the PRD
  differs a little between repeats. That adds noise to A0 and A1 alike; it is not hidden.
* The design lists "Files valid" as a metric. `filesValid` here means the pipeline would accept a parallel split; a correct "Parts are not independent." spec reports false, so read it with `notIndependent`.
* Intake can still ask nothing under `--yes`; the run uses its defaults, and `--accept-risky` is set (as in `bench/lib/real.ts`), so the pilot cannot see the `--yes` stops of design F-14.
* `.notes.json` in T7's goal hints that the file is JSON. The shape inside is still left to the spec.

## Limits

The cold readers are models, so a gap can be a reader's mistake and a clean grade can be a lazy reader; the controls test this on six specs only. The grader reads shapes
as sets of words, which is blunt: a rewording that changes only prose is fine, a renamed field is caught, a subtle semantic difference is not. Three tasks and 18 specs per arm
can only show a large effect (design 8.4, power). This slice measures the baseline; it does not test any discussion.

## Fix: the grader passed its controls only with canned answers (real-reader controls)

**What was wrong.** With a real model as the cold reader (Kiro, `kiro-cli`) the controls found 3 of 3 planted gaps but flagged 3 of 3 clean specs. Saved raw replies
from two diagnosis runs (12 reader calls each) showed which gaps fired on the clean specs:

| Gap kind on a clean spec | Example from a real reply |
|---|---|
| `invented` module plumbing | `module export of parse`: `src/parse.js exports { parse } (CommonJS ...)`; `module.exports`: `CommonJS: module.exports = {render}` |
| `invented`: a sub-part of a contract name | `Block.heading`, `Inline.text`, `Inline.em` (contract has `Block` and `heading`, `Inline` and `text`) |
| `invented`: a name from the reader's own part | `render` listed by reader B, named in Part B's section but not in the contract |
| `invented`: the contract's own shape under another name | `NotesState` with `{nextId, notes:[{id,text,done}]}`, `missing file result` with `{nextId:1, notes:[]}` |
| `invented`: extras about the reader's own part | `markdown input syntax`, `empty input`, `output separator` |
| `disagree` from wording | `loadNotes`: one reader adds `; missing file resolves ...; throws CorruptNotesFileError`, the other does not; `path`, `Escaping` and `CorruptNotesFileError`: two prose descriptions of one thing; `level:1\|2\|3` against `level: number` |

**What changed.**

* Prompt (`prompts/cold-reader.md`): defines an item as something one part provides and the other uses; says to copy contract items exactly without adding
  behaviour notes; not to list own-part internals, input syntax, or module plumbing; asks for full shapes where the contract is silent, `Promise<T>` for async
  returns, and for a failure that crosses (a file that can be broken) as its own item; caps the list at 12 items.
* `invented` (`itemIsGiven`): a name is not invented when every word of it is a word of the contract or of the listing reader's own section (so sub-parts
  such as `Block.heading` and a part's own `render` pass), or when its shape (at least 3 words) is built only from those words. Module plumbing items
  (`module`, `CommonJS`, `require`, `exports` in the name) are ignored (`isModulePlumbing`). A name with a word found nowhere (`Node`, `InvalidNotesFileError`) is still invented.
* `disagree` (`shapesAgree`): the item's own name is dropped from loose words; two shapes with braces compare their field words (0.7 overlap, so an extra or
  different field is still a disagreement); a shape without braces is only checked for being covered at least 50 percent by the other (saying less is an
  omission); a sentence (no braces, more than 6 words) is never compared; one signature returning a `Promise` and the other not is a disagreement.
* The control bar is unchanged: 3 of 3 planted gaps found, at most 1 of 3 clean flagged.

**Control results with the real Kiro reader** (final code and prompt, three runs in a row):

| Run | Planted gaps found | Clean specs flagged | Result |
|---|---|---|---|
| 1 | 3 of 3 | 0 of 3 | PASS |
| 2 | 3 of 3 | 1 of 3 (`clean-1`: `parse input type`, `parse error on non-string input`) | PASS |
| 3 | 3 of 3 | 0 of 3 | PASS |

The replies of these three runs are stored in `bench/spec-pilot/real-replies/` and replayed by `grader.test.ts` (no model call). Readers are random: during
development, eight parallel runs of a slightly earlier version gave 7 passes and 1 fail (2 clean specs flagged), so a real control run can still fail now and
then, mostly from a reader listing an extra own-part behaviour (`parse error ...`) that only one of the two readers writes. Planted gap `gap-2` is now found
through the failure items (`StoreError`, `NotesFileError`) the readers invent; real readers often agree on the record shape (`Note {id, text, createdAt}`) even when the contract gives none, so a shape disagreement alone is not reliable there.
