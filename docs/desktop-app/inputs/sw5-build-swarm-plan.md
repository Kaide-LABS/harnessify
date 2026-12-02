> build · claude-opus-5-5
# SW5 plan: building parts of a phase at the same time

## In plain words

Today OSA builds each phase in order: builder 1, then builder 2, then a reviewer. SW5 would let two builders (later three) work at once. Each would have its own copy of the project and its own record of its turns. OSA would then join their work, run the tests once and have one independent reviewer check the joined result. The setting stays off until a cheap test task passes on Claude Haiku and a side-by-side trial shows it is faster without missing more defects.

**How big this is:** large. It is about as much work as SW1 and SW2 together, roughly 2,500 to 3,500 lines including tests, in 11 steps. The riskiest piece is how continuity is checked when the reviewer follows two builders instead of one.

## 1. The NO-GO reasons, checked against today's code

| Reason | Still true? | What it needs |
|---|---|---|
| The turn ledger has no "part" field, and resume assumes one turn sequence per phase | **Yes.** `turn-ledger.ts:42-70` has no part field, entries are keyed by phase run and turn (`:171-172`), `turn-resume.ts:315-317` picks the newest phase run, and `build-resume.ts:194` plans one phase | Give each part its own phase run id, add an optional `part` field, and make resume run once per part |
| Handoff paths have no part dimension | **Yes**, `paths.ts:80-90` | Not needed if each part has its own run id and its own worktree |
| The cut-off commit rule breaks when parts share one branch history | **Yes** for a shared branch (`cut-off-work.ts:58-111`) | Each part gets its own branch (`worktree.ts:158`). Run `assessCutOffWork` against the part's worktree and it works unchanged |
| The stall monitor cannot tell which part a process belongs to | **Mostly no longer true.** There is one monitor per turn (`turn.ts:255`), the process check follows that turn's process id (`activity.ts:262-271`), and the session-log check uses the turn's folder (`:206-212`) | One test only |
| Continuity needs a new comparison base | **Yes.** `verifyContinuation` compares a turn with exactly one earlier record (`continuity.ts:211`, `run-loop.ts:1348`) | A "combine record" written by OSA (step 6) |
| Without per-part resume, the only fallback is restarting from the start, which is forbidden | **Yes**, until the first item is done | — |

**Also still missing:**
- The install step is never run (`osa-config.ts:344`), so builders have no `node_modules` inside a worktree.
- The worktree registry is keyed by part name only and refuses to reuse a name (`worktree-registry.ts:19,78`, `worktree.ts:152`), so part names must include the phase.
- Specs list each part's files as free text (`spec.ts:103`), and only Part A and Part B exist (`prompt.ts:70`).
- `maxParts` is capped at 2 (`osa-config.ts:341`).
- There is no cancel signal: `pipeline.ts:620` creates the scheduler without one.
- The token cap is only checked before a new turn starts (`run-loop.ts:833`).

## 2. Design

- **Per part:** a worktree on branch `osa/<run>/p<phase>-<part>`, its own `phase_run_id`, and a fresh `RunConfig` whose `repo_dir` is the worktree. Only builder slots run there, with no suite gate and no reviewer. Hard resets, the ledger and handoffs therefore stay inside that part. The ledger file name is unchanged (`ledger_run_id` = the OSA run). The main `.osa/runs/<id>/parts.json` keeps an index of the parts.
- **Resume:** for each part, read its ledger against its own worktree and branch. Finished parts are reused and only the cut-off part reopens at its exact turn. If a part's position cannot be proven, the run stops for the person.
- **Combining:** first compare each part's actual changed files (`changedPaths`) with its declared files and check that no two parts overlap. Then run `git merge --no-ff --no-commit` in the declared order. On a conflict or overlap: `merge --abort`, keep every part, stop. Nothing is rebuilt.
- **Combine record:** OSA writes a handoff record for the merge commit. It lists the union of what the parts wrote, and every attested hash is re-checked against the merge commit.
- **Suite:** `gate.verify` runs once on the merge commit in the main folder. A failure gets the existing single fix turn, on the combined branch.
- **Review:** one reviewer on the main folder. It sees the diff from the base to the merge, and its earlier record is the combine record.
- **Token cap:** checked before every part turn. Up to N turns already running may go over the cap; this is reported. The run stops halted and can be resumed.
- **Cancel:** one abort signal for the run. It stops waiting turns and kills running provider processes the same way as a stall. Turns are marked `stopped` and everything is kept.
- **Provider hits its limit:** the existing per-slot fallback works per part run (`run-loop.ts:1276`).
- **Fitting with the limit-handover branch:** SW5 lands after it. The part runner must call the same attempt function so it inherits the handover. The takeover note must name the part and its worktree. Reviewer and fix fallback apply only to the combined review and fix turns. I could not see that branch in this checkout.

