# Code search questions, version 1

56 questions about four public repositories, with answer keys. 40 can be answered from the code. 16 ask about something the repository does not have, and the right result is "not found".

| Set | File | Can be answered | Not in the repo |
|---|---|---|---|
| Practice | `practice.json` | 16 | 4 |
| Hidden | `hidden.json.enc` (sealed) | 24 | 12 |

The author did not read or run the tool under test, and did not open `src/`, `bench/` or `docs/results/`.

## Pinned commits

All four pinned commits could be fetched, so no fallback was used.

| Repo | Commit |
|---|---|
| expressjs/express | `43fca52d28a422c8be48fd489cbd4f2d6152bab6` |
| Kaide-LABS/mizan | `f30f0f321f19fdefbbe69fddecf64ca2450d5be1` |
| caddyserver/caddy | `5d7ae8cad6598afddddab8fe68dcae058d67b0d6` |
| django/django | `bb4be85f88aa6535bcebf2cf2f7ea5661d8b45b5` |

## Counts

Practice:

| Kind | express | mizan | caddy | django | Total |
|---|---|---|---|---|---|
| exact-name | 0 | 1 | 0 | 1 | 2 |
| how-it-works | 1 | 1 | 1 | 0 | 3 |
| callers | 1 | 1 | 0 | 1 | 3 |
| call-path | 1 | 0 | 1 | 1 | 3 |
| cross-file | 0 | 1 | 1 | 1 | 3 |
| config-default | 1 | 0 | 1 | 0 | 2 |
| not-in-repo | 1 | 1 | 1 | 1 | 4 |

Hidden:

| Kind | express | mizan | caddy | django | Total |
|---|---|---|---|---|---|
| exact-name | 1 | 0 | 1 | 0 | 2 |
| how-it-works | 1 | 1 | 1 | 2 | 5 |
| callers | 1 | 1 | 2 | 1 | 5 |
| call-path | 1 | 2 | 1 | 1 | 5 |
| cross-file | 2 | 1 | 1 | 1 | 5 |
| config-default | 0 | 1 | 0 | 1 | 2 |
| not-in-repo | 3 | 3 | 3 | 3 | 12 |

Of the 40 questions with an answer, 36 need two or more separate ranges and 4 are exact name lookups. No practice question shares a range or a function with a hidden one.

## Format

Each entry has `id`, `repo`, `kind`, `query`, `expect` (a list of `path`, `startLine`, `endLine`, counted from 1 and inclusive) and `answer`. Entries of kind `not-in-repo` have an empty `expect` and a `note` saying how the absence was checked.

## How the keys were checked

1. The keys were written from the code at the pinned commits.
2. In a second pass, the start and end of every range were opened again at the pinned commit, and each key was compared with the code for missing or needless ranges. Call sites were found by searching the whole repository, not only the expected files.
3. Every absence was checked by searching for the feature under several names and by reading or listing the code where it would be. The important words of these questions were each confirmed to occur somewhere in the repo.
4. `validate.mjs` checks the pinned commits, paths, line bounds, unique ids, all counts, and that the two sets share no lines. It passes on both sets.

The second pass changed 13 of the 56 entries:

- 7 answer keys had their ranges corrected. Two of these had missed a range.
- 4 absence questions were reworded, because a word in them did not occur in the repo.
- 2 absence questions were replaced, because they relied on the same code as a practice question.

Two other absence questions swapped sets for the same reason.

To run the check, give it a checkout of each repo at its pinned commit:

```
node evals/v1/validate.mjs --root express=<dir> --root mizan=<dir> --root caddy=<dir> --root django=<dir>
```

## The hidden set

The project owner's controlling session holds the pass phrase. Do not ask for it or try to open the file while building or tuning the tool.

sha256 of the readable file:

```
799ecbfd8a27c273cc802b113f812f5c5637916297748ae5a17d858a889f2174
```

The file is sealed with `openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt`. It was decrypted once after sealing and matched the original byte for byte. After opening it, compare the sha256 first. `validate.mjs --hidden <file>` then checks it without printing any of its text. Keep the readable file outside the repository.

## Known weaknesses

- One author wrote the questions, the keys and the second pass. Nobody independent has checked them.
- Which ranges are "needed" is a judgement, most of all in the call-path and cross-file questions. Small helpers were left out when their name already says what they do.
- Some ranges are very short, down to 2 lines. A tool that returns whole functions finds them easily, and one that cuts blocks tightly may miss them.
- Hidden questions need more ranges on average than practice ones (4.0 against 2.9), so expect somewhat lower recall there.
- mizan and django hold long documents that describe the same behaviour in prose. The keys accept only code, so a correct passage from a document counts as a miss.
- Absence was shown by searching and reading, which cannot prove it completely. Some of these questions have related code nearby, on purpose.
- express is small, so its questions come from a few files, and practice and hidden questions there often use different parts of the same file.
- express, caddy and django are well known. A language model may answer from memory, so score the returned ranges and not only the answer.
- With 24 and 12 hidden questions, one question moves a score by about 4 or 8 points. Small differences mean little.
