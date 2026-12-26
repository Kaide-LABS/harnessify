# Installer, built with KStack: what happened

26 December 2026, branch `feat/install`, from main at `fe602fc`. Raw files: `docs/results/install-swarm/`.

## In short

- **The swarm did not run.** Its safety check failed, so nothing was built in parallel, and the speed proof was not run. There are no speed numbers.
- **The installer is built**, by KStack in the ordinary way, one builder after the other: Sonnet 5.6 built, Opus 5.6 planned and reviewed. Install, switch on, switch off, remove and the MCP server work on Linux.
- **Cost: $31.08 of $55.** About $21.60 of it was planning, research and a first run that had to be stopped; the build that was kept cost about $9.40.

## Step 1, safety check: failed

`gate.ts --dry-run` ran. `--fake` failed at its first run, and `--real --yes-spend --install-gate` failed in the same way, at 0 of 3. The killed build was never reached and no gate record was written. The reason, word for word:

> Parallel parts are not used: The spec has no '## Contract between parts' section that says what the parts share, so the parts are built one after another.

**The cause is the check, not the swarm.** The check brings its own fixed spec (`renderPhaseSpec` in `evals/sw5/lib.ts`). Since KStack commit `175edb5` (9 December) a spec needs that section, and the check's spec never got it. **As it stands the check cannot pass on this build.** It was not repeated, since the result would be the same. I did not repair it: it decides whether the swarm is safe, and nobody had approved a change to it. Whether the swarm itself is sound is still unknown.

## Step 2, speed proof: not run

It was allowed only after a passed check. `compare.ts` takes its spec from the same function, so it would have compared sequential with sequential.

| | time | tokens | missed defects |
|---|---|---|---|
| mark | at most 75% | at most 115% | none more |
| result | not measured | not measured | not measured |

## Step 3, the real job

**No parallel building.** The swarm was switched on in the settings, with 2 slots for the builder. KStack refused it for both phases (`parallel_decided` in `kstack-events.jsonl`): "Parallel parts are not used because the parallel-parts gate has not been passed." Both specs of phase 1 also said "Parts are not independent.", so that phase would have been refused with a passed check too.

KStack went from spec to building by its documented flags `--yes --accept-risky`.

| Phase | Turn | Model | Did | Minutes |
|---|---|---|---|---|
| 1 | builder 1 | Sonnet | launchers, planning for the limit's switch, list of saved data | 10 |
| 1 | builder 2 | Sonnet | `hfy features`, `on`, `off`, `remove` | 5 |
| 1 | review | Opus | found and fixed 4 defects, wrote the spec of phase 2 | 11 |
| 2 | builder 1 | Sonnet | MCP server, never shows secret-looking files | 4 |
| 2 | builder 2 | Sonnet | guides, README, online job for Windows and macOS | 1 |
| 2 | repair | Sonnet | one red test in the full suite | 5 |
| 2 | review | Opus | found and fixed 1 defect | 5 |

**What the reviews found, all fixed with tests:** `on` and `off` failed when the limit's settings file was gone; the plan of `remove` named folders it does not make; it did not name three folders that it deletes; it said that data was kept where there was none; the server cut its sentence when a folder name holds a dot and a space.

**By hand afterwards:** I read the product code of the diff as a user and as an attacker and found nothing further to fix in it. I changed only the documents and their test, to say what had since been tried.

## What should be fixed in KStack

1. **The safety check and the speed proof** need the contract section in `evals/sw5/lib.ts`. Until then the swarm cannot be switched on properly.
2. **A resumed build changes the builder's model.** With `roles` on one provider, the first builder turn went to the planner's model (Opus, not Sonnet) after `resume`. `pinsGiving` in `src/osa/pipeline.ts` compares only the second builder turn.
3. **`research.maxItems: 2` does not limit the documentation look-ups.** There were 14 research items, 12 of them documentation. Research and its check cost about $9.60 in 20 minutes.
4. The text stages before the build cost more than twice as much as the build itself.

**My own mistake:** I first put the working copy in a private folder, where one existing test cannot run. So I stopped the first run just after its build began, met fault 2 on resuming, and started a second run from the finished spec, with research and the extra critics off. Writing the plan again cost about $4.50.

## Commands

```
npm install -g --allow-remote=root https://github.com/Kaide-LABS/harnessify/archive/refs/heads/main.tar.gz
hfy features
hfy on search        # every project;   hfy on limit: only the folder you are in
hfy off search
hfy remove           # hfy remove --data deletes the saved data too
```

The address works once this branch is on main. Until then, `feat/install` in place of `main`. npm 12 refuses the download without `--allow-remote=root`.

## What was tested where

| | Linux | Windows, macOS |
|---|---|---|
| Download from GitHub, use, remove, in an empty home folder | by hand, npm 10, 11 and 12 | **not tried** |
| Install of a packed copy, switches, remove, MCP | automatic | automatic, passed: macOS 47 of 47; Windows 43, and 4 tests of links skipped |
| All tests | 822 passed, 0 failed, 30 skipped; types clean | the parts that run online, see below |
| MCP with the official client | by hand | not tried |
| MCP in Claude Code 2.1.358 | one real question, right answer | not tried |
| MCP in OpenCode | connects, no question asked | not tried |
| MCP in Cursor | **not tried** | **not tried** |

**Online tests:** 15 of 16 jobs passed at `b2e5401`, the last commit with code, and again at `cfa1659`. The 16th, `check-skills` on macOS, never started at `b2e5401`: GitHub had no machine free for an hour. At `cfa1659` it was still waiting when this was written. It passed at `32cd884`, and nothing in `src/adapt` or `bin` has changed since.

The tool list of the server is about 200 tokens (794 characters / 4). Secret files that git tracks, links to them, `../` and paths outside the project gave nothing in any attempt. **Names are a guess:** a secret in a file with an ordinary name is served.

Not known: whether any of this saves tokens or money. KStack's own final check of the product against the request was switched off to save money; the tries above stand in for it.

## Cost and time

| Step | Cap | Spent | Time |
|---|---|---|---|
| 1 safety check | $5 | $0.03 | 5 min |
| 2 speed proof | $10 | $0 | not run |
| 3 the real job | $40 | $31.05: first run $17.09, second run $13.95 | about 2 h 5 min |

List prices from `src/cost/prices.json`, added up from the session records of every model run that was started; `hfy cost` gives the same sums. The session that directed the work (Opus 5.6) is not in it. Models: Haiku 5.5 in step 1 and for the one question in Claude Code; in step 3 Opus 5.6 $19.33 and Sonnet 5.6 $11.72.
