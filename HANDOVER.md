# Handover (this file is on the handover branch only)

The unfinished work is commit 820ef1ed75cfbf9e528e1b5ab617075a8844011e, the parent of this one.

## The task as it was given

Join the parts of the adapt layer of Harnessify into one branch. You are on feat/adapt, made from feat/adapt-collector. Merge, in this order and with ordinary merge commits: origin/feat/adapt-mirror, origin/feat/adapt-reader, origin/feat/adapt-sizes, origin/main. The parts were reviewed one by one; read the last review of each: `git show origin/review/adapt-collector-4:docs/adapt/REVIEW_COLLECTOR_4.md`, `origin/review/adapt-mirror-4:docs/adapt-layer/MIRROR_REVIEW_4.md`, `origin/review/adapt-reader-4:docs/adapt-layer/READER_REVIEW_4.md`, and docs/adapt-layer/READER_REPAIR_2.md, "Joining with feat/adapt-mirror". Nothing either side repaired may be lost; every test of every part stays and passes.
Then repair what these reviews left: the recorder's label that stops at an accent (the reviewer tried a repair) and prompts that are now not recorded because a long token stands before a password; the time test of the hooks (give the measurement a sound form, do not just raise the limit); the mirror's second record folder after a lost settings file (name it, or join it, whichever is simpler and true) and its "Fix later" points; the reader's points 1 to 4 (a block of a name the code does not know, at the start or end of a message, makes the message left out and counted, never sent as the person's words). The reader uses the recorder's repaired filter.
Then make it easy to use: the command `adapt` for all of it in package.json and the README (`docs/adapt/raw/review/adapt-main.ts` and `join.py` on origin/review/adapt-collector show one way), and one page docs/adapt/START.md for a person who does not program, on Windows: what each of recorder, mirror (`start --numbers`), reader (`read --once`) and `sizes` does, the one line to type in PowerShell, what it shows, what leaves the computer (only `read`, after the yes), what it can cost, how to delete everything. Everything stays off until the person switches it on. Add no other feature.
Report: docs/adapt/JOIN.md. Push only feat/adapt.
First reproduce each fault with a test that fails on the present code. Fake AI tools only; never start claude, codex, opencode or kiro-cli with a real request. No personal details: the repository is public. Work in small commits. Run at most 2 test processes at a time. The online jobs of your last code commit must be green before the report (public API, no sign-in). The report is half a page in short plain English: one table (fault, before, after), exact test counts as printed, what was not tried. Commit it last, alone. Every commit message ends with this line:
Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>


You take this job over from Claude Sonnet 5.6, in the same folder with all its unfinished files (a copy of the unsaved edits: ~/jobs/j-adapt/keep/unsaved.patch). First read ~/jobs/j-adapt/HANDOVER.md and look at git status and the diff; trust its claims only where you see them hold, and keep what is good. The person has seen several rounds of repair and review on this work, each closing one narrow case and leaving the next. Your job is to end that: for each fault find the cause behind it, choose the simplest rule that settles the whole class, delete special cases the rule makes needless, and try your own result as a hard reviewer would before you report. Fewer lines are better than more. Build no new feature.
Above all rethink how the recorder hides names and secrets. It has been patched letter by letter four times (accents, scripts without blanks, long tokens before a password). Prefer one rule that errs to hiding: for example, a word that holds a listed name anywhere is hidden whole, up to the next blank or clear punctuation; and a prompt with a doubtful part is recorded with that part hidden, not dropped. Compare with the present way on ordinary prompts in several languages, so that not too much is hidden, and say in the report what you chose.

## Where it stands

# Note, job j-adapt

Branch `feat/adapt`, nothing pushed. HANDOVER.md is older; where they differ, this holds.

## Done
- Merge 1, mirror (`e14a802`).
- Merge 2, reader: HEAD, "Unfinished: handed over". `forget` joined: with no records, "Nothing was found that is recorded for" goes to stderr (mirror tests want it, a reader test forbids it on stdout). `keptRecords` deleted; `told(heldIn(noted[0]))` after "What is still kept:" covers it. `adapt read` without a keyboard throws `Refused` (from `ledger.ts`). `held.test.ts` knows the new sentences.

## Tested
- Before those `forget` edits: collect 130 tests, 126 pass, 2 fail (`repair.test.ts:362` EPIPE; `switch.test.ts:107` over 6 s; load about 10, so probably load, not proven). Layer, reader files: 53, 52 pass, 1 fail (`again.test.ts:71`). Layer, mirror files: 78, 48 pass, 30 fail (nearly all unknown sentences in `held.test.ts`).
- After them: tsc printed no error for collect and layer. **No test has run.**

## Left, in order
1. Run layer and collect tests, settle what fails.
2. Merge `origin/feat/adapt-sizes`, then `origin/main`.
3. Repairs, failing test first (none begun): filter; hook time test; mirror's second record folder and four "Fix later"; reader points 1-4.
4. `adapt` command in package.json (`bin` has it for collect/cli.ts) and README; `docs/adapt/START.md`.
5. Push `feat/adapt`, online green, `docs/adapt/JOIN.md` last, alone.

## Filter: my design, not built
- Accent cause: `APART` uses `scx`, which includes combining marks. Use `\p{sc=}` of Han, Hiragana, Katakana, Thai, plus U+30FC, U+3099, U+309A.
- One rule: hide the whole run between blanks or full-width punctuation. Keep only one or two outer signs, or outer letters of those four scripts (`repair3` pins `これを[[KEY_1]]に送って`).
- Listed names match anywhere in a word. Under 4 letters (NFD) only with no letter beside, except those scripts: "Ed" would hide "edit". Today a listed Chinese name inside Chinese text, `acmecorp` and `Acme2024` are not found.
- Doubt: repeat the pass over its own output until nothing is found, instead of throwing. Test for "only labels" after widening, or a listed word "email" loops on `[[EMAIL_1]]`. `filter.test.ts` "the last look" expects the throw, so it conflicts with "hidden, not dropped"; I meant to change it and report that.
- Command-line rules: replace `{0,80}`/`{0,120}` by the whole line; check the speed tests.
- `seal.ts` drops the words if over half is hidden.
- Compare using `docs/adapt/raw/repair2/measure.mjs` and `leak.mjs`, `cmp.mjs`, `fifty.mjs` in `docs/adapt/raw/review4` on `origin/review/adapt-collector-4`.

## Causes and traps
- Hook time test: absolute median limit (100 ms, Windows 250) fails under load with old and new code. It already times bare Node beside the hooks; a measure relative to that is one idea.
- Second folder: `switchOn` looks for the id only in the settings, so it makes a new one. Joining through `project.txt` stored answers twice in the reviewer's trial (key lost).
- `held.test.ts` rejects any unknown sentence with "no/nothing/gone": new texts need an entry.
- Slots are often taken: my last run waited and never started.
- tsc: TypeScript 6.0.3 and @types/node 22 in a folder outside, linked as `node_modules`, link removed afterwards.
