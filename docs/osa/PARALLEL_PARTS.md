# Parallel parts: design note and go/no-go

Status: design only. Phase 6 builds the safe foundation (the `build.parallel` config, part worktrees and their registry, junction-safe removal). Nothing in this version runs parts at the same time: the sequential build is the only path that builds code. The decision in section 4 gates whether Phase 7 builds parallel execution at all.

The git behaviour described below is taken from the official git documentation for `git worktree`, `git merge` and `git cherry-pick`. The research report that first raised these questions is untrusted input; this note does not rely on its claims about git versions, lock and prune advice, Windows environment-key ordering or detached console behaviour, because those were contradicted or not confirmed.

## 1. Worktrees versus per-part clones

Each part of a phase could build in a `git worktree` of the main repository or in its own clone.

| Concern | Worktrees (chosen) | Per-part clones |
|---|---|---|
| Setup cost | One `git worktree add` from a recorded commit. No object copy. | A full or local clone per part, then a checkout. Slower, and a clone has its own refs that must be synchronised. |
| Disk use | Shares the object store with the main tree. Each part adds only its working files. | A whole object store per part. Larger on a medium repository. |
| Shared object store and locking | One object store. Concurrent `git` commands on the same repository must be serialised by git's own index and ref locks. Harnessify's run lock already prevents two Harnessify processes on one run. | No shared locks, but integration needs fetches between clones, which is another moving part. |
| Windows | Long paths are the main risk; the root is kept short and recorded, and a warning is given above 60 characters. Junctions are created by nothing in Harnessify. | Same long-path risk, and every clone is a separate tree to clean up. |
| Cleanup risk | Removal goes through `src/verify/worktree.ts`: links are removed with `unlink` or `rmdir` only, then `git worktree remove` without `--force`, then `git branch -d`. A junction pointing outside the tree is never followed (sentinel test, AC32). | Removal is an ordinary directory delete, which is exactly the risk section 3 forbids for a junction or symlink. |
| Continuity and git verification | Every part commit is an ordinary commit on a branch of the same repository, so the existing continuity check (C1 to C5), neutral-commit check and `changedPaths` apply unchanged. | Verification must also be run against the clone's own history and then re-established after integration. |

**Choice: worktrees.** They keep every part commit in the same object store and the same ref namespace that the existing verification reads, they need no fetch step, and their cleanup can be made provably non-recursive for links. Per-part clones were considered fairly: they isolate `.git` state completely, which would help if git locking were ever the bottleneck. That has not been measured, and the cost is a second integration path. This choice is recorded as the deferred architecture alternative 3 in `context.md`.

## 2. Integration method

When parts are built, their commits must be brought onto the phase branch in a fixed part order, chosen when the parts are declared, not by who finished first.

**Choice: merge.** Each part branch is merged into the phase branch with `git merge --no-ff --no-commit`, one part at a time, in the declared order. Reasons, from the official `git merge` documentation:

- `--no-commit` lets Harnessify inspect the result before anything is committed. A conflict leaves the index unmerged; Harnessify then runs `git merge --abort`, which restores the phase branch to its state before that merge.
- A merge keeps each part's commits unchanged, with their ids. The continuity, neutral-commit and attestation checks name those commit ids, so they keep holding for the part's own history.

**Rejected: cherry-pick.** The official `git cherry-pick` documentation describes that picking a commit creates a new commit with a new id, and that `--abort` and `--continue` are needed for a conflict. Each pick would therefore rewrite the ids that per-part continuity and attestation were recorded against, and a multi-commit part would need one pick per commit. That weakens verification, so it is not used for integration. Cherry-pick remains available for a single-commit repair but is not part of the integration path.

**Conflict handling.** A conflict is detected from the non-zero exit status of the merge and from the unmerged index. Harnessify runs `git merge --abort`, leaves the part branches and worktrees as they were, records each as `kept` with the reason, and stops the run for the person. Nothing is discarded, and no part is re-built automatically.

## 3. Failure handling

