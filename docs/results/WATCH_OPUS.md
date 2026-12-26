# Watching Opus pick and search

**Both are the limit: the picker, and what is on the list.** From the very same list Opus takes 96% of the right places and Haiku 79%, so the way the list shows things is good enough for a strong reader; but 38% of the right places are not on it, and no picker can take those. Searching freely Opus finds 89% of all places, but much of that is knowledge of these well-known projects, which can not be copied, and the best habit that can be is **a second, small look into the files just picked**.

| 30 plain questions of set 2, 84 places | Haiku, 2 rounds | Opus, same list | Opus free |
|---|---:|---:|---:|
| right places found, % | 49 / 51 | **60** | **89** |
| precision, % | 40 / 41 | **60** | 62 |
| of the right places on its list, picked, % | 79 / 77 | **96** | – |
| pieces / lines given | 5.1 / 74, 5.5 / 76 | 3.5 / 59 | 3.5 / 93 |
| whole answers | 9 / 9 | 13 | 21 |
| cents / seconds a question | 0.7 / 2.8 | 13.6 / 3.3 | 9.0 / 10.8 |
| *set 1, 15 questions:* places / precision, % | 73 / 67 (1 round) | 87 / 79 | 98 / 76 |

**Same text, stronger picker.** Opus minus Haiku's round 1: +17 points of the listed places (range 2 to 33), +20 in precision (13 to 28). On set 1: +15 (5 to 24) and +12 (3 to 22).
- By position, Haiku / Opus / all: pieces 1 to 10: 24/26/26; 11 to 25: 8/11/11; 26 to 45: 7/10/11; later: 2/3/4.
- Only Opus right: ntfy-n02, livebook-n02, medplum-n01, medplum-n05, fineract-n04 (10 places, 6 in the two medplum questions; without these 89% against 96%). Only Haiku: livebook-n04 (1 place).
- Haiku's faults: the same mechanism in the wrong part of the program, the rule without its usual number, too many extras (58% of its picks are beside the point, Opus 37%).

**How Opus reached places that were on no list** (33 of 37, both sets): an exact project name in its first search 16, an ordinary programmer's word 7, reading on in a file it had already hit 8, a followed name 2; tests, documents and folders 0. Usually: one or two wide searches, the lines around the hits, the answer. (Sorted by hand.) **In 50 of 55 searches the first step already held real names of the project that the question does not contain, before it had seen a line; 72% of such names were right.** That is mostly memory. For 23 of the 33 places the file was on our list, with other lines of it.

## Worth copying, ranked

1. **Second look: after Haiku's picks, show it 10,000 more bytes from the same files.** *Measured, free:* right places shown 64 → **77%** on set 2 (21 of the 60 missing in two rounds, range +6 to +20 points, 4 of 6 projects), 86 → 93% on set 1 (3 of 5). A first list longer by as much gives only 66%. *Reckoned:* 0.1 to 0.2 cent and about a second. *Risk:* 97% of the added pieces are not needed. *Guess:* 5 to 10 points more places found.
2. **With it, the definitions of names used in the picks** (30,000 bytes together): 80% shown, 5 of 6 projects; three times the text, more junk.
3. **A new instruction for Haiku:** settle which part is meant, one pick for each thing asked, the number behind a rule, whole blocks, nothing general. [Proposed text](watch-opus-raw/PROPOSED_TEXT.md). *Likely* to help precision; untested. Ceiling, if Haiku picked like Opus: about +10 points of places and +12 to 20 of precision.
4. **Better first words.** With Opus's first words our own list would hold 79% instead of 62% on set 2 (4 of 6 projects), but no more on set 1 (85 against 86%), and its ordinary words alone make the list worse (55%). So it is the names, that is, memory.

## Not worth it (measured, free)

- Rules inside the present size: more of the first files, followed names, settings, callers: −13 to +1 places of 168. At most 2, 3 or 5 pieces a file: −22 to −32.
- Short picks made wider, 20 lines at least: +5 points of places, −5 of precision (set 2).
- Opus as the picker: twenty times the price.

## What this proves, and what not

- The same bytes went to both models (checked for all 30). Thinking can not be switched off for Opus, but it used none. Claude Code's own frame text differs a little. One round only.
- **These questions are used up**, and the second look was found on them: every gain here is too kind. Only new questions can judge.
- **The free search flatters Opus**: it knows these projects, and the keys were made by one author with the same kind of search. On private code expect less; how much is not known.
- Not done: `fd`; Opus with the list on `actual` and `lobsters`. The runner was repaired once (one question of set 1, before its paid call); nothing paid was repeated.

**Money: $10.90 of $12.00** (Opus with the list $6.08, free $4.56, Haiku $0.16, trials $0.09); every call had a price.

## Next step

Build the second look and the new instruction on separate branches; test each once on **new** questions, with at least two projects that no model knows by heart (private or very young). Do not pay for a stronger picker.

Material: `watch-opus-raw/`; rules pushed before the first paid call (`80ebe8e`). `labels/v1` and `labels/find-new-3` not opened, `src` unchanged.

LIMIT: BOTH
