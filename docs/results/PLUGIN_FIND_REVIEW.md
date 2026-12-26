# Review of `feat/plugin-find` (code `ae1976e`), with the installer

26 December 2026. Tried on Linux with Claude Code 2.1.358 and a local stand-in for the model; nothing was paid. **Windows was not tried by hand**; what is said about it rests on the code and the online run. **Three blockers, all in what `hfy scout on` does. The search itself and the installer hold.** One patch repairs all three, with tests, and also fits the join with `main`: [repair.patch](plugin-find-review/repair.patch) (`git apply`).

## Blockers

1. **After a real install, the scout's hooks and the helpers' commands crash.** `scout on` writes the paths of `hook.ts` and `cli.ts` below `node_modules`, where Node refuses `.ts` files. In Claude Code itself there was then no start text, and a `reader` asked for on Opus ran **on Opus**, not on the cheap model, with no hook holding its shell. The tests start the hooks only from the source folder. *Repair:* `texts.ts` names `bin/hfy.mjs` and a new `bin/scout-hook.mjs` (3 lines). The reader then runs on Haiku. The day's test now starts both from the installed copy; without the repair it is red.
2. **`hfy scout on` works in the home folder.** The helpers are then offered in **every** project, without hooks (tried: again Opus, shell not held). Step 4 of START_SEARCH leads there: in `cmd`, `cd "D:\…"` does not change the drive. *Repair:* refuse the home folder and the root of a disk, as the server does; write `cd /d`.
3. **"At most $1 a day is spent" is not true.** The limit counts only questions to `find`. The helpers cost money too, uncounted and unlimited: after a reader's run `scout status` says $0.0000. *Repair:* say so in START_SEARCH and in the text of `scout on`.

## Fix later

- In a project without a repository (a ZIP), a file named in `.gitignore` is shown and **no warning** comes; the report says one does. With a repository but no git program, `find` warns and `get` does not. MCP.md promises without condition that ignored files are not served. Smallest step: warn whenever there is a `.gitignore` and no answer from git.
- START_SEARCH does not say that the first question may take 17 to 23 seconds on Windows, nor that no saving has been shown. "Does it help? `hfy log`" promises too much: the log counts questions, not benefit.
- `hfy scout on` shows what it does only afterwards and does not ask, unlike `hfy on`.
- `hfy off search` leaves an empty `skills` folder that it made.

## What held

- **Install:** the real download (npm 10); twice in a row; killed 16 times; spaces, `é`, `ñ`; no git; the older limit and scout of `main` taken over. Settings with comments or a wrong shape are refused and untouched. Read-only ones, Windows line ends, other hooks, plugins and servers come back byte for byte. `remove --data` left only empty folders.
- **Session:** exact lines. `.env`, ignored files, links, `..`, `/etc/passwd`, `.git`, a tracked `.pem`: nothing shown. A file put on the ignore list during a session is refused at once. Orders to an AI in code or file names started nothing. Three sessions at once on an unread project of 1.8 million lines: right after 10 s, also after a kill. After end, SIGTERM and SIGINT nothing was left; after a hard kill a running scout goes on until it ends by itself (known).
- **Switch and log:** no tool or answer of the server tells an AI how to switch the scout on; in an AI's shell it refuses. The log holds four numbers for each question, no names.
- **README:** true. It says that no saving has been shown.
- **Tests:** of nine changes that break the code, eight made a test red; the ninth is caught by a second check in the same function. Online run 51952245305: `ae1976e`, 18 of 18 green, second attempt. It could not see blocker 1.

## Joining (tried)

**`origin/main` (`cfcd22b`):** two conflicts. `src/scout/find.ts`: import `note` and `typed`, not `redact`. `src/adapt/cli.ts`: keep our test of the name, return `` `adapt ${command}` ``. No hidden break found; types clean. Full suite once, in two parts: 1,072 tests, 1,031 passed, 39 skipped, 2 failed. Both passed when run again in an ordinary folder: one can not run in a private folder, the other is a time limit, and I had other tests beside it. The skipped tests in Claude Code itself then ran: 27 of 27 passed.

On top of that join:

- **`find-fast`:** conflict in `find.ts`: keep our `text` and `note`, with its `time` and `--verbose` inside. Types clean; 48 tests of the search passed.
- **`find-words`:** the same, **and** keep `t.until` in `scout(t.ask, t.timeout, t.until)`, else a call can outlast the server. Types clean; 57 passed.
- **`adapt`:** conflict in `package.json`: keep `bin/…`. **Hidden:** `bin/adapt.mjs` must load `src/adapt/main.ts`, else its new commands are missing, and `main.ts` must let `pack` through (known from PACK_LOOK_REVIEW_3). Suite not run.

## When the scout is skipped (advice only)

The scout is not asked if the same question is known and its code unchanged; if the question asks for callers or a definition, **or holds one code-like word spelled like any name in the project**; if there is little to read (under 3 files and 6,000 tokens); or if it is off or the day's limit is reached. The bold rule is right for `renewSession7` and wrong for a description to which Claude adds a guess: one lucky guess decides. Guesses that do not exist do no harm.

**Smallest change:** in `holdsName` (`find.ts`), do not count names if three or more other content words stand beside them. Tried on one made-up project: a description with a right guess then reaches the scout; a bare name, "what calls X", "where is X defined" and "what does X do" still do not. One case of test S-1 fixes today's rule and would change. It means more paid calls, so measure first. I would not rely on the tool's text: a clearer sentence there already failed to change what Claude does.

MERGE VERDICT: NO
