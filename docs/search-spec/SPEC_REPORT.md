# Report on the KStack run for the search spec

Run `84a5e5e7-aade-47e0-9ab5-79884ec3bc03`, 24 December 2026. KStack `main` at `729d347`, unchanged.

## Read this first: three things did not go to plan

1. **There is no finished spec yet.** You asked KStack to "write a spec". KStack is a builder, so it treated the spec itself as the thing to build. What Fable wrote is a detailed brief for writing a file called `docs/search-spec/SPEC.md`, which does not exist. The brief already makes the big decisions (what to build, the target number, the sums, the first experiment, when to stop). It leaves some exact detail to be written later (listed in part 5).
2. **The paper search failed completely.** This cloud environment blocks arXiv and OpenAlex. All 12 paper searches ended in an error and returned no papers. KStack's own report words this as "no relevant papers were found; a valid result". That is wrong: nothing was searched. The web research did find some papers, but mostly saw only search snippets.
3. **The GitHub lookup ran but was weak.** It found 52 repositories and looked closely at 3, none of them important. The useful projects came from the web research instead.

Documentation research, the check by a second model, and the red team all ran. Fable did write both the plan and the spec.

---

## 1. One page for the owner

**What it proposes to build.** When the agent asks to print a large file, Harnessify answers with an outline of that file (each function and class, with its line numbers). The agent then asks for only the parts it needs and gets them exactly. This is your option (b). There are two commands, `hfy outline` and `hfy fetch`, plus a small hook that catches simple "print this whole file" commands and swaps in the outline.

**What it drops.** Better ranking for plain-word questions, and the one-call evidence pack. Trimming other tool output is dropped as well. The existing search is frozen, not deleted.

**Why it might work this time.** It acts where the measured agents really read: whole files, printed through the shell. The old search waited to be called, and the measured agents would not have called it. The hook does not depend on the agent choosing the tool.

**The target.** Finished work at **90 percent of the plain agent's cost or less**, with answers no worse. The old goal of 60 percent is not promised.

**Do the sums hold?** The arithmetic is right; I recomputed it. But it does not say the target is likely:

| Case | Cost against the plain agent |
|---|---:|
| Every whole-file print costs nothing (impossible) | 72% |
| Things go well | 86% |
| Middle guess | 97% |
| Things go badly | 108% |

The target is met only when things go well. The three inputs that decide it are guesses. **KStack's own middle guess would stop the project**, because the stop line is 95 percent. Its own words: the experiment "is more likely to stop the project than to pass it".

**What the evidence says about your premise.**
- Supported: reading is the largest single cost, at 35 percent.
- Not supported: that reading is most of the cost, that *finding* code is the expensive part, or that speed lowers the bill.
- Not known: whether an agent stops reading for itself.

**The first cheap experiment.**
- Step 1 is free: replay the eight recorded sessions and count what the outline would have saved. Stop if the best case is under 10 percent.
- Step 2 is 100 real runs for about **$68, capped at $90**. An unclear result asks for a repeat of 72 runs, about $50 more.

**What would make us stop.** Any one of these after the 72 main runs:
- cost above 95 percent of the plain agent;
- the hook catches less than half of the large file prints;
- the agent goes back and reads more than half of what was left out;
- answers clearly worse.

**Decisions only you can make, riskiest first.**

1. **Is a saving of around 10 percent worth building?** That is the hoped-for result, not the expected one.
2. **Will you take the free savings first?** Both are settings, and each may save more than this product.
   - Switching off unused connected apps: about 16 percent.
   - The five-minute cache instead of the one-hour one: about 24 percent on the same eight sessions. This only matters if you pay per token, and pauses in a session reduce it.
3. **Can you supply the eight session recordings?** The free step needs them, and they are not in the repository.
4. **May a hook change the agent's commands?** It can weaken a user's own permission rules (see finding 3 in part 5).
5. **Who writes the final `SPEC.md`?** If KStack "builds" it with the current settings, Sonnet would write it, not Fable. Set the builder to Fable first.
6. **Should the research be repeated with arXiv open?** You would need to allow `arxiv.org`, `export.arxiv.org` and `api.openalex.org` in the environment's network settings.

**My advice:** do the free replay before anything else. Do not pay for the final `SPEC.md` or the $68 experiment until the replay shows at least a 10 percent ceiling.

---

## 2. Which research stages ran

| Stage | Result |
|---|---|
| Documentation | Ran. 24 of 24 targets covered, 237 documentation sources |
| Web research | Ran. 12 of 12 topics; one needed a second try |
| Papers (arXiv, OpenAlex) | **Failed.** 12 of 12 searches blocked, 0 papers |
| GitHub projects | Ran, weak. 10 searches, 52 found, 3 inspected (`rarefaction`, `callimachus`, `callgraph`) |
| Cross-check by a second model | Ran, with web access. 59 claims checked: 51 supported, 2 contradicted, 6 could not be verified |
| Second architecture opinion | Ran. 2 alternatives offered, both declined with reasons |
| Implication review | Ran. 10 requirements added |
| Red team | Ran. 10 findings (3 critical, 6 high), all added as requirements |

