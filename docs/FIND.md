# `hfy find` and `hfy get`

`hfy find "<question or name>"` prints the exact current lines that answer a question, each range with a key. `hfy get <key>` prints them again, or says `STALE` and prints none.

Plain code answers when it can: the same question asked before, a name, "what calls X", or so little code that all of it can be shown. If the question holds a name of the code and asks for more ("what happens in `renewSession` when ..."), only what has this name is shown, and the answer says that other places were left out; ask again with `--words` for those. A question for the tests of a name is searched as a whole. Only for the rest is a cheap model (the scout) asked, and only if you switched it on.

The scout is asked twice. First it gets the question and the names in the files that the word search found. It chooses names, and it guesses up to 10 words that a programmer would have used: you ask which of two joined entries *stays*, the code says *merge* and *keep*. Plain code searches all of them. Then the scout gets the pieces of code that were found, those of one file together, and says for each part of the question which lines settle it. Which pieces it gets comes from an order of five views whose ranks are added: the question's words, the guessed words, the chosen names, all of them together with the best place in the same file, and all of them with no word counting for more than its middle place is worth. So a wrong guess moves places down but can not replace the question. A long piece has to be a little better than a short one, because it takes the room of several. Of what the scout picks, plain code takes only ranges whose first and last line it was shown, in the file it named; between two pieces of that file a line that was not shown may stand. A pick of at most 20 lines gets three lines more before and after it. Guesses are only searched as text, never run; the last line of the answer names those that stand in the code.

If you know words that the code uses, give them: `--words a,b,c`, at most 10 of at most 60 signs. They take the place of the scout's first answer, which is then not asked for. If none of them stands in the code, everything goes on as without them. With the scout off they are searched too, and there they help most.

Both questions go to one start of Claude Code, which begins while plain code still searches, and thinking is switched off for it: `thinking: disabled` in its requests, by variables that only this one program gets. Your own `MAX_THINKING_TOKENS` and the like stay as they are and do not count for it. If your version can not take several questions, or a provider refuses requests without thinking, hfy asks as before: one start for each question, or with thinking. A command of your own in `config.json` is started as you wrote it, once for each question.

```
hfy scout on                    # shows what it does and what is sent where, then asks; per project
hfy find "how is a session renewed before it runs out" [--words a,b,c] [--budget 500..8000] [--no-scout] [--no-update] [--json] [--verbose]
hfy get E1234abcd --around 40   # also Q… for a whole answer, or path:10-40
hfy scout status                # where code goes, and today's cost
hfy scout off
```

Inside Claude Code the same search is a tool: `hfy on search` ([START_SEARCH.md](START_SEARCH.md)). `hfy log` shows how the questions of today and the last seven days were answered, in numbers only.

`path=` in the first line says how it was answered: 1 known answer, 2 a name, 3 little code, 4 the scout is off, 5 the scout was asked.

## The last line

```
searched 666 files for: hfy, notice, older, release, made, index, rebuild, without, nudge; guessed: HfyIndex, migrate, schemaOk, createTables, SCHEMA_VERSION, outdated, generation, meta. The cheap model read 82 pieces of 36 files; in none of them: rebuild, nudge. The lines are current; other places may exist.
```

It says what was done and no more. *In none of them* names the words of the question that stand in nothing the cheap model read. That may be a part without an answer, or the code calls it something else; and an answer can lack a place though all words were met. If no model was asked, the line names the words that stand in no file, and after a look-up by name those that were not searched. If the lines answer you, there is no need to search again to make sure. If a part is missing, ask again with `--words`, or search for that part. Of a question with more than 24 different words plain code searches the 24 rarest (the list for the cheap model goes by up to 64); then the line says `for 25 of the question's 31 different words` and names only those. A word that stands nowhere counts as searched. hfy can miss places: before you change every use of a name, search for the name too.

## What is sent, and what is not

The question, names, and pieces of files that git does not ignore. At most 100 pieces with 70,000 bytes of code go out for one question (more with the settings on trial, below). Until the order was changed it was 50 pieces with 70,000 characters: the same amount, in smaller pieces. Pieces that touch are joined before they go out, so the number in the last line can be smaller. Outside a git repository (a ZIP from GitHub) **no ignore list counts, a `.gitignore` neither**: only files whose names look like secrets are left out. `git init` in that folder makes the ignore list count. `hfy scout on` says which of the two holds.

Secrets are taken out first: known kinds of keys, key blocks, passwords in addresses, and what stands behind names such as `password`, `token` or `api_key`. In settings files (YAML, INI, TOML, JSON, XML, properties) rather too much goes than too little; in source code variables and types stay, so that the place can be found. A password typed into the question goes too, if a name and `:` or `=` stand before it: the text in quotes, or one word.

**Not every secret is recognised.** It is a list of forms. Known to be sent all the same:

