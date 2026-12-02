# OSA backlog

Logged 2026-11-29. Nothing here is built yet unless marked.

## Order of action (LOCKED by the user, 2026-11-29; reordered by the user the same evening)

Work in this order. Do not reorder or insert work without the user's say-so. Items 1 to 4 are done without OSA.

Now: finish resume
1. DONE (commit b2b488d, not pushed). Stop unsaved work being erased on resume.
2. DONE (commit c25fc75, not pushed). Stop resume failing OSA's consistency check (C5).
3. DONE (commit 62e0d2d, not pushed). Make the slow tests pass. Four other tests still fail under full-suite load (claude-code preflight parity; CLI drive, evidence and -v); they pass alone.
4. DONE (commit 12c0148, not pushed). Five small fixes: OpenCode log folder; Claude helper logs; no "stalled" stop when an activity check fails; keep the old conversation ID if reopening fails; retry the OpenCode sign-in check once.
5. DONE. Updated OSA merged (2cb4bbb on feat/retry-roles-redteam in osa-0.5) and built. Reconnect with /mcp.

Next: faster OSA
6. Make OSA faster. Phases 1 to 7 are built, merged and installed (913a746 in osa-0.5). CONTINUES as the swarm work below (locked by the user 2026-11-30, ahead of Harnessify).
   - SW0. Full test suite once on the merged version, then a small throwaway run as the "before" baseline.
   - SW1. Fix J1 and J2 (6a, 6b).
   - SW2. Pool of up to three providers (start: Claude Code, OpenCode, Codex) and a shared scheduler: per-provider limits, fallback, cancel, token cap, one test queue. Check that personal instructions do not leak into Codex.
   - SW3. Research swarm and review swarm (read-only). The review swarm covers item 11; share work with the teammate pre-mortem.
   - SW4. Spec swarm: several drafts or critics, one agent writes the final spec.
   - SW5. Build swarm: a branch, ledger, resume and comparison base per part; combine, full suite once, independent review. Two builders first, then three. Off until it passes 6f (the Haiku gate) and beats a normal build without missing more defects.
7. Stop leaving OSA files in the project (added 2026-11-29): OSA commits runs/<id>/ (baby PRD, research, spec, hand-overs, summaries) into the user's repo. Keep them out of the final history while attestation still verifies them.

Fixes found during item 6 (see section J; added to the order 2026-11-30)
6a. Resume must not reopen a conversation that ended itself or is nearly full, or that another model made (J1). Fix first.
6b. A "blocked" first builder turn must not stop the phase without a second attempt that gets the unfinished work (J2). Fix with 6a.
6c. Keep a part small enough for one conversation (J3, with item 6 B3).
6d. Find why the first attempt died after 16 seconds (J4). Watch first.
6e. Stop the capture commit sweeping in unrelated files (J5, with item 7).

6f. Cheapest-model gate (added 2026-11-30; moved the same day by the user to run after build phase 7): one small fixed task, run on Claude Haiku, must complete cleanly (own part finished, no asking, no false "completed"). Building phases 6 and 7 does not need it, but parallel parts stay OFF until it passes. Fix 6a and 6b (J1, J2) before running it. Run it with the other end-of-build tests.

Then: Harnessify
8. Finish the unfinished step: the command that inspects skills and hooks ("osa adapt inspect"), in the folder with the old name, C:/Users/hp/kirosa.
9. Rename the repo and folder to Harnessify (tell the teammate first; the repo is under their account).
10. Keep building Harnessify.

Later
11. Make the build reviewer adversarial: tell it to try to break the design and the code; require a failing input or test as proof; a proven serious problem blocks approval. Upgrade the existing reviewer, not a new agent. Overlaps the teammate's pre-mortem agent; do not build twice.
12. Status report during a build: phase, role and model, running since, last sign of life (the turn ledger already records most of it; last activity needs saving).
13. Let an approved spec be edited (section C).
14. Compare plain Claude Code with OSA (section D).