- **Sources.** The result files hold 701 citations to 562 different addresses. Only 3 are marked as papers. About 70 percent of the citations are raw GitHub files, because many documentation sites were also blocked.
- **"18 claims not confirmed".** KStack's closing warning gives this number. It is the 8 claims above plus 10 lines that KStack removed because they looked like instructions aimed at an AI.
- **Contradicted claim 1:** that output compression never saves money. One cited benchmark shows savings of 19 and 39 percent.
- **Contradicted claim 2:** a range of Node versions given as safe for the built-in search database. The spec avoids both claims.

## 3. Which model did which job

Taken from each session's own record of the model that answered.

| Job | Model | Sessions |
|---|---|---:|
| Plan, spec, architecture decision, implication review | `claude-fable-5-2` | 4 |
| Research and GitHub summary | `claude-sonnet-5-6` | 38 |
| Cross-check, second architecture opinion, red team | `claude-opus-5-6` | 5 |
| Reading web pages inside the research and cross-check sessions | `claude-haiku-5-5` | (inside the above) |

Nobody chose Haiku. Claude Code uses it by itself to read web pages. No seat had to be replaced.

## 4. Tokens, cost and time

List price, as recorded by Claude Code in the 47 sessions. KStack itself records no tokens or cost for a run without a build.

| Model | Cache written | Cache read | Fresh input | Output | Cost |
|---|---:|---:|---:|---:|---:|
| Fable 5.2 | 503,498 | 1,689,575 | 26 | 83,655 | $11.74 |
| Sonnet 5.6 | 2,909,760 | 19,471,697 | 916 | 661,850 | $20.21 |
| Opus 5.6 | 998,553 | 3,238,317 | 38 | 57,066 | $9.78 |
| Haiku 5.5 | 0 | 0 | 18,637,756 | 1,532,238 | $6.13 |
| **Total** | | | | | **$47.85** |

- Writing the spec was the dearest single call, at $8.04.
- Not included: about $0.14 for my test calls, and my own session, which I did not measure.

**Time: 62 minutes.** Plan 2, research 44, spec and reviews 16.

---

## 5. My findings on the spec

These are the operator's own, not KStack's.

### Serious

**1. The reply limit may raise the cost, and the evidence was in KStack's own research.** The spec caps each reply at 16,000 characters. A benchmark in the research report ([code-graph-vs-grep](https://raw.githubusercontent.com/nefayran/code-graph-vs-grep/main/README.md)) tried a cap of 12,000. One answer then took 18 turns instead of 7, and billed input rose 2.65 times. It is a single case, but it is the closest warning there is: smaller replies that add turns can cost more. The spec does not mention it.

**2. The 80 percent figure is used for more than it says.** EVIDENCE.md says 80 percent of the text came from commands that *included* printing whole files. The hook only catches simple commands on files over 12,000 characters. Joined commands and smaller files pass untouched, and nobody knows how much that leaves. KStack's own review caught this (S4) but the table was not changed. So even the "things go well" row may be out of reach. The free replay would settle it.

**3. The hook can get round a user's safety rules.** I checked the current Claude Code documentation: permission rules are applied to the command *after* the hook changes it. A user who blocked `cat` on some file would not be blocked on `hfy outline`. The red team found this (R2). It must be solved before anyone outside the project uses the hook.

