# Final 2

**Verdict.** 30% cheaper is likely, 50% possible for some jobs, 75% not reachable with these ideas. The scout can go from 71 to about 75 of 100. I ran nothing; gains and chances are estimates resting on two small jobs.

"2.4" = ideas-2, idea 4. c = cents. A job costs 49.7c without the search, 39.7c with it; 75% off means 12.4c.

## My own ideas

- **Kept:** 2.1 tests as signposts (rank 5); 2.3 code before the question, its **49% withdrawn**, 3% sure (in rank 4).
- **Waiting:** 2.2 two scouts (its table is outdated); 2.5 one trunk (only for several waiting jobs).
- **Given up:** 2.4 Haiku leads (I forgot the surgeon's own start); 2.6 blindfolded.

## The best five

Score = middle gain, as a share of what the goal lacks (B: 55 points, A: 29), × chance ÷ effort (small 1, middle 2). Ranks 2 to 4 are nearly level.

| idea | gain, points | chance | effort | score |
|---|---|---|---|---|
| 1. **Bare room** (0.3, repaired by attacks 2 and 3) | B: 5 to 24 | 50% | small | 0.13 |
| 2. **Low effort, continue on red** (3.B1, repaired) | B: 0 to 12 | 45% | small | 0.05 |
| 3. **Contents, then open** (OPEN_RETRIEVAL) **with Opus's words** (0.1/3.A1) | A: 0 to 9 | 50% | middle | 0.04 |
| 4. **Letter, tools left on** (0.4/1.6, repaired) | B: 0 to 20 on top of 1 | 40% | middle | 0.04 |
| 5. **People's words**: tests, commit messages (2.1 + 1.2/3.A2) | A: 0 to 4 | 35% | small | 0.02 |

**1. Bare room.** `hfy job run` starts Opus with a short prompt and few tools. The start falls from 15.1c to perhaps 3–6c.
- *Prove first:* the start shrinks; work stays right without Claude Code's tool and safety guidance.
- *Price:* one 5c run, nothing to build: `hfy job run` passes options through (JOB.md). Dead if the start stays above 10c. Then the joint test.

**2. Low effort, continue on red.** If the project's check fails, the *same* conversation goes on at medium, which keeps the cache. Without a check: medium.
- *Prove first:* green means right. Old tests can pass with the new feature missing.
- *Price:* in the joint test. **Plain Claude at low effort, free to everyone, is the rival to beat.**

**3. Contents, then open.** Haiku sees 50,000 bytes of code plus about 250 one-line entries, and may open eight. In view: 86% instead of 72%, on used questions. Opening costs 0.1 to 0.2c and 0.6 s; Opus's words replace Haiku's first call (about 0.1c, 1.3 s), so cost and time stay about level.
- *Prove first:* Haiku opens half of the places only the contents show; Opus's words list as many places as Haiku's.
- *Price:* $0.60 on used questions, then $1.20 on 40 new ones. Rival: a doubled list, about $1 more.

**4. Letter, tools left on.** The found code arrives with the request; Opus can still search, so a gap costs one look, not the job.
- *Prove first:* Opus's own reading falls; after our search it still cost 7.6c.
- *Price:* free first: does `find`, given the bare request, return the lines later changed? Then one more arm, about $2.

**5. People's words.**
*Prove first:* 10 of the 46 never-listed places appear, net of those pushed off. *Price:* free; the question sets are not in this folder.

**Joint test:** three jobs, three arms (today, bare room, plain Claude at low effort), two rounds, hidden checks: about $7. It shows cost, **not** equal quality: six right of six still allows nearly 40% failures. Ruling out 10% takes about 30 faultless jobs, $15 to $20.

## How far together

**Goal A.** Ranks 3 and 5 chase the same places. Expect 75, range 71 to 80.

**Goal B,** ranks 1 + 4, in cents:

| | good | poor |
|---|---|---|
| start, letter, scout | 8.7 | 13.3 |
| reading, changes, thinking | 10.5 | 15.5 |
| **sum** | **19.2 (−61%)** | **28.8 (−42%)** |
| one job in ten redone today's way | 23.2 (−53%) | 32.8 (−34%) |

Low effort might add 3c: 67% at best.

| target | reachable? | my chance |
|---|---|---|
| 30% | probably, for small separate jobs through `hfy job run` | 60% |
| 50% | only if short start, letter and quality all hold | 20% |
| 75% | **no**: after 8.7c, only 3.7c remain for work costing 8.5c today | under 5% |

Long chats pay the start once, so expect less. Before the joint test, publish only the measured 20%.

**Next:** the 5-cent run for rank 1.