| Case | What Harnessify records | What it keeps | What it tells the person | How the run carries on |
|---|---|---|---|---|
| Merge conflict | The integration attempt, the conflicting paths, and each part worktree as `kept` with the reason. | Every part branch and worktree; the phase branch is restored by `git merge --abort`. | The conflicting paths and which parts they came from. | Stops. A carry-on re-runs integration from the recorded part commits, after the person has resolved the overlap. |
| Failed part (a part's own build or review fails) | The part's turn ledger, its failure, and its entry as `kept`. | The failed part's commits and uncommitted files; the other parts' commits. | The part, its failure and where its work is. | Stops the phase. A carry-on resumes the failed part at the turn that did not finish, through its own ledger, and does not restart the part from its starting commit. |
| Stall | The stalled turn as `stopped` in the ledger, with the last sign of life. | Everything the turn wrote, and the commits made before the stall. | The stall message, with the part name. | The stall monitor kills only that part's provider tree. The run stops resumable at that turn. |
| Cancel | Each part's state at cancel time; no entry is removed. | All commits and uncommitted work of every part. | That the parts were stopped and what is kept where. | Nothing is reset. A later carry-on picks up the recorded state, as the sequential build does. |
| Crash and resume | `intended` entries from before the crash, reconciled against `git worktree list` by `reconcileWorktrees`. A worktree under the root that is not recorded is reported, never deleted. | Every worktree and branch that can exist. | The reconcile findings, before anything else runs. | Resume reads the recorded root and entries. A part whose exact turn cannot be proven from its ledger stops the run for the person; it is never restarted from its starting commit. |

Across all rows: no commit or uncommitted change is deleted, no worktree is removed without the checks in `src/verify/worktree.ts` (uncommitted changes refused, unintegrated commits refused, links removed without recursion, `git worktree remove` without `--force`, `git branch -d` not `-D`), and every worktree Harnessify creates is recorded before it exists.

## 4. Per-part exact-turn resume

Parallel execution must give each part the same exact-turn resume a sequential phase has: a per-part ledger keyed by phase run id and part; per-part continuity (C1 to C5), attestation and handoff paths; and a stall monitor per part.

What exists today: the turn ledger (`build-turns.json`) and `turn-resume.ts` are keyed by one Harnessify run and one phase at a time. A resumed phase is identified by `planTurnResumeFromLedger`, which assumes a single cut-off turn for the phase. Handoff paths are `handoffPath(repo, phaseRunId, phase, turnIndex, role, provider)`, with no part dimension.

What would have to change for GO: the ledger entries and the resume planner would need a part key; the handoff path would need a part dimension; continuity would have to compare each part's turns with that part's own previous turn, not the phase's; the cut-off commit reconciliation (`cut-off-work.ts`) would have to find the right part's commits when several parts share one HEAD history; and the stall monitor would have to attribute each provider tree to its part.

None of this is designed or tested yet. Shared HEAD history is the main obstacle: with two parts in flight, the sequential rule "the commits since the turn first started are the turn's own" can no longer be shown from the ledger alone, because both parts' commits interleave on the same branch unless each part has its own branch, and then integration (section 2) is needed before the reviewer sees one diff. That is exactly the proof Harnessify cannot yet give for the sequential path's guarantee.

Decision: NO-GO

Reasons:
- Per-part exact-turn resume cannot be shown to hold as strongly as for a sequential phase: the ledger, the resume planner, handoff paths, the cut-off commit rule and the stall monitor all assume one turn sequence per phase.
- Continuity and attestation for a part would need a new comparison base, which is an untested change to the checks the PRD says must not be weakened.
- Until a per-part ledger and resume are designed and tested, a restart from the starting commit would be the only fallback, and the PRD forbids it.

Consequence: Phase 7 only hardens the sequential fallback. `build.parallel.enabled: true` keeps adding its warning and builds sequentially.

## 5. Declared-versus-actual files and overlap

Each part declares the files it expects to touch, from the phase spec. After a part finishes, Harnessify reads the files it actually changed with `changedPaths(repoDir, baseSha, headSha)`, the same deterministic read the light-run risky-area check uses.

Automatic integration is refused when either holds:

- two parts' actual file sets overlap, because the second merge would then depend on the first part's text and the reviewer would not see either part as it was built; or
- a part's actual file set goes outside its declared set, because the declaration was the basis for the part's independence.

In both cases the run stops for the person, the parts stay as they are, and nothing is integrated. These are the checks Phase 7 must test (AC30), and they are the reason a part can never widen its own scope silently.

## 6. What Phase 7 builds

If the decision in section 4 were GO, Phase 7 would build parts running concurrently with a per-part ledger, continuity, attestation and resume, the declared-versus-actual and overlap checks of section 5, integration by merge as in section 2, one full-suite run on the integrated commit, one independent review of the combined result, and the failure handling of section 3 with tests for each row. Phase 7 would also need the `installCommand` runner that Phase 6 validates but does not run.

Because the decision is NO-GO, Phase 7 does only the following: harden the sequential fallback, keep `build.parallel.enabled: true` as a warning-and-sequential setting, and leave the parallel path unbuilt. Parallel execution can be reconsidered in a later phase once a per-part ledger and resume are designed and measured.

Status after Phase 7: not built; the sequential fallback is tested (see DEFAULT_CHANGES.md Phase 7).
