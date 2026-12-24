# Numbers behind `docs/WRITING_LIMIT_SPEC.md`

Analysis scripts only. No product code, no model call, no paid service. Node 22, no dependencies.

| script | what it answers | output |
|---|---|---|
| `history.mjs <repo>...` | How well can plain code guess the size of a change from the repository's past commits? | `raw/history.txt` (kstack at `729d347`, harnessify at `c1e1351`) |
| `measures.mjs <dir> [--refs <tasks dir>]` | Which measure of size resists which trick? How big are the reference solutions of kstack `bench/versus` (branch `bench/versus`, `45d267a`)? | `raw/measures.txt` |
| `power.mjs` | How many tasks and repeats can show what? A simulation with guessed spreads. | `raw/power.txt` |
| `cost.mjs` | Share of cost that is writing code, the price of a send-back, the price of the test. A model, with guessed inputs. | `raw/cost.txt` |
| `regex-cases.mjs` | The expressions of section 6.7 of the spec, with lines that must and must not match. | prints one dot per case |

`lib.mjs` holds the counting rule (`units`) exactly as the spec defines it, so the product can be checked against these numbers.

Two notes for whoever builds from the spec:

- `lib.mjs` classes a file as code only if its extension is on a list. The spec (section 6.4) makes code the default class instead. `units` is the same in both.
- The snapshot procedure of section 6.5 (temporary copy of the index, `git add -A`, `git write-tree`, `git commit-tree`, `git update-ref`, `git diff-tree -r -z --no-renames`) was tried by hand on a scratch repository with staged, unstaged, untracked and ignored files: `git status` and the bytes of the index were unchanged afterwards.