- a secret behind a name that does not say so (`dsn: ...`, `connect("root", "...")`; `key: ...` outside settings files, and in them if it has less than 8 signs or no digit), or in a sentence (`the password is ...`);
- in YAML and JSON a `value:` that stands *above* its `name: DB_PASSWORD`;
- in source code a plain word without quotes outside a comment (`password: hunter` in a text block), and a quoted text of less than 4 signs;
- in Markdown and shell scripts a value on the line below its name, or without quotes, below 12 signs and with more text behind it (`password: Winter2024! for now`);
- a password as the third argument of `getConnection` or the second of `auth=(...)` if the call goes over several lines, and one without quotes behind `IDENTIFIED BY`;
- an address whose password begins with a number and `/`, `?` or `#`, or holds blanks or quotes; keys of providers that are not in the list, unless they are quoted and at least 32 signs long.

If a secret in the code must not reach the provider, do not switch the scout on there, or use a local model.

## If it is slow

`hfy find "..." --verbose` has one more line before the last, and `--json` holds the same under `time`:

```
time: 3.4 s in all; plain code 0.4 s; scout 3.0 s, calls: 2: 1.6 s (model 1.1 s, start and end 0.5 s, 90 tokens written, 0 of them thinking); 1.4 s (...)
```

Inside Claude Code the answer of the search tool has the same line whenever the cheap model was asked.

*plain code* is hfy's own work, *model* the time until the provider had answered, and *start and end* what the scout's program itself takes, as far as hfy had to wait for it. The part in brackets is there only if the scout is Claude Code. Three calls mean that one answer could not be used, or, with `contents` on, that places were opened. If your version of Claude Code does not say how much of the text was thinking, the line says nothing of it (`null` in `--json`). A 0 is what Claude Code itself says; it also says 0 if the service told it nothing.

If building or renewing the index takes longer than about a second, `hfy find` says so in one line on stderr, with the reason: there is no index yet, another version of hfy made it, files have changed, or another hfy is writing it. The answer on stdout and `--json` stay as they are, and the search tool inside Claude Code says nothing of it.

## If something is broken

`hfy find --no-scout` reads no settings and asks nobody. A wrong `config.json`: correct it or delete it. A damaged index: delete the file that is named; it is built anew. An index that another version of hfy made is built anew by itself; the first question after an update takes as long as the very first one. A damaged record of `on`: run `hfy scout on` again.

## Another model or provider

Without a file, the scout is Claude Code on its cheap model (`claude -p --model haiku`, without tools), so a signed-in agent is enough. To change it, write `~/.config/hfy/config.json` (or `$XDG_CONFIG_HOME/hfy/config.json`) and run `hfy scout on` again. Until you do, nothing is sent to the new place.

```json
{ "scout": { "kind": "openai-compatible", "baseUrl": "http://localhost:11434/v1", "model": "your-model", "price": { "input": 0, "output": 0 } } }
```

| setting | for | meaning |
|---|---|---|
| `kind` | | `command` (default), `anthropic`, `openai-compatible` |
| `command` | `command` | a program and its arguments; it reads the prompt from standard input and prints the answer. Give it no tools |
| `model`, `keyEnv` | the other two | the model; the *name* of the environment variable with the key (default `ANTHROPIC_API_KEY` for `anthropic`, none for the other) |
| `baseUrl` | `openai-compatible` | `https`, or `http` on this computer |
| `price` | any but the defaults | dollars for a million tokens; needed so that the daily limit counts something |
| `timeout` | all | seconds for one call, 1 to 40 (20) |
| `contents` | all | `true` or `false` (`false`); on trial, see below |
| `list` | all | 1 or 2 (1); on trial, see below |
| `dailyCap` | all | dollars for a day (UTC) and repository (1), spent on questions to `find`. 0 asks nobody. The helpers of `hfy scout on` are not counted and not limited |

A setting that is wrong or not known stops the command and is named.

## Two settings on trial

Both are off. Whether either is worth its price is not known yet; [bench/find-contents.md](../bench/find-contents.md) says how that is measured. They can not be used together.

- **`"contents": true`**: the cheap model gets 50,000 bytes of code instead of 70,000, and beside it a table of contents: up to 250 further places in at most 20,000 bytes, one line each with file, lines, kind and name, never code. It may name up to 8 of them. Only then a third call shows it these places (at most 20,000 bytes) with its picks, and it makes its final choice. If it names none, there is no third call. If the third call fails, takes longer than 4 seconds (or than twice the second call, if that is more), or can not be used, the picks of the second call are the answer. `timeout`, `dailyCap` and the time for the whole question hold as before.
- **`"list": 2`**: the usual list twice as long, up to 200 pieces with 140,000 bytes of code, and nothing else. A question then costs clearly more.

**With `contents` on, more names of your project go out**: to the same provider, and only of files that may be sent anyway. Secrets are taken out of them by the same rules. With `list` 2, up to twice as much code goes out. `hfy scout on` need not be run again.

An answer that is kept from before is asked again after you change one of these settings. `--json` has the price of each call beside its time (`usd` under `time.calls`; `null` if the provider does not say it).
