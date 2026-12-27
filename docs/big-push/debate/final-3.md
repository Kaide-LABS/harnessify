# Final ranking

**Verdict:** 30% saved per job done right looks reachable. 50% is possible but unproven, and only for jobs with a real check. **75% is not reachable on present evidence.** The scout: expect 74 to 79 of 100, not 85. Nothing was run.

**My own ideas (set 3).** Given up: `??` without Opus, and dropping unused tools. Repaired: given words replace Haiku's first call (`find.ts:408`), so **add** them instead; after a low-effort failure, **continue the same conversation** (starting over saves about 1% on small jobs). Kept as small: commit words; searching before Claude asks (about 3% sure).

## The best five

Score = (middle gain ÷ gap) × chance ÷ days; the gap is 29 points for A, 55 for B. Middle, chance and days are guesses, so the top three are tied. A gains are points of places found. B gains are **extra** points of saving beyond today's 20%.

| # | idea | goal | low to high (middle) | chance | days | score |
|---|---|---|---|---|---|---|
| 1 | Low effort, continue on failure | B | 0 to +30 (+12) | 0.4 | 1.5 | .058 |
| 2 | Contents list, Haiku opens entries | A | 0 to +9 (+5) | 0.5 | 1.5 | .057 |
| 3 | Opus's words added to Haiku's | A | below 0 to +6 (+2) | 0.4 | 0.5 | .055 |
| 4 | Two scouts, half the list each | A | 0 to +8 (+3) | 0.35 | 1 | .036 |
| 5 | Short start + one letter, tools on | B | 0 to +40 (+25) | 0.35 | 5 | .032 |

**1. Low effort.** `hfy job run` starts low; if the project's check fails, the conversation goes on at medium.
*Prove:* low passes hidden checks as often as medium, and the visible check catches failures. *Price:* about $4. The high end needs every job to pass at low. Evidence is from Opus 5.5 on larger jobs.

**2. Contents list.** Haiku reads less code plus about 250 one-line entries, and may open some. Banned in round 1 as obvious, yet it has our best measurement: right places **in view** 71.5 → 85.6% (second set 70.2 → 81.5%). Whether Haiku opens them is unknown.
*Prove:* it opens at least half, with a doubled list as rival. *Price:* $0.30, then $1.20. **Catch:** when used, +0.1 to 0.2 cent and 0.6 s, slightly breaking "no more cost or time". More names go to the same provider.

**3. Words.** *Prove:* more of the 46 never-listed places get listed without losing others. *Price:* $0.50. About 0.1 cent more per question.

**4. Two scouts.** Both run at once; either may pick nothing. Only 18 places are listed but missed.
*Prove:* at least 5 won, precision down no more than 3 points. *Price:* $0.35. The kept-open program may answer them in turn, costing time.

**5. Short start + letter.** Opus starts with a short system prompt and Read, Grep, Edit, Bash. The found code arrives in the first message. A gap costs one more look, not a failed job.
*Prove:* how small the first request gets (a few cents), then equal results on hidden checks ($3 for a first look, $5 more for ten jobs). Lost safety and tool guidance must be written back. It is not the normal chat.

**Next in line, free:** tests as signposts, replayed with commit words (0 to +4). Count net new places.

## How far the best combination gets

**Goal A: 2 + 3 + 4, plus signposts if the replay passes.** Their misses overlap, so do not add them. Likely **74 to 79**, at best about 82. Watch precision (63 today).

**Goal B: 5 + 1.** Cents per job; today 39.7 with the search, 49.7 without.

| target | must cost | verdict |
|---|---|---|
| 30% | 34.8 | likely: 4.9 cents to find |
| 50% | 24.9 | possible: letter route about 19 before failures |
| 75% | 12.4 | no |

The 19 is start 3, letter 5, changes and thinking 8.5, scout and repairs 2.5. Only the 8.5 is measured. That is 62% saved if nothing fails, perhaps 55% with some failures. If the start barely shrinks, it may be under 30%.

75% would leave **3.9 cents** for everything beside today's changes and thinking. Low effort might shrink those, but nearly every job would then have to pass first time. Nothing shows that.

## Before claiming any saving

- Compare also with **plain Claude Code at low effort**. If it matches us, the saving is not ours.
- Questions have no automatic check: no low effort or letter for them until paired tests show equal answers.
- Today's 20% rests on **two small jobs**. A claim of 30% or 50% needs about ten, including larger ones, with hidden checks.

**First step:** the few-cent measurement of the short start. It decides whether 50% is worth building.
