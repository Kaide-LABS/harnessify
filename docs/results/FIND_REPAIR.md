# `hfy find`: repair after the review

The blocker is repaired: the four secrets of the review are in no prompt any more (tried by hand with the command, and in a test). Not every secret is recognised; `hfy scout on` and `docs/FIND.md` now say so.

| Fault | Before | Now |
|---|---|---|
| **Blocker:** passwords without quotes, `redis://:password@host`, `AccountKey=` | sent below 12 signs | taken out at any length. In settings files (YAML, INI, TOML, JSON, XML, properties) also what stands below the name: blocks, lists, `name: DB_PASSWORD` / `value:`, sections such as `[credentials]` |
| Fix later 3, other forms | sent | all the forms named there are closed |
| Fix later 1, three rules without a test | the rule could be taken out unnoticed | a test each; each fails when its rule is taken out (tried; moved and copied folders also one by one) |
| Fix later 2, no git repository | "nothing that git ignores" | says that NO ignore list counts, a `.gitignore` neither |
| Fix later 4, broken `config.json` | stopped `--no-scout` too | `--no-scout` works; without it, the message says to correct or delete the file |
| Fix later 4, damaged index, damaged record of `on` | "file is not a database", bare program error | names the index file to delete; says to run `hfy scout on` again |

## Secrets still sent

**Of 67 kinds: 0.** But the review does not hold its list, only the 13 left over. I built it anew: those 13 and 54 usual ones. On my list 35 got through before (review: 34) and 14 with the reviewer's repair (review: 13), so it is close, not the same. I also wrote the rules knowing the list.

A second list of 31 harder forms: 29 sent before, 24 with the reviewer's repair, 5 now: `KEY: ...`; `value:` above its `name:`; a plain word in a text block of source code; "the password is ..."; `connect("root", "...")`. More leftovers are named in `docs/FIND.md`.

## What it costs

Source lines that lose a word (code files only; settings and documents apart):

| | lines | before | now | newly touched | reviewer's pattern |
|---|---:|---:|---:|---:|---:|
| Django | 544,304 | 3,412 | 3,420 | 13 | 3,472 |
| express | 22,281 | 140 | 143 | 3 | 143 |
| gin | 27,211 | 59 | 59 | 0 | 63 |

In their settings files 57 of 5,245 lines more. Speed: 53 hostile patterns, lines of 400,000 signs, three kinds of file, three endings: the slowest took 0.2 s.

## Decisions

- The reviewer's pattern was not taken as it is: on a hostile line of 100,000 signs it takes 6.5 s, four times as long for twice the length. The value is looked for from the end of the line instead: 2 ms.
- In code, variables, types and members without quotes stay, except in comments.
- `.gitignore` without git is not honoured: git lists nothing without a repository, and the same rule would have to go into the search that `main` shares. More than a few lines.
- A broken `config.json` still stops a plain `find`: a wrong setting must not pass unseen.
- Names of a file's code are cleaned one by one, so that `token.js: renewToken24` is not taken for a password.

## Tests

- Full suite, Linux, Claude Code 2.1.358 and the local stand-in, scout and find included: `# tests 905`, `# pass 894`, `# fail 0`, `# skipped 11`. Types of `src/scout` and `src/limit`: exit 0. No test was weakened.
- Merged in: `feat/scout` with `SCOUT_REPAIR_3.md`, and `main` at `270a61a`. That last merge came after the suite and changed no file.
- Online, on `e49fa43` (the last code commit): **not finished when this was written.** All 16 jobs had waited for a machine since the push, none had started. So Windows and macOS are not yet shown to be green.

## Not tried

A real model. The real HTTP providers. Windows and macOS by hand. Secrets in real private projects. From the review, left as asked: the 50 ms test on a busy computer, UTF-16 files.
