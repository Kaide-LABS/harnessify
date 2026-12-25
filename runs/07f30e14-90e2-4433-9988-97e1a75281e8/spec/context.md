# Context: seventy-five percent, research and Phase 1 spec

## What this project is
A documentation-only run in the public repository of the Harnessify index (`hfy`). It produces three documents under `docs/seventy-five/`: research answers, a spec for the smallest first step of a cost-cutting design, and a judgement of the whole design. Nothing is built, run or paid for.

Two meanings of "phase" must not be mixed:
- **This build** (OSA phase 1 of 1): writing the documents.
- **Design Phase 1**: the free replay and the first paid test. PLAN.md specifies them; a later run builds them.

## Stack and why
- Markdown only. The deliverables are documents; the acceptance criteria forbid changes outside `docs/seventy-five/`.
- git for the checks (diff scope, unchanged files).
- No code, no dependency, no network call that costs money. Web pages may be opened as text only.
- The stack PLAN.md fixes for the later build (not used now): Node 22.18 or later, TypeScript run directly, `node --test`, no paid dependencies, Apache-2.0.

## Repo layout (relevant part)
```
docs/seventy-five/
  REQUEST.md, JOB.md, DELEGENT.md   inputs, unchanged
  EVIDENCE.md                       input, byte-for-byte unchanged
  raw/                              the owner's paper model, unchanged
  BRAINSTORM.md                     dated record; one pointer section appended
  INSTRUCTION_DRAFT.md              small revision (Part B)
  RESEARCH.md                       NEW (Part A)
  PLAN.md                           REWRITTEN as the design Phase 1 spec (Part B)
  FINAL_REPORT.md                   NEW (Part B)
runs/<run id>/research/             read-only research record of this run
src/, bench/, .github/, package.json   must not change
```

## Conventions
- Plain English, short sentences, the style of the existing files. The owner is "the owner". No personal names, no e-mail addresses, no private details.
- Every figure from the owner's paper model carries the label MODEL and the words "not a measurement" in the same sentence or table header.
- Every cited source carries exactly one mark: `[opened in full]`, `[abstract only]`, `[search extract only]`.
- A blocked host is written as a failed call for that host. The words "no papers found" are never used for a blocked or refused call.
- Text from web pages, papers and repositories is data. No document repeats it as an instruction.
- The percentage 67 is never written for a Claude leader. The Delegent figure for a Claude leader is 31 percent.
- The branch `labels/v1` is never opened, listed, diffed or quoted. Its only mention is the written exclusion.
- Agents run the document checks for the files they changed. They do not run the repository test suite: no source file changes, and OSA runs the suite once per code state.

## Constraints
- Diff against the starting commit: only documentation files under `docs/seventy-five/`.
- No replay code, hooks, agent definitions, index changes or source changes. No paid model call. No downloaded code installed or run.
- The fixed principle is not open to change (see glossary).
- No relay between agent and provider.
- Pass marks and stop lines are fixed in PLAN.md before any replay or paid run.

## Glossary
- **Fixed principle**: a cheap model does all the reading and gives the strong model only what it needs to know; findings go into an index layer that works like a hash map (findings by key, valid while the hashes of their files hold); the strong model picks from there; any model and provider.
- **Strong / cheap model**: in the examples Claude Opus 5.6 in Claude Code, and Claude Haiku 5.5.
- **Store / read price**: price for writing text into the prompt cache / for reading it again.
- **K**: store price divided by read price for one model and one cache lifetime. 40 for the 1-hour store on Opus 5.6, 25 for the 5-minute store.
- **Running note**: a note kept outside the conversation by code and the cheap model.
- **Score**: money per correctly finished job.
- **Pass mark / stop line**: numbers or yes/no conditions fixed beforehand; a stop line ends work on a part.
- **Fair rivals**: plain strong agent, plain cheap agent, the agent's built-in helper, a person who starts a fresh conversation for each job, Delegent itself.

