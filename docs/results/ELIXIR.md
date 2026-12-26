# hfy reads Elixir (.ex, .exs)

Code commit `03af400` (from main `499465e`). Online run: https://github.com/Kaide-LABS/harnessify/actions/runs/51970468886 . All Linux and Windows jobs are green. The two macOS jobs (`scout`, `check-skills`) got no machine ("not acquired by Runner", no step ran). The run as a whole says "failure" for that reason only: no test is red, but nothing of this was run on macOS.

## What works
- Named places: modules (nested, dotted), `def`, `defp`, macros, guards, `defdelegate`, `defprotocol`, `defimpl`, `@callback`, `@type`, `defstruct` and `defexception` (listed as `%Module{}`). Clauses of one function with the same name and arity are one definition.
- Ends by `do`/`fn`/`end`, and for `, do:` by the expression. Comments, strings, charlists, heredocs, sigils, `#{}`, `?a` and quoted atoms are not taken for code.
- Callers: `Mod.fun(...)`, pipes, `&fun/1` count as calls; a use without brackets "can be a call"; `@spec` is no call.
- Private: `*.secret.exs`, `secrets.exs`, `local.exs` count as secrets where git does not say what is private. Passwords in sigils are removed by the scout.

## How shown
- `src/elixir.test.ts`, 42 tests (the 41 written first all failed on main), with unclosed heredocs and sigils and 1 MB lines; `.ex` added to the run test of the scanner.
- Full suite in three parts side by side: 1,041 tests, 0 failed, 38 skipped. Types clean.
- Other languages: the index of this repository (510 files) and of the non-Elixir files of phoenix (116) is identical before and after (files, chunks, symbols, every indexed word and its place).

| | phoenix `5d4037f` | ecto `da0ad4b` |
|---|---|---|
| Elixir files / lines | 207 / 53,887 | 130 / 72,343 |
| Time to index the whole project (3 runs) | 0.67 to 0.71 s | 0.62 to 0.64 s |
| Function clause lines, simple count | 2,376 | 3,098 |
| not held by a definition of that name | 0 | 0 |
| Function definitions after joining clauses | 1,838 | 1,706 |
| Module lines / type and callback lines, none missed | 405 / 87 | 417 / 172 |
| struct and exception lines found | 34 of 34 | 43 of 43 |

The count is by line patterns and skips heredocs; it is not an Elixir parser. 30 definitions of each, drawn at random, were looked at by hand (first line, last line, the line after, not every line between). This found one fault, a chunk that began inside a long `@moduledoc`; repaired.

## Not solved
- `.heex`/`.eex` templates are not indexed. In `~H` a call is listed as "in a string", not counted.
- Names are matched, not types or arity: `save` and `save!`, and equal names in different modules, are listed together. In a question, `valid?` in mid-sentence is read as a plain word; `valid?()` works.
- A function head without brackets (`def go x do`) counts as taking nothing. Operator definitions are not named places. Type names on the later lines of a long `@spec` can be taken for calls.
- `deps/` and `_build/` are left out only if git ignores them.

**Other common languages the search can not read yet:** Dart, Lua, Erlang, Clojure, Haskell, OCaml, F#, Objective-C, R, Julia, Perl, Zig, Groovy, PowerShell, Vue and Svelte (not indexed); shell and SQL (indexed as text, no named places).
