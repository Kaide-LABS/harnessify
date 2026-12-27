# Whole jobs with and without the search: rules, fixed before the first counted run

**Question:** does the search (`hfy find` in Claude Code, scout on Haiku) make whole jobs cheaper without making them worse?

- **Version:** main `fe5e295`, installed as in docs/INSTALL.md (`npm install -g` from the address there; source compared, the same). Claude Code 2.1.358, `claude-opus-5-6`, effort medium. Nothing under `src` is changed.
- **Six jobs**, each with and without the search, twice: 24 runs. `jobs/<job>/request.txt` is all that the model is told.

| job | project (start) | kind | check, hidden from the model |
|---|---|---|---|
| kanban | Vikunja, before `b8dbe3e` (17 Dec 2026), Go, 2,700 files | fault | the authors' own test, and the old tests around it |
| logfile | beets, before `7a2af94` (15 Nov 2026), Python, 580 files | fault | 6 tests of my own, and the old ones |
| skipverify | Woodpecker, before `1062504` (30 Nov 2026), Go, 1,760 files | small feature, 3 files | sign-in, renewal and a further call against a server with its own certificate, with and without the setting; the variable |
| calendar | Mealie, before `d36a043` (30 Oct 2026), Python and Vue, 1,730 files | small feature, 2 to 3 files | calls of the address with good and wrong values |
| brackets | Dagu, before `875397c16` (23 Dec 2026), Go, 8,850 files | one change in many places | one test for each of the seven places, and old tests |
| lease | beads `77c3e76` (26 Dec 2026), Go, 6,000 files | question | eight facts; right with seven, and no file changed |

- All starts are from late October to December 2026: these changes are newer than what the model learned (calendar is at the edge). beads (begun October 2025) and Dagu are little known. On none of the six the search was tuned.
- **Each check was tried** with a right solution (the authors' patch, `right.patch`; made-up answers for the question) and a wrong one (the untouched project; for brackets also each of the seven places left alone, one at a time: each is found).
- **Both sides the same:** a new copy with one commit and no history, an empty home, the same tools allowed, the same request, no way to the internet but the model service, build caches as at the start for each run. A run cannot see this repository, the checks or other runs. The only difference: `hfy on search`, `hfy scout on --yes`, and one plain question that builds the index before the clock starts (its time is reported apart).
- **Scout:** `hfy scout on` refuses in the shell of an AI. The owner allowed it for this test. It is called as the repository's own tests do it (`src/setup/testkit.ts`): with `--yes`, in an environment without the variables of an AI tool. The guard is not changed.
- **Order:** both runs of a pair side by side, four seconds apart; which side starts first changes from pair to pair and is turned round in round 2. All jobs once, then all jobs again. Checks run after both have ended.

## Cost

- What Claude Code reports, plus what hfy's own log says the scout cost.
- **Caches of the service:** the first request of a conversation can read what an earlier run stored, by luck of the order. So in the main figure what the *first* request of each conversation read is priced as if it had to be stored ($5 instead of $0.20 a million), for both sides. The figure as paid stands beside it. Storing is for five minutes in both sides; the same for an hour is reckoned.
- **Main figure: dollars per job done right** = all dollars of a side / its right runs. Range: 10,000 draws of six jobs, all runs of a job together.

## Marks

- `SAVES`: at least 15% cheaper and not fewer jobs right. `COSTS MORE`: at least 5% dearer. Otherwise `UNCLEAR`. By the figure itself, not by the range.
- Beside it: does Claude use the search without being told; own searches (Grep, Glob, search commands in the shell) after the first answer of the search: at most three is good.

## Where the money goes

Each token of a conversation is charged to what brought it: the start (prompt, tools, project notes, text of the plugin), answers of the search, own searches, files read, commands, changes, the model's own words. It pays once for being stored and again in every later request. What the model writes is split by the letters of its calls; thinking is what the records call thinking. A result of a tool gets its share by its length.

## Money and repeats

- Hard stop $8 for everything, trial included. Before a pair: spent + twice the dearest run so far must be at most $8, else it stops. One run may spend at most $0.90.
- If the money ends early, only whole pairs count. If it is clear after the first pairs that 24 do not fit, whole jobs are left out, for both sides, and it is said.
- A run is repeated only if the service itself failed (not because of a result), and then both sides; the money of both counts.
- After the first counted run nothing here changes. If the runner is broken, it is repaired and named.

## Added after the first pair (kanban, round 1: $0.26 and $0.54), before the second

- **24 runs do not fit** (about $10 at the price of this pair). So whole jobs are left out, not runs of one side. Order now: kanban, calendar, lease, brackets (one of each kind) in round 1, the same four in round 2; then `logfile` twice, then `skipverify` twice, as far as the money goes. A job that could not be done twice by both sides is not counted. This was chosen by kind, not by result.
- **Runner repaired before any counted run:** the sign-in did not work with my first set of variables; now those of the session go along as in the earlier paid jobs, without names of persons and sessions. The first trial pair got no answer from a model ($0), the second one worked.

## Added after round 1 (four pairs, $4.74 with the trial), before round 2

- `brackets` is much dearer than the others: up to $1.14 a run, as one run passed its limit of $0.90 with its last request. Two such runs must now fit before a pair may start side by side. If they do not, the two runs of a pair are done one after the other, each start checked against the dearest run so far. Two runs of `brackets` more will most likely not fit. It is then not in the main figure, by the rule above; the figure with its one round counted is given beside it, whatever it says.

## Added after the usage limit struck (27 Dec 2026, 00:06 UTC), before the repeats

- `calendar` 2 and `lease` 2 got no answer from the model on either side ("You've hit your 5-hour limit", $0). The service itself failed, so both sides are repeated. The four records are kept as `runs/service-failed-*` and are not read by `score.mjs`; their money ($0) stays in the ledger.
- A new session went on. The projects, tools and caches were prepared again from the same commits (one commit, no history), hfy from `fe5e295` (`main` has moved since), the same Claude Code 2.1.358. Only `calendar` and `lease` were prepared: at $5.42 spent and $1.14 for the dearest run, no more than these two pairs can fit. The free `dry` way and the checks were tried again: the authors' patch is right, the untouched project wrong; the answers of round 1 right, the made-up wrong ones wrong.
- **`kanban` 2 was cut off as well**, seen only after `calendar` 2 and `lease` 2 had been repeated: without the search the last record is "You've hit your 5-hour limit" in place of an answer (`failedCall` true, $0.42 spent, repair already made and right). By the rule above it does not count, on neither side (`runs/service-failed-run-kanban-2-*`), and both would be repeated. That no longer fits: $7.04 spent and $1.14 for the dearest run make $8.18. So `kanban` has one round and is left out of the main figure like `brackets`. Had it been seen first, the money would have ended after `kanban` and `calendar` instead: two jobs either way. The figures with it are given beside.
- `lease` 2 was run one side after the other, as two of the dearest runs no longer fitted side by side (rule added after round 1).