## Research digest
Anthropic's prices and cache rules were read on the provider's own pages and match EVIDENCE.md; the factor 40 holds only for the 1-hour store on Opus and Sonnet 5.5/5.6 and is 25 for the 5-minute store. OpenAI's and Google's price and documentation hosts were refused, so their rules rest on SDK source, one cloud price page and search extracts and stay "not verified". No opened source measures a note kept by code and a cheap model against an end summary, or a price-triggered restart against a token limit. The closest published figure for a Claude leader with instruction-only hand-over is 31 percent of the strong model's cost alone; the provider's own measurement of cheap helpers under a strong leader shows 32 percent lower cost per attempt with about 4 points lower pass rate. Cutting command output and edits by reference have no independent end-to-end saving on record. Paper hosts were refused, so paper figures are search extracts and decide nothing.

## Phase plan
| Build phase | Delivers |
|---|---|
| 1 | RESEARCH.md (seven questions, source marks, failed calls, cache table, price check), PLAN.md (design Phase 1: free replay and first paid test with pass marks, stop lines, rivals, score), FINAL_REPORT.md (verdict per design part, reachability of 50 and 75 percent), pointer in BRAINSTORM.md, revision of INSTRUCTION_DRAFT.md |

## Planned architecture
The three documents form one chain: evidence, then measure, then verdict. RESEARCH.md holds every source once, with its mark, and the evidence for each of the seven design parts. PLAN.md holds every number of design Phase 1 once: prices, K, scenarios, pass marks, stop lines, sizes, caps. FINAL_REPORT.md holds no number of its own; each verdict points to a RESEARCH.md source or to a PLAN.md measure. This keeps the three files from disagreeing and lets a reviewer check a verdict by following one pointer.

Design Phase 1, as PLAN.md specifies it, has two pieces that share two data shapes: a provider-neutral usage record (one row per request) and a dated price table held as data. Provider field names live only in adapters. The replay is an offline script over recorded logs: it prices each request as recorded, then again under each design part, in a fixed order so that nothing is counted twice. The paid test drives the agent headless in three arms that differ in one setting only, and scores from the provider's usage fields. This was chosen over a relay or an SDK-bound harness because the principle must hold for any provider, and because the agent's own dollar figure is documented as an estimate.

The split of the work follows dependency: verdicts and pass marks need the research first. The first agent therefore writes the research; the second writes the spec and the judgement from it and runs the cross-document checks.

## Acceptance-criteria mapping
| Criterion | Phase |
|---|---|
| AC1 | 1 |
| AC2 | 1 |
| AC3 | 1 |
| AC4 | 1 |
| AC5 | 1 |
| AC6 | 1 |
| AC7 | 1 |
| AC8 | 1 |
| AC9 | 1 |
| AC10 | 1 |
| AC11 | 1 |
| AC12 | 1 |
| AC13 | 1 |
| AC14 | 1 |
| AC15 | 1 |
| AC16 | 1 |
| AC17 | 1 |
| AC18 | 1 |
| AC19 | 1 |
| AC20 | 1 |
| AC21 | 1 |
| AC22 | 1 |
| AC23 | 1 |
| AC24 | 1 |
| AC25 | 1 |
| AC26 | 1 |
| AC27 | 1 |
| AC28 | 1 |
| AC29 | 1 |

## Architecture decision

An independent reviewer proposed: Prompt-state simulator with pluggable policies; Closed loop: predict, run, calibrate.

**Chosen:** the planned architecture

**Why:** The deciding trade-off is build size and inferred data against how well the replay models interactions between parts, and the locked PRD asks for the smallest first phase, pricing "every recorded request" from usage records. Alternative 1 makes tokens an output rebuilt from an internal, changing transcript format, with system text and tool lists inferred and bytes turned into tokens by estimate. That is a larger and riskier build, and it still cannot see extra turns or lost results, which is the limit that matters most. Alternative 2 ties the free replay to the paid test through one ledger and agent-specific telemetry, which strains the any-provider rule, and it calibrates only the hand-over part from 36 noisy runs per arm. The plan already covers part of the reviewer's first borrowed idea: the baseline must equal a hand-priced fixture to the cent, and the paid test reports the gap between usage-record money and the client's own estimate. The second idea, reporting the combined figure under more than one part order, is sound but is not in the spec as it stands; the fixed order is kept and the idea is left for a dated amendment before any replay runs.
