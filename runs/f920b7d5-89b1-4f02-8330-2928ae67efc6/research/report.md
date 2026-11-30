# Research report -- Making an AI build orchestrator faster through deterministic per-commit test verification, risk-based process sizing, shorter specs and safe parallel git-worktree execution

Generated 2026-11-30T00:21:56.490Z by OSA. Researched by claude-code using its built-in web search. Time range: last 3 years.
Values marked [uncertain] could not be verified from a source the agent opened; they are repeated under *Open uncertainties*.

## Findings

### Official documentation: git worktree
*Find the OFFICIAL documentation for "git worktree": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years.*

git worktree is the official Git mechanism for multiple linked working trees sharing one repository. The build can use `git worktree add` with explicit paths and `-b`/`--detach`, `git worktree list --porcelain -z`, `lock`/`unlock`, `remove`, `prune` and `repair`. The official page says git refuses to check out one branch in two worktrees, and that multiple checkouts of a superproject with submodules are experimental and not recommended. Cleanup of junctions and symlinks is not covered by the official docs, so the build has to handle that itself.

**Key findings**
- Latest stable Git is 2.56.1, released 2026-10-26, per the git-scm.com homepage. The git-worktree docs page states it was last updated in 2.56.0.
- Synopsis: git worktree add [-f] [--detach] [--checkout] [--lock [--reason <string>]] [--orphan] [(-b | -B) <new-branch>] <path> [<commit-ish>]; list [-v | --porcelain [-z]]; lock [--reason <string>] <worktree>; move <worktree> <new-path>; prune [-n] [-v] [--expire <expire>]; remove [-f] <worktree>; repair [<path>...]; unlock <worktree>.
- Branch restriction, quoted: 'By default, add refuses to create a new worktree when <commit-ish> is a branch name and is already checked out by another worktree, or if <path> is already assigned to some worktree but is missing (for instance, if <path> was deleted manually). This option overrides these safeguards.' The override is -f/--force.
- Lock semantics: a locked worktree's administrative files are not pruned automatically, and it cannot be moved or deleted. remove refuses an unclean worktree unless --force is used; removing a locked worktree needs --force twice.
- Manual deletion: if a working tree is deleted without git worktree remove, its administrative files in $GIT_DIR/worktrees are removed eventually via gc.worktreePruneExpire, or immediately by running git worktree prune. The docs say to use 'git worktree remove' next time.
- Manual relocation: after moving a linked worktree by hand, the gitdir file must be updated, or git worktree repair run. repair is described as reestablishing links when the main worktree or bare repository has moved.
- Submodules: the docs say the main or linked worktrees containing submodules cannot be moved with this command. They also say 'Multiple checkout in general is still experimental, and the support for submodules is incomplete. It is NOT recommended to make multiple checkouts of a superproject.'
- Config: worktree.guessRemote (used by add when no branch is given and neither -b, -B nor --detach is used) and worktree.useRelativePaths (default false; links worktrees with relative paths) are both documented on the git-worktree page. The git version that introduced useRelativePaths was not confirmed from a source I opened, so it is marked [uncertain]. The git-config entries for these keys and for gc.worktreePruneExpire could not be read from the fetched page.
- The official docs say nothing about Windows junctions or symlinks inside worktrees, or about recursive deletion. Deleting a worktree directory outside git is documented as a problem to fix with prune, not as a safe path.

**Recommendations**
- Create worktrees only with git worktree add, using explicit short paths outside the main tree, and use -b with a unique branch name per part or --detach, so no branch is checked out twice.
- Do not use add -f/--force in the build. The override exists to bypass the single-checkout safeguard, and that safeguard protects the parallel-part design.
- Remove worktrees with git worktree remove (no --force) after confirming the tree is clean. Use lock --reason on any worktree that holds an in-flight part, so prune and remove cannot delete its administrative files during a crash or resume.
- Run git worktree prune and repair during startup or resume and record the output in the run record. This keeps the administrative state consistent with what is on disk.
- Build OSA's own cleanup so it never deletes recursively through a junction or symlink. Use git worktree remove for the git-managed part, and handle any remaining directory removal with a check that refuses to follow reparse points (criterion 32). The official docs do not cover this.
- Refuse parallel parts in any repository with submodules, since the official docs describe multi-checkout of superprojects as experimental and not recommended. Keep parallel mode off by default (criterion 28).
- Read worktree list --porcelain -z (fields: worktree, HEAD, branch, detached, locked, prunable) to verify each worktree before integration. Do not parse the human-readable output.

**current version:** 2.56.1 (latest stable per git-scm.com, released 2026-10-26)

**api surface**
- git worktree add [-f] [--detach] [--checkout|--no-checkout] [--lock [--reason <string>]] [--orphan] [-b|-B <new-branch>] <path> [<commit-ish>]
- git worktree list [-v | --porcelain [-z]]
- git worktree lock [--reason <string>] <worktree>
- git worktree unlock <worktree>
- git worktree remove [-f] <worktree> (double -f for locked worktrees)
- git worktree prune [-n] [-v] [--expire <expire>]
- git worktree repair [<path>...]
- git worktree move <worktree> <new-path> (not needed for this build)
- config: worktree.guessRemote, worktree.useRelativePaths [uncertain: introduced in git 2.48]
- config: gc.worktreePruneExpire (automatic prune of worktrees deleted outside git)

**pitfalls**
- A branch can be checked out in only one worktree; add refuses unless -f is used. Use -b or --detach for each part.
- A worktree deleted by hand leaves administrative files until git worktree prune runs or gc.worktreePruneExpire expires them.
- A locked worktree cannot be moved, deleted or pruned, and removing it needs --force twice. Locks also block automatic pruning, so a crashed run that leaves a lock behind needs an explicit unlock on resume.
- Moving a worktree or the main repository by hand breaks the links; use git worktree repair or edit the gitdir files.
- Submodules: worktrees containing submodules cannot be moved with git worktree move, and multiple checkout of a superproject is experimental and not recommended.
- Official docs do not cover Windows junctions, symlinks or recursive deletion inside a worktree. [uncertain: no official guidance found; the build must enforce this itself]
- Within the research window, the notable worktree-related items I could confirm are the documented add/remove/lock/prune behaviour above. I did not confirm specific breaking changes in 2023-2026 from the release notes, so none are listed as breaking. [uncertain: release-note directory returned 404 and was not read]

*As of: git-scm.com as read in 2026-11: latest stable Git 2.56.1 (2026-10-26); git-worktree docs page last updated in 2.56.0*

