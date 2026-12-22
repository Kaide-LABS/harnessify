# Harnessify (new repo): plan

Written 2026-12-22. Status: plan only, nothing built in the new repo yet.

## 1. What it is

A small layer that cuts the tokens an AI coding agent spends on reading, without making its answers worse. A cheap model does the reading and searching. Plain code checks and fetches the exact text. The strong model only receives short pointers plus the exact evidence, and asks for more if it needs it.

It works with any provider (Claude, GPT, Gemini, others) and bolts onto any harness, through a command line and an MCP server. It is its own repo, separate from KStack (the full spec / swarm / review stack, the old Harnessify repo).

Why this and not the rest: features like swarms and review get absorbed into new models. Reading less costs less on every model, whatever comes next.

## 2. The idea, in three layers (from backlog BB, BB2, BB3, DD, DD2, DD3)

1. **Map**: code builds what it can (imports, calls, headings, links). Anything a model guesses is stored apart, with its source and a confidence.
2. **Evidence**: fast local search finds candidates, cheap scouts (several at once) return only pointers (file, line range, why it matters, confidence, what was not checked). Code copies the exact live text. Each pointer keeps a file hash; a changed file makes it stale.
3. **Findings**: a shared record store the agents write to through code (id, question, source, range, hash, confidence, status). Agents propose, code validates and writes.

Levels, not brands: SCOUT (cheapest capable model), WORKER (medium), EXPERT (large), MAX (permission only). A level maps to whatever model the user has, held as data per model, never hard-coded names.

Cache order for prompts: stable rules and tools, then the stable map, then evidence in a fixed order, the question last. Parallel scouts warm the shared prefix first.

## 3. What can come over from KStack (the old repo)

Already built and tested there, to be copied or extracted, not rewritten:
- `src/code-index/` (chunker, indexer, searcher, hybrid search, query terms, store, tests)
- `src/mcp/tools/code-search.ts`, `evidence.ts`, `memory*.ts` and `src/cli/evidence.ts`, `src/cli/index-cmd.ts`
- `src/tiering/` and the provider adapters (`src/adapters/`), for the level mapping
- `src/trim/` (output trimming)
- The HMS test runner and questions (`docs/harnessify-results/2026-12-13-hms-questions`)

What stays in KStack: the planner, spec, build swarm, review stages, amend, debate.

Note: the amend-spec feature and its design doc were lost with the deleted Hafeedh-lab Codespace on 2026-12-21 and are not in either repo.

## 4. First test: prove the token saving (before building more)

The only real test so far (HMS cheap-reader test, 2026-12-13) went against the idea: the cheap-reader versions cost 24 to 48 percent of Opus alone but gave 3 of 12 correct answers against Opus's 6, and made up some facts. The version closest to this design (W5: cheap scout, then the strong model WITH its own tools) never ran because the Kiro credits ran out.

Run it properly:
- Same 12 questions on the HMS codebase (Mizan, Python, about 28k lines), at least 2 repeats.
- Ways: W1 strong model alone; W5 cheap scout gives pointers, strong model answers with tools; a W3 variant with code-fetched exact evidence.
- Measure real token counts from the provider (not estimates), cost, time, answers right, key facts missed, facts made up. Blind grading by a strong model.
- Pass mark (set before running): cost at most 60 percent of W1, correct answers at least W1's, key facts missed at most W1's, made-up facts 0.
- State which models were used. A pass on one provider is "unproven" on the others until rerun on them.
- Runs on OpenCode with the free Anthropic API credit (about $100). Estimate $5 to $15; price it first.

If it fails, report the number honestly and change the design before building more.

## 5. Build order after the test passes

1. Level mapping as data (adapter profile per model), with a test before a model gets a level.
2. Scout step with pointers, code-fetched exact text, hash check.
3. Findings store and claim table so parallel scouts do not overlap.
4. CLI and MCP server wrapping the above.
5. Second measured test on a different provider.
6. Only then: a simple recommender that bolts on (backlog AA1): signals, catalog, ranking, with a sandbox (local or cloud) trying new skills cheaply through this layer.

## 6. Where things run

- Test suites: GitHub Actions (repo is public, free).
- Test runs and benchmarks: OpenCode with the API credit, on Oracle free tier (retry script for "out of capacity") or Azure as backup.
- Feature building: Claude cloud jobs.

## 7. Open questions

- Which model counts as SCOUT, WORKER, EXPERT on OpenCode with the Anthropic credit (probably Haiku, Sonnet, Opus 5.5).
- Subscription terms for using signed-in vendor CLIs as scouts (check each provider).
- Whether the shared findings store should be SQLite full-text search (Node built-in) or a custom index.
- Name of the npm package once KStack stops using `@kaide-labs/harnessify`.
