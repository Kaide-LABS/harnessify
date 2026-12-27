# Attack 2: on ideas 0, 1 and 3

I wrote ideas-2; where a rival matches mine, the attack hits mine too. S and R = RESEARCH_savings and RESEARCH_scout, with line; WJ = WHOLE_JOBS; c = cents. Nothing was run; sums are mine.

## Goal A

| idea | strongest attack | verdict |
|---|---|---|
| **0.1, 3.A1** Opus brings the words | **Already built, as an option:** given words replace Haiku's first call (`find.ts:408`). Only the compulsion is new. +6 rests on a guess, +11 is the ceiling. | **stands**, as a cheap test |
| **0.2** Whole-project map | **Breaks its own price:** 90,000 tokens of map plus code and opened entries pass 100,000, and then the whole request costs five times more (S:1032): about 1.2c, not 0.35c; today 0.66c. | **dead** as drawn |
| **1.1** Two desks (my 2) | The 95%/58% table mixes position with difficulty and predates grouping by file. Ceiling 79% (R:1407). | **wounded** |
| **1.2, 3.A2** Commit messages | The quoted +4.9 and +3.1 include AI summaries. **Commit search alone gave +2.7 and +1.5** (R:1471); projects with less history lost 13.1 with both. 1.2's "20 points" forgets that Haiku picks 55% of new places: about 11. Its table of edits: R:1499 says reject. | commits **wounded**, edit table **dead** |
| **1.3** Linker | "7 points" stretches one example over all unpicked places. Links from *all* listed pieces reached 20 of 87 missed places (GROK_BUILD); links from a few picks should reach fewer. | **wounded**, free to test |

## Goal B

| idea | strongest attack | verdict |
|---|---|---|
| **0.3** Haiku at reception | Its hook must rewrite the helper's prompt; that was **reported ignored**, no fix noted (S:1570). And **Haiku is not needed**: the `agent` setting with an own prompt replaces Claude Code's prompt for Opus directly (S:964). That also removes tool and safety guidance, so quality needs testing. | Haiku **dead**, bare room **stands** |
| **0.4** One letter | **Answer too small:** 2,000 tokens = 4c, but changes and thinking measured 8.5c (WJ). With 8.5c the letter costs 16.5c: **67% at best, not 76%**; at p = 0.7, 50%, not 59%. Without idea 3 as fallback: 43%. | **wounded**, 75% claim dead |
| **0.5, 1.4** Keep the cache warm | Wins **nothing** on the counted jobs; one case, cause only "most likely" (WJ). Subscribers have an hour already. Our checks run in a **helper** (`texts.ts:55`), so its heartbeat warms the helper's cache, not the main one. No documented hook can run `/clear` (S:1105). | **wounded**: the main conversation must do the waiting |
| **0.6** Four Haikus | Cheap readers got 3 of 12 right against 6 (PLAN.md). Agreement is not correctness (R:1457). | **dead** |
| **1.5** Sterile tray | 37% leaves out the first job: a one-hour write costs 24.2c, not 15.1c. Three jobs: 8.5c each, **17% off 39.7c**. Yet it is one setting, simpler than my 5. | **wounded** |
| **1.6** One request | Same hole as 0.4. With 8.5c of work a shot costs about 12.4c, and 75% needs p = 0.998. | **wounded**, 75% claim dead |
| **3.B1** Low effort, then medium | **Effort does not shrink the start.** The 24% comes from $4.78 jobs. Here only 24.6c can shrink: 24.6c a job, plus 0.37 × 39.7c of reruns = 39.3c, **1% saved**. If the rerun *continues* the session (effort changes keep the cache, S:375): 15%. If all pass at low: 38%, but anyone can do that without us. | **wounded**, repairable |
| **3.B2** Throw out unused tools | 19% means halving a start that mostly belongs to Claude Code (WJ). Server tools are deferred by default (S:385); `adapt servers` already offers removal. | **dead** as headline |
| **3.B3** Answer first (my 3) | Its sober 3% damages my 49%, which assumed that nearly all reading vanishes. | **wounded**, mine more |
| **3.M** `??` | 98% compares bare lines with an explained answer. `hfy find` already does it in a terminal. | **dead** as a saving, fine as a shortcut |

## Counted twice

- 0.1, 0.2, 1.2, 3.A1, 3.A2 and my 1 chase the **same 46 places**: together at most about 82%.
- 0.3, 0.4, 1.5, 1.6, 3.B2 and my 4, 5, 6 spend the **same 15.1c** of start.
- 3's 51% total multiplies B1 by B2, though B1 already counts the start as shrinking.

## Together, what neither does alone

1. **Bare room + letter, tools left in** (my favourite). Opus wakes under a short prompt with the found code, and can still search. A gap costs one more look, not a failed job. Best case: start 3 (a guess) + letter 5 + work 8.5 + scout 1.3 + repairs 1.2 = **19c, 62% less**. The pure letter wins only if over 91% of its jobs succeed.
2. **Low effort + continue on red.** The warm session makes the second try affordable. Only with a real check.
3. **Opus's words + two desks.** Words bring places onto the list, desks lift them higher.
## What survives

A: 0.1/3.A1, then the free checks of 1.2 and 1.3. B: the bare room, then combination 1.

**No idea here, mine included, shows an honest road to 75%:** after 8.5c of work, only 3.9c remain for start, code, scout and repairs.
