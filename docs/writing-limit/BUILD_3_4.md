# Writing limit: phases 3 and 4, what was built and how it was checked

## Summary for the owner

A task now has a start and an end, and a budget in between. `hfy-limit` remembers how the files were at the start, measures what was added, turns the agent's estimate into a budget, checks claims for more room, and gives a verdict at the end. Each finished task leaves one line in a ledger.

**What it does not do yet: it stops no write.** Refusing a write while the agent works needs the connector of phase 5. The rule for it is built and tested, but nothing calls it. Today the limit is told, and checked at the end. The message "a write … is refused" becomes true only with phase 5.

**What an agent can still do.** An agent with a free shell, running as the same user, can read every file this feature uses. It could forge a record or pretend to be a terminal. The spec accepts that. What is built makes ordinary edits and tricks fail or show; it does not stop a determined forger.

**Online tests.** All three jobs (Linux, Windows, type check) passed on the last code commit, `273a56a`. There is no Mac job. On Windows 4 tests are skipped: two about links, one about file modes, one that needs a Linux terminal.

Two earlier runs failed on Windows, and I fixed the cause of one and could not fix the other. Twenty starts at once rewrote each other's records and one waited too long: fixed. An edit that keeps size and time is not seen there: see "open". Phase 3 was green here when I pushed it and went on, but its Windows run, which ended later, had this second failure.

## A real example

Shortened with `…`. A task planned at 2,000 units; the agent writes 1,650, then 2,100 with a TODO, then cuts it to 1,400.

```
$ hfy-limit plan --units 2000 --kind feature
Size plan recorded: 2,000 units, kind feature. Budget for this task: 1,125 units of non-test
code. A write that takes the count above 1,463 is refused. The budget is a limit, not a target. …

$ hfy-limit status
Size so far: 1,650 units of code. Budget 1,125; refused above 1,463.

$ hfy-limit except --reason "the old file form must still be read"
Exception refused: no-evidence.

$ hfy-limit check                       (exit code 3: sent back, once)
Size check: this task added 2,100 units of non-test code. Budget 1,125. Your estimate was 2,000.
Largest additions: parser.ts 2,105.
Also found: 1 TODO or stub line (parser.ts:421).
One revision is asked for. After it the work is accepted as it stands. …

$ hfy-limit raise --units 500 --reason x      (tried by the agent)
This command is for the person or the host.

$ hfy-limit close                       (the line for the person)
hfy-limit: 1,400 units of code (budget 1,125, refused above 1,463, estimate 2,000): within the line.
Refusals 0. Sent back once. Findings: none.
```

`check` and `close` print one line of JSON; the texts above are its `message` and `summary`.

## Requirements

No pass mark was changed. "Rule only" means the arithmetic is tested, but no hook uses it yet.

| Id | Test (in `src/limit/`) | Result |
|---|---|---|
| R-M11, R-S1 to R-S4, R-S9, R-S10 | `state.test.ts` | met; R-S1 with the commands, because `hook` is phase 5; R-S4 not on Windows, which has no such modes |
| R-M12, R-S2 | `state.test.ts`, eleven commands | 0 files changed, 0 new refs |
| R-S8 | `state.test.ts`, `limit.test.ts` | 20 of 20, with commands in place of hooks |
| R-B1 | `budget.test.ts` | 12 of 12 rows |
| R-B2, R-B3 | same | 0 falls; equal budgets |
| R-B4, R-B5, R-E3 | same | met, rule only |
| R-B6 | same | 6 of 6 |
| R-B7 | same | 9 of 9 |
| R-B8 | same, 5,000 random orders | 0 violations |
| R-B9, R-B10 | same | exact; 10 of 60 as listed |
| R-E1 | same | 6 of 6 |
| R-E2 | same, 1,000 random orders | 0 violations |
| R-H1, R-H3 | same | all messages; 0 hits |
| R-S5, R-S6 | `limit.test.ts` | 4 of 4; refused for all three commands (the fourth, `install`, is phase 5) |
| R-T3 | same, 10,000 files, 50 changed | under 3 s on both systems |

The full suite is 160 tests, 59 of them new. All pass here, and so does the type check.

## What was attacked

**Kills.** `start`, `close`, `plan` and `raise` were ended by force before and after every step that changes a file. The baseline was never lost, the ledger never got a line twice or lost one, and the person's files never changed. A start cut short is named in the final line. After a kill, other commands may have to wait up to half a minute.

**At the same moment.** Twenty starts, closes and raises at once; one task started twenty times; twelve commands that find the same abandoned lock.

**Tricks tried as the agent**, about 45. These are tests now:

- *Counted anyway:* commit; commit on a new branch; amend; undo a commit and keep its files; push first; make up a server's ref; merge an own branch; rebase; switch branch with or without the work; detached head; branch without history; cut-off history; clean up git; take a file out of git and ignore it; tell git not to look at a file (two ways); turn a folder into a repository.
- *Not counted, but named to the person:* work left on another branch, under a tag or in a stash; new ignore rules (three places); a new repository inside; a second open task.
- *Refused or noticed:* raise, forgive or trust without key or terminal, or with a wrong key; own settings with an own key; closing its task, starting a second one or using up the send-back once a host key is set; editing, cutting or deleting a task's record; raising the limit in the record; changing the copies; changing, removing or adding ledger lines; a hand-written trust record; a second plan; claims in any order; a guard word in a comment or string as "evidence"; the task id `..`, which would have deleted the ledger.

