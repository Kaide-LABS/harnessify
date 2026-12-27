# find-new-5: 40 questions with answer keys, and two small jobs with hidden checks

**No builder of the search may open this branch (`labels/find-new-5`), and nothing of it may be quoted in a report.** It is for the paid proofs P2 and P3 of the big push; the runner (`bench/push` on `build/proof-kit`) reads it.

- `questions.json`: the questions with their keys. `queries.json`: the same without `expect` and `answer`.
- `validate.mjs`: checks commits, files, lines and counts. `node evals/find-new-5/validate.mjs --root restic=DIR ... [--quote]`
- `jobs/<job>/`: see below.

## Projects

None of them is in sets 1 to 4. `labels/v1` was not opened, so whether one is in there is not known.

| short name | owner/name | language | tracked / code files | last commit | plain | direct |
|---|---|---|---|---|---|---|
| restic | restic/restic | Go | 1,430 / 578 | 2026-12-26 | 4 | 1 |
| huginn | huginn/huginn | Ruby | 904 / 635 | 2026-12-27 | 4 | 1 |
| lldap | lldap/lldap | Rust | 385 / 167 | 2026-12-05 | 4 | 1 |
| antennapod | AntennaPod/AntennaPod | Java | 1,305 / 657 | 2026-12-23 | 4 | 1 |
| linkwarden | linkwarden/linkwarden | TypeScript | 1,075 / 906 | 2026-12-25 | 4 | 1 |
| firefly | firefly-iii/firefly-iii | PHP | 2,289 / 2,025 | 2026-12-25 | 4 | 1 |
| hatamoto | Zen-Labs-Corp/hatamoto | Go | 8,326 / 7,274 | 2026-12-26 | 4 | 1 |
| kiri | libracoder/kiri | Rust | 991 / 694 | 2026-12-27 | 4 | 1 |

hatamoto and kiri are only some weeks old, so no model knows them. The commits are in `questions.json`. 32 plain questions, 8 direct ones (7 for callers, 1 for a name); 114 places.

## How the keys were made and checked

1. The code was read with git, grep and awk at the fixed commits; a behaviour was chosen, its lines noted, then the question worded as somebody who works with the program would ask. `hfy` was not run on any of these projects before this branch was pushed, and no project code was run.
2. Second pass: each project was searched again from the wording of the questions for other paths and competing answers. It changed four: one question was reworded, because with the setting the program comes with the answer would have been "none"; two keys gained a missing place; one answer gained a remark.
3. `validate.mjs` passes.

## Known weak spots

- One author made both passes, and knew what the search is built to do. The older sets have the same weakness.
- The edges of a place are a matter of judgement; score by overlap. The longest has 50 lines.
- Tests that show the same behaviour, and the Windows twin of one Mac answer in kiri, are not in the keys.

## The two jobs

| job | project | what |
|---|---|---|
| cachelimit | SCons/scons (Python, 4,458 files) | a new command line option |
| redirect | nodemailer/nodemailer (TypeScript, 198 files) | a new option of a transport |

`job.json`: project, commit, free steps to prepare it, the visible check (`check`) and the hidden one (`hidden`). `request.md`: all that the model is told. `visible/`: a test that is laid into the project before the start and is named in the request. `hidden/`: laid over a copy of the result. `right.patch`: the hand-made solution. `half.patch`: a careless one.

| | visible check | hidden check |
|---|---|---|
| project untouched | fails | fails |
| `half.patch` | passes | fails |
| `right.patch` | passes | passes |

The runner tries all of this again before anything is paid. Every demand of the hidden checks stands in the request; the old tests around the change are run too. Both visible checks take a few seconds. The expected price of $0.25 to $0.45 in plain Claude Code is an estimate from jobs of the same size in the last test, not a measurement. Both changes were thought up for this test; the start commits do not hold them.
