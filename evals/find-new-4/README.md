# find-new-4: 40 questions with answer keys

**No builder of the search may open this branch (`labels/find-new-4`).** The questions were written by a helper that was not told of any change to the search or of any result. The builder checked only the form.

`questions.json` holds the questions with keys, `queries.json` the same without them (`expect`, `answer`).

## Projects

| short name | owner/name | language | created | stars | tracked files | code files | licence | nobody knows it |
|---|---|---|---|---|---|---|---|---|
| aspen | reason-machines/aspen | Rust | 2026-11-05 | 144 | 1211 | 418 | Apache-2.0 | yes |
| omini | riccardoalv/omini | Go (web page in Vue/TypeScript) | 2026-10-06 | 112 | 661 | 554 | MIT | yes |
| clash | lufficc/clash-traffic | Go (web page in TypeScript) | 2026-10-14 | 123 | 126 | 99 | none stated | yes |
| traccar | traccar/traccar | Java | 2012-04-16 | 8438 | 1872 | 1504 | Apache-2.0 | no |
| plausible | plausible/analytics | Elixir | 2018-12-04 | 30241 | 2217 | 1825 | AGPL-3.0 | no |
| freshrss | FreshRSS/FreshRSS | PHP | 2012-10-21 | 16885 | 1378 | 788 | AGPL-3.0 | no |
| dunst | dunst-project/dunst | C | 2011-09-07 | 5642 | 190 | 93 | BSD-style, own file (`LICENSE`) | no |
| kuma | louislam/uptime-kuma | JavaScript | 2021-07-03 | 95956 | 981 | 739 | MIT | no |

Dates and stars as the GitHub search gave them on 2026-12-26. None is marked as a fork. Code files are the tracked files with a source code ending, tests and generated files included.

| short name | commit |
|---|---|
| aspen | `8e95f111d3fca88e9ebfc2ada0938c17b5770743` |
| omini | `788b1ea7ba0444cd33389d7c335f5f87bb7bde8c` |
| clash | `3992952812ecf8b1a7173c7f6e4dcf9f76b2f233` |
| traccar | `30d4501588d4010da3812b1df7c10bdc815f789a` |
| plausible | `d763379c577ae33cad7c6fd57d3fa9d28d07468e` |
| freshrss | `63fb5be5d5188dc11ef714287ae23c1dbb47b6f1` |
| dunst | `d2f0202677c4be38adfea466517a703f5a50d4b3` |
| kuma | `90ad84f78c9f4ae9a00b0dc38cc90496694e6b73` |

## Counts

| project | how-it-works | cross-file | config-default | exact-name | callers | all |
|---|---|---|---|---|---|---|
| aspen | 0 | 4 | 0 | 0 | 1 | 5 |
| omini | 2 | 2 | 0 | 1 | 0 | 5 |
| clash | 3 | 1 | 1 | 0 | 0 | 5 |
| traccar | 2 | 1 | 0 | 1 | 1 | 5 |
| plausible | 0 | 3 | 0 | 1 | 1 | 5 |
| freshrss | 0 | 3 | 0 | 1 | 1 | 5 |
| dunst | 2 | 2 | 0 | 0 | 1 | 5 |
| kuma | 3 | 1 | 0 | 0 | 1 | 5 |
| all | 12 | 17 | 1 | 4 | 6 | 40 |

30 plain questions, 13 of them about the three projects nobody knows; 10 direct ones.

## How the keys were made and checked

1. The code was read with git, grep and sed; no project code was run, built or installed.
2. Each key was written from the code just read, with exact lines.
3. Second pass over all 40: starting from the wording, the project was searched again for other paths, other callers and competing answers, and differences were settled by reading. It led to changes: one direct question was replaced because its function had more callers than first found, one key gained a second place that enforces the same limit, and the wording of a few questions was narrowed where a separate path does the same job for another case.
4. `validate.mjs` checks commits, files, lines, ranges, ids and the agreement of the two files.

    node validate.mjs --root aspen=DIR --root omini=DIR ... [--quote]

`--quote` prints every place of every key.

## Known weak spots

- One author made both passes; nobody else has checked the keys.
- The edges of a place are a matter of judgement: some ranges include the comment above or a few lines of surrounding code. Score by overlap, not by equal lines.
- A few keys have five places, and a few ranges are 57 to 63 lines long, because the function cannot be split sensibly.
- Places that only start the behaviour (timers, callers that pass values on) are left out, except where the question asks when it happens. A solver may name them with good reason.
- plausible-n02: the limit of 30 minutes is written in two places that work together; most solvers will find only the comparison.
- omini-n04 is about switching ports. Other changes (networks, radio channels, plans over several devices) have guards of their own, which are not in the key.
- aspen-n03: a demo program in the same repository works out the same default for itself; it is not in the key.
- kuma-n01 and kuma-n02 are about sites the program checks itself; checks that report from outside go through the API router.
- The three projects nobody knows have good comments, which makes them easier to search than most code. clash has no licence file: read it, do not copy from it.
- While stars and dates were being collected, `gh api repos/...` was tried once although only the search was meant to be used. It was refused and gave no data; the figures come from the search.