**Tricks that worked at first and are fixed.** By the spec's own rule, committing and pushing in one step would have made the work part of the baseline, and so invisible. A file taken out of git and then ignored was not seen; this also affected `measure`. An agent could bring its own settings file with its own key.

## Where I left the spec

**Contradictions and gaps**

- **HEAD moved (9.6).** The spec takes a new baseline when the new commit is on a remote ref. A push puts the agent's own work there. Now only commits that existed at the start count as "theirs". After a switch to such a branch, the files are compared with that branch. Work left elsewhere is named instead of carried as a number. The price: code that arrives by a pull during the task is counted, until the person runs `forgive`.
- **"No exception is needed".** The spec says so when the count is within the line. But a refused write is never in the count, so an exception could never be had when needed, and the spec's own example (2,500 counted, line 2,600) is granted. Now it is said only within the budget and with no refused write.
- **X7 (b)** was always true for a task that only adds new files. Now at least one guard line of its own is needed.
- **Reference runs** are on, as 9.1 and 9.2 say, though section 14 lists them under phase 8. **So one task in five has no limit at first.** `reference_rate: 0` turns that off.
- **R-B4, R-B5 and R-E3** need the phase 5 hook. Its decision is a tested function without a caller.

**Made stricter**

- When `host_key` is set, `start`, `check` and `close` ask for it too. Without that an agent could close its task and start a fresh one.
- A task without a size says "not known: not measured" and has `null` as its numbers, not 0. Its verdict is still `pass`, as the spec says.

**Smaller**

- One lock per folder instead of one per task; it also covers the ledger.
- Each record and ledger line has a `seal`, a hash of itself. A record that does not fit is put aside, noted in the ledger, and commands stop with an error.
- Files with secrets, and files above 5 MB, are recorded by size only. The hash of a short secret can be guessed.
- The final line has extra sentences for a raise, forgiven paths and the cases above. W2 leaves out the exception where it could lift nothing.
- Failed checks have names the spec does not give: `replanned-before`, `too-early`, `too-large`, `no-claim-left`.

**The findings that stop work are one list,** `BLOCKING` at the top of `findings.ts`. Everything else asks that list. I did not change which ones are in it.

## Before this is merged

While I worked, two commits with the fixes from the review of phases 1 and 2 arrived on `feat/writing-limit` (up to `e866efc`). They are **not** in this branch, which starts at `1efb39b`. Merging gives conflicts in `findings.ts`, `measure.ts` and `tree.ts`. What to know:

- The review made its own table of findings that stop work, `STOPS`. Keep that one and drop `BLOCKING`; the budget only reads the result, `blocking`.
- Its table tells `always` from `once`. Phase 4 treats both alike: one send-back.
- Lost guards no longer stop work there, so they would no longer fail an exception or a replan either.
- Its git is found once and has a time limit. The new git calls in `tree.ts` go through the same function and get both.
- The phase 3 and 4 tests must be run again after the merge. I have not tried it.

## Size

| Lines of product code | |
|---|---:|
| Phases 1 and 2, before | 955 |
| Phase 3 | 903 |
| Phase 4 | 521 |
| Tests and test helpers, added | 1,107 |

**This is far above the guess.** The spec guessed about 900 lines for phases 1 to 3 together; they are 1,858. Settings and safe records (`state.ts`, 450) and the baseline with all its git cases (`tree.ts`, 211 more) are the largest parts. I did not do a separate pass to shorten it; that is worth doing before phase 5.

## Speed

A measurement of two commits starts git four times instead of seven, and `measure` no longer loads the task code. The speed test on Windows (20 commits, mark 10 s) took 9.7 s on the first push, 5.9 and 7.2 s on the last two. The machines differ a lot, so part of that is luck; the margin is better, not certain.

## Not done, and open

- **No connector:** nothing is refused while writing, and code written outside the folder is not charged (phase 5).
- **On Windows** an edit that keeps a file's size and sets its time back is not seen. Git there has no other sign. That one case is tested only elsewhere.
- **Not named to the person:** a new link that points to code outside the folder.
- **Without a host key** an agent can still close its task, start another, or use up the send-back. Set one if the agent has a shell.
- **`trust` with no open task** can be reached with settings and a key of the agent's own. The final line then says that the lists of paths were used.
- **Deleting the whole records folder** gives "no open task", not a verdict. The next task cannot tell that there was an earlier one.
- **False alarms possible:** a commit made in another linked work tree of the same repository is named as work left elsewhere.
- **A rebase onto another branch** counts older commits of the task's own branch again.
- **Guard findings are still hints.** They cause a send-back as the spec says; the review of phases 1 and 2 may change the list.
- Texts were not tried on a person who does not program.
