# Final ranking, round 3

**Verdict: 30% is plausible but unproven, 50% is a long shot, 75% has no honest road on the evidence.** For the scout I expect about 71 → 76. Nothing was tested. c = cents.

## My own ideas (ideas-1)

- **Dropped:** linker, edit table, same-start setting (dear cache writes eat it), heartbeat (nothing on counted jobs).
- **Repaired:** two desks (only a cheap test), commit words (free replay, 0 to 4 points), one-shot job (tools stay on; merged into number 3).

## The best five

Score = likely gain if it works × chance ÷ effort (1 = small, 5 = large). One point found counts as one per cent saved. **Chances, efforts and most gains are my judgement**, so near scores are ties.

| # | idea (from) | honest low to high | chance, effort, score | prove first | price of proof |
|---|---|---|---|---|---|
| 1 | **Code arrives with the prompt** (2.3, 3.B3) | −5 to +20 points saved | 0.4, 1, 4.0 | Claude then reads less; wrong lines don't eat the gain | few c, then about $2 |
| 2 | **Low effort, continue on red** (3.B1) | 0 to +15 points saved | 0.4, 1.5, 3.2 | hidden checks pass too; beats plain low effort | about $4 |
| 3 | **Short start + one letter, tools on** (0.4, 1.6, bare room) | 0 to +40 points saved | 0.35, 5, 2.1 | first request gets much smaller; equal quality | under $1 to kill, about $30 to believe (guess) |
| 4 | **Opus brings the search words** (0.1, 3.A1) | 0 to +6 places per 100 | 0.35, 0.5, 2.1 | they beat Haiku's, keeping Haiku's name choosing | about 50c |
| 5 | **Contents list, then open** (in/OPEN_RETRIEVAL) | 0 to +9 places per 100 | 0.5, 1.5, 1.7 | Haiku opens the right entries; beats a doubled list | 30c, then $1.20 on 40 new questions |

Savings are on top of today's 20%. Just outside: **tests as signposts** (2.1; 0 to 4 places, score 1.6). Its test is free.

**What can sink them**
- **1:** only one request is surely saved (about 3%). Every typed message would send code to Haiku: same provider, but unasked, so switching it on must say so.
- **2:** needs a real check command. Anyone can lower effort without us.
- **3:** replacing Claude Code's prompt removes tool and safety guidance. It is a command beside the normal chat (`hfy job run`).
- **4:** `find` already accepts words; only the compulsion is new.
- **5:** **adds 0.1 to 0.2c and 0.6 s when used**, which goal A forbids. Number 4 offsets the time (about 1 s) and only part of the cost.

## How far the best combination gets

**Goal A: 4 + 5 + signposts.** All chase the same 46 never-listed places, so do not add them. My guess: **76 of 100, range 71 to 82**. Even with all 46 listed and picked at today's rate for new places, the figure is 82. Picks right must stay at 63.

**Goal B: 3 + 2, with 1's found code inside the letter.** Jobs with a check only.

| one job | c |
|---|---:|
| without search today | 49.7 |
| with search today | 39.7 |
| combination: start 3, letter 5, changes 8.5, extra reading 3 (guesses) | about 19.5 |
| owner's target | 12.4 |

That is about **60% before failures and low effort**. For tested jobs I expect **20 to 50%**, where 20 means no better than today.

- **30%:** about even odds.
- **50%:** perhaps 1 chance in 4, only for tested jobs run through the command.
- **75%:** no. Changes and thinking cost 8.5c, leaving 3.9c for start, code, scout and repairs. Even with low effort, an attacker's estimate needs about 89% of jobs right first time. A job needing four places gets all of them only about 25% of the time, if misses are independent.

## Order of work

1. **Free:** replay signposts and commit words.
2. **Cents:** measure a short-start first request. If it is not far below 15c, number 3 is dead.
3. **About $2:** contents test, Opus's words, `find` on the job texts.
4. **Only then:** paired jobs with hidden checks, against **plain Opus at low effort** as well as plain Claude Code. No saving is claimed if quality drops.

**How sure:** not very. Money figures rest on two small jobs. The question sets are used up, so goal A claims need new ones.
