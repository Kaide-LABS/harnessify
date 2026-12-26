# `hfy find` and `hfy get`

`hfy find "<question or name>"` prints the exact current lines that answer a question, each range with a key. `hfy get <key>` prints them again, or says `STALE` and prints none.

Plain code answers when it can: the same question asked before, a name, "what calls X", or so little code that all of it can be shown. Only for the rest is a cheap model (the scout) asked, and only if you switched it on.

```
hfy scout on                    # says what is sent where; per project
hfy find "how is a session renewed before it runs out" [--budget 500..8000] [--no-scout] [--no-update] [--json]
hfy get E1234abcd --around 40   # also Q… for a whole answer, or path:10-40
hfy scout status                # where code goes, and today's cost
hfy scout off
```

`path=` in the first line says how it was answered: 1 known answer, 2 a name, 3 little code, 4 the scout is off, 5 the scout was asked.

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
| `dailyCap` | all | dollars for a day (UTC) and repository (1). 0 asks nobody |

A setting that is wrong or not known stops the command and is named.