## 3. When parts may run at the same time

All of these must hold:
- the setting is on and the gate has been passed;
- the pool has at least 2 free slots;
- every part declares its files in a form OSA can read;
- the declared file sets don't overlap, and no part touches shared files (manifests, lockfiles);
- the repository has no submodules (`worktree.ts:150`);
- the worktree root passes its check;
- the phase did not already start sequentially;
- it is not a light run.

If any check fails, the phase builds sequentially as it does today, with one warning giving the reason. If a check fails after the parts are built (overlap, or files outside a part's declared set), OSA stops and keeps everything. It never falls back to restarting.

## 4. The gate and the comparison test

- **Gate:** a fixed fixture repository with a spec in two parts: Part A adds `src/slug.ts` and its test, Part B adds `src/clamp.ts` and its test. All seats run on Haiku with real providers. It must pass 3 out of 3 runs: both parts built, combined without conflict, suite green, review passed, every continuity check CONTINUED, nobody steps in. A second gate run kills one part partway through and must resume it at its exact turn.
- **Comparison:** 5 tasks, two of them with planted defects and a hidden checker, each run 3 times sequential and 3 times parallel. Measured: wall time, tokens, defects caught.
- **Pass bar:** median wall time at most 75% of sequential, tokens at most 120%, and **zero extra missed defects**.

## 5. Build steps (all tested with fake providers)

1. Part names that include the phase, plus `parts.json` → `parts-index.test.ts`
2. Read declared files and the overlap rules from the spec → `part-split.test.ts`
3. Optional `part` field in the ledger, and per-part resume planning → `turn-resume-parts.test.ts` **(high risk)**
4. Part runner: one `runDispatch` per worktree, builder slots only → `parts-run.test.ts` **(high risk)**
5. Actual-versus-declared file check and merge with abort → `parts-combine.test.ts`
6. The combine record and its continuity checks → `combine-record.test.ts` **(highest risk)**
7. Single suite run and single review of the combined diff → `parts-review.test.ts`
8. Cancel signal, token cap and limit fallback per part → `parts-limits.test.ts`
9. Install step runner → `install-command.test.ts`
10. Pipeline wiring behind the setting, plus a test that output is byte-identical when off → `parallel-pipeline.test.ts`
11. Gate and comparison harness → `evals/sw5/`

## 6. What must not change

- The sequential path, and what happens when the setting is off (its warning stays at `pipeline.ts:636`).
- Checks C1 to C5, commit-neutrality checks and hash attestation.
- Exact-turn resume, and the rule against restarting a part from its starting commit.
- Worktree removal: no `--force`, `branch -d`, links never followed.
- An independent reviewer.
- The ledger keeps reading old files.

## 7. Decisions for you

1. **Where each part's turn records live:** inside its worktree, copied to the main `.osa` before the worktree is removed (git deletes ignored files on removal), or in the main `.osa` only. *Recommended: worktree plus copy.*
2. **Who changes the spec format to add file lists and a Part C:** the spec-swarm work owns `spec.ts`. *Recommended: ask that work to add a `Files:` line to each part.*
3. **What happens on overlap or conflict:** stop and keep everything. *Recommended: yes, no automatic retry.*
4. **When to run the install step:** once per worktree. *Recommended: yes, and its cost counts in the comparison.*
5. **Allowing 3 parts:** only after 2 parts pass the gate and the comparison. *Recommended: raise `maxParts` to 3 then.*
6. **Pass bar:** 75% of sequential time, 120% of tokens, zero extra missed defects. *Recommended: accept.*
7. **Order of work:** land the limit-handover branch first, then SW5. *Recommended: yes.*

## 8. Wiring contract for step 10 (from the step 6 review, 2026-12-01)
- The combine record is stored OUTSIDE every phase handoff folder: `.osa/runs/<osaRunId>/combine/phase-<N>.json` plus a `.sha256` sidecar; part record copies go to `.osa/runs/<osaRunId>/parts/<part>/handoff/<phase>/`. Step14, acceptance and turn-resume must not see them (they read phase handoff folders and would count a combine record as an extra executor turn, or resume a whole phase from one part).
- Attestations come from git (each part's `diff --raw --no-renames base..tip`, hashed at the part tip), not from the agents' own `artifacts_written` lists, which are incomplete in real runs (lockfiles, later fix turns, deletions).
- `run-loop` must take the combine record only as a `VerifiedCombineRecord` (from `sealCombineSeed`), must refuse a reviewer-first plan that has none, and must call `sealCombineSeed` again on resume. Without this, a missing seed passes the reviewer with no continuity check.
- `step14` must take its base from the combine record explicitly when a phase was built in parts.