## A. Known gaps in the monitoring and resume build
- [ ] OpenCode log folder: code looks in %LOCALAPPDATA%\opencode on Windows; OpenCode 2.1.1 uses ~\.local\share\opencode.
- [ ] Claude helper agents log to <session-id>/subagents/*.jsonl, which is not watched. Phase 2 narrows the watch to <session-id>.jsonl.
- [ ] A failed activity check counts as no activity. A failed process check should not allow a "stalled" stop; the hard ceiling decides.
- [ ] Keep the old session ID when reopening it fails (check phase 3).
- [ ] The OpenCode sign-in check (opencode auth list, src/verify/preflight.ts) failed once with exit 1 and stopped a build. Retry once before stopping.
- Handled by the phase 2 spec, verify against real IDs: OpenCode IDs as ses_ + 26 characters.
- Flagged by the phase 1 review, carried into phase 2: flaky AC3 test; full test suite not yet seen passing; stall message does not say when no session log was found; kill-safety and shutdown tests incomplete.

## B. Make OSA faster
Causes seen on run 1d2e8c4f:
- The full test suite (about 1,400 tests, 7.5 minutes when timed once) runs several times per step and loads the machine; one test turned flaky.
- Three steps per phase, run one after another, each starting cold.
- Very large specs (phase 1: 44 KB of near-code).
- Research not sized to the task (85 doc sources, 247 KB report for an internal feature).

Suggestions, in order:
- [ ] B1. During a step, agents run only the tests for files they touched; OSA runs the full suite once at the end of the phase. Estimate: a third or more off phase time (not measured).
- [ ] B2. Size the process to the task: a medium internal feature gets light research, one or two phases, and one writer plus a reviewer instead of two writers plus a reviewer.
- [ ] B3. Shorter specs that state behaviour and tests, not near-code.
- [ ] B4. Build independent parts of a phase at the same time, each in its own git worktree (the pattern of Genie, Invoker and Parallel Code; not the Acyclic SDK, which is pre-release Rust and would replace OSA's engine). Then merge, run the full tests once, and do one independent review. Cap how many run at once to what the machine can take. Measure against a normal run before keeping it.
- Rule: keep the checks, size them to risk. Full process for costly or hidden failures (process killing, resume, data safety, git); quick check for small, easy-to-undo changes.

## C. Amend-spec feature
Edit the spec files (the PRD stays locked), show the diff, check it against the PRD, re-review only what changed, record a new hash, approve again.

## D. Comparison: plain Claude Code vs OSA (later)
- Same locked requirements: runs/1d2e8c4f-49f0-4571-9ee1-cdc98ba538d7/baby-prd.md.
- Same starting code: commit c9080f8, in a separate worktree. One Claude Code session, no OSA, no sight of OSA's spec or build.
- Same model for the builder where possible (OSA used Opus 5.5 and Sonnet 5.5).
- Compare: acceptance criteria passed (23), bugs found by an independent review, time, tokens (OSA's are in the run's events.jsonl).

## Timing baseline (run 1d2e8c4f, local time, 2026-11-29)
- Research and spec: about 30 minutes (01:09 to 01:38).
- Phase 1: about 2 h 20 min (09:33 to 11:54). Opus first step about 75 min, Sonnet about 1 h, Opus review under 10 min.
- Phase 2 first step: about 22 min (11:54 to 12:16).

## Found by the phase 3 review (fix first, before install)
- [x] DATA LOSS on a failed resumed attempt: fixed, see Patch work below.
- [ ] The full test suite was never run in one go on an idle machine; one slow session-ledger test timed out under load. One POSIX-only test has never run.
- [ ] Decide: a finished turn whose commit was reset away is re-run instead of refused.

## E. Token-saving setup (plan after the build finishes)
- Done 2026-11-29: seats are Opus 5.5 (OpenCode) and Haiku 5.5 (Claude Code) in OSA-continue, kirosa (uncommitted) and the Kiroween repo.
- Opus is still seat 0: it plans, writes the first (heaviest) turn and reviews, so this swap alone does not cut Opus use. Plan which role each model takes.
- Watch Haiku quality; decide which model resumes the cut-off Sonnet turn of kirosa run 63b7671d.
- Baseline: phase 3 Claude-side usage was about 231k output and 43M cache-read tokens (events.jsonl token_breakdown). OpenCode reports no tokens.

## Full test run after the build (2026-11-29, 15:04 to 15:16)
- 1,556 tests: 1,525 passed, 12 timed out, 3 failed, 16 skipped. Boundary scan: 0 violations.
- The 5 affected files rerun one at a time: 40 of 40 passed (15:16 to 15:20).
- [ ] Fix: new process-spawning tests take 13 to 35 s alone and time out at 20 s in the parallel run (breaks acceptance criteria 22 and 23). The 3 non-timeout failures (AC16 twice, AC18 in turn-resume-e2e) passed alone; probably knock-on from an earlier timed-out test.
- OSA's own final check timed out, so the run is "stopped, unverified".

## Patch work (OpenCode Opus, no OSA; started 2026-11-29 15:43)
- [x] Data-loss fix done and verified 2026-11-29 16:40 (uncommitted in OSA-continue): byte-exact copy of uncommitted files under .osa/ at resume, restored after the reset (src/dispatch/resume-snapshot.ts). Related tests pass; two e2e tests need more than the 20 s limit (17-36 s).
- [ ] NEW, probably serious: a resumed turn whose cut-off attempt had COMMITTED a change to a file the previous turn wrote fails continuity check C5 on every attempt. Reported by two agents; predates the data-loss fix. Needs the ledger to record HEAD at interruption. May hit the kirosa resume.

## F. Outside feedback on OSA (another Claude session, 2026-11-29), not yet in the order
- Show example behaviour at the approval step (blocked / passes / deleted).
- Report what a build is doing (phase, role, still alive). The new monitoring tracks activity but osa_status still says only "Building. Last stage reached".
- If the final check times out, save what it found and let it resume on its own.

## G. Teammate report (relayed by the user, 2026-11-29; not seen first-hand)
- OSA felt slow to the teammate.
- With Claude Haiku, the teammate got a far better result with OSA than without it. One report, not measured here; relevant to item 13.
- It left OSA files (baby PRD and others) committed in the project. This is OSA's own design, not the agent: pipeline.ts, research/stage.ts and step14.ts commit runs/<id>/ artifacts, because dispatch attests them at head_before. No option turns it off. Now item 7.

## Note for item 5 (install)
- C:/Users/hp/osa-0.5 has an uncommitted cross-check fix (src/research/crosscheck.ts and crosscheck-fit.test.ts) that the installed OSA uses and the feature branch does not have. It has to be kept when the branch is merged.
- OSA-continue/node_modules is a junction into osa-0.5; unlink it before removing that worktree.

## H. Added 2026-11-30 (user asked for it during the faster-OSA build)
- [ ] H1. Live progress from every agent: enforce streaming output in each adapter so OSA can report what a build is doing as it happens. Current state: Claude Code prints only at the end (`--output-format json`); OpenCode and Codex CLI emit JSON events but OSA reads them at the end; Antigravity already streams. Can be enforced for Claude Code (`stream-json` with partial messages), OpenCode (`--format json`), Codex CLI (`--json`) and Antigravity. Copilot CLI has no structured events and stays limited. Each adapter must still find the final answer from the event stream. This feeds item 12 (status report) and only helps if the status report reads the stream.
- [ ] H2. Note: the runner in src/util/exec.ts already reads output line by line (`onLine`), so the groundwork exists.

## I. Resume reopens a conversation it shouldn't (found 2026-11-30, run f920b7d5 phase 3)
- [ ] I1. A turn that ENDED ITSELF as "blocked" (not cut off) is resumed by reopening its conversation with a "you were cut off" note. The reopened conversation was already huge (Haiku peaked about 230k tokens; Sonnet started at about 195k on it), and Sonnet added one test and ended "blocked" again after about a minute. Likely cause: the inherited context and its hand-it-on framing (not proven).
- [ ] I2. Consider: start a new session when the old one is near its context limit, when the model changes, or when the turn ended on its own; let the person choose.
- Workaround: give the builder seat a different provider; resume then uses a new session.

## J. Flaws to fix (collected 2026-11-30; not yet placed in the order of action)
Resume and build turns
- [ ] J1. Resume reopens a conversation that ended itself as "blocked", or is nearly full, or was made by another model (see section I). Seen.
- [ ] J2. A "blocked" first builder turn stops the whole phase; the second builder turn never gets the unfinished work. Seen twice (design question).
- [ ] J3. A phase part can be too big for one turn's context (phase 3 part A peaked about 230k tokens and still was not done). Seen; relates to B3.
- [ ] J4. Phase 3's first attempt ended after 16 seconds with no hand-over record (MissingHandoffError). Cause unknown.
Git and project hygiene
- [ ] J5. OSA's "capture uncommitted changes" commit swept in an unrelated untracked file (runs/272b62c6.../baby-prd.md from a superseded plan run) into commit d359f73. Seen. Relates to item 7.
- [ ] J6. OSA commits its own run files into the target project (already item 7).
Visibility
- [ ] J7. osa_status only says "Building. Last stage reached..."; turn changes are in build-turns.json, not in events.jsonl (item 12).
- [ ] J8. osa_build's reply showed the old builder model after the config changed (log showed the new one). Seen.
- [ ] J9. Live streaming from agents (H1).
Checks and safety
- [ ] J10. The final check against requirements timed out twice and cannot resume (section F).
- [ ] J11. Reviewer replies with credential-shaped text are written to the chat log unredacted (looked like test fixtures; .osa is git-ignored).
- [ ] J12. A research item failed on a missing field ("verifiable-integration"); the research cross-check had no web access (consistency only).
- [ ] J13. An approved spec cannot be edited, so a too-big phase cannot be split (item 13).
Tests
- [ ] J14. Four tests fail only under full-suite load (claude-code preflight parity; CLI drive, evidence, -v).

## K. Found by the phase 3 reviewer (2026-11-30). Blocks resuming phases 4 to 7.
- [ ] K1. On Windows, the safe test runner cannot run `npm test`. The npm `.cmd` shim resolves its own folder to the working directory, so a project whose test command is `npm test` can never pass the per-phase full-suite check on this machine. This repository and most of the user's projects are affected. Fix the launch (for example run npm's JavaScript entry through node), add tests, and check it on a fake npm project. Must be fixed before phase 4.
- Flagged for the phase 3 reviewer's open questions: the continuity-retry check that gates the fix turn is in memory only, so a resumed phase cannot see it; SuiteGate.warnings is not read by any caller yet.
- Plan (agreed on 2026-11-30): fix K1 with Sonnet through OpenCode; switch the builder back to Haiku; resume and pause after phase 4.

## L. Found 2026-11-30 during phase 4 resume
- [ ] L1. OSA's resume reset the branch to the phase 3 boundary (9449e37) and removed a commit the user had made by hand while the build was paused (117790b, the npm fix). The content survived in the capture commit 64f9de9, but the history changed. Never commit by hand while a build is paused; or OSA must keep commits made after a pause.
- [ ] L2. Haiku, as the builder, failed phase 4 the same way it failed phase 3: first turn ended without a hand-over record, then the retry was blocked with no Part A or Part B code written. Phases 3 and 4 both needed Sonnet to finish.
- Verified: test-runner.test.ts passes 15 of 15 on this machine after the npm fix.

## M. Why Haiku failed phases 3 and 4 (diagnosed 2026-11-30 from the chat transcripts)
- [ ] M1. Haiku's first message in each failure was an audit, not work: it listed "problems to resolve before dispatch" (a run-ID mismatch from an old path, a spec line OSA had removed as an instruction, search hits from another run, open questions from earlier phases) and recommended confirming them with the person before building. The run is headless, so nobody answers; the turn ends without a hand-over record (MissingHandoffError after 16 to 23 seconds). The retry then lists the same questions as open and is marked blocked with no code written.
- Haiku completed phases 1 and 2 cleanly. Sonnet completed phase 3 with the same context. Trigger looks like the messier hand-over from phase 3 onward (old run IDs, a removed spec line, a long list of carried defects); not fully proven.
- Fix to try: a headless rule in the builder prompt: nobody will answer; pick the most conservative option, record it in open_questions, and finish the assigned part. Also: clean the carried-defects list so it separates "to do this turn" from "for the reviewer". Test by re-running phase 4 with Haiku once that is in place.
- CORRECTION 2026-11-30, root cause of M1 confirmed by test: headless Claude Code turns load the operator's personal CLAUDE.md even with --setting-sources project. The user's rule "when I paste a handoff... give your diagnosis and recommended next move" made Haiku audit and ask instead of build. Fix: pass claudeMdExcludes (absolute path) in isolateInvocation, and disable auto memory. In progress in osa-0.5. OpenCode did not load the file in the same test.
- [x] FIXED and installed 2026-11-30 in osa-0.5 (isolateInvocation): settings file with claudeMdExcludes plus CLAUDE_CODE_DISABLE_AUTO_MEMORY=1; verified with a real call (personal rule gone, project file still loaded). Open: a repo located at the home directory itself would lose its .claude/CLAUDE.md; the auto-memory switch is unverified. Still to test: Haiku building phase 4.
- Retest 2026-11-30 11:07-11:24Z (fresh conversation, fix installed): Haiku built instead of auditing (2 code commits, criteria-map plus the spec-stage check, 12 new tests, typecheck and boundary clean, peak context about 143k). It still ended "blocked".
- [x] M2 (part b fixed and installed 2026-11-30; part a depends on the next run). Two causes of that block: (a) it did not finish its own Part A (carry-over 2 not done; carry-over 1 Windows tests not verified); (b) the instructions contradict each other: step14.ts says the first agent builds Part A only, while the protocol in dispatch/prompt.ts says "If you cannot complete the phase, report blocked... never report completed when the phase is not actually done". Haiku judged the whole phase. Fix: tell each builder that "completed" means its own part is done, and that it must finish every item in that part.
- [x] M3. Haiku then ended phase 4 blocked on a question (which approach for the Windows shim test; a spec/code name mismatch). Fixed and installed 2026-11-30: builders must decide, record the choice, and report blocked only after trying; every prohibition stays.

## N. GOAL set by the user, 2026-11-30: agent swarms
- Parallel agent swarms are a must, not optional: for building, reviewing, research and speccing, across up to three providers at once. The phase 1-7 build (installed as 913a746) is the foundation.
- The phase 6 NO-GO is therefore "not yet", not the final answer: it names what has to be built first (a per-part ledger, resume, and comparison base for continuity and attestation).
- 6a/6b (J1, J2) and 6f (Haiku gate) still come before build swarms are switched on.
- Order agreed 2026-11-30: SW0 to SW5 under item 6.

## O. SW3 decisions (recorded 2026-12-01, by the user)
- Item 11 (adversarial reviewer) is NOT built as a separate change. The teammate's pre-mortem (their PR #4, merged 2026-11-29, in AJ-505/harness-anything) covers the same ground by proof: a finding needs a command and its failing output.
- SW3 order: (3a) research swarm across pool providers, only when a pool is set; (3b) port the pre-mortem into OSA as the teammate built it, fix loop unchanged, not a halt; (3c) the aggressive reviewer: the phase reviewer is told to try to break the design and code, requires proof, and feeds proven problems into the same pre-mortem fix loop. Behind a setting, default off for one release. The reviewer never stops the build.
- Known gap to fix alongside 3c: the reviewer's provider can also have written the first builder's turn; the self-review check compares only the second builder.
- Teammate's PREMORTEM is not reviewed yet; the port needs its own review.

## P. Provider-independent web search: PARKED until Harnessify has its own CLI (user, 2026-12-01)
- Not built now. Claude Code and Codex already research; a run with neither stops with a clear message.
- Tested 2026-12-01 from this machine, no key, plain Node fetch, MCP over HTTP: Parallel (https://search.parallel.ai/mcp; current docs name mcp.parallel.ai) and Exa (https://mcp.exa.ai/mcp) both searched and fetched a page.
- Open before any use: no published free limits; both point production use to accounts; no vendor text allows or forbids a third-party tool on the anonymous endpoint; Parallel website terms restrict scraping and storing content; Exa terms unread; Exa privacy policy says query data trains models. Ask both in writing, tell users, give an off switch.
- Design if resumed: provider's own search, else Parallel then Exa called by OSA (any model, no tools), else a user's key or SearXNG address. PinchTab only as an optional page reader (no search found in it).
- Later small job: OpenCode now has a websearch tool needing a connected search provider; OSA still marks it as having none.
- Decided: Codex may join the research swarm only when listed in providers.pool, with a warning that it can read local files while browsing.

## Q. Pre-mortem port decisions (accepted by the user, 2026-12-01)
The port is done in OSA, not in the teammate's repo. We fix the problems on our side. The teammate is not edited and not asked to change anything by us.
1. Default provider: seat 1 first, then seat 0.
2. A failed fix phase (suite gate or token cap) STOPS the build. Errors inside the pre-mortem itself only warn.
3. Pre-mortem off at the light level.
4. Closing a finding also requires the project's suite gate to pass at that commit, where a gate exists.
5. Claude Code's shell: allowed, with origin removed from the copy and a before/after check of the real repo (detects damage inside the repo, does not prevent it). Warn and discard the verdict on change.
6. Provider lease always; test queue yes; counts toward the token cap yes.
7. No retry after a timeout.
8. Show the Codex AGENTS.md warning when Codex runs the pre-mortem.
9. Evidence that looks like a secret is withheld whole.
Plan: docs/premortem-port-plan.md (nine build steps). Build order starts after the research swarm fixes (section O, 3a).
- Q update (2026-12-01): the user chose the recommendation. The pre-mortem port is fixed where it lives: a branch and pull request on AJ-505/harness-anything for the teammate to review. OSA's copy is not built. Harnessify becomes the single home for the swarm work after that. Nothing is pushed until the user says so.

## R. EigenFlux (https://github.com/phronesis-io/eigenflux), looked at 2026-12-01 (README, licence, install guide only; not run or audited)
- When packaging Harnessify, study its installer: one document an agent reads to install for its own host, signed skills that update and are safe to reinstall, a scoped uninstall, a separate home per agent. Apache 2.0 plus a trademark condition. OpenCode not seen among its supported plugins.
- Not used for swarms, research or coordination inside one machine.
- IDEA raised by the user, not scheduled: a network where different people's harnesses learn from each other. See the discussion of 2026-12-01: share tested harness changes with evidence, re-test locally before adopting, rather than free agent-to-agent chat.

## S. FUTURE DIRECTIONS (food for thought, not scheduled, not being built now)
- Network of harnesses (user, 2026-12-01): harnesses from different people share tested improvements and re-test them locally before adopting; opt-in, interdependent not co-dependent. Basic unit: a small portable test result (goal, piece and version, setup, test, before and after).
- Possible way to monetise it (user). Not explored yet: no pricing, market or legal work done.
- Related notes: section R (EigenFlux).

## T. Inspiration dump from the user, 2026-12-01 (food for thought, not scheduled). Harnessify stays GENERAL PURPOSE, for any goal, not only code.
User's priorities:
- Thermo-nuclear code quality review (cursor/plugins, cursor-team-kit/skills/thermo-nuclear-code-quality-review): strict maintainability review.
- NVIDIA/SkillSpector (Apache-2.0, Python 3.12/3.13): scan skills before install. Static analysis plus optional AI pass.
- "Anti-algorithm" idea: less flat brainstorming; the user's own best ideas come when the model is given real context. Repo not found by search.
- Harness adapts to the user and keeps checking for the newest useful pieces.
- INDEX LAYER: the user is committed to it (2026-12-01). Paid side candidates: index layer, context pruning, the harness network (section S); the harness itself possibly open source. Not for Kiroween. Not only code: any material a goal needs (docs, notes, data, media).
Also seen, unverified unless listed above: Understand-Anything (MIT), billion-context (context compression, non-standard licence), ponytail, pstack, Caveman, Hyperframes, OpenMontage, Mercury agent, Fleetbase, Free LLM API, Agent Reach, Reverse API Engineer, Lima Opus Car, Haiku-agent orchestration with verification loops, auto-compaction at 40-60%, self-improving skills.
Caution: tools that scrape gated sites, reverse-engineer APIs or pool free model quotas carry terms-of-service and security risk.
Old CBM and trim-1 results tested those specific attempts. The user has ruled them out as a reason against the index layer; do not raise them as a verdict on it.

### T2. Pieces checked 2026-12-01 (pages read, nothing installed or run; figures are each project's own unless stated)
- mankidev/antialgorithm (MIT): names the obvious answer, then moves away using the project's own context; text, ideas, visuals. Optional scripts need Python 3; check.py also needs numpy, Pillow and an SVG renderer. Fits CREATIVE goals.
- DietrichGebert/ponytail (MIT): less code. Independent test (Deepusleepy/ponytail-benchmark, Opus 4.8, 480 builds): about 44% less code, 99% pass rate with and without, but on 5 of 24 jobs unstated edge-case handling fell to near zero, worse at higher levels. Fits the BUILD side: pair with explicit edge cases and the pre-mortem.
- ayghri/i-have-adhd (MIT): 10 rules, answer first, short. Fits ANY goal, for replies to the user only, not hand-over records or specs. Overlaps Caveman: test one at a time.
- headroomlabs-ai/headroom (Apache-2.0): local compression, originals kept; own figures 21-57% fewer input tokens on agent scenarios. Reference for context pruning.
- Graphify (Apache-2.0), Understand-Anything (MIT): knowledge graphs, reference for the index layer. claude-mem (Apache-2.0): memory across sessions.
- last30days (MIT): research across sites. HyperFrames (Apache-2.0): video from HeyGen. OpenMontage (AGPL-3.0): video. humanizer (MIT): writing.
- Mercury (MIT): reference for permission rules, daily token budget, personal memory, always-on. Fleetbase (AGPL-3.0): a logistics app, not a piece.
- Product rule from this: pieces are labelled by the goals they suit, and clashes between pieces (Caveman vs i-have-adhd) are detected.
- Hackathon scope: GENERAL PURPOSE too. Same flow shown on more than one kind of goal, not only code.

## U. Adopt-these list (user, 2026-12-01: "should be added to the backlog, we're tryna adapt em for sure")
1. antialgorithm (mankidev, MIT): creative goals (names, ideas, posters, UI). Use the project's own context; fits the "start from context" step.
2. Ponytail (DietrichGebert, MIT): build side. Less code, but drops unstated edge-case handling (independent test: 5 of 24 jobs). Adopt only with explicit edge cases in the spec and the pre-mortem attacking them.
3. i-have-adhd (ayghri, MIT): short, answer-first replies, for chat only, not specs or handovers. Test against Caveman, one at a time.
4. NVIDIA SkillSpector (Apache-2.0, Python 3.12/3.13): scan every piece before install. Belongs in the unfinished "osa adapt inspect" step (item 8). Optional, with an explicit "not scanned" state. A clean scan is not proof of safety.
5. Thermo-nuclear code quality review (Cursor, MIT): strict review guide. Feeds the aggressive reviewer (SW3c). Reports findings; does not restructure on its own.

## V. PARKED FOR AFTER THE KIRO SUBMISSION (user: "log it somewhere we come back to")
Top-30 Claude plugins list, as transcribed from the user's video (names not verified one by one):
superpowers; Mappekot skills (unclear, check the spelling); ECC; capacity skills; ponytail; agent skills; REA; Graphify; Agent Reach; Understand Anything; Career Ops; last 30 days; GStack; Caveman; Claude Mem; Headroom; GSD; BMAD method; UI UX Pro Max; Taste; Archify; Impeccable; PPT Master; Diagram Design; Skills by Anthropic; Open Montage; HyperFrames; Humanizer; I Have ADHD; marketing skills.
Rule from the user: don't install all 30; pick one per row that matches the week.

## W. PARKED BY THE USER (2026-12-01): context and indexing (index layer, context pruning, Nia-style retrieval). "Really tough nut to crack." Not in scope now. Focus: orchestration and the core premise of Harnessify.

## V2. Correction (user, 2026-12-01): "Mappekot skills" is mattpocock/skills (https://github.com/mattpocock/skills, MIT, about 337k stars, updated 2026-11-30: "Skills for Real Engineers"). Check which skills in it fit the build side.
## X. Pull request opened 2026-12-01: https://github.com/AJ-505/harness-anything/pull/7 (pre-mortem hardening, branch fix/premortem-safety, commits 315eb70 and f72dada). Full suite run only on 315eb70; f72dada needs a full run before merge. Teammate to review.
## X2. Full suite on f72dada (pull request 7 head), run 2026-12-01 13:14-13:21: 1,467 tests, 1,445 pass, 0 fail, 22 skipped. Result is clean; the PR needs no further run before merge.
## X3. Pull request 7 (AJ-505/harness-anything) now on commit 789517f: pre-mortem is ON by default (user decision, 2026-12-01; the teammate built it off by default). Full suite on 789517f: 1,467 tests, 1,445 pass, 0 fail, 22 skipped. Teammate to review the default change.

## Y. Limit handling mid-run (user, 2026-12-01: "can't we resume from other providers when a daily limit maxes out mid-run?"). BUILD after the full OSA test run on 7e2ee95.
Found by checking the code (not from memory):
- Many limit messages are not recognised as limits: "You've hit your limit", "5-hour limit reached", "daily limit", "weekly limit", "usage_limit_reached" are classified as nonzero_exit, so fallback does not start. Only "usage limit", "429", "too many requests", "rate limit" and "quota" are recognised. Fix from REAL captured output per tool, not guesses.
- With default settings a limit stops the run. Fallback is off by default. With only two providers, fallback has nowhere to go (the reviewer's provider is excluded).
- A reviewer or fix turn that hits a limit stops the run.
Plan (conservative):
1. Recognise limit messages (per-tool captured wording; add tests with those exact strings).
2. Takeover note for the new provider: commits, changed files, test results, what is left. Facts only, so the reviewer stays independent. A new conversation, NOT a reopen of the other tool's session.
3. Cover reviewer and fix turns.
4. Two-provider case: switch to a different model on the other provider and warn that review independence is lower. Needs the user's approval; if no separate model exists, stop cleanly with a clear message.
5. Same provider, different model: test whether reopening works before relying on it (a very full reopened conversation has failed before).
Decision for the user: whether a reviewer may be a same-family model when the only alternative is stopping (item 4).
## Z. 2026-12-01
- Full OSA suite on 7e2ee95 (SW1, SW2, SW3a): see result line below.
- LIMIT of SW2: the per-run token cap (providers.maxRunTokens) counts BUILD turns only; spec, research and other text calls never reach it. Extend later.
- SW4 spec swarm plan saved in docs/sw4-spec-swarm-plan.md; decisions not yet accepted.
- Result: exit 1 end 14:19 ℹ tests 2053 ℹ pass 2034 ℹ fail 1 ℹ skipped 18 
- Full-suite failure fixed (uncommitted): src/osa/test-command.test.ts expected the default tests object without queueWaitMs, which SW2 added on purpose. One expected line updated; file 14/14.
- SW4 decisions ACCEPTED by the user 2026-12-01: swarm on whenever a pool is set; add the fidelity (request) critic; not on light runs; critics' notes committed in runs/<id>/spec-swarm/ outside the approved spec; a merge that fails twice stops the run; only check the token cap before the critics start.
- SW5 decisions ACCEPTED by the user 2026-12-01: all seven recommendations, with the change that the build swarm is designed for N builders, gated step by step (2, then 3, then 4). Cap: four builders. Plan: docs/sw5-build-swarm-plan.md.
- Antialgorithm scope widened by the user 2026-12-01: not only creative work. Use it wherever the agent should think outside the box: the lateral architecture agent, general planning and brainstorming, plus its normal creative use (Harnessify is general purpose). Keep it OUT of checking steps (reviewer, pre-mortem judging, spec merge and mapping, attestation). Ponytail: builder instructions, with explicit edge cases.

## AA. Adopt antialgorithm and Ponytail (added by the user 2026-12-01; to be planned, not yet built)
- AA1. antialgorithm in the LATERAL ARCHITECTURE agent first. Test: same tasks with and without, proposals compared blind: more different AND still workable, or it is dropped.
- AA2. Then planning and brainstorming; creative goals use it as designed. Never in the reviewer, pre-mortem judging, spec merge/mapping, bug fixes or security rules. The user's own project rules win over it.
- AA3. Ponytail in the builder instructions, with explicit edge cases carried into them; check with the cheapest-model gate and the pre-mortem that edge-case handling does not drop.
- Limit handling merged into osa-0.5 as 3b6255a (2026-12-01). Top-30 and EigenFlux descriptions: docs/top30-and-eigenflux-research.md (no verdicts yet; Opus brainstorm to follow when the user asks).

## BB. Model router / cheap explorer (user idea, 2026-12-01; to EVALUATE, a smaller version may come first; not scheduled)
- User's manual habit: let Haiku (or Sonnet) read files and explore first ("process this, say nothing"), then switch to Opus and ask for its thoughts.
- Idea: the harness picks the cheapest capable model for exploring and reading, then, depending on the task, moves up to a Sonnet-, Opus- or (extreme cases) Fable-level model. Example: in research Haiku reads, Sonnet synthesises. Must work across providers: model LEVELS, not Claude names only.
- Belongs to the context layer (section W, parked), but a small version can be evaluated without any index.
- BB evaluation notes (2026-12-01): Anthropic prompt caches are per model, so switching models inside ONE conversation makes the stronger model read everything the cheap one read, uncached. Prefer a SEPARATE cheap explorer that returns a short brief (findings, exact quotes, file:line or source link, what it did not check); the stronger model reopens the sources that matter. OSA today: tiers set EFFORT, not the model; each role has one fixed model.
- BB small version to test first: a read-only explorer before planning. Same tasks with and without; measure total cost per finished task, time, and important facts missed. Drop it if it misses more. Rule-based routing first (reading = cheapest; synthesis = mid; hard design or failed checks = top; Fable-level only with permission). Reviewer and pre-mortem always read the real sources themselves.

## CC. Approval gap found while checking SW4 (2026-12-01)
- The approval gate only asks the person to accept risky assumptions from the PLAN (locked PRD). Risky assumptions made while WRITING THE SPEC are never accepted one by one, in ANY run (existed before SW4; the gate call is in src/osa/pipeline.ts). SW4 now SHOWS risky ones added by the merge, but does not require acceptance.
- Proposed: require acceptance of risky SPEC assumptions too, in every run, without changing the PRD lock or old runs. Changes the approval step for everyone, so it needs the user's decision and its own build.
- SW5: check the same "recorded commits missing from the branch" case in SEQUENTIAL resume.
- SW4 after review fixes: 137/137 targeted tests, typecheck and boundary clean. Uncommitted; full suite not run on it.
- CC decision (user, 2026-12-01): YES, show risky assumptions after the spec and require acceptance before the build, in every run. SW4 committed (aa4cfec), SW5 steps 1-3 merged (b5052e6). One full suite run after the approval fix covers all three.

## DD. Basic index layer, brainstorm (user, 2026-12-01; reopens section W for a BASIC version; no date, not being built)
- User's question: how does Opus know what Haiku read without rereading everything, and without a lossy, slow summary?
- Candidate: POINTERS, NOT SUMMARIES ("evidence pack"). (1) Local search finds candidates, no model. (2) Cheap scouts, several at once, return only pointers: file + line range, why it matters, confidence, what was not checked. (3) CODE copies the exact live text. (4) The strong model gets the pack in one go and can ask for more. (5) Useful pointers are cached with file hashes; a changed file makes its pointers stale. This cache is the basic index and works for docs, notes and transcripts, not only code.
- Reuse: OSA's code-index already splits files into line-range chunks and reads each hit's text from the LIVE file.
- Codes such as Morse or Chinese: measure, do not assume. Models bill tokens, not characters; exact code, names and numbers cannot be translated safely. Caveman has a Classical Chinese output mode and trims tool output; test against it.
- Test (same tasks): strong model alone; strong + normal summary; strong + evidence pack; Caveman's trimming. Measure time, cost, right answers, key evidence missed.
- Packaging (user): MCP server AND CLI; "bring your own agent" through the tools the user is signed in to, plus API keys. Check each provider's terms for subscription use first. Launching a CLI per scout adds delay; measure it.

## EE. 2026-12-01 16:50: battle plan and urgent checks
- Battle plan: docs/battle-plan.md (Opus). Not decided yet.
- Kiro credit requests close TODAY 12:00 PT = 21:00 local (UTC+1). Up to 48 business hours to process, not guaranteed, must be redeemed by 4 Dec. Form on the Devpost Resources tab.
- Eligibility: new projects only (after 30 Oct), public repo with an open-source licence, /.kiro at the root, real use of Kiro. harness-anything is private, closed source and built on OSA code, so it should not be the entry.
- CORRECTION to X2/X3: PR 7 is NOT ready to merge. The full suite passed on Windows only; Linux and macOS CI fail (main was green). In the run checked, two new tests fail: "when the fix stage cannot be committed..." (both variants).
- Kiro not found in the usual places on this PC.

### DD2. Index layer and packaging, continued (user, 2026-12-01; the NEXT layer after the current work; not being built yet)
- Packaging clarified: Harnessify is its OWN harness, model-agnostic, not a layer on top of Claude Code. One core engine, two ways in: CLI (Harnessify runs the loop) and MCP server (another agent calls it). Model access: API keys give full control of prompts, caching and speed; a signed-in vendor CLI keeps that vendor's harness in the middle. Direct use of subscriptions needs each provider's permission.
- As much as possible in CODE, not models. Any material, not only code.
- Data structures: hash maps path -> file hash and symbol/heading -> sections (average O(1)); inverted index word -> sections (cost follows matching entries, not every file); line-offset table (seek straight to a line, then O(bytes copied)); size-k heap for the top k of m matches, O(m log k); sorted ranges to merge overlaps, O(r log r); only changed files re-indexed (the first build still reads everything; without a file watcher, finding changes still checks each file's details). Consider Node's built-in SQLite with full-text search (OSA memory uses it) before writing our own.
- Profile first. Model calls are likely the main delay, so also count model round trips (goal: 1 to 2 instead of many).
- Swarms: code splits the sections; a claim table (section id -> claimed/done) prevents accidental overlap. Planned overlap only for risky or low-confidence items, with a different model where possible. Code checks that every pointer exists and matches its hash.
- Shared brain: structured records queried by code (id, question, source, range, hash, confidence, status, who found it), not a prose scratch pad everyone rereads. Agents propose, code validates and writes.
- Prompt caching: stable rules and tools first, then a stable map, then evidence added in a fixed order, the question last; never edit or reorder earlier content. Caches are per model. Parallel scouts sharing a prefix: warm the cache first, then launch the rest.
- Binary: for storage and code only, not model text. Models use short evidence IDs (E17) AFTER seeing that evidence once.
- Broad questions need more than excerpts: add a map of how things relate. Three layers: map, evidence, findings.
- Later: user profile, skills, preferences and monitoring (opt-in, visible, can be deleted).

### DD3. Context layer agreed direction (user, 2026-12-01)
- Agreed: MAP (a graph, inspired by Understand-Anything and Graphify) + EVIDENCE (exact live text found by fast code search and parallel cheap scouts) + FINDINGS (shared brain, a database). Hash maps, word search, line jumps, top-k heap, changed-files-only updates.
- Terms: a hash map is a way to look things up; binary is a way to store data; a content hash is a fingerprint (compact as binary). Each record keeps its content hash; models see a short ID (E17) instead.
- Graph: code builds what it can (imports, calls, headings, links). Relations guessed by a model are stored separately, with their source and confidence. Adjacency lists; limit how far each search spreads.
- The earlier Opus "battle plan" answered the WRONG question (hackathon). The real request: what each repo could add to Harnessify long term. New review: docs/harnessify-repo-ideas.md.
- Kiroween: PARKED by the user (2026-12-01), who will decide how to enter. Do not push a smaller version or keep raising it.

### BB2. Model router, continued (user, 2026-12-01; design only)
- Not everything goes to Opus: choose a LEVEL for each step, then map the level to whichever provider the user has (Claude, Codex, others), so it works with any provider.
- Levels: SCOUT (find, extract, label), WORKER (routine synthesis, writing, building), EXPERT (ambiguous, cross-cutting, hard to undo), MAX (extreme cases, only with the user's permission). No model when code can do the step.
- Starting level from simple rules: how clear the task is, how much must be connected, cost of a mistake, whether code can check the result, context size, needed abilities (tools, images, web). Risk sets a MINIMUM level. The user can pin a level or model.
- Move up on evidence: failed check or test, missing or conflicting evidence, the same error repeating, or scope growing. A model's own confidence may move work UP but never down. First ask whether the problem is missing evidence (search more) rather than a weak model. Cap attempts. Sign-in, network, limit or tool failures mean another provider, not a higher level.
- Move down only at a clean step boundary; start a new conversation and pass the evidence IDs and state, not the whole chat (caches are per model).
- Adapter profile per model: level PER KIND OF WORK, context size, tools, images, web, effort settings, price or plan, limits, speed, cache behaviour, model family. Unknown or new models are tested before they get a level. The mapping is data, not code, and keeps a version and test date.
- Choose the cheapest model that passes, measured by cost per finished task (retries included), and respect the user's privacy and provider limits. Keep the reviewer independent when levels or providers change.
- Learn from results only with enough samples, test changes before using them, and keep a way back. Log every choice and its reason.
- Reuse OSA's model-classes and independence code where it fits.

### BB3. Roles and learning from data (user, 2026-12-01; updates BB2; design only)
- Haiku-level models do most of the READING AND WRITING, orchestrated mainly by Sonnet or Opus. Sonnet is close to a "junior expert": it leads normal work. Opus leads hard, unclear or high-risk work. Fable-level only with permission. Goal: save input AND output tokens.
- This replaces BB2's default of "most work starts at Worker": the LEAD starts at Sonnet level and most WRITING starts at Haiku level. Levels stay provider-neutral; risk can still require a stronger writer.
- Savings only hold if the lead stays small: short briefs with evidence IDs, acceptance checks and edge cases; code checks first; the lead reads changes, failures and risky parts, not everything. High-risk output gets a full review. Same part fails twice: check the brief and evidence, then use a stronger writer. Fix the part, not the whole piece. Keep the final voice consistent. Independent review stays independent.
- LATER: data logging, so model routing AND harness adaptation (choosing and tuning skills, MCP servers, plugins, hooks and prompts) improve with use, plus anything users choose to share.
- Log (structured, minimal): goal type, risk, options considered, the choice and why, versions and settings, tokens, time, cost, retries, check results, whether the user kept, edited or rejected it, what changed. Not prompts, files or outputs by default.
- Privacy: learning works on the device by default. Sharing is separate, off by default, chosen by category, with a preview, retention limits, export and delete. Secrets removed before anything is saved or sent. Say plainly what deletion can and cannot undo once data has shaped a shared model. Get legal advice before collecting data.
- Learning: accepted does not mean correct; correlation is not cause. Keep a fixed test set, run small controlled comparisons only on low-risk work the user agrees to, learn per goal type and user, need enough samples, trust recent results more after model updates, approve changes before use, and keep undo. Shared data must resist fake or poisoned results.

## FF. Shortlist and decisions (user, 2026-12-01; source: docs/harnessify-repo-ideas.md section 4)
- ADOPT (already decided): SkillSpector before install; Ponytail for builders only (never reviewers); thermo-nuclear review as proposals, findings need proof; antialgorithm (lateral, then planning and creative work, never checks); i-have-adhd for final replies only.
- ADAPT (user: adapt the design, do not clone or run the repos): EigenFlux (how it is built); billion-context (ideas, not its runtime); Graphify (deterministic map, unsafe unchanged checks); Understand-Anything (cosmetic vs structural changes); Caveman (pointer-only scout output); gstack (verification record tied to the working tree; zero tests = stale); Career Ops (fact checks against the user's own sources, no model); BMAD (user customisation layers that survive updates); Matt Pocock skills (only some ideas, the user is taking a few "here and there").
- BUILD OUR OWN: show everything a piece can execute (hooks, scripts, MCP, plugins), with "unknown" rather than "text only"; safe source and evidence store; verification record; deterministic map; checked findings; goal packs; prove (on/off tests); context scouts; non-code fact checks; user layers; cache report; planning questions.
- EXPLORE later: model-written map links; more parsers; document readers; output trimming; a router; optional piece tests; map views; embedding search; user profile; a harness network.
- LEAVE OUT as running dependencies: billion-context runtime, EigenFlux runtime, Claude Mem default setup, Agent Reach and REA runtimes, OpenMontage code, whole workflow bundles, Graphify/Understand-Anything as required map, Headroom/Caveman proxies as required parts, Karpathy skills.
- "Code-running pieces" = skills, plugins, hooks, MCP servers or scripts that run commands or code on this machine. They stay off until a sandbox exists.
- Paid part: undecided. The router and the context layer may be one product. The network is a strong candidate later.
- Kiroween: parked, user decides how to enter. Test material for the first context layer: open question.

## GG. Other Kiroween 2026 projects (2026-12-01; OSA GitHub module, topic:kiroween-2026 and name/description search; 56 unique repos, max 30 per query, so a sample)
- Closest to Harnessify: Lathe (Lathedottech/Lathe, verified mini software factory), Haunt (KasabuNikhilGoud/KIROWEEN-HACKATHON-2026, memory OS for agents), HauntGraph (its-spark-dev/HauntGraph, outcome verification for agents), Evidence RAG (deviouslove-ship-it/Evidence_RAG_Handoff, cited clauses), Anchora/reliquary (tradexy/reliquary, audit-evidence core, Kiro MCP server), tombstone (DmitriyTopka/tombstone, circuit breaker for Kiro specs), Agent Mesh (JamesHu6657/agent-mesh-kiroween), Spectre Scribe (vincigeek/spectre-scribe).
- Note: several overlap with our memory, evidence and verification ideas, so the pitch needs a clear difference.

## HH. Kiro as an OSA provider (user, 2026-12-01: make OSA compatible with Kiro)
Verified on this machine with kiro-cli 3.8.0 (installed per user at %LOCALAPPDATA%\Kiro-Cli\kiro-cli.exe; a new terminal or a refreshed PATH is needed):
- Login works (Google). Headless call works: kiro-cli chat --no-interactive --trust-tools= --model <id> --output-format stream-json "<prompt>" in an empty folder returned "pong", exit 0.
- stream-json events: runStarted, metadata (sessionId, contextUsagePercentage, reasoning effort levels), sessionUpdate, runFinished (sessionId, status, stopReason, finalText). Resume: --resume-id <id>. Also --effort, --mode default|spec, --trust-workspace, --list-models -f json.
- Models on ONE login, with credit multipliers: auto x1; claude-opus-5.5 x2; claude-sonnet-5.5 x1.3; claude-haiku-5.5 x0.06; gpt-5.6-sol x4.4, terra x2.2, luna x0.6; grok-4.7 x2.7; deepseek-3.2 x0.25; glm-5 x0.5; qwen3-coder-next x0.05; minimax; amazon-ergo x1.2; kimi-k3 is marked "Kiro Excluded Model". Several families through one login: real reviewer independence.
- OPEN before building: (1) does Kiro load personal or workspace steering, hooks, powers or MCP servers into headless runs (the same kind of leak as the CLAUDE.md problem)? (2) web search and file containment; (3) Kiro terms on automated use with a personal login; (4) engine versions v2 and v3 behave differently; (5) how it reports a credit limit (for fallback).
- Build: ProviderId "kiro-cli" in 10 places, adapter modelled on adapters/antigravity-cli.ts, fake-CLI tests, boundary rule for model names, then Opus review.
- STATUS 2026-12-01 (evening): built and committed locally as 6902197 on feat/kiro-provider in C:\Users\hp\OSA-kiro (not pushed). Live test passed on the user's login with Haiku: a text call, a build turn (wrote files, ran a command with only fs_read, fs_write, execute_bash trusted) and a parent-folder check (Kiro does NOT read steering or AGENTS.md from a parent folder). The user's ~/.kiro holds no steering, agents or MCP config, so the home-config leak cannot affect them today (untested with one present). kiro-cli is in AUTO_PROVIDERS and kimi-k3 is chosen automatically, flagged with an indemnity warning, by the owner's decision.
- OPEN (3, terms): kiro.dev/pricing FAQ says headless/CI automation is allowed with an API key on Pro or above, and also says "Use through third-party automation harnesses (such as OpenClaw) that route requests outside of Kiro's native interfaces ... is not permitted". The pages do not define "harness". Not legal advice; confirm with Kiro/AWS before shipping Kiro as a default or advertising it. Smoke test used the stored login, not an API key.

## II. Harnessify CLI (user, 2026-12-01 evening; next focus after the agent swarm is tested)
- Why: a harness on top of Claude Code adds latency and mess, and the user wants granular control instead of relying on someone else's CLI harness. Also finished tasks went unannounced and next steps waited on repeated prompts (see memory feedback-report-done-and-keep-moving).
- Sequence stated by the user: finish the agent swarm, test it, then build properly with the CLI.
- What exists already: `osa "<what you want built>"` runs plan, lock, research, spec, one confirmation, then build, entirely in the terminal with no Claude Code in between (flags: --yes, --accept-risky, --spec-only, --level). Also doctor, index, search, memory, run, drive, evidence, mcp, setup.
- Gaps for a Harnessify CLI v0 (proposal): (1) the `harnessify` command name and identity over the OSA flow; (2) `watch` / `status` that stream events and print a clear DONE or FAILED line with results and a nonzero exit code on failure, plus an optional desktop notification when a run ends; (3) `resume` and `cancel` by run id from the terminal; (4) a visible pool and seat summary at the start; (5) kiro-cli among the providers (adapter done; keep opt-in until the terms question above is answered).
- Not yet decided: whether the binary lives in the OSA repo (a bin alias plus new commands) or a new repo; interactive session mode versus one-shot commands.
- 2026-12-02 findings while building it (user decisions): (1) The terminal command `osa "<prompt>"` writes no plan-request.json (only the MCP osa_plan does, osa.ts:472), so a terminal run cannot be built or shown by the chat tools, and the terminal command cannot build from a finished spec (`--from-spec` is refused in src/cli/main.ts). A fix (the pipeline writes the record, plus a safe backfill) was built and verified (13 + 29 + 68 + 26 + 25 tests) but the user chose NOT to keep it: it was only needed for the old spec, which became final; the branch feat/plan-request-record and its worktree were deleted. Revisit only if terminal-started runs must be continued from the chat tools. (2) A run keeps the seats it had when its spec was written, so changing models at the approval gate meant restarting; the user decided that must be allowed. Built as feat/reseat-at-gate (worktree C:\Users\hp\OSA-reseat): seats re-read from osa.config.json when a run is carried on from the gate; a build already under way keeps its seats. (3) Research needs a web-search provider on one of the two seats (Kiro has none), so Kiro-only seats are valid only after research is done. (4) Installed OSA (C:\Users\hp\osa-0.5, what the MCP tools run) as of 2026-12-02: has Kiro (6902197, 7b65c41) and the prior-art filter (728465c); does NOT have the build swarm steps 4 to 7, the re-seat fix or the CLI.
