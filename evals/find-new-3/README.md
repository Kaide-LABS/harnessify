# New search questions, third set

**No builder of the search may open this branch (`labels/find-new-3`).** It holds the questions and their keys. It was written after the search was frozen (`feat/find-choose`, code `b7100a8`), for one final test.

40 questions on six public projects that are not in the first two sets, nor in this repository's tests or `bench` folder: 30 in everyday words, 10 direct ones that name something. Form of `evals/find-new-2`.

| Project | Language | Tag | Tracked / code files | Plain | Direct |
|---|---|---|---:|---:|---:|
| paperless-ngx/paperless-ngx | Python | v3.6.3 | 1,642 / 923 | 5 | 2 |
| navidrome/navidrome | Go | v0.66.0 | 2,584 / 1,791 | 5 | 2 |
| dani-garcia/vaultwarden | Rust | 1.38.0 | 666 / 106 | 5 | 2 |
| BookStackApp/BookStack | PHP | v26.12.1 | 2,649 / 2,247 | 5 | 1 |
| jellyfin/jellyfin | C# | v12.4 | 2,655 / 2,247 | 5 | 1 |
| directus/directus | TypeScript | v12.8.0 | 4,848 / 3,528 | 5 | 2 |

The commits are in `questions.json`. **Counts:** 110 required ranges. Plain questions by number of ranges: 2 with one, 24 with two or three, 4 with four. Kinds: cross-file 22, how-it-works 6, settings 1, call path 1, exact name 4, callers 6 (set 2: 21, 7, 1, 1, 4, 6).

- `questions.json`: the questions with their keys; the scorer reads this file. `queries.json`: the same without keys or answers; the runner reads this one.
- `validate.mjs`: checks commits, files, line ranges and counts, `--quote` prints the first and last line of every range. It passes.

## How it was made

1. The code was read with `git`, `grep` and `sed` at the fixed commits, a behaviour was chosen, and then the question was worded.
2. Then each project was searched again from the wording of the questions for a second path or a competing answer: one question was reworded, one got a missing range. The validator found one range with a blank end; it was corrected.
3. `hfy`, its index and its list were not used on these projects before this set was pushed, and no question was dropped or changed because of the search.

## Limits

- **The same author built the change to the search and wrote these questions**, in one session. The author knew what the search is told to look for (for example "the line that sets the number or default"), and many of these questions ask for just such a thing. That can make the figures too kind, also without intent. The older search has no such advantage, so the comparison with it may be too kind as well.
- What is "needed" is a judgement, and the second pass was not a fresh pair of eyes.
- Whether one of the projects is in `labels/v1` was not looked up: that branch was not opened.