**4. A close relative already exists, and the spec does not name it.** [context-mode](https://raw.githubusercontent.com/mksglu/context-mode/main/README.md) already has a hook that stops full reads over 16,384 bytes and single-file `cat`, and lets ranged reads pass. It is in the research report. Its licence (Elastic 2.0) limits reuse, and the research found no finished-task measurement for it. It could be a cheap comparison arm.

**5. The spec leaves out the studies that matter most.** Its list of 32 sources is all product documentation. The measurements are only in the research report, and they are sobering:

| Study | Result |
|---|---|
| [SuperCoder](https://raw.githubusercontent.com/TransformerOptimus/supercoder-eval/main/README.md), code index on or off | Cost per task $1.15 against $1.19, not a real difference; 50.4 against 41.9 percent solved |
| [Stacklit, round 1](https://raw.githubusercontent.com/glincker/stacklit/master/bench/agent-ab/RESULTS.md) | Tool calls fell by a third, cost did not change (ratio 1.00) |
| [Stacklit, round 2](https://raw.githubusercontent.com/glincker/stacklit/master/bench/agent-ab/RESULTS-round2.md) | Cost rose 9 to 17 percent |

Stacklit is important for question 2: agents did stop searching for themselves, and the bill still did not fall. Its tasks were very small questions, so it is a warning and not proof. SuperCoder hints that better answers, not lower cost, may be the real benefit.

### Sums

**6. The main table is correct.** Every row reproduces within 0.005. The "every print vanishes" row leaves out the small cost of the instruction text (0.724, not 0.720), which changes nothing.

**7. Change tasks are unlikely to reach the target.** My calculation, using KStack's own formula and its "things go well" inputs:

| Task type | Share spent on reading | Cost against the plain agent |
|---|---:|---:|
| Changes, low end | 15% | 96% |
| Changes, high end | 34% | 87% |
| Investigations, low end | 26% | 91% |
| Investigations, high end | 48% | 80% |

**8. The quality rule fails even when both sides are equal.** With 36 runs per side and 80 percent correct, the lower bound is about −0.155, and the rule demands −0.10. KStack's review noticed (S2), but the rule still stands in the text. The experiment can catch a clear loss of quality. It cannot prove equal quality.

**9. The $68 is slightly high.** It uses session prices that include the connected apps, which the experiment switches off. My figure is about $58. The cap of $90 is sensible.

### Loose ends

**10. The reviews were added at the end, not worked in.** The 20 added requirements contradict parts of the main text, for example on how to count caught prints (R4) and re-reads (R5). Whoever writes `SPEC.md` must know that the added ones win.

**11. "Exact" has an exception.** Lines that look like instructions to an AI are replaced by a marker, even in ordinary code. An agent could copy the marker into a file. KStack noticed (S7). I think an agent cannot fully trust a tool that does this.

**12. An outline may force a second read before an edit.** In Claude Code, a plain `cat` of one file counts as having read it. The documented list of commands that count does not include other tools. Newer models can often edit without reading first; older ones cannot. The spec names this only as a risk.

**13. One verdict is too strong.** The spec calls "finding code is a large cost" contradicted, because search-only commands gave 1 percent of the *text*. The requests and thinking spent on searching were not measured separately. "Not supported" would be fairer.

**14. No contradiction with EVIDENCE.md's figures.** Every cost share I checked matches, and the older 55 percent is explicitly overruled.

### Were your five questions answered?

| Question | Answered? | What is missing |
|---|---|---|
| 1. What to build | Yes | The measured studies are not cited in it |
| 2. Why the agent would use it | Mostly | A clear method, but no evidence that it changes behaviour or cost; the spec says so |
| 3. One number, with sums | Yes | The three deciding inputs are guesses |
| 4. Cheapest experiment and stop rule | Yes | Which repository, and what follows a second unclear result (R7, R8) |
| 5. Exact behaviour | **Partly** | No Big O figures at all; no exact wording for "nothing found"; no file named for deletion; no table of projects with licences. All are ordered for `SPEC.md` but not written |

### Sources I opened myself

I opened 14 sources and checked the claims resting on them. All 14 support what the research report says, apart from its general statement about compression, which the cross-check had already marked wrong.

| Source | What I checked |
|---|---|
| Claude Code: hooks | Hooks can change a command; rules apply to the changed command |
| Claude Code: tools | Search tools are left out by default on Linux and Mac; output over about 30,000 characters becomes a short preview |
| Claude Code: prompt caching | One-hour cache by default only on a subscription within its limits |
| Claude Code: costs | Command line tools add no tool listing |
| Claude Code: memory | `AGENTS.md` is read only without a `CLAUDE.md`, unless imported |
| Anthropic pricing | $8, $0.20 and $20 are right for Opus 5.5 and 5.6 |
| Codex source, `output_parser.rs` | A changed command is accepted only together with "allow" |
| SuperCoder, Stacklit rounds 1 and 2, code-graph-vs-grep | The figures quoted above |
| Dasein compression benchmark | $147.30 for the plain agent, $118.99 and $89.65 for the two best |
| context-mode | The hook and the licence |
| Node 24.24.0 source | Ships SQLite 3.54.1 |

I could not check any arXiv paper or the Kiro documentation: both are blocked here.

---

## 6. Notes on how the run was set up

- **One run, no restart.** KStack's code was not changed, and I did not edit its spec.
- **Two files were attached in halves.** KStack cuts any attachment at 40,000 characters. `REDESIGN_PLAN.md` and `TEST_PLAN.md` are longer, so I attached each as two parts. Nothing was left out.
- **Settings I chose.** `maxItems` 12 (default 8), and one hour for each model call (default 15 minutes) so that a long answer would not be cut off. The builder and reviewer seats are filled in the config but were not used.
- **Hidden test questions.** I searched the five copied documents and found none quoted, so no lines were removed. Branch `labels/v1` was not opened.
- **Privacy.** The published files were searched for e-mail addresses, sign-in values and personal details. None were found.

**Where to look:** the spec is `runs/84a5e5e7-aade-47e0-9ab5-79884ec3bc03/spec/PHASE_1_SPEC.md`, with `context.md` beside it. The plan is `baby-prd.md` and the research is `research/report.md`, both in the same run folder.