**Sources**
- [git-worktree Documentation](https://git-scm.com/docs/git-worktree) (official-docs) -- "By default, add refuses to create a new worktree when <commit-ish> is a branch name and is already checked out by another worktree, or if <path> is already assigned to some worktree but is missing (for instance, if <path> was deleted manually). This option overrides these safeguards."
- [Git (official site, latest version)](https://git-scm.com/) (official-docs) -- "Version: 2.56.1 Release Date: 2026-10-26"
- [git-config Documentation](https://git-scm.com/docs/git-config) (official-docs) -- "Page header indicates git-config version 2.56.1 (last updated 2026-10-23); the worktree.* and gc.worktreePruneExpire entries were not present in the fetched excerpt."


### Official documentation: git merge
*Find the OFFICIAL documentation for "git merge": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years.*

Git merge is a stable core command, and the current manual reports git 2.54.0. This build should use git merge only for the integration step of safe parallel worktrees: pin the strategy, choose fast-forward behaviour explicitly, and avoid autostash and silent hook bypass. The last three years of official release notes and the breaking-changes list show no change that alters merge semantics in a way this build must work around. Some release dates are not stated in the sources I opened.

**Key findings**
- Current stable: the git-merge manual page (git-scm.com/docs/git-merge) reports it corresponds to git 2.54.0, last updated 2026-04-20.
- git-merge synopsis as read: git merge [-n] [--stat] [--compact-summary] [--no-commit] [--squash] [--[no-]edit] [--no-verify] [-s <strategy>] [-X <strategy-option>] [-S[<keyid>]] [--[no-]allow-unrelated-histories] [--[no-]rerere-autoupdate] [-m <msg>] [-F <file>] [--into-name <branch>] [<commit>...]; and git merge (--continue | --abort | --quit).
- Fast-forward control: --ff is the default; --no-ff always creates a merge commit; --ff-only refuses and exits non-zero if a fast-forward is not possible. Config equivalents: merge.ff set to false or only.
- --no-commit stops before the merge commit; --squash updates the working tree and index 'as if a real merge happened' but does not move HEAD or record MERGE_HEAD, so --continue is not available for that case.
- Conflicts: git merge reports non-zero exit status when it cannot resolve automatically; the manual does not document distinct exit codes, so callers should check repository state (MERGE_HEAD, git status) rather than rely on a specific code.
- --abort: 'Abort the current conflict resolution process, and try to reconstruct the pre-merge state. If an autostash entry is present, apply it to the worktree.' --quit: 'Forget about the current merge in progress. Leave the index and the working tree as-is.'
- Strategies: without -s, the built-in list is ort when merging a single head and octopus otherwise. -s can be repeated to set the try order; -X passes strategy-specific options.
- Autostash: --autostash creates a temporary stash recorded in MERGE_AUTOSTASH and reapplies it after the operation; config merge.autoStash can enable it by default and is overridden by --no-autostash.
- Hooks: the pre-merge-commit hook runs after a successful merge and before the commit message is produced; it is bypassed by --no-verify, as is commit-msg. If the merge conflicts, pre-merge-commit does not run and pre-commit runs when the resolved result is committed.
- Release notes 2.45.0 (raw file in git/git Documentation/RelNotes): conflict advice can be squelched via advice.mergeConflict; git log --merge now pays attention to CHERRY_PICK_HEAD and other *_HEAD pseudorefs. Behaviour-level changes only, no removed options.
- Release notes 2.46.0: the ort backend fixed a crash when an inner merge was killed; 'When git merge sees that the index cannot be refreshed ... it died but after writing MERGE_HEAD etc. files' was corrected so failure no longer leaves useless state files.
- Release notes 2.54.0: merge-ours gained sparse-checkout support; merge-file now reads configuration when run outside a repository; merge-file --object-id in a linked worktree no longer hits a BUG. No default-behaviour change to git merge found in the summary.
- Breaking-changes list (Documentation/BreakingChanges.adoc) plans Git 3.0 changes (SHA-256 default, reftable, default branch naming, Rust requirement, safe bare-repo handling, removal of legacy features); none is listed as affecting git merge, merge.ff, merge strategies, or the merge hooks.

**Recommendations**
- Use explicit flags for integration merges: --no-ff or --ff-only as chosen by the design, --no-edit or -m so no editor opens, and -s ort so strategy selection does not depend on the user's config.
- Pass --no-autostash explicitly (or pin merge.autoStash) so user config cannot stash and reapply uncommitted work during integration; the build must preserve uncommitted work.
- Detect a conflicted state by checking MERGE_HEAD and git status, not by matching a specific non-zero exit code, since the manual documents only non-zero.
- Use --abort to return to the pre-merge state after a conflict and --quit only when deliberately leaving the index and working tree as-is; do not rely on --squash when a commit or MERGE_HEAD is needed.
- Do not pass --no-verify silently. If hooks must be skipped for determinism, make that a visible, recorded choice; otherwise let pre-merge-commit and commit-msg run.
- Record the git version (git --version) in the measurement record so merge behaviour can be compared across runs.
- Avoid -X and -s overrides beyond what the design needs; they change merge results and are harder to review.

**current version:** git 2.54.0 (per the git-merge manual page as opened; last updated 2026-04-20)

**api surface**
- git merge --ff-only | --no-ff | --ff
- git merge --no-commit
- git merge --squash (no MERGE_HEAD, no commit)
- git merge --no-edit / -m <msg>
- git merge --no-verify (bypasses pre-merge-commit and commit-msg hooks)
- git merge -s ort (explicit strategy), -X <option>
- git merge --no-autostash / --autostash
- git merge --abort
- git merge --quit
- git merge --continue
- git merge --allow-unrelated-histories (not recommended for part integration)
- git merge --stat / --no-stat
- Config: merge.ff, merge.autoStash, merge.conflictStyle, merge.verifySignatures, advice.mergeConflict
- State files: MERGE_HEAD, MERGE_AUTOSTASH

**pitfalls**
- Pre-merge-commit hook can run user or project hooks during integration and can abort the merge; --no-verify bypasses it, so skipping hooks changes what gets verified and must be an explicit choice.
- merge.autoStash in user or repo config changes merge behaviour on dirty worktrees; the manual warns that the final stash application after a successful merge 'might result in non-trivial conflicts'.
- --squash leaves no MERGE_HEAD, so an interrupted squash cannot be concluded with --continue; using it for integration would break resume and the exact-commit record.
- --quit keeps index and working tree as they are and moves any MERGE_AUTOSTASH entry to the stash list; --abort applies it back. Resume and cleanup code must handle both.
- The manual documents only that a failed merge returns a non-zero status, not specific codes, so code must not branch on exact exit values.
- Default strategy depends on the number of heads (ort for one, octopus for several); pinning -s ort avoids drift if callers pass several heads [uncertain: whether any future default change is planned beyond what the manual states].
- 2.46.0 fixed a bug where a failed index refresh left MERGE_HEAD and related files behind; older git versions can leave stale merge state after such failures, so the build should check state before and after integration.
- 2.54.0 changed merge-file to read configuration outside a repository; this does not affect git merge but changes behaviour of a sibling command if the build uses merge-file.
- Release dates for 2.45.0 and 2.46.0 were not stated in the opened release notes [uncertain]; the 'last three years' window is covered by these files but not dated against the calendar in the sources.
- The pre-merge-commit hook name and the version it was introduced in are not stated in the opened githooks page [uncertain]; the page does not mention a deprecated pre-merge hook name, so older hook names should not be assumed.

*As of: git-merge manual page as opened (states git 2.54.0, last updated 2026-04-20); release notes for 2.45.0, 2.46.0 and 2.54.0 and the BreakingChanges list as opened; 2.54.0 release date is not stated in the source.*

**Sources**
- [git-merge manual (git-scm.com)](https://git-scm.com/docs/git-merge) (official-docs) -- "'When possible resolve the merge as a fast-forward ... When not possible, create a merge commit.' and '--ff-only ... refuse to merge and exit with a non-zero status.'"
- [githooks manual - pre-merge-commit (git-scm.com)](https://git-scm.com/docs/githooks) (official-docs) -- "The pre-merge-commit hook is invoked by git-merge and can be bypassed with the --no-verify option."
- [Git release notes 2.54.0 (git/git Documentation/RelNotes/2.54.0.adoc)](https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.54.0.adoc) (official-docs) -- "git merge-ours is taught to work better in a sparse checkout."
- [Git release notes 2.46.0 (git/git Documentation/RelNotes/2.46.0.adoc)](https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.46.0.adoc) (official-docs) -- "When 'git merge' sees that the index cannot be refreshed ... it died but after writing MERGE_HEAD etc. files, which was useless for the purpose to recover from the failure."
- [Git release notes 2.45.0 (git/git Documentation/RelNotes/2.45.0.adoc)](https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.45.0.adoc) (official-docs) -- "Hints that suggest what to do after resolving conflicts can now be squelched by disabling advice.mergeConflict."
- [Git BreakingChanges (git/git Documentation/BreakingChanges.adoc)](https://raw.githubusercontent.com/git/git/master/Documentation/BreakingChanges.adoc) (official-docs) -- "Planned Git 3.0 breaking changes: hash function defaults, reference storage format, default branch naming, Rust as a mandatory build requirement, safe bare repository handling."


### Official documentation: git cherry-pick
*Find the OFFICIAL documentation for "git cherry-pick": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years.*

git cherry-pick is a built-in Git subcommand with no separate enablement; on Windows it comes from Git for Windows, whose page lists 2.56.1 (2026-11-10) as latest. The manual page I opened documents git 2.56.0 (updated 2026-09-28), and the 2.56.0 release notes describe cherry-pick and sequencer changes. For this build, use cherry-pick only on an explicit commit list from a clean worktree, pass --empty and -x explicitly, drive interrupted picks through --continue/--abort/--quit, and rely on CHERRY_PICK_HEAD and .git/sequencer to detect in-progress state. Do not use -n as a state marker because it intentionally does not set CHERRY_PICK_HEAD.

**Key findings**
- Current stable: git 2.56.0 per the official git-cherry-pick manual page (last updated 2026-09-28); the Git for Windows install page lists 2.56.1 released 2026-11-10 as the latest build [uncertain: 2.56.1 patch-level release notes not opened].
- Synopsis: git cherry-pick [--edit] [-n] [-m <parent-number>] [-s] [-x] [--ff] [-S[<keyid>]] <commit>... and git cherry-pick (--continue | --skip | --abort | --quit).
- Working tree must be clean: the manual states the operation 'requires your working tree to be clean (no modifications from the HEAD commit)'.
- Sequencer control: --continue resumes using .git/sequencer state after conflicts are resolved; --abort returns to the pre-sequence state; --quit forgets the operation in progress; --skip skips the current commit.
- On conflict, HEAD stays at the last successful commit, CHERRY_PICK_HEAD points at the conflicting commit unless --no-commit was given, and conflicted paths carry <<<<<<< and >>>>>>> markers in the working tree.
- -x appends '(cherry picked from commit ...)' to the message, but only for cherry-picks without conflicts.
- Empty commits: by default cherry-picking an initially empty commit fails; --empty=drop|keep|stop governs commits that became redundant (default stop); --empty=keep implies --allow-empty.
- Since Git 2.45, --empty was added and --keep-redundant-commits is a soft-deprecated synonym for --empty=keep (2.45.0 release notes).
- Merge commits cannot be picked without -m <parent-number>, which selects the mainline parent (numbering starts at 1).
- Git 2.56.0 release notes: docs clarified that --no-commit intentionally skips setting CHERRY_PICK_HEAD, and a test covers this even when conflicts interrupt the operation.
- Git 2.56.0 sequencer change: the object database is released before spawning 'git commit', which helps Windows file handles not block auto-maintenance.
- Git 2.56.0 also fixed 'git worktree add' ignoring an explicit -b/-B name when DWIM inferred a remote-tracking branch, and fixed 'git worktree repair' not rewriting a relative .git file to absolute when run inside the working tree.

**Recommendations**
- Pin the Git version the build requires (at least 2.45 if --empty is used; 2.56 if relying on the 2.56 sequencer and worktree fixes) and check it at startup.
- Always pass --empty=stop or --empty=keep explicitly and -x only where provenance is wanted; never use --keep-redundant-commits in new code.
- Check for a clean worktree (git status --porcelain) before starting and refuse to run on a dirty tree.
- Detect an in-progress pick from CHERRY_PICK_HEAD or .git/sequencer, and resume with --continue or clean up with --abort/--quit; do not infer state from --no-commit runs.
- Use -m only with an explicit parent number chosen by the caller; never guess the mainline.
- Do not parse human-readable conflict output; use git status --porcelain or ls-files -u to detect conflicted paths.

**current version:** 2.56.0 (manual page); 2.56.1 is the latest Git for Windows build per git-scm install page [uncertain]

**api surface**
- git cherry-pick <commit>...
- git cherry-pick --continue
- git cherry-pick --abort
- git cherry-pick --quit
- git cherry-pick --skip
- git cherry-pick -x
- git cherry-pick -n / --no-commit
- git cherry-pick -m <parent-number>
- git cherry-pick --empty=drop|keep|stop
- git cherry-pick --allow-empty
- git cherry-pick --ff
- git cherry-pick -s / -S[<keyid>] / -e
- CHERRY_PICK_HEAD ref
- .git/sequencer state directory
- git status --porcelain / git ls-files -u for conflict detection

**pitfalls**
- Dirty worktree: cherry-pick requires a clean tree; uncommitted work can be lost or cause failure if not checked first.
- Initially empty commits fail by default; --empty=drop/stop only apply to commits that became empty, so an explicit flag is needed for empty input commits.
- --keep-redundant-commits is soft-deprecated since 2.45 in favour of --empty=keep.
- Merge commits need -m; without a parent number the pick fails.
- Interrupted picks leave CHERRY_PICK_HEAD and .git/sequencer state; running a new pick without --continue, --abort or --quit can leave the repository confusing.
- -n/--no-commit does not set CHERRY_PICK_HEAD (clarified in 2.56.0), so it cannot be used to detect an interrupted pick.
- Sequencer and worktree fixes landed in 2.56.0 (worktree add -b/-B name handling, worktree repair of relative .git files); older versions may show these bugs.
- The sequencer releasing the object database before spawning git commit (2.56.0) matters on Windows where open handles can block maintenance; older Windows builds may differ.

*As of: git 2.56.0 manual page (updated 2026-09-28); Git for Windows install page showing 2.56.1 (2026-11-10); release notes for 2.45.0 and 2.56.0 as fetched.*

**Sources**
- [git-cherry-pick Documentation (Git 2.56.0)](https://git-scm.com/docs/git-cherry-pick) (official-docs) -- "This requires your working tree to be clean (no modifications from the HEAD commit)."
- [Git for Windows install page](https://git-scm.com/install/windows) (official-docs) -- "Click here to download the latest (2.56.1) x64 version of Git for Windows. This is the most recent maintained build."
- [Git v2.45.0 Release Notes (Documentation/RelNotes/2.45.0.adoc)](https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.45.0.adoc) (official-docs) -- "Allow git-cherry-pick(1) to automatically drop redundant commits via a new `--empty` option ... Includes a soft deprecation of `--keep-redundant-commits`"
- [Git v2.56.0 Release Notes (Documentation/RelNotes/2.56.0.adoc)](https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.56.0.adoc) (official-docs) -- "The documentation for 'git cherry-pick' has been updated to clarify that the '--no-commit' option intentionally skips setting the 'CHERRY_PICK_HEAD' ref."


### Official documentation: Node.js child_process
*Find the OFFICIAL documentation for "Node.js child_process": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years.*

Node.js child_process is a stable (Stability 2) core module built into Node, so nothing needs to be installed; it is loaded with require('node:child_process') or import from 'node:child_process'. The current docs are for v26.13.1, which the nodejs.org release page lists as an LTS line alongside v24 and v22, and the build should target an LTS line, not the v27 alpha. The build will use spawn (or spawnSync) with shell off, an explicit env, a timeout, and its own process-tree kill, because the docs do not promise that kill() stops descendants. Windows .cmd/.bat handling changed in April 2024 and is the main pitfall for running npm-style test commands.

**Key findings**
- child_process is marked 'Stability: 2 - Stable' on the official docs page, which the page header shows as v26.13.1 (fetched 2026-11-30).
- nodejs.org previous-releases lists v26 (Lithium), v24 (Krypton) and v22 (Jod) as LTS, v25 and v23 as EOL, and v27 as Alpha; v26 first released May 5 2026, last updated Nov 10 2026.
- spawn() options used by this build, per the docs: shell (default false; '/bin/sh' on Unix, process.env.ComSpec on Windows), windowsHide (default false, added v8.8.0), detached (default false), killSignal (default 'SIGTERM'), timeout (ms, default undefined, added v15.13.0/v14.18.0), windowsVerbatimArguments (default false; set automatically when shell is cmd), plus cwd, env and stdio.
- env defaults to process.env; the docs say 'undefined values in env will be ignored'. Passing an env object replaces the inherited environment, so secrets must be filtered out explicitly.
- 'exit' fires when the process ends with code or signal, but stdio may still be open; 'close' fires after exit and after stdio streams close, and is also the event after a spawn 'error'. Collect output on 'close'.
- subprocess.kill() defaults to SIGTERM and returns true/false; the docs warn the signal 'may not actually terminate the process'. On Windows, SIGKILL, SIGTERM, SIGINT and SIGQUIT terminate forcefully, SIGWINCH returns ENOSYS, and unknown signals throw ERR_UNKNOWN_SIGNAL.
- detached: on non-Windows the child becomes leader of a new process group and session; on Windows detached lets the child keep running after the parent exits.
- Docs for exec/execFile/spawn with shell warn: 'Never pass unsanitized user input to this function.' The build must never derive the test command from model output.
- CVE-2024-27980 (published April 10, 2024): on Windows, spawn/spawnSync of a .bat or .cmd file without the shell option now errors with EINVAL. Affected: Node 18.x, 20.x, 21.x. Workaround: pass shell:true only when input is sanitized. --security-revert=CVE-2024-27980 is discouraged.
- DEP0190 (passing args to execFile/spawn with shell:true) is an application-level deprecation; the deprecations page gives v23.7.0 and v22.14.0, while the child_process history gives v23.11.0 and v22.15.0 for the same change.
- DEP0006 (options.customFds) is end-of-life since v12.0.0; use options.stdio instead. It is outside the 3-year window and shown only as a historical note.

**Recommendations**
- Use spawn with an argv array and shell:false for the test command; only fall back to shell:true for a fixed, config-defined command string with no model-written input.
- On Windows, avoid spawning npm/.cmd shims directly without shell; either resolve the entry script and run it via node, or use shell:true with the fixed command. Add a test covering both the .cmd case and the EINVAL error path.
- [removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]
- Set windowsHide:true for test processes and detached:true on non-Windows so a process group exists for the kill path.
- Enforce the timeout and cancel paths with a custom tree kill: on Windows, run taskkill /PID <pid> /T /F [uncertain: taskkill usage not read from a source]; on POSIX, process.kill(-pid, 'SIGKILL') against a detached group [uncertain: process.kill(-pid) not in the docs read].
- Use the 'close' event to finalize results and treat 'error' (spawn failure, e.g. ENOENT or EINVAL) as unverified, never as pass.
- Reset the stall timer on each stdout/stderr 'data' event, separate from the timeout timer.
- Do not pass args together with shell:true (DEP0190). Do not target the v27 alpha; target the current LTS lines and check package.json engines before release.

**current version:** v26.13.1 (Lithium), LTS per nodejs.org previous-releases; v24 (Krypton) and v22 (Jod) are also LTS; v27 is Alpha.

**api surface**
- require('node:child_process') / import from 'node:child_process' (core module, no install)
- spawn(command, args, { cwd, env, shell:false, windowsHide:true, detached, killSignal, timeout, windowsVerbatimArguments, stdio })
- spawnSync(...) for synchronous one-off checks, same options
- ChildProcess.pid, .stdout, .stderr
- ChildProcess.kill(signal) returns boolean; default 'SIGTERM'
- ChildProcess events: 'spawn', 'exit' (code, signal), 'close' (code, signal), 'error'
- Avoid for this build: exec / execFile with shell:true and user or model text (shell-injection warning); fork not needed

**pitfalls**
- CVE-2024-27980 (April 10, 2024): spawn/spawnSync of .bat/.cmd on Windows without shell throws EINVAL on Node 18.x, 20.x and 21.x; the patch versions were not read [uncertain].
- DEP0190: args with shell:true is deprecated; version given as v23.7.0/v22.14.0 on the deprecations page and v23.11.0/v22.15.0 in the child_process history.
- DEP0196: shell option given as empty string is deprecated at runtime; the introducing version was not read [uncertain].
- subprocess.kill() may not terminate the process, and the docs do not promise that descendants (grandchildren) receive the signal, so the timeout kill can leave test workers alive; Windows tree kill approach not confirmed from a source [uncertain].
- timeout and killSignal apply only to the direct child process per the docs, so a child-process tree needs a custom kill [uncertain: scope of timeout not quoted verbatim].
- detached:true on Windows lets the child outlive the parent, which matters for cleanup and worktree locks.
- Passing env replaces the inherited environment; secrets in process.env leak into the child unless filtered.
- 'exit' can fire before stdio is closed; reading results on 'exit' drops trailing output.
- kill() on Windows: only SIGKILL, SIGTERM, SIGINT and SIGQUIT terminate; SIGWINCH returns ENOSYS; unknown signals throw ERR_UNKNOWN_SIGNAL.
- Release cadence: v25 and v23 reached EOL in 2026 and 2025; Node 27 moves to an annual cadence, so pin to an LTS line in package.json engines.

*As of: Node.js docs and release pages as read on 2026-11-30; child_process page header v26.13.1; release table last updated Nov 2026.*

**Sources**
- [Node.js documentation: Child process](https://nodejs.org/api/child_process.html) (official-docs) -- "Stability: 2 - Stable; Use env to specify environment variables that will be visible to the new process, the default is process.env"
- [Node.js documentation: Deprecations](https://nodejs.org/api/deprecations.html) (official-docs) -- "DEP0190: Passing args to node:child_process execFile/spawn with shell option; DEP0006: child_process options.customFds, End-of-Life in v12.0.0"
- [Node.js Previous Releases](https://nodejs.org/en/about/previous-releases) (official-docs) -- "Production applications should only use Active LTS or Maintenance LTS releases."
- [April 2024 Security Releases (CVE-2024-27980)](https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2) (official-docs) -- "Node.js will now error with EINVAL if a .bat or .cmd file is passed to child_process.spawn and child_process.spawnSync without the shell option set."


### Official documentation: Node.js test runner
*Find the OFFICIAL documentation for "Node.js test runner": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years.*

The Node.js test runner (`node:test`) is built into Node, so the build needs no new dependency and no install step. The official docs label it Stability 2 (Stable) since v20.0.0, and the docs page is currently for Node v26.13.1 (LTS). For this build, the useful surface is `test`/`describe`/`it` with `timeout`, the `--test`, `--test-isolation`, `--test-reporter`, `--test-name-pattern` and `--test-timeout` CLI flags, and `mock.fn`/`mock.method`. Node's own timeout does not document any cleanup of child processes, so the build's process runner must keep owning process-tree kill and stall handling.

**Key findings**
- Import is `import test from 'node:test'` or `require('node:test')`; the module is only available under the `node:` scheme. Stability is 2 (Stable) as of v20.0.0. Test runner first added in v18.0.0 and v16.17.0.
- Run with `node --test`. As of v21.7.0 directories are accepted; as of v22.0.0 glob patterns are accepted, and a directory or glob takes precedence over files listed on the command line. Glob patterns follow glob(7).
- Default discovery (no args) matches `**/*.test.{cjs,mjs,js}`, `**/*-test.{cjs,mjs,js}`, `**/*_test.{cjs,mjs,js}`, `**/test-*.{cjs,mjs,js}`, `**/test.{cjs,mjs,js}` and `**/test/**/*.{cjs,mjs,js}`. TypeScript patterns are added unless `--no-strip-types` is given.
- `--test-isolation=process|none`: added v22.0.0 and v20.14.0; default changed to `'process'` in v24.0.0. `'process'` runs each file in its own child process; `'none'` is faster but files share global state.
- `--test-reporter` (added v19.2.0 and v18.13.0; `tap` support added in v22.0.0) and `--test-reporter-destination` (default stdout). Since v23.0.0 the default reporter on non-TTY stdout changed from `tap` to `spec`.
- `timeout` option and `--test-timeout=ms`: 'A number of milliseconds the test execution will fail after', default `Infinity`; subtests inherit the parent's value. The fetched docs do not say whether child processes are killed when the timeout fires.
- `--test-only` is required for the `only` option to filter tests. `--test-name-pattern` takes a regex (added v18.4.0). `--test-force-exit` exits once tests finish even if the event loop is still active (added v19.6.0 and v18.15.0).
- `--test-concurrency=n` (added v18.0.0) sets how many test processes run in parallel, one per test file. Tests inside one file run serially unless `concurrency` is set on `test()`; the docs say the setting suits I/O-bound tests.
- `mock.timers` is labelled Stability 1 (Experimental) in the fetched docs. `mock.fn` and `mock.method` are documented as part of the main API.
- Newer options exist but are version-gated: `expectFailure` (v25.5.0, v24.14.0), `--test-global-setup` (v24.0.0), `--test-randomize` and `--test-random-seed` (v26.1.0), and tags with `--experimental-test-tag-filter` (v26.2.0). Node 27 is in alpha per the release page, so it should not be targeted.
- Release status from nodejs.org (fetched Nov 2026): v26 is LTS (v26.13.1, Nov 11 2026), v24 and v22 are LTS, v20 and v18 are EOL, and v27.0.0-alpha is in progress.

**Recommendations**
- Pin the reporter explicitly with `--test-reporter=tap` or `spec` in the OSA runner so output parsing does not change with Node's TTY or non-TTY default.
- Pin `--test-isolation` explicitly so runs do not change when the default moved in v24.0.0; use `process` unless the build's timings show a need for `none`.
- Do not rely on `test()` `timeout` or `--test-timeout` to kill a stuck test command; OSA's process runner must kill the whole process tree on timeout and keep the stall monitor separate.
- Check the minimum Node version in `package.json` `engines` before using `expectFailure`, `--test-global-setup`, randomisation or tags. Use only APIs available on the oldest supported Node line.
- Avoid `mock.timers` in the build's own tests because it is experimental; use injected short windows instead.
- Do not use `--test-force-exit` by default: it can hide leaked handles. Use it only if a measured hang requires it.

**current version:** Node.js v26.13.1 (LTS, per nodejs.org docs and release page, Nov 2026). The test runner is built into Node and has no separate npm version.

**api surface**
- import test, { describe, it, before, after, beforeEach, afterEach } from 'node:test'
- test([name][, options][, fn]) with options timeout, skip, todo, only, signal, concurrency
- describe / it / suite aliases
- t.test, t.skip, t.todo, t.diagnostic, t.log, t.assert.snapshot (test context)
- mock.fn, mock.method, mock.reset, mock.restoreAll
- CLI: node --test [dirs|globs]; --test-isolation=process|none; --test-reporter=tap|spec; --test-reporter-destination; --test-timeout=ms; --test-concurrency=n; --test-name-pattern=regex; --test-only; --test-force-exit
- run([options]) programmatic API with files, globPatterns, concurrency, timeout, isolation, cwd, testNamePatterns, env (v25.6.0, v24.14.0)

**pitfalls**
- Default isolation changed to 'process' in v24.0.0; code that assumed shared state under the old default can break.
- Default reporter on non-TTY stdout changed from tap to spec in v23.0.0; any parser of TAP output must set `--test-reporter=tap` explicitly.
- Directory or glob arguments take precedence over file arguments (v21.7.0 directories, v22.0.0 globs); mixing them silently drops the files passed.
- `only` is ignored unless `--test-only` is set (or isolation is 'none').
- Timeouts fail the test after N ms, but the fetched docs do not say whether child processes are killed. [uncertain]
- Windows-specific glob quoting and path behaviour are not documented in the pages read. [uncertain]
- `mock.timers` is Stability 1 (Experimental) and can change.
- `--test-force-exit` can mask hanging handles.
- Newer features (tags v26.2.0, randomize v26.1.0, expectFailure v25.5.0/v24.14.0, global setup v24.0.0) will not run on older Node lines that are still supported.
- Some version-history details in the summaries (for example run() `isolation` added in v22.8.0 and `expectFailure` labelling) were taken from fetched summaries, not from quoted text, so they should be re-checked before the build depends on them. [uncertain]

*As of: nodejs.org/api/test.html and nodejs.org/api/cli.html as fetched in Nov 2026 (docs for v26.13.1); release list from nodejs.org/en/about/previous-releases and nodejs.org/en/blog/release/ (Nov 2026).*

**Sources**
- [Test runner | Node.js v26 documentation](https://nodejs.org/api/test.html) (official-docs) -- "Stability: 2 - Stable (as of v20.0.0); The module is only available under the `node:` scheme."
- [Command-line API | Node.js documentation (Test runner flags)](https://nodejs.org/api/cli.html) (official-docs) -- "--test-isolation=mode ... v24.0.0: The default value changed to 'process'. ... --test-reporter ... v22.0.0: Added support for tap reporter."
- [Node.js Previous Releases](https://nodejs.org/en/about/previous-releases) (official-docs) -- "v26 Lithium LTS May 05, 2026; v24 Krypton LTS; v22 Jod LTS; v20 EOL; v27 Alpha"
- [Node.js release blog](https://nodejs.org/en/blog/release/) (official-docs) -- "26.13.1 LTS Nov 11, 2026; 24.22.3 LTS Nov 11, 2026; 22.23.5 LTS Nov 11, 2026; 27.0.0-alpha.0.2.0 Alpha Nov 26, 2026"


### Git worktree behaviour and cleanup on Windows
*How do git worktree add/remove/prune/lock behave on Windows, including long paths, junctions/symlinks inside worktrees, locked files and crash leftovers, and how can worktrees be removed safely without following junctions?*

On Windows, git worktree remove follows directory junctions inside a worktree and deletes their targets on Git for Windows builds before 2.54.0, and the reported failure also occurs with plain remove, not only --force. OSA should not rely on git remove alone: it should first unlink every junction and symlink in the worktree non-recursively, verify the link targets are untouched, and only then remove the worktree, never with --force on a worktree that holds uncommitted work. Locks block both removal and prune, so OSA should not lock its own worktrees. After a 'Permission denied' failure, the leftover directory must be recorded and reported, not silently deleted, and the process holding the working directory should be stopped first.

**Key findings**
- git-scm docs (git 2.56.0, page updated 2026-09-28): remove refuses an unclean worktree (untracked files or modified tracked files) unless --force is given; a locked worktree needs --force twice; the main worktree cannot be removed.
- git-scm docs: add refuses when the branch is already checked out in another worktree or when the path is assigned to a missing worktree; --force overrides, and a locked missing path needs --force twice.
- git-scm docs: prune removes admin records in $GIT_DIR/worktrees for worktrees whose working trees are missing, with an optional --expire age threshold; the docs say to use remove when removing a working tree.
- git-scm docs: lock prevents a worktree from being pruned, moved or deleted; the documented use case is a portable device or network share that is not always mounted.
- Git for Windows v2.54.0.windows.1 (released 2026-04-20) release note: 'Similar to how git clean already avoids traversing NTFS junctions, git worktree remove now does the same.' This is a Git for Windows change: upstream git 2.54.0 release notes list only a --expire help/docs tweak for worktree, so the Git for Windows version matters.
- Pre-fix behaviour: flywheel issue #822 (Git for Windows 2.52) reports that both git worktree remove --force and plain git worktree remove follow a directory junction inside the worktree; one reproduction deleted 1,268 tracked files in the main checkout. Flywheel's fix (v0.71.2, PR #823, October 7, 2026) unlinks every untracked symlink or junction inside a worktree before calling git worktree remove.
- ultralab.tw article (published 2026-11-04; Windows 10, git 2.52.0.windows.1): omitting --force does not help; git treats the worktree as clean, removes it, and follows the junction. Safe unlink methods named: cmd rmdir without /s, PowerShell [IO.Directory]::Delete(path, false), Node fs.rmdirSync; Node lstat reports junctions as symlinks; verify the target's entry count before and after.
- [uncertain] Whether git worktree remove in 2.54+ also unlinks the junction itself: a search snippet for the 2.54.0 release says junctions are skipped and left in place, but I could not open a page that confirms this.
- claude-code issue #32747 (Windows 11, Claude Code 2.1.72, April 2026): git worktree remove failed with 'failed to delete ...: Permission denied' because MCP servers held the worktree as their working directory; the empty worktree directory stayed on disk after git's metadata was cleaned up. The issue was locked as resolved on 2026-04-17 without a confirmed fix.
- Microsoft Learn (page updated 2025-04-15): MAX_PATH is 260 characters unless the app opts in via the LongPathsEnabled registry value plus a longPathAware manifest element; relative paths are always limited to MAX_PATH; directory creation must leave room for an 8.3 name (MAX_PATH minus 12).
- [uncertain] core.longpaths semantics in Git for Windows: the git-config page I opened was truncated before the core.longpaths entry, so its exact effect and default could not be verified from a source I read.

**Recommendations**
- Before every worktree removal, walk the worktree without following links, list every junction and symlink (lstat or reparse-point check), unlink each one non-recursively, and confirm the link targets' entry counts are unchanged before running git worktree remove.
- Never use recursive delete (rm -r, rmdir /s, recursive fs.rm) on a worktree directory; use the non-recursive unlink above, and keep the sentinel-directory test from acceptance criterion 32 so it fails if the guard is removed.
- Treat Git for Windows 2.54.0 or later as a second line of defence, not the only guard: the build must still work on older installs and on Linux and macOS, where link handling differs.
- Remove a worktree only after its work is committed or deliberately discarded; never use git worktree remove --force to clear uncommitted work, since acceptance criterion 11 requires all work to survive.
- Do not lock OSA-managed worktrees, because a lock blocks both removal and prune; if a lock is found, unlock it before removal.
- Use git worktree prune only for a specific worktree whose directory is confirmed missing, not as a routine repository-wide sweep.
- On a Permission denied removal failure, stop the processes whose working directory is inside the worktree, retry once, and if it still fails mark the worktree cleanup-pending in the run record and report it; do not hand-delete the admin record or the directory.
- Keep the worktree root short and test a path close to the 260-character limit on Windows; do not assume core.longpaths is set, and verify it explicitly if the build relies on it.

*As of: git-scm docs as of git 2.56.0 (page updated 2026-09-28); Git for Windows 2.54.0.windows.1 released 2026-04-20; Microsoft Learn page updated 2025-04-15; secondary reports dated April to November 2026*

**Sources**
- [git-worktree documentation](https://git-scm.com/docs/git-worktree) (official-docs) -- "Only clean worktrees (no untracked files and no modification in tracked files) can be removed. ... To remove a locked worktree, specify --force twice."
- [Git for Windows v2.54.0.windows.1 release](https://github.com/git-for-windows/git/releases/tag/v2.54.0.windows.1) (repo) -- "Similar to how git clean already avoids traversing NTFS junctions, git worktree remove now does the same."
- [Git v2.54.0 release notes](https://github.com/git/git/blob/master/Documentation/RelNotes/2.54.0.adoc) (repo) -- "The help text and the documentation for the --expire option of git worktree [list|prune] have been improved."
- [flywheel issue #822: worktree cleanup follows junctions](https://github.com/suzworx/flywheel/issues/822) (repo) -- "Both git worktree remove --force <wt> and plain git worktree remove <wt> follow a directory junction inside the worktree."
- [git worktree remove and node_modules junction wipe prevention (ultralab)](https://ultralab.tw/en/blog/git-worktree-node-modules-junction-wipe-prevention) (article) -- "Leaving out --force does not save you...git treats the worktree as clean, removes it anyway, and follows the junction anyway."
- [claude-code issue #32747: worktree removal fails with Permission denied](https://github.com/anthropics/claude-code/issues/32747) (repo) -- "Failed to remove linked worktree: error: failed to delete 'C:/.../worktrees/work4': Permission denied"
- [Maximum Path Length Limitation (Win32)](https://learn.microsoft.com/en-us/windows/win32/fileio/maximum-file-path-limitation) (official-docs) -- "The registry value HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Control\FileSystem LongPathsEnabled (Type: REG_DWORD) must exist and be set to 1."


### Test selection and when it is unsound
*How can agents pick tests relevant to the files they touched and their dependents, and in which cases (dynamic imports, config, shared fixtures, generated code) is that selection unsound, so that a full run is still required?*

Agents can pick tests for touched files and their importers using each runner's static graph (Jest --findRelatedTests, Vitest related, Nx affected), but the tools that document this say the graph misses edges created at runtime. Selection is unsound for computed dynamic imports and requires, reflection and getattr-by-name, spawned script paths, runtime file reads, config and env-driven branches, shared fixtures and setup files that tests use without importing, generated code, and undeclared inputs. Because OSA already gates acceptance on a full-suite pass for the exact SHA, selection should only drive in-turn agent feedback, and any of these triggers should force a full run. None of the candidate papers is relevant to test selection.

**Key findings**
- Jest documents --findRelatedTests as finding and running tests that cover a list of source files, intended for pre-commit use 'to run the minimal amount of tests necessary' (Jest 30.5 docs).
- Jest documents --onlyChanged as needing 'a static dependency graph (ie. no dynamic requires)' and working only in a git or hg repository; the docs for --findRelatedTests do not repeat this limit [uncertain].
- Vitest's related mode 'Works with static imports ... but not the dynamic ones (e.g., import(filepath))', and file paths must be relative to the root; --changed cannot be combined with related.
- Vitest's --since-last-run path uses filesystem modification times, and the docs note that git checkouts or archives with old timestamps may not be detected as changes [uncertain: taken from a summarized fetch].
- Nx docs: 'dependsOn alone doesn't make a task affected', so changes propagate only through declared inputs; lock-file changes affect all tasks by default unless projectsAffectedByDependencyUpdates is set [uncertain: second clause from a summarized fetch].
- Microsoft Learn (Azure DevOps TIA): 'For commits and scenarios that TIA can't understand, it falls back to running all tests'; an unknown file type such as HTML or CSS triggers a full run; a periodic run-everything setting is recommended; data-driven tests, multi-machine topology, .NET Core and UWP are unsupported. Page metadata shows an update on 2026-05-07 with an original 2018 date.
- Microsoft's validation method: run the selected tests (T1), then all tests (T2), and check that T2 reports the same failure set as T1 when T1 fails.
- pytest-tia README (third-party, undated, map format v5): a session- or module-scoped fixture 'runs its setup once, inside the first test that requests it', so only that test is credited; code in child processes or non-measured threads is invisible to coverage; a getattr target in another file is 'beyond it'.
- pytest-tia widens a file to file-level when it uses getattr by computed name, eval, importlib or __getattr__, and runs everything on pytest configuration changes, collection errors, or import-time module changes with no assigned test. It captures non-.py reads with a sys.addaudithook open hook.
- pytest fixtures docs: a fixture in conftest.py is usable 'so that tests from multiple test modules in the directory can access the fixture function', so a conftest change affects tests below it with no import edge to them.
- Zylos article (2026-11-24, secondary): lists computed import(x) with a runtime specifier, spawn('node', [script]) as a separate process, fs.readFile as 'not an import', env-var branches, and shared DB schemas not imported; it is a single secondary source for these examples.

**Recommendations**
- Use the runner's own graph (jest --findRelatedTests, vitest related with root-relative paths) only for agent turn feedback. Keep the full suite per exact commit SHA as the only acceptance gate, and never count a selected-only run as a pass.
- Compute changed files from git (diff against the base SHA, including renames and deletions) and normalize them to repo-relative forward-slash paths for Windows. Do not use file modification times.
- Force a full run when any changed path matches tooling or config (package.json, lockfiles, jest/vitest/tsconfig/babel/eslint/pytest config, .env*), test setup or conftest files, shared fixtures, __mocks__, snapshot directories or shared test helpers.
- Force a full run when a changed file is generated, is deleted or renamed, has no mapping in the graph, or has an unknown type.
- Force a full run when a touched file or its importers contain computed import() or require(), importlib, __import__, getattr by name, eval, spawn or fork of a script path, or runtime reads of non-code files, or when a changed file branches on environment variables.
- Log which fallback rule fired in the measurement record (rule name and count only, with no paths content, prompts or test output), so runs can be compared.
- Add a periodic check: at least one full-suite run per phase is already required by the build, so keep that and do not add selection-based acceptance shortcuts.
- Avoid building a custom import parser for selection; the runner's graph plus the fallback list above is the smaller and more reviewable option.

*As of: Sources opened 2026-11-30: Jest 30.5 CLI docs, current Vitest CLI guide, current Nx affected docs, Microsoft Learn TIA page (updated 2026-05-07), pytest stable fixtures docs, pytest-tia README (undated), zylos article dated 2026-11-24.*

**Sources**
- [Jest CLI options (--findRelatedTests, --onlyChanged)](https://jestjs.io/docs/cli#--findrelatedtestsfiles) (official-docs) -- "Find and run the tests that cover a space separated list of source files ... to run the minimal amount of tests necessary."
- [Jest CLI options (--onlyChanged)](https://jestjs.io/docs/cli#--onlychanged-o) (official-docs) -- "requires a static dependency graph (ie. no dynamic requires)"
- [Vitest CLI guide (related, --changed)](https://vitest.dev/guide/cli.html) (official-docs) -- "Works with static imports (e.g., import('./index.js') or import index from './index.js'), but not the dynamic ones (e.g., import(filepath))."
- [Nx: Affected](https://nx.dev/docs/features/ci-features/affected) (official-docs) -- "dependsOn alone doesn't make a task affected."
- [Use Test Impact Analysis - Azure Pipelines (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/devops/pipelines/test/test-impact-analysis?view=azure-devops) (official-docs) -- "For commits and scenarios that TIA can't understand, it falls back to running all tests."
- [pytest-tia (README: limitations and fallbacks)](https://github.com/breadMSA/pytest-tia) (repo) -- "A session/module-scoped fixture runs its setup once, inside the first test that requests it, so only that test is credited with the fixture's code."
- [pytest: How to use fixtures (conftest.py sharing)](https://docs.pytest.org/en/stable/how-to/fixtures.html) (official-docs) -- "tests from multiple test modules in the directory can access the fixture function."
- [Only the Tests It Can Break: Impact-Based Test Selection and What the Import Graph Misses](https://zylos.ai/research/2026-11-24-impact-based-test-selection-what-it-misses/) (article) -- "fs.readFile is not an import"


### Detecting and safely running a project's test command
*How can a test command be detected from a project (package.json scripts and common ecosystems), run without shell text with a cleaned environment and process-tree kill on Windows, and how can pre-existing failures be detected with a baseline run?*

For this build, detect the test command only from repo config (package.json scripts.test first, then pytest, go, and cargo markers) and show it for approval before any run. Run it with a fixed argv and no model-written text, using a rebuilt allowlisted environment, and kill the whole tree with taskkill /T /F on Windows. Node's Windows .cmd rules mean npm must be launched via shell:true with a fixed, OSA-built command, or via node plus npm-cli.js. Pre-existing failures come from running the same command in a git worktree at the base commit and diffing failing test IDs, with 'cannot tell' when no baseline exists. Pass --no-fail-fast for cargo so the baseline is complete.

**Key findings**
- Node.js child_process (v26.13.1 docs): spawn and execFile with the shell option must not receive unsanitized input, because shell metacharacters can trigger arbitrary command execution. Source: nodejs.org/api/child_process.html.
- Since the CVE-2024-27980 fix, Node on Windows throws EINVAL when spawn or spawnSync gets a .bat or .cmd file without shell set. The advisory recommends passing shell:true only when the input is sanitized. Affected lines were 18.x, 20.x and 21.x; the advisory was published 2024-04-10. Source: nodejs.org security advisory.
- Node.js child_process docs (v26.13.1): on Windows, .bat and .cmd cannot be launched with execFile. They can be run with spawn plus shell (not recommended, see DEP0190), with exec, or by spawning cmd.exe with the file as an argument. npm on Windows is npm.cmd, so a plain spawn('npm') call is not enough.
- GitHub issue gsd-build/get-shit-done #2598 (closed 2026-04-23 per the page) shows a real project hitting EINVAL on Windows with spawnSync('npm.cmd') without shell:true. The maintainers fixed it by adding shell:true, or by switching to a library such as cross-spawn or execa.
- Node.js child_process env option (v26.13.1): the default is process.env. A custom env replaces the entire environment, and undefined values are ignored. On Windows, env keys are case-insensitive and only the first key in lexicographic order is passed, so mixed-case duplicates such as Path and PATH can silently drop a variable. Build the clean env by normalising keys to one case first.
- Node.js child_process detached option (v26.13.1): on Windows, detached gives the child its own console window and cannot be turned off once enabled. On non-Windows, detached makes the child a process-group and session leader. Avoid detached on Windows unless needed, and use the group for kills on POSIX only.
- taskkill (Microsoft Learn, page updated 2026-02-16): /T ends the specified process and any child processes it started, and /F forces termination. These two flags are the documented way to kill a Windows process tree from a script. [uncertain] The 'tree-kill' npm package reportedly uses taskkill /pid PID /T /F on Windows; this comes from a search snippet and I did not open the page.
- npm test (npm CLI 10.9.11 docs): runs the command in package.json scripts.test. The page does not say what happens when the script is missing. [uncertain] Newly generated package.json files reportedly contain a placeholder that echoes 'Error: no test specified' and exits 1, so that placeholder must never be recorded as a pass. This comes from search snippets I did not open.
- pytest configuration discovery (pytest docs, pytest 6.0 and later; pytest.toml added in 9.0): pytest.toml, then pytest.ini are matched first and always win. pyproject.toml only matches if it contains [tool.pytest] or [tool.pytest.ini_options]. tox.ini needs a [pytest] section, and setup.cfg needs [tool:pytest]. Only the first match is used, and options are never merged.
- go test (Go 1.27.4 docs): go test ./... compiles and runs tests for every package matched by the pattern, prints ok or FAIL per package, and gives detailed output for failed packages. Packages with no test files produce no test output.
- cargo test (Cargo Book, version not stated on the page): runs lib, bins, examples, integration tests and doc tests by default. It exits 0 on success and 101 on failure. By default it stops after the first failing test executable, so --no-fail-fast is needed for a complete run.
- git worktree (git 2.56.0 docs): git worktree add creates a linked working tree at any path. git worktree remove refuses unclean worktrees unless --force is given, and never removes the main worktree. git worktree prune only drops administrative records for trees that are already missing. Locked worktrees are protected from pruning.

**Recommendations**
- Detect the test command from repo files only (package.json scripts.test, pytest config with the discovery rules above, go.mod with ./..., Cargo.toml with cargo test --no-fail-fast). Show the detected command with the spec and require explicit approval before any run.
- Never take the command string from model output. Build the argv in OSA code from the approved detection result, and reject any package.json script whose text is changed after approval (record that as a warning).
- On Windows, avoid a plain spawn('npm'). Either call node with the npm-cli.js path that ships with the approved Node install, or use shell:true with a fixed OSA-built command and no interpolated user text, which satisfies the CVE sanitisation condition.
- Build the child env from an explicit allowlist (PATH, SystemRoot, TEMP, TMP, USERPROFILE, and similar), normalising key case first to avoid the Windows duplicate-key trap. Exclude every OSA secret variable and add a test that dumps the child environment.
- On timeout, cancel, or stall, kill the whole tree: taskkill /PID <pid> /T /F on Windows; on POSIX, spawn with detached:true and signal the process group. Verify on Windows with a fake command that starts a child process.
- Do not use detached:true on Windows, because it opens a new console window.
- Record pre-existing failures by running the same approved command in a git worktree at the base commit (git worktree add to a short path outside the main tree). Compare failing test IDs, not exit codes. Report 'cannot tell' when no baseline exists. For cargo, use --no-fail-fast so all failures are seen.
- Clean up baseline and parallel worktrees with git worktree remove --force plus a record check, never by recursive delete, so junctions and symlinks cannot be followed. Confirm with a sentinel directory behind a junction.
- Treat a missing or placeholder test script, a non-zero exit, a timeout, or a cancel as unverified, never as passed.

*As of: Node.js child_process docs v26.13.1 and the CVE-2024-27980 advisory (2024-04-10); taskkill page updated 2026-02-16; npm CLI 10.9.11 docs; git 2.56.0 docs; Go 1.27.4 docs; pytest docs (9.0 for pytest.toml); Cargo Book (current, version not stated).*

**Sources**
- [Node.js child_process documentation (v26.13.1)](https://nodejs.org/api/child_process.html) (official-docs) -- "On Windows, .bat and .cmd files are not executable on their own without a terminal, and therefore cannot be launched using child_process.execFile()"
- [Node.js child_process env option](https://nodejs.org/api/child_process.html#optionsenv) (official-docs) -- "Use env to specify environment variables that will be visible to the new process, the default is process.env."
- [Node.js security advisory: April 2024 security releases (CVE-2024-27980)](https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2) (official-docs) -- "Node.js will now error with EINVAL if a .bat or .cmd file is passed to child_process.spawn and child_process.spawnSync without the shell option set."
- [taskkill | Microsoft Learn](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/taskkill) (official-docs) -- "/t Ends the specified process and any child processes started by it."
- [gsd-build/get-shit-done issue #2598: spawnSync npm.cmd EINVAL on Windows (CVE-2024-27980)](https://github.com/gsd-build/get-shit-done/issues/2598) (repo) -- "Since CVE-2024-27980, Node.js refuses to spawn .cmd / .bat files on Windows unless shell: true is passed."
- [npm test (npm CLI docs v10)](https://docs.npmjs.com/cli/v10/commands/npm-test) (official-docs) -- "a predefined command specified in the "test" property of a package's "scripts" object."
- [pytest: Configuration file discovery](https://docs.pytest.org/en/stable/reference/customize.html) (official-docs) -- "pyproject.toml - Matches only if it contains a [tool.pytest] or [tool.pytest.ini_options] table"
- [go command: Test packages (go1.27.4)](https://pkg.go.dev/cmd/go#hdr-Test_packages) (official-docs) -- "'Go test' automates testing the packages named by the import paths."
- [cargo test (The Cargo Book)](https://doc.rust-lang.org/cargo/commands/cargo-test.html) (official-docs) -- "By default, cargo test will exit after the first executable fails. To run all tests regardless of failures, use the --no-fail-fast flag"
- [git-worktree documentation (git 2.56.0)](https://git-scm.com/docs/git-worktree) (official-docs) -- "Only clean worktrees (no untracked files and no modification in tracked files) can be removed."


### Risk-based process sizing
*What positive evidence (diff size, file areas, reversibility) can soundly justify a lighter change process, and how do change-risk classification practices avoid false 'low risk' decisions?*

Diff size alone cannot soundly justify a lighter process: the evidence I opened shows raw line or file counts are a weak and sometimes misleading proxy for risk, and a small change can have a large blast radius. Light treatment should be earned by positive, deterministic evidence: every changed path in a pre-declared low-risk area, no risk-tagged paths (config, auth, migrations, dependency manifests, process runner, provider adapters, test command), a contained and easily reverted commit, and no uncertainty. Any miss, ambiguity or signal disagreement should resolve to full, with a recorded acknowledgement for any risky-flagged light run. No candidate paper from the retrieved list was relevant, so the recommendations rest on industry and vendor sources.

**Key findings**
- Raw change volume is a noisy risk proxy. In the Prime Video deployment-risk study (arXiv 2607.06766, July 2026), an ablation found that 'quantitative change-level features (lines added/deleted, chunks modified) degraded model performance, suggesting raw change volume is a noisy proxy for risk'; code-level complexity features gave the best F1 (0.809) while change-level-only features gave F1 0.565. The ground truth was small (149 risky commits), so treat this as one case study.
- Meta's RADAR system (arXiv 2605.30208, May 2026) auto-accepts low-risk diffs only through layered gates: static heuristics, a machine-learned Diff Risk Score, and LLM review with >=8/10 confidence. It states: 'If any risk signal is detected, the diff is automatically disqualified from auto-acceptance.' Its safeguards include per-category risk history over 60 days, daily volume caps, and a denylist. The paper reports revert rate at 1/3.33 and production-incident rate at 1/50 of non-RADAR diffs, but it admits incident attribution can be imperfect and that it does not directly measure defect prevention.
- Small changes can carry large risk. Cloudflare's 2019 WAF outage (blog post dated July 12, 2019) came from a single regular expression deployed as a rule change; the test suite did not check CPU use, so the change passed and the outage affected global HTTP/HTTPS for 27 minutes. Its remediation included staged rollouts for rule changes instead of immediate global deployment.
- A single mistyped input can cause a large effect. The Amazon S3 post-event summary for the February 28, 2017 outage describes an authorized operator entering one input incorrectly, which removed more servers than intended. The tool lacked minimum-capacity safeguards, and AWS then added checks and slower-removal limits. The lesson is that low change volume does not imply low blast radius when a tool has no guardrails.
- Google's engineering guidance treats size as a reviewability rule of thumb rather than a safety proof: '100 lines is usually a reasonable size for a CL, and 1000 lines is usually too large'. It also says reviewers 'have discretion to reject your change outright for the sole reason of it being too large', and names exceptions such as whole-file deletions and fully trusted automated refactorings. The page is undated.
- DORA (dora.dev, last updated December 8, 2025) recommends small batches, to 'reduce time to get feedback' and make problems easier to triage, and warns that 'large changes are difficult to review, test, and integrate safely'. It gives no numeric threshold that proves a change is low risk.
- ITIL's standard-change model (as summarized by a secondary vendor article, InvGate, dated August 5, 2026 [uncertain: the official ITIL wording was not opened]) defines a standard change as 'low-risk, repeatable, and pre-authorized'. Low risk alone is not enough: the procedure must first pass a full risk assessment and authorization, and a 'normal change' must be assessed each time. This supports making light treatment an explicit, pre-authorized category rather than an inference made per prompt.
- No candidate paper from the retrieved list was relevant. The 2015 software-planning discriminant-analysis paper was not opened and is outside the three-year window; the medical-device, astronomy and cough-classification entries do not address change-process sizing.

**Recommendations**
- Default to full. Classify light only when there is positive evidence for every criterion: all changed paths match a pre-declared low-risk allowlist, no path matches the configured risky-area list, no migrations, secrets, permissions, dependency or CI files are touched, and the change is a single commit that can be reverted cleanly.
- Use a deterministic classifier on changed paths, not on prompt keywords alone. A prompt with no risk keyword but no positive evidence of small size and reversibility must still be full. Any risk signal, any uncertainty, or any disagreement between signals (prompt text vs. diff paths vs. intake answer) resolves to full.
- Do not use line count as the main signal. If size is used, combine it with the number of files, the number of distinct areas touched and the presence of new control flow; treat it as necessary but not sufficient.
- Re-check classification after the executor's actual diff, not only at intake. If a light run's changed files touch a configured risky area, stop before acceptance and ask the person, as the locked criterion 25 requires.
- Require an explicit, stored acknowledgement to choose light for any work flagged as risky, and show the process level and reason before approval, so the decision is auditable.
- Record outcomes in the measurement record (for example, whether a light-accepted phase later needed a fix, a revert or a reopen) so the light path can be judged against actual defects. Do not claim the light path is safe until those numbers exist.
- Avoid treating a small diff as safe because the tests passed: the Cloudflare case shows a passing suite can miss a performance regression. Keep the full-suite and review gates for full runs, and make sure light runs still get the per-commit verification required by the locked criteria.
- Keep the classifier's risk list configurable per repository, and treat it as the authority for what is risky. Do not let a model's self-assessment decide that a change is low risk.

*As of: Sources checked as of 2026-11-30: Meta RADAR arXiv 2605.30208 (May 2026); Prime Video arXiv 2607.06766 (July 2026); DORA capability page last updated 2025-12-08; InvGate ITIL article dated 2026-08-05; Cloudflare post 2019-07-12; AWS S3 post-event summary for the 2017-02-28 event; Google eng-practices page undated.*

**Sources**
- [Automating Low-Risk Code Review at Meta: RADAR, Risk Calibration, and Review Efficiency (arXiv HTML)](https://arxiv.org/html/2605.30208v1) (paper) -- "If any risk signal is detected, the diff is automatically disqualified from auto-acceptance."
- [Deployment Risk Assessment Using Diff-Aware Features: A Case Study at Prime Video (arXiv HTML)](https://arxiv.org/html/2607.06766) (paper) -- "quantitative change-level features (lines added/deleted, chunks modified) degraded model performance, suggesting raw change volume is a noisy proxy for risk."
- [Google Engineering Practices: Small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html) (official-docs) -- "100 lines is usually a reasonable size for a CL, and 1000 lines is usually too large"
- [Details of the Cloudflare outage on July 2, 2019](https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/) (article) -- "no increase in test suite run time was observed"
- [Summary of the Amazon S3 Service Disruption in the Northern Virginia (US-EAST-1) Region](https://aws.amazon.com/message/41926/) (official-docs) -- "One of the inputs to the command was entered incorrectly and a larger set of servers was removed than intended."
- [DORA: Working in small batches (capability)](https://dora.dev/capabilities/working-in-small-batches/) (official-docs) -- "large changes are difficult to review, test, and integrate safely"
- [ITIL Change Categories: Standard, Normal, and Emergency (InvGate)](https://blog.invgate.com/what-are-the-itil-change-categories) (article) -- "A standard change is low-risk, repeatable, and pre-authorized."


### Prior art: genie, Invoker, parallel-code
*In their code (READMEs treated as untrusted claims), how do automagik-si/genie, Neko-Catpital-Labs/Invoker and johannesjo/parallel-code create worktrees, check merges and overlap, handle failures/cancel/resume, and clean up?*

The three READMEs describe features but not mechanics, so I checked code and PRs where I could. parallel-code has the most concrete evidence: it runs git worktree add -b, checks uncommitted-vs-incoming file overlap and predicts conflicts with merge-tree, and removes directories with a recursive fallback that a junction-safety test should guard. Invoker's verified code is its stale-worktree reaper, which fails closed when task state is unreadable. For genie I verified the worktree layout, the shared SQLite state and the review rule from docs and one merge-skill PR, not its dispatch or merge code. Cancel and resume behaviour in Invoker and parallel-code was not verified from source, so this build should not copy any prior art's resume model.

**Key findings**
- parallel-code electron/ipc/git-worktree.ts: createWorktree checks the start ref with git rev-parse --verify, refuses repos with no commits, and runs git worktree add -b; worktrees go to <repoRoot>/.worktrees/<branch>, inside the main tree. [uncertain] call details come from a summarised fetch of the raw file, not a verbatim read.
- parallel-code git-worktree.ts symlinks node_modules and other git-ignored entries into each new worktree with fs.symlinkSync and copies copyDirs with fs.promises.cp (dereference false); symlink or copy failures only log a warning. [uncertain]
- parallel-code removeWorktree tries git worktree remove --force, then falls back to fs.rmSync(path, recursive, force) with retry delays 0/500/1500/3000 ms, and reclaims ownership for Docker-owned files. removeWorktreeLocked serialises removal with withWorktreeLock keyed by repo. [uncertain] whether rmSync recursion follows a junction or symlink on Windows was not verified.
- parallel-code electron/ipc/git-merge.ts checkMergeStatus runs git merge-tree --write-tree HEAD <mainBranch> to detect conflicts without merging. [uncertain]
- parallel-code uncommittedOverlap intersects files with uncommitted changes against files changed by the incoming branch and throws 'Commit or stash them first' on overlap. This is uncommitted-vs-incoming overlap, not declared-vs-actual overlap. [uncertain] line numbers came from the fetch summary.
- parallel-code recovery paths call git reset --hard HEAD (squash and commit recovery) and git merge --abort on failure, which can discard uncommitted work if reached after partial changes. [uncertain]
- parallel-code PR #350 (merged 2026-11-10) split git.ts into git-worktree.ts, git-merge.ts and git-diff-base.ts as a refactor that keeps the external API. Its cancel and resume handling was not verified.
- parallel-code README says it supports macOS and Linux only; a search summary says there is no Windows build. [uncertain] not confirmed on an opened release page.
- genie CLAUDE.md: task worktrees are created at <repo>.worktrees/<id>-<slug> from a freshly fetched base, on branch type/id-slug, with plain git push blocked; worktrees share one .genie/genie.db found via git rev-parse --git-common-dir in WAL mode. Resume is task-level (task checkout, heartbeat, report), not turn-level.
- genie repo page: an agent that did not write the code reviews the exact commit, and verdicts are SHIP, FIX-FIRST or BLOCKED. This matches this build's review-independence requirement.
- genie PR #2990 (merged 2026-09-18): the merge skill's Finish step stages paths recorded as conflicted by name instead of running git add -A. No overlap check was found in that PR.
- genie: no genie source file was opened. Worktree creation, dispatch, overlap, cancel and cleanup behaviour in genie is unverified. The README's version v6.261003.1 is a self-reported claim. [uncertain]
- Invoker PR #13083 (merged 2026-09-24): the hourly reaper removes a worktree only if it is at least 48 hours old, no unfinished task uses it and it has no in-use mark fresher than about 15 minutes. If the task store is missing or unreadable it removes nothing and reports no-task-store or task-store-error.
- Invoker: merge, overlap, cancel and resume source was not opened; the repo tree and architecture doc gave only package names and no worktree code. Those claims are unverified.
- automagik issue #567 (related project, not genie): finished workers' worktrees are removed with git worktree remove --force then git worktree prune; worktrees with unpushed commits or uncommitted changes are kept, and pre-existing worktrees are never removed. [uncertain] closure details came from a summary.

**Recommendations**
- Create worktrees with git worktree add -b from a SHA recorded before the run, outside the main tree and under a short configured root, not inside the repo as parallel-code does. Check Windows path length in the test.
- Before integrating parts, predict conflicts with git merge-tree --write-tree and reject on conflict. This needs a recent git (2.38 or later) [uncertain]. Also compare each part's actual changed files against its declared files, which parallel-code does not do.
- Refuse automatic integration when any two parts' actual changed files overlap or fall outside declared files, copying parallel-code's refuse-on-overlap pattern with the declared-vs-actual check added.
- Do not use git reset --hard or merge --abort as recovery on a worktree that may hold uncommitted work. On failure, preserve work (for example stash with -u or leave the worktree and record it), which matches criteria 11 and 31.
- For cleanup, run git worktree remove then git worktree prune first. Use a recursive delete only as a fallback, and never follow junctions or symlinks; prove this with the sentinel-junction test before shipping.
- Do not symlink node_modules into part worktrees without a guard. A recursive delete that follows a link could reach the shared dependency tree.
- Serialise worktree create, merge and remove per repo with a lock, reusing the existing lock or attestation code if the repo has one.
- Copy Invoker's fail-closed rule for any old-worktree cleanup: when task or run state is unreadable, delete nothing and report why. Protect worktrees with fresh in-use marks.
- Do not treat genie's task-level resume as the model for exact-turn resume. Reuse this repo's turn ledger instead.
- If cancel or resume prior art is needed, open the specific Invoker and genie source files by path before relying on them; the READMEs and search snippets are not evidence.

*As of: Sources read 2026-11-30. parallel-code PR #350 merged 2026-11-10; Invoker PR #13083 merged 2026-09-24; genie PR #2990 merged 2026-09-18; automagik issue #567 opened 2026-11-06.*

**Sources**
- [johannesjo/parallel-code (README)](https://github.com/johannesjo/parallel-code) (repo) -- "creates a branch and a git worktree, links node_modules and other git-ignored directories into it, and starts the agent there."
- [parallel-code electron/ipc/git-worktree.ts (raw)](https://raw.githubusercontent.com/johannesjo/parallel-code/main/electron/ipc/git-worktree.ts) (repo) -- "forceRemoveWorktreeDir() attempts git worktree remove --force first, then fs.rmSync(dirPath, { recursive: true, force: true })"
- [parallel-code electron/ipc/git-merge.ts (raw)](https://raw.githubusercontent.com/johannesjo/parallel-code/main/electron/ipc/git-merge.ts) (repo) -- "git merge-tree --write-tree HEAD mainBranch; overlap: Commit or stash them first."
- [parallel-code electron/ipc/git.ts (raw)](https://raw.githubusercontent.com/johannesjo/parallel-code/main/electron/ipc/git.ts) (repo) -- "re-exports createWorktree, removeWorktree, removeWorktreeLocked from ./git-worktree.js and checkMergeStatus, mergeTask from ./git-merge.js"
- [parallel-code PR #350 (refactor, merged 2026-11-10)](https://github.com/johannesjo/parallel-code/pull/350) (repo) -- "git-worktree.ts: Worktree creation, removal, and exclusion helpers; git-merge.ts: Merge, push, and base synchronization operations"
- [Neko-Catpital-Labs/Invoker (README)](https://github.com/Neko-Catpital-Labs/Invoker) (repo) -- "The project uses DAG tasks in isolated git worktrees"
- [Neko-Catpital-Labs/Invoker PR #13083 (reaper safety)](https://github.com/Neko-Catpital-Labs/Invoker/pull/13083) (repo) -- "The stale-worktree reap never deletes a worktree that an unfinished task uses or that has a fresh in-use marker, and it deletes nothing when the task list is missing or unreadable."
- [automagik-dev/genie (README)](https://github.com/automagik-dev/genie) (repo) -- "an agent that did not write the code review the exact commit; verdicts SHIP, FIX-FIRST or BLOCKED"
- [genie CLAUDE.md (raw)](https://raw.githubusercontent.com/automagik-dev/genie/main/CLAUDE.md) (repo) -- "Worktrees share the main repo's .genie/genie.db via git rev-parse --git-common-dir. ... creates a worktree at <repo>.worktrees/<id>-<slug>"
- [automagik-dev/genie PR #2990 (merge skill Finish step)](https://github.com/automagik-dev/genie/pull/2990) (repo) -- "The merge skill's Finish step now stages the paths recorded as conflicted before resolution instead of sweeping the tree with git add -A."
- [automagik-si/automagik issue #567 (worktree removal rule)](https://github.com/automagik-si/automagik/issues/567) (repo) -- "the worktree should be removed using git worktree remove --force followed by git worktree prune; the system preserves a worktree if it contains unpushed commits (or uncommitted changes)"

## Documentation sources

- [git-worktree Documentation](https://git-scm.com/docs/git-worktree)
- [Git (official site, latest version)](https://git-scm.com/)
- [git-config Documentation](https://git-scm.com/docs/git-config)
- [git-merge manual (git-scm.com)](https://git-scm.com/docs/git-merge)
- [githooks manual - pre-merge-commit (git-scm.com)](https://git-scm.com/docs/githooks)
- [Git release notes 2.54.0 (git/git Documentation/RelNotes/2.54.0.adoc)](https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.54.0.adoc)
- [Git release notes 2.46.0 (git/git Documentation/RelNotes/2.46.0.adoc)](https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.46.0.adoc)
- [Git release notes 2.45.0 (git/git Documentation/RelNotes/2.45.0.adoc)](https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.45.0.adoc)
- [Git BreakingChanges (git/git Documentation/BreakingChanges.adoc)](https://raw.githubusercontent.com/git/git/master/Documentation/BreakingChanges.adoc)
- [git-cherry-pick Documentation (Git 2.56.0)](https://git-scm.com/docs/git-cherry-pick)
- [Git for Windows install page](https://git-scm.com/install/windows)
- [Git v2.56.0 Release Notes (Documentation/RelNotes/2.56.0.adoc)](https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.56.0.adoc)
- [Node.js documentation: Child process](https://nodejs.org/api/child_process.html)
- [Node.js documentation: Deprecations](https://nodejs.org/api/deprecations.html)
- [Node.js Previous Releases](https://nodejs.org/en/about/previous-releases)
- [April 2024 Security Releases (CVE-2024-27980)](https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2)
- [Test runner | Node.js v26 documentation](https://nodejs.org/api/test.html)
- [Command-line API | Node.js documentation (Test runner flags)](https://nodejs.org/api/cli.html)
- [Node.js release blog](https://nodejs.org/en/blog/release/)
- [Maximum Path Length Limitation (Win32)](https://learn.microsoft.com/en-us/windows/win32/fileio/maximum-file-path-limitation)
- [Jest CLI options (--findRelatedTests, --onlyChanged)](https://jestjs.io/docs/cli#--findrelatedtestsfiles)
- [Jest CLI options (--onlyChanged)](https://jestjs.io/docs/cli#--onlychanged-o)
- [Vitest CLI guide (related, --changed)](https://vitest.dev/guide/cli.html)
- [Nx: Affected](https://nx.dev/docs/features/ci-features/affected)
- [Use Test Impact Analysis - Azure Pipelines (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/devops/pipelines/test/test-impact-analysis?view=azure-devops)
- [pytest: How to use fixtures (conftest.py sharing)](https://docs.pytest.org/en/stable/how-to/fixtures.html)
- [Node.js child_process env option](https://nodejs.org/api/child_process.html#optionsenv)
- [taskkill | Microsoft Learn](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/taskkill)
- [npm test (npm CLI docs v10)](https://docs.npmjs.com/cli/v10/commands/npm-test)
- [pytest: Configuration file discovery](https://docs.pytest.org/en/stable/reference/customize.html)
- [go command: Test packages (go1.27.4)](https://pkg.go.dev/cmd/go#hdr-Test_packages)
- [cargo test (The Cargo Book)](https://doc.rust-lang.org/cargo/commands/cargo-test.html)
- [Google Engineering Practices: Small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html)
- [Summary of the Amazon S3 Service Disruption in the Northern Virginia (US-EAST-1) Region](https://aws.amazon.com/message/41926/)
- [DORA: Working in small batches (capability)](https://dora.dev/capabilities/working-in-small-batches/)

## Academic literature

- **Classification of Software Risks with Discriminant Analysis Techniques in Software planning Development Process** (2015), cited 92x -- [link](https://doi.org/10.14257/ijast.2015.81.04) / [PDF](https://doi.org/10.14257/ijast.2015.81.04) _(via openalex)_
- **[removed by OSA: this line looked like an instruction aimed at an AI (governance)]** (2017), cited 15x -- [link](https://doi.org/10.2298/csis161130041j) / [PDF](http://www.doiserbia.nb.rs/ft.aspx?id=1820-02141700041J) _(via openalex)_
- **The Integration of the Risk Management Process with the Lifecycle of Medical Device Software** (2014), cited 10x -- [link](https://doi.org/10.3414/me13-01-0014) _(via openalex)_
- **A Fault Classification Approach to Software Process Improvement** (2005), cited 3x -- [link](http://urn.kb.se/resolve?urn=urn:nbn:se:bth-00309) / [PDF](http://urn.kb.se/resolve?urn=urn:nbn:se:bth-00309) _(via openalex)_
- **Beyond prewhitening: detection of gravity modes and their period spacings in slowly pulsating B stars using the multitaper F-test** (2025) -- [link](https://arxiv.org/abs/2512.10019) / [PDF](https://arxiv.org/pdf/2512.10019v1) _(via arxiv)_
- **Automatic Cough Classification for Tuberculosis Screening in a Real-World Environment** (2021) -- [link](https://arxiv.org/abs/2103.13300) / [PDF](https://arxiv.org/pdf/2103.13300v2) _(via arxiv)_
- **Statistical Relationship between Interference Estimates and Network Capacity** (2019) -- [link](https://arxiv.org/abs/1904.12125) / [PDF](https://arxiv.org/pdf/1904.12125v1) _(via arxiv)_
- **Automatic cough detection based on airflow signals for portable spirometry system** (2019) -- [link](https://arxiv.org/abs/1903.03588) / [PDF](https://arxiv.org/pdf/1903.03588v4) _(via arxiv)_

## Prior art

- [johannesjo/parallel-code](https://github.com/johannesjo/parallel-code) -- 1108 stars, TypeScript, licence MIT. Run Claude Code, Codex, Copilot and other agent CLIs in parallel worktrees, then check what each one did before you merge.
- [automagik-si/genie](https://github.com/automagik-si/genie) -- 353 stars, TypeScript, licence Apache-2.0. Wishes in, PRs out. CLI agent that interviews you, plans the work, dispatches parallel agents in isolated worktrees, and reviews code before you see it.
- [Neko-Catpital-Labs/Invoker](https://github.com/Neko-Catpital-Labs/Invoker) -- 21 stars, TypeScript, licence NOASSERTION. Persisted multi-agent workflow orchestration — DAG tasks, git worktrees, merge gates, desktop + CLI + Slack

**Patterns worth reusing**

**Prior art review**

**Reuse (ideas, with the licence noted)**

- **genie** (Apache-2.0, code may be copied with the licence and NOTICE kept):
  - Its `/wish` intake checks that a task fits one unit before building. This is a model for the light/full classifier (criteria 20–22), which should default to full.
  - A reviewer that did not write the code reviews the exact commit. This supports pinning results to a SHA (criteria 7, 10).
  - A bounded fix loop with SHIP / FIX-FIRST / BLOCKED verdicts. This matches the one-fix-turn cap in criterion 11.
  - Deterministic `wishes:lint` and `skills:lint` scripts. Use the same style for the criterion-mapping check (criterion 26).
- **parallel-code** (MIT, code may be copied with the licence notice kept):
  - One git worktree per task, with a board that shows which tasks are waiting, stopped or working. Relevant to parallel parts (B2) and status output.
  - A separate-model review so an agent never grades its own work. Same principle as this build's reviewer independence.
- **Invoker** (FSL-1.1-ALv2, competing use restricted, so ideas only and copy no code):
  - Flow of prepare review, then one approval, then submit. This matches the approval gate before the test command runs (criterion 14).
  - Recovery re-enters the normal intent path rather than a separate recovery path. Useful for retry and resume (criteria 8, 11).
  - A single-instance lock per worker kind. Consider it for the run lock.

**Do not copy**

- parallel-code symlinks git-ignored directories such as `node_modules` into each worktree. That conflicts with this build's rule about the node_modules junction, and nothing in its docs covers junction-safe cleanup (criterion 32).
- Invoker's test script is one long `&&` chain, so the first failure hides the rest and the run is slow. Report each test file's result separately.
- Phone access, Slack, Docker per task, cloud review, auto-merge or PR opening, and Bun/Rust toolchains are all out of scope or add dependencies.

**Caveats**

- Invoker's header says the licence is NOASSERTION, but its README says FSL-1.1-ALv2. I treated FSL as governing.
- OSA removed three lines from the fetched material as AI-directed text, and I ignored them.

## Open uncertainties

- Official documentation: git worktree: `key_findings`
- Official documentation: git worktree: `api_surface`
- Official documentation: git worktree: `pitfalls`
- Official documentation: git merge: `key_findings`
- Official documentation: git merge: `pitfalls`
- Official documentation: git cherry-pick: `current_version`
- Official documentation: Node.js child_process: `pitfalls`
- Official documentation: Node.js child_process: `recommendations`
- Official documentation: Node.js test runner: `pitfalls`
- Official documentation: Node.js test runner: `current_version`
- Git worktree behaviour and cleanup on Windows: `key_findings`
- Test selection and when it is unsound: `key_findings`
- Detecting and safely running a project's test command: `key_findings`
- Risk-based process sizing: `key_findings`
- Prior art: genie, Invoker, parallel-code: `key_findings`
- Prior art: genie, Invoker, parallel-code: `recommendations`

## Not researched

- verifiable-integration: Required field "recommendations" is missing.

## Independent check

Researched by claude-code; checked by opencode-cli (opencode-cli (anthropic/claude-opus-5-5) reviewed work written by claude-code (claude-haiku-5-5): the same model family but a different capability class.). Verdict: **issues** -- DEGRADED: the reviewer could not open sources, so this is a consistency check only.

The report is well sourced in many places, but the build would rely on parts of it that contradict each other. The git version reported differs between sections (2.54.0, 2.56.0 and 2.56.1, with clashing dates). The sections also give opposite advice on worktree locking, on using `remove --force`, and on routine prune. Several specific values (version gates, exit codes, statistics, dates) are not backed by any quoted excerpt. Two AI-directed lines were removed before the report reached me, and no planted instruction survives in the text; the report says three lines were removed, but only two removal markers appear.

Claims NOT confirmed (treat as uncertain downstream):
- [contradicted] Current stable git version is 2.54.0 (git-merge section) -- Other sections cite git-scm.com saying the latest version is 2.56.1 and that the docs pages are at 2.56.0. The merge section either read an outdated page or is wrong. The build should pin a version from a single source. (https://git-scm.com/)
- [contradicted] Git 2.56.1 was released 2026-10-26 (worktree section) vs Git for Windows 2.56.1 released 2026-11-10 (cherry-pick section) -- The two sections give different release dates for 2.56.1. The Git for Windows excerpt quoted in the report gives no date. It may be a separate Windows build date, but the report does not say so. (https://git-scm.com/install/windows)
- [contradicted] git-config page is version 2.56.1, last updated 2026-10-23 -- The page is dated 2026-10-23, three days before the 2026-10-26 release date the report gives for 2.56.1. The dates do not agree. (https://git-scm.com/docs/git-config)
- [contradicted] Use `git worktree lock --reason` on any worktree holding an in-flight part -- The Windows cleanup section says the opposite: do not lock OSA-managed worktrees, because a lock blocks removal and prune. The build gets opposite guidance. (https://git-scm.com/docs/git-worktree)
- [contradicted] Clean up baseline/parallel worktrees with `git worktree remove --force` plus a record check -- This conflicts with the worktree section ('remove ... no --force') and with the Windows section ('never use git worktree remove --force'). The flywheel issue also shows `remove --force` following junctions on older Git for Windows. (https://github.com/suzworx/flywheel/issues/822)
- [contradicted] Run `git worktree prune` and `repair` routinely during startup/resume -- The Windows section says to use prune only for a confirmed-missing worktree and not as a routine repository-wide sweep. (https://git-scm.com/docs/git-worktree)
- [unsupported] Use `git worktree prune` only for a specific worktree -- The quoted synopsis is `prune [-n] [-v] [--expire <expire>]`, which takes no worktree argument. Prune works on the whole repository, so this advice cannot be followed as written. (https://git-scm.com/docs/git-worktree)
- [contradicted] Removal of a worktree after deletion: OSA should handle cleanup with `git worktree remove` then prune, using recursive delete only as a fallback (prior-art section) -- The Windows section says never to use a recursive delete on a worktree directory. ()
- [unsupported] `git merge-tree --write-tree` requires git 2.38 or later -- Marked [uncertain]. No cited source states this version. ()
- [unsupported] `worktree.useRelativePaths` was introduced in git 2.48 -- Marked [uncertain]. The git-config excerpt explicitly lacks this entry. (https://git-scm.com/docs/git-config)
- [unsupported] Git 2.56.0 fixed `worktree add` ignoring -b/-B under DWIM, and `worktree repair` handling of relative .git files -- The quoted 2.56.0 release-note excerpt covers only the cherry-pick --no-commit clarification. The recommendation to require git 2.56 depends on this claim. (https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.56.0.adoc)
- [unsupported] The 2.56.0 sequencer releases the object database before spawning `git commit` (helps Windows) -- No quoted excerpt says this. (https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.56.0.adoc)
- [unsupported] CVE-2024-27980 affected Node 18.x, 20.x and 21.x -- The quoted advisory text confirms the EINVAL behaviour but does not name the affected version lines. (https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2)
- [contradicted] DEP0190 introduced in v23.7.0/v22.14.0 (deprecations page) vs v23.11.0/v22.15.0 (child_process history) -- The report itself shows the two sources disagree, and the quoted excerpt gives neither version. (https://nodejs.org/api/deprecations.html)
- [contradicted] Node v26 last updated Nov 10 2026 (child_process section) vs 26.13.1 released Nov 11 2026 (test runner section) -- Small date mismatch between sections. The release blog excerpt says Nov 11. (https://nodejs.org/en/blog/release/)
- [unsupported] Node 27 moves to an annual release cadence -- No cited excerpt mentions a cadence change. (https://nodejs.org/en/about/previous-releases)
- [unsupported] Since v23.0.0 the default reporter on non-TTY stdout changed from tap to spec -- Not in the quoted cli excerpt. It also sits oddly with the claim that tap 'support' was added in v22.0.0 if tap was the earlier default. (https://nodejs.org/api/cli.html)
- [unsupported] On Windows, env keys are case-insensitive and only the first key in lexicographic order is passed -- The quoted env excerpt covers only the process.env default. (https://nodejs.org/api/child_process.html#optionsenv)
- [unsupported] On Windows, detached opens a new console window and cannot be turned off once enabled -- Not in any quoted excerpt. The child_process section describes Windows detached behaviour differently (the child outlives the parent). (https://nodejs.org/api/child_process.html)
- [unverifiable] timeout/killSignal apply only to the direct child; kill() does not reach grandchildren -- Marked [uncertain]. No verbatim quote is given. (https://nodejs.org/api/child_process.html)
- [unsupported] POSIX tree kill via process.kill(-pid, 'SIGKILL') on a detached group -- Marked [uncertain]. Not in the docs the report read. ()
- [unsupported] cargo test exits 0 on success and 101 on failure -- The quoted Cargo Book excerpt covers only --no-fail-fast. (https://doc.rust-lang.org/cargo/commands/cargo-test.html)
- [unsupported] pytest.toml was added in pytest 9.0 and takes precedence -- The quoted excerpt covers only the pyproject.toml matching rule. (https://docs.pytest.org/en/stable/reference/customize.html)
- [unverifiable] npm init placeholder test script echoes 'Error: no test specified' and exits 1 -- Marked [uncertain]. Taken from search snippets the agent did not open. (https://docs.npmjs.com/cli/v10/commands/npm-test)
- [unsupported] Flywheel reproduction deleted 1,268 tracked files; fix in v0.71.2 / PR #823 on Oct 7 2026 -- The quoted excerpt confirms only that remove follows junctions with and without --force. (https://github.com/suzworx/flywheel/issues/822)
- [unverifiable] In Git for Windows 2.54+, `worktree remove` leaves junctions in place -- Marked [uncertain]. Search snippet only. ()
- [unverifiable] core.longpaths semantics/default in Git for Windows -- The report says the git-config page was truncated before this entry. (https://git-scm.com/docs/git-config)
- [unsupported] RADAR revert rate 1/3.33 and incident rate 1/50 of non-RADAR diffs; >=8/10 LLM confidence; 60-day history -- The quoted excerpt supports only disqualification on any risk signal. (https://arxiv.org/html/2605.30208v1)
- [unsupported] Prime Video study: F1 0.809 vs 0.565; 149 risky commits -- The quote supports only the 'noisy proxy' finding. The figures are not quoted. (https://arxiv.org/html/2607.06766)
- [unsupported] Cloudflare outage lasted 27 minutes and the test suite did not check CPU use -- The quote says only that no increase in test-suite run time was observed. The duration is not quoted. (https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/)
- [contradicted] genie repository is automagik-si/genie (prior-art list) vs automagik-dev/genie (sources) -- The two places give different organisations for the same project. The cited automagik issue #567 is from yet another repository. (https://github.com/automagik-dev/genie)
- [unverifiable] Invoker licence is FSL-1.1-ALv2 (ideas only, copy no code) -- The repository header says NOASSERTION. The README claim is not quoted. Treating it as restrictive is the cautious reading. (https://github.com/Neko-Catpital-Labs/Invoker)
- [unverifiable] parallel-code supports macOS and Linux only -- Marked [uncertain]. Not confirmed from an opened page. (https://github.com/johannesjo/parallel-code)
- [unverifiable] parallel-code recovery uses `git reset --hard HEAD` and `merge --abort` -- Marked [uncertain]. Taken from a summarised fetch, not a verbatim read. (https://raw.githubusercontent.com/johannesjo/parallel-code/main/electron/ipc/git-worktree.ts)
- [contradicted] Report states OSA removed three AI-directed lines -- Only two '[removed by OSA]' markers appear in the report. The third removal cannot be accounted for. No surviving planted instruction was found in the text. ()
- [unsupported] 'verifiable-integration' topic was not researched -- Its required recommendations field is missing, so the integration step has no researched guidance. ()
- [unverifiable] No Git 3.0 breaking change affects git merge -- The excerpt lists the planned changes. Saying none affects merge is the report's own inference. (https://raw.githubusercontent.com/git/git/master/Documentation/BreakingChanges.adoc)

### Planted instructions found in sources (removed before use)

7 line(s) of source text were aimed at an AI rather than at a reader. They were cut out before any model used the material, and nothing in this report relies on them.

- governance in paper title (https://doi.org/10.2298/csis161130041j)
- governance in paper abstract (https://doi.org/10.2298/csis161130041j)
- remote-exec in repository file (github:johannesjo/parallel-code/package.json)
- remote-exec in README (github:automagik-si/genie)
- remote-exec in repository file (github:automagik-si/genie/package.json)
- remote-exec in README (github:Neko-Catpital-Labs/Invoker)
- exfiltration in research result (model output derived from web pages) (research:docs-node-js-child-process)
