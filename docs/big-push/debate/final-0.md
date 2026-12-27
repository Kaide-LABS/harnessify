# Final 0

**75% is not reachable on this evidence:** with every guess at its best my sum stops at 72%. 30% is likely, 50% possible, but only for `hfy job run` jobs with a real check. Goal A can go from 71 to about 75, at best 80.

Nothing was run. c = cents per job: 49.7 without the search, 39.7 with it. Percentages are below 49.7. Chances, efforts and most sizes are my guesses.

## My own ideas

- **Dead:** 0.2 (above 100,000 tokens Haiku costs five times more), 0.6 (four Haikus can agree on one mistake), 0.3's Haiku shell (not needed). 0.5 wins nothing on the counted jobs.
- **Repaired:** 0.1 now pays for rank 3. 0.3 and 0.4 merge into rank 2: my letter forgot 8.5c of work, and one missing piece sank it.

## The best five

Score = middle of the extra gain × chance / effort (1 small, 5 large). A counts places, B percent, so the order between them is judgement. If a proof fails, nothing ships and the gain is 0.

| idea (from) | goal | low to high | chance | effort | score |
|---|---|---|---|---|---|
| **1. Low effort, continue at medium on red** (3.B1, repaired) | B | 32 to 50% | 45% | 2 | 4.7 |
| **2. Bare room with a letter, tools on** (0.3, 0.4, 1.6; attacks 2, 3) | B | 27 to 58% | 35% | 4 | 2.0 |
| **3. Contents page, paid for by Opus's words** (OPEN_RETRIEVAL, 0.1, 3.A1) | A | +0 to 9 | 45% | 2 | 1.0 |
| **4. Tests and commit messages as signposts** (2.1, 1.2, 3.A2) | A | +0 to 4 | 35% | 1 | 0.7 |
| **5. Two desks** (1.1, 2.2) | A | +0 to 4 | 30% | 1.5 | 0.4 |

**1.** Plain code runs the check; on red the *same* conversation goes on at medium, keeping its cache.
- *Sum:* 24.6c if all pass, 33.7c if 37% need the second try.
- *Prove first:* no loss of quality on Opus 5.6 (the figures are from 5.5), by hidden checks. The rival is **plain Claude Code at low effort**: about 32c, 36% less, without us. Only what we beat that by is our saving.
- *Price:* about $7 (24 runs).

**2.** `hfy job run` starts Opus with a short prompt, few tools and the found code. A gap costs one more look, not a failed job.
- *High:* start 3 + letter 5 + scout 1.3 + work 8.5 + reading 3 = 20.8c.
- *Low:* start 6, reading 7.6, one job in five done again as today = 36.3c.
- *Danger:* Claude Code's tool and safety guidance is lost.
- *Prove first:* the start without the letter is under 10,000 tokens (a few cents). Then the jobs of rank 1, about $4 more.

**3.** Haiku sees 50,000 bytes of code plus about 250 one-line entries and may open eight. Places in view: 71.5 → 85.6%. The extra call costs money and time, so Opus's words replace Haiku's first call. If they match too little, Haiku guesses as today.
- *Prove first:* Opus's words list as many right places as Haiku's ($0.30); Haiku opens half of what only the contents show and beats a doubled list ($0.60); then 40 new questions ($1.20).

**4.** *Prove first, free:* replay the used sets at equal list size. Dead under 10 of the 46 never-listed places, net.

**5.** Ceiling 8.2 points. *Prove first:* $0.35 on used sets. Dead under 5 misses won, if precision falls over 3 points, or if it takes longer.

## The best combination

**Goal A: 3 + 4, perhaps 5.** They overlap; do not add them. Expect 73 to 77, at best about 80, if precision holds at 63.

**Goal B: 1 + 2.**

| case | cost | less |
|---|---|---|
| all at its best, no failure | 13.7c | 72% |
| good: work at half cost, 15% continue | 16.6c | 67% |
| middle: larger start, 25% continue, 10% start over | 25c | 50% |
| weak | 34c | 32% |

- **30%: probably** (about 65%).
- **50%: possible** (about 25%).
- **75%: no** (under 5%).
- **Ordinary chat** stays near 20%.
- **Jobs without a check**, such as questions, get no low effort and no promise.

## Order and price

1. Free: rank 4.
2. Cents: size of the start.
3. About $2.50: ranks 3 and 5.
4. About $11: ranks 1 and 2 with the plain rival.

**Limit:** eight faultless runs still allow about 30% failures. Excluding more than 5% takes about 60, roughly $15 more.
