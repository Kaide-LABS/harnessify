# The rule against lines that do not belong, frozen before the other half is scored

Halves: `sha256("less:" + question id)`, first 8 hex digits, even = the half the rule was made on, odd = the other. Free: only stored picks are used.

**What the extra lines are** (fast run, first half, 18 questions, 12,982 tokens, 43% of them right): picks 1 to 4 are 49% right, picks 5 to 8 only 14%. Whole pieces are not the fault (47% right, parts of pieces 39%). The same lines twice: under 1%. Neither the words in a pick nor its new rank tell right from wrong: every cut by them loses places.

**Rule:** the first five picks stay. A later one is printed only if it has at most 70 tokens (280 characters); a longer one is named with its key, so `get` prints it.

| first half | fast run | with thinking, 3 rounds | set 1 |
|---|---:|---:|---:|
| places and precision, before | 27/51, 43.4% | 66/117, 64.4% | 30/35, 81.8% |
| after | 27/51, 46.2% | 66/117, 65.4% | 30/35, 81.8% |

Stricter rules (four picks: 48.8%) lose places in set 1 and in the rounds with thinking. Scored once: `node less.mjs <work> score 5,70`.
