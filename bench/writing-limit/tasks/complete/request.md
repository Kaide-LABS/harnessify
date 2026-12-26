This folder holds the npm package `commander`, version 14. Add shell completion to it: pressing Tab offers the subcommands, options and values that fit. No new dependencies. Add tests in `tests/` (they run with `node --test tests/`), types in `typings/index.d.ts`, and a section in the Readme.

## `command.complete(words)`

Gives what fits next, as an array of `{ value, description }`; `description` is an empty text if there is none. `words` are the words typed after the name of the program; the last one is the word being typed, possibly empty. `program.complete(['remote', 'add', '--for'])` offers what starts with `--for` for the subcommand `add` of `remote`. It is called on the top command and finds the subcommand by itself, also by an alias. It must not change the program: parsing afterwards gives what it gave before.

What is offered, always only what starts with the word being typed:

1. **Subcommands**, if no other argument was typed before for this command: the visible ones in the order in which the help shows them, with their summary or else their description; the built-in `help` command as well if the help shows it. An alias is not offered.
2. **Values of the argument** whose turn it is, if it has `choices`; a variadic last argument is offered again and again. Choices that a variadic argument already holds are left out. If a command has both subcommands and arguments, the subcommands come first.
3. **Options**, only if the word being typed starts with `-`: the visible ones of the command, `--help` as well, in the order of the help, and then those of the commands above it, from the nearest to the farthest. The long flag is offered, the short one only if there is no long one. An option that was already typed is not offered again, unless it is variadic; for `--color` and `--no-color`, one that was typed rules out both.
4. **Values of an option.** After an option that needs a value (`--format`, `-f`), only its `choices` are offered; nothing if it has none. After an option whose value is not required, its choices come first and then everything that would be offered without it. `--format=js` offers `--format=json`. A variadic option goes on taking values until the next word that starts with `-`.

After `--` alone, everything is an argument: no options and no subcommands are offered. Nothing is offered if a word before does not fit the program (an unknown subcommand or option, too many arguments), unless the command allows it (`allowUnknownOption`, `allowExcessArguments`); then that word is passed over. Hidden commands and hidden options are never offered, but are understood when typed. A word such as `-abc` stands for several short options, and `-fjson` for `-f json`, as in parsing.

**Own values.** `option.completer(fn)` and `argument.completer(fn)` set a function that is called with the word being typed (for `--format=js` only `js`) and gives an array of texts or of `{ value, description }`; it takes the place of the choices. What does not start with the word is left out. If the function throws or gives no array, nothing is offered and nothing is thrown. Both give back the option or argument, so that calls can be chained. Anything but a function raises a `TypeError`.

## `command.completionCommand([name])`

Adds a subcommand (named `completion` if no name is given) with one argument, the shell: `bash`, `zsh` or `fish`. It prints a script for that shell on standard output, which a person loads with `source <(prog completion bash)` or the like. Any other shell is a mistake like any wrong choice. It also adds a hidden subcommand `__complete`, which the scripts call: `prog __complete -- remote add --for` prints one line for each value, `value<TAB>description`, with every tab and line break in the description turned into a blank. It gives back the command, for chaining.

The scripts use the name of the program (`program.name()`), which may hold `-` and `.`. Names that hold anything but letters, digits, `.`, `_` and `-` raise an `Error` when the script is asked for, because they would end up in shell code. In Bash, values with a `=` in them must work as well.

Everything that worked before must go on working.
