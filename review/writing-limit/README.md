# Numbers behind `docs/WRITING_LIMIT_SPEC.md`

Analysis scripts only. No product code, no model call, no paid service. Node 22, no dependencies.

| script | what it answers | output |
|---|---|---|
| `history.mjs <repo>...` | How well can plain code guess the size of a change from the repository's past commits? | `raw/history.txt` (kstack at `729d347`, harnessify at `c1e1351`) |
| `measures.mjs <dir> [--refs <tasks dir>]` | Which measure of size resists which trick? How big are the reference solutions of kstack `bench/versus` (branch `bench/versus`, `45d267a`)? | `raw/measures.txt` |
| `power.mjs` | How many tasks and repeats can show what? A simulation with guessed spreads. | `raw/power.txt` |
| `cost.mjs` | Share of cost that is writing code, the price of a send-back, the price of the test. A model, with guessed inputs. | `raw/cost.txt` |

`lib.mjs` holds the counting rule (`units`) exactly as the spec defines it, so the product can be checked against these numbers.
