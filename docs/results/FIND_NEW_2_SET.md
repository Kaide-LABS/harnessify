# Unseen search questions, second set

**No builder of the search may open this branch (`labels/find-new-2`).** It holds the questions and their keys.

40 questions on six public projects not used before in this repository: 30 in everyday words, 10 direct ones that name something. Every question has an answer in the code. Form of `evals/find-new`.

| Project | Language | Tag | Commit | Tracked / code files | Plain | Direct |
|---|---|---|---|---:|---:|---:|
| apache/fineract | Java (large) | 1.16.1 | `c643dab306fe29798951591ce825fd5e5272923e` | 8,541 / 7,110 | 5 | 2 |
| medplum/medplum | TypeScript (large) | v5.3.1 | `87a80a0c8fdbbb35d6d8c080f522f382e610203a` | 5,762 / 3,432 | 5 | 2 |
| atuinsh/atuin | Rust | v18.29.0 | `d57805f70157da858c3d7fb6644315cc7720f1dc` | 1,922 / 1,190 | 5 | 2 |
| binwiederhier/ntfy | Go | v2.39.0 | `052c966959cb0706943aed8359a0e627c2535d3e` | 762 / 419 | 5 | 2 |
| kanboard/kanboard | PHP | v1.2.60 | `07779a0cd9b6e087839e807f960b8a5a0b3a1866` | 2,338 / 2,087 | 5 | 1 |
| livebook-dev/livebook | Elixir | v0.19.13 | `4fc9b7417c2f82a169ab431e877dbb434bf9e181` | 860 / 557 | 5 | 1 |

**Counts:** 103 required ranges. Plain questions by number of ranges: 1 with one, 22 with two or three, 7 with four. All six were fetched from here.

## How it was checked

1. Each key was made by reading the code at the commit above.
2. A second pass then searched each project again from the wording of each question, mostly for a second path or a competing answer, and the result was compared with the key. **3 questions were corrected** (2 reworded so only one answer fits, 1 given a missing range), **0 replaced**.
3. `evals/find-new-2/validate.mjs --quote` checked every file and line range at the fixed commits and printed each first and last line; one range found too short there, in one of the 3, was widened. It passes.

`hfy` was not run at any point. No paid call was made, no helper session was used, and no product code changed.

## Files (sha256)

- Questions, `evals/find-new-2/queries.json`: `5a4fa4221c081a3e9f2f1868bf31f1a4dd28cb7a43ec9e4862b2c17de8f3acde`
- Keys with questions, `evals/find-new-2/questions.json` (the file the scorers read): `d307aafaa5277d90874199f1952b039c3606c34004f07a6dba3f77f0b2c0b871`

## Limits

- One author wrote the questions, the keys and the second pass in one session, so the second pass could not truly start from nothing. The low number of corrections may partly come from that.
- Which ranges are "needed" is a judgement.
- Unlike the first set: no question whose answer is missing from the project, 10 direct questions instead of 6, and no even split by number of ranges. Compare totals with care.
- "Not used before" was searched in the other branches fetched for this; `labels/v1` was not opened, so its questions were not searched.
- The scorers were not run on the file, since that would run the search.
