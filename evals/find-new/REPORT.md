# Report: new search questions

40 questions on six projects: 36 with an answer (30 in plain words, 6 direct) and 4 whose answer is not in the project. 103 required ranges.

| Project | Language | 1 place | 2 or 3 | 4 or more | Direct | Absent |
|---|---|---|---|---|---|---|
| fd | Rust | 1 | 2 | 2 | 1 | 1 |
| sqlite-utils | Python | 2 | 2 | 1 | 1 | 0 |
| jsoup | Java | 2 | 1 | 2 | 1 | 1 |
| miniflux | Go | 2 | 1 | 2 | 1 | 1 |
| lobsters | Ruby | 1 | 2 | 2 | 1 | 0 |
| actual | TypeScript | 2 | 2 | 1 | 1 | 1 |

**Second reading:** none dropped, 10 of 36 changed. 5 were reworded because the first wording asked for more than the key held, and 6 had ranges changed (2 made much narrower, 4 by a few lines); one had both. `validate.mjs` passes.

**Known weaknesses**

- One author wrote the questions, the keys and the second reading, in one session. The second reading searched again from the wording, but could not truly forget the first list. That none was dropped may partly come from this.
- Which places are "needed" is a judgement, most of all with four or more places.
- Five questions were reworded to fit their key, so they may suit it better than a real person's question would.
- Ranges run from 1 to 85 lines. Very short ones favour a search that returns whole functions.
- The projects are well known, so a model may answer from memory. Score the returned ranges, not the answer.
- Absence was shown by searching and reading, which is not full proof.
- `bench/score.ts` and `bench/find.ts` were not run on the file, since that would run the search.
