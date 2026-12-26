# Adapt keeps labels, not words

Branch `feat/labels-only`. **Commit to review: `82469975987efb0e5c3ec047c801258977bb8f16`.** All messages in the tests are made up. No AI model was called.

**What a person sees.** `adapt show` says what was understood, not what was typed. `adapt ask` offers answers to choose from; there is nowhere to type. `--settle` and `--label` still show a message: they read it again from Claude Code's own file, and say so if it is gone. `adapt read` leaves private messages out before its first screen, under one number, and says that this misses some.

**Example.** "no, that's wrong. fix the bug in the python script" is kept as: *corrected (begins with no), task fix, stage make, python, short*, and the time.

**How it is made impossible.** One function writes the record (`line` in `src/adapt/collect/form.ts`). It refuses whatever is not a number, yes/no, a time, a random number or a word of its lists. A test pushes free text through every field of every kind of event.

| Stored before | Now |
|---|---|
| text of the prompt; answers typed in `ask`; names of skills, own commands, connected servers; model and Claude Code version; branch, commit and `CLAUDE.md` fingerprints; exact lengths; Claude Code's own numbers of session and turn; and around each event the number of the person, where it was read, confidence, consent and similar | **dropped** |
| length, pasted, quoted; tokens; model; tool; command; "instructions changed"; reason of a failure | **coarser**: size class, yes/no, two digits, family, or a listed name, else "other" |
| paths of edited files (30 minutes) and of session files; the text of sends; offers | **coarser**: a place in Claude Code's file; a random file name; numbers only; only offers you choose to keep |
| time of each event, who acted, went through or not, undone edits (numbers), your yes/no judgements, which sources are on, **the path of each project** | **kept**; a path can name a customer, but without it Adapt can not know where you are |

**Figures, recorder.** 178 messages written before the rules, a third held back. Of 138 with a task: 103 right, 0 wrong, 35 without label (held back: 33, 0, 13). On 50 roundabout ones written later: 1 right, 2 wrong, 36 without label. All 15 private ones of the first set got none.
**Count, old against new.** Corrections found: 21 → 20 of 49 test examples, 14 → 12 of 178, 1 → 1 of 50. More answers are "unclear" now: 13 → 15, 29 → 68, 12 → 30. No verdict turned into its opposite.
**Figures, reader.** The first set (228 messages, half held back) was too easy: no private one came through. Harder sets showed that word lists miss most hints (45 of 60 came through), so now every word of a message must be on lists of plain words. On the last set, unseen, **2 of 46 private messages still came through, and 20 of 46 harmless ones were lost**, mostly not in English. In the recorder 1 of these 46 got a label ("agreed" or similar, never the subject). Rules and messages are by the same hand: expect worse in real life. It is not a guarantee.

**What can still get through or be guessed.** Private things said in plain words. When and how much you work, on what kind of task, with which public tools. "Not labelled" can mean private, another language, or simply not understood. Claude Code's own files still hold every word.

**Lost against before.** Labels are English only. The text of a send can not be read afterwards (`p` shows it before). A new source of signals now also needs its kinds in `form.ts`, and no source can hand words to `read` any more.

**Old records.** Every command says that words are still there; nothing new is put beside them. The first command also stops the earlier hook program, which would go on storing words until then. The person runs

```
adapt rebuild        (Windows: node --no-warnings src\adapt\main.ts rebuild)
```

in a terminal of their own. It says what will be lost: messages that Claude Code no longer has (it keeps about 30 days, Adapt kept 90), with all that hangs on them, typed answers of `ask`, and offers. Only `yes` starts it. Labels are on the disk before the first word goes; a test stops it at every step, and the same command then finishes. 10,000 events, 8 MB: about two seconds.

**Tests.** All 113 test files, without a way out to the network: 1,566 passed, 0 failed, 65 skipped (Windows, rights, or the real Claude Code). With the real Claude Code 2.1.358, an empty home and a stand-in for the model: 6 of 6. Types clean. 21 changes were undone one at a time: each turned a test red. No folder of an Adapt test was left after the full run, so no planted word either; tests of the search (not part of this) leave their made-up projects in the temporary folder, as before. A hook takes as long as before (4.2 starts of Node, before 4.5). Online, on the commit above: 42 of 43 jobs green on Linux, Windows and macOS; `setup-and-mcp (macos-latest)` got no machine.

**Open.**
- Somebody who updates and never types an `adapt` command keeps the old hook, which stores words.
- Deleting is not wiping: backups and the disk may hold the old words.
- The reader now loses many harmless messages; whether enough wishes are left has to be seen with real use.
- `adapt start` and `adapt servers` keep copies of settings files for `undo`, and `check-skills` keeps names of skills. That was not part of this.
