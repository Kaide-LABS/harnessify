# Review: hfy reads Elixir

Reviewed: `feat/elixir`, code `03af400`. Branch `review/elixir`, joined with main `68ead5d`. **The commit that may be merged is `10c495c`**, not `03af400`.

## Repaired here (each test fails without its repair)
1. **Wrong lines for types and callbacks.** `@callback` or `@type` lines right under each other each got the lines above: the piece for `child_id` showed `name()`. 28 of 740 type and callback lines in Elixir's own code, 6 of 203 in Plausible. The report's check ("none missed") looked for names, not for their lines.
2. **A `do:` with its text on the next line** took in the function below it.
3. **Passwords in sigils**: `password: ~s(ab/cd3fgh)` was sent whole, `config :a, :password, ~s(...)` too. The rule stopped at any closing bracket; now at the one that ends the sigil.

## What was measured
**1. Places**, against Elixir 1.14's own parser (first line of the definition, last line, name; clauses joined by a rule of my own), after the repairs:

| | files | definitions | exact |
|---|---|---|---|
| plug `41d2f0f` | 77 | 922 | 922 |
| absinthe `f0ca1f5` (1 file that 1.14 can not parse left out) | 553 | 2,878 | 2,871 |

The 7: six functions whose clauses are listed as two or three definitions, and one module whose end my own count puts a line too far. Also run: oban (1,202 of 1,202), Plausible (7,686 of 7,693) and Elixir itself (the rest there are operators, `defmacro def`, and its tests of wrong types).
Callers: 20 functions drawn at random (10 plug, 10 absinthe), each line with the name looked at by hand (for `inspect`, 171 lines, and `spread`, 35, the first 26): no call missed, none invented.

**2. Other languages**: files, chunks, symbols and every indexed word with its place are identical to main for this repository (610 files), thrift (2,051), and the non-Elixir files of Plausible (469); also sinatra (172). Time for thrift, 10 runs each in turn, median: main 2.30 s, branch 2.36 s; within the spread (2.13 to 2.85 s).

**3. Hostile files**: 33 kinds, up to 390 KB (larger files are not read): the slowest 0.5 s to index, at most 239 MB for all in one process, the good file beside each was always read right. `config.exs`, `dev.exs`, `runtime.exs` are not hidden. In the settings of Plausible and oban no password was left in what would be sent.

**4. Joins**: main `68ead5d` without conflict. A throwaway join with `review/plugin-find-2` (`6692a8d`): no conflict, types clean; search, plugin, setup and scout tests green, except one that can not run in my temporary folder (it fails there on plain main too). Main has since taken in that branch (`5ecc051`, the same files as `6692a8d`), so this join is the one that a merge now makes; its `limit` and `adapt` tests were not run.

**6. Tests**: types clean. Full suite in three parts: 1,407 tests, 0 failed, 46 skipped. Online, commit `10c495c`: 56 of 58 jobs green, none red (Linux, Windows, and the macOS jobs `layer` and `mirror`; [unit tests](https://github.com/Kaide-LABS/harnessify/actions/runs/51975598855)). Not run: `scout (macos-latest)` and `check-skills (macos-latest)`, which had got no machine by 16:59 UTC, 26 December, half an hour after the push. So the scout's change in repair 3 was not run on macOS.

## Fix later
- Still sent: a password in a sigil on the line below its name, in `{"password", ~s(...)}`, or in a sigil over several lines (all three so on main).
- Clauses are listed as separate definitions if a constant over several lines stands between them, or if they end in keywords (`f(x, do: a, else: b)`).
- `defmodule Module.concat(...)` is listed under the name `Module.concat`; a line that ends in an atom such as `:==` is read on into the next.

MERGE VERDICT: YES
