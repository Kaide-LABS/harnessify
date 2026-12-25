# Writing limit 1 to 4 joined with main, 25 December 2026

- **Merge:** `43205bcaa579c98d7a0ed24f9f7294ac60ae4840`, parents `4f6ef91` (main) and `55b43dc` (feat/writing-limit-3-4, code `6f6096c`).
- **D1: repaired,** see [FIXES_REVIEW_1_4_D.md](FIXES_REVIEW_1_4_D.md). The review's table is right on the joined code too.
- **Online:** all four jobs green on the merge, all three on `55b43dc` and on `6f6096c`, Windows included.
- **Here:** type check passes; of 464 tests 462 pass and 1 is skipped. One search test needs a folder that others can read; there it passes.
- **Six small damages:** 6 noticed on both states. The skill checker is not in main yet.

*Below: the older report on joining phases 1 and 2 with 3 and 4, unchanged.*

# Writing limit: phases 1 to 4 joined, decided and trimmed

## Summary

**The two halves are one now, the decisions are built, and nothing that was checked got lost. The trim fell far short: 9 percent fewer lines and 6 percent fewer units, not 30.** Why, and what you could drop, is under "The trim".

All 137 tests of the writing limit pass, and so do the type check and the online jobs, Windows included, on the last code commit, `b656cda`. There is no Mac job, so nothing is known about macOS.

## What was joined

- **What stops work** is the one table `STOPS`. `BLOCKING` is gone.
- **Every start of git** goes through the one safe function: full path, 60 seconds at most, and the fewer starts of phases 3 and 4.
- **A git that was stopped or failed is an error.** It is never read as "not a repository" or "no filters". Only git's own words, or a folder with no `.git` in or above it, mean "no repository". Tests use a git that fails, or is killed, in just one of its commands.
- **A fault that came from joining:** a link that was there at the start and later became a file would never have been counted. Fixed, with a test.

## What was decided

| | Now |
|---|---|
| `once` | Sent back one time. After that the work is accepted and nothing is called open. |
| `always` | Sent back one time. After that the last line says, for example, `Unresolved: 1 TODO or stub line (a.ts:2).` |
| "Not implemented" in the code | Stops work in product code. In tests, and in a Python class that names `ABC` or `ABCMeta` on its `class` line, it is part of the note `todo`. |
| A test file that cannot be read | The note `source-not-counted`. |
| `reference_rate` | 0. Every task gets its budget. |
| A new link that leads out of the folder | Named in the last line, also in a folder without git. |

There is one send-back per task, as before. If size used it up, a later `once` finding is accepted without having been sent back. Both kinds still fail a replan or an exception.

The other points BUILD_3_4.md lists as open are not small; I left them.

## The trim

Product code only, counted with the tool's own rules for units and comments ([per file](raw/joined/sizes.txt)):

| | Lines | Units of code | Units of comments |
|---|---:|---:|---:|
| Joined | 2,533 | 40,700 | 5,190 |
| With the decisions: before the trim | 2,559 | 41,207 | 5,267 |
| After the trim | 2,336 | 38,551 | 5,183 |
| Change | **−8.7 %** | **−6.4 %** | −1.6 % |

**What went:** the task record and the settings were each written down twice; the lines of a file were read in several places and matched by several rules; a reader of command options of our own (Node has one); two classes of git errors and one for lost copies; a case for record versions that do not exist.

**Lines were not packed.** There are 263 lines above 40 units, 268 before. The average name is as long as before.

**What stands in the way of 30 percent.** That would take about 9,700 more units. I found little left that is there twice; what remains is mostly one rule after another that the spec, a review or an attack asked for. These parts could go only by your decision (units with comments; the last two rows overlap a little):

| Part | Units |
|---|---:|
| New packages, read from five kinds of files | 1,900 |
| Packed code, keys and signatures | 1,500 |
| Squeezed code (`golf`) | 1,100 |
| Code hidden in documents, data and tests | 1,100 |
| Rules and texts that only phases 5 and 8 will use | 1,200 |
| The trusted file with paths in the repository | 400 |

**Dropping all of them would still not reach 30 percent.** The texts for the person and the agent are another 4,000, most of them set word for word by the spec, and the protections against kills, forged records and hostile repositories about 4,800. The plan's guess of 900 lines for phases 1 to 3 was too low for what it asks.

## Evidence that nothing was lost

| Check | Result |
|---|---|
| Second calculation, 1,200 commits of five projects | 1,200 of 1,200 the same in every class |
| The whole answer for these commits, before and after the trim | the same, byte for byte |
| The same for 120 larger changes, 7 to 60 commits each | the same |
| 67 cheating ways, asked with `measure` | the same as before joining: 31 charged, 19 reported, 7 noted, 10 hidden |
| The same 67 at the end of a task (new) | 4 hidden |
| The tricks of phases 3 and 4 | all pass, as tests |
| Kills before and after every step that changes a file | 78 kills; no baseline or ledger line lost |
| Twenty starts, closes and raises at once | pass on Linux and Windows |
| Both damage lists, 50 damages | 38 noticed; 35 before |
| New: 40 damages to phases 3 and 4 and the decisions | 38 noticed |
| Speed on Windows, 20 commits (mark 10 s) | 7.1, 6.7 and 6.9 s in the three online runs |

- **Still hidden at the end of a task (4):** staged and then removed or emptied (two ways); a package from an address in `requirements.in`; a program written into file names.
- **Not noticed, old lists (12):** thresholds and names, all of them on the earlier list too. None is a safety protection.
- **Not noticed, new list (2):** the second look before an old lock is taken away, and counting again when files are forgiven during a count. Both matter only at an exact moment that I could not force in a test. The code for both is still there.
- The new damages were not tried on the code before the trim.

## Tests changed

- **A decision changed the answer:** tests that used a TODO comment as the finding that stops work now use unfinished code. One document in a test was made of code and is now made of words, because `code-in-docs` saw it.
- **Three tests were not certain,** and are fixed in the test:
  - The pipe as `.gitattributes` depended on the clock and failed once here.
  - The edit that keeps a file's size and time passed even without its protection.
  - The timing test failed online on Windows for `ea283b3`: one pause of the busy machine (49 ms, then 2,199 ms) read as slow code. A measurement above the mark is now taken again and the best of three counts. The mark is the same, and code that really is slow still fails.
- Nothing was removed and no pass mark changed. `joined.test.ts` is new. On Windows 9 tests are skipped, most of them about links, pipes or file modes; two are new: the named link and the git that fails.

## Open before phase 5

- **An edit that keeps size and time is not seen on Linux either, if it comes within the same second in which git last looked at the file.** Git 2.43 compares whole seconds. I found this now; it was so before.
- **Submodules, and code files that are not text,** are in the notes but not in the sentence for the person.
- **The abstract-class rule can be used to dodge the stop:** a class that merely names `ABC` turns unfinished code into a note.
- **From BUILD_3_4.md, unchanged:** nothing is refused while writing; without a host key an agent can close its task; deleting the whole records folder leaves no trace; a commit in another linked work tree is named as work left elsewhere; a rebase counts older commits of the branch again; an edit that keeps size and time is never seen on Windows.
- **Where this leaves the spec** (not edited): 4.7 and 9.2 (reference runs off), 8.2 and 9.1 (`once` and `always`, `findings-open` only for `always`), 9.3 (the new sentences), 9.6 (a git that fails is an error, not a plain folder).

Scripts and raw results: [raw/joined/](raw/joined/).
