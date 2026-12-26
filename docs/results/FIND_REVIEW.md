# Review of `hfy find` and `hfy get`

Code `a05264e` on `feat/find`; only what it adds to the merged `feat/scout` (`2575896`) and `main`. By a separate reviewer, on Linux, with stand-in scouts. No real model was asked, `labels/v1` was not opened.

**In plain words:** it works, is quick, and prints only true lines. Nothing left the computer without a yes, from another folder, or above the limit. But after the yes, ordinary passwords in YAML and INI files are sent to the model's provider, although the screen says that common forms are taken out. That is the one blocker. The repair is small and was tried.

## Blocker

**1. Passwords without quotes are sent.** `password: Winter2024!` is the usual form in `docker-compose.yml`, `application.yml` and `.ini` files. Without quotes, after `:` or after `=` with blanks, a value is taken out only from 12 characters on. An address without a user name (`redis://:password@host`) and an Azure `AccountKey=` inside a connection string go out too.

*See it:* a small git project with `POSTGRES_PASSWORD: Winter2024!` in `docker-compose.yml`, `password: Winter2024!` and `redis://:Summer2025secret@cache` in `config/application.yml`, `password = Spring22` in `config/settings.ini`, and five short source files that speak of "the database connection of the shop". Set a stand-in that writes down its prompt, `hfy scout on`, `hfy find "how does the shop connect to its database"`. The prompt held all four. Of 67 usual ways to write a secret, tried line by line, 34 got through. (`.env` and `.properties` files are safe: they are not indexed.)

*Simplest repair*, in `src/scout/redact.ts` and `cli.ts`:
- in `outgoing`, one more rule: behind a secret word (also `pass`) and `:` or `=`, an unquoted value that ends the line goes, whatever its length:
  `/((?:passw(?:or)?d|passphrase|pwd|\bpass|secret|token|credential|(?:api|access|private|auth|account|encryption|signing|master)[_-]?key)[\w.-]{0,40}["']?\s{0,20}[:=]\s{0,20})(?!\[removed)[^\s"'`(){}[\],;<>=][^\s"'`(){}[\],;<>]*(?=\s*(?:#.*)?$)/i`
- the same four new kinds of key in `SECRET_WORD` and `VALUE_NEXT`, and `account[_-]?key` in the rule for long values;
- in the rule for addresses `{0,80}` instead of `{1,80}` for the user name;
- the text of `scout on` adds "not every secret is recognised". Today only the build report says so; the guide `docs/FIND.md` should too.

*Tried:* nothing of the four is sent any more, 13 of the 67 forms are left (below). It costs little: in Django 101 of 751,000 lines lose a word more, in flask, express and gin 26 together. Types pass. Full suite on the branch joined with today's `feat/scout` and `main`, with the repair and six new forms in the test, Claude Code's own tests included: 894 tests, 882 pass, 11 skipped, 1 fail. That one was my closed test folder (the test changes to another user); in an open folder it passes.

## What was checked

| | Result |
|---|---|
| Privacy: the switch | Nothing sent before `on`; nor from a moved, copied, cloned or replaced folder, a linked work folder, a repository inside; nor with `--no-scout`, `--no-update`, another place in the settings, or the limit reached |
| Privacy: files | Ignored files, and links to them or out of the project, are neither sent nor printed |
| Truth | Windows and old Mac line ends, Latin-1, a mark at the start, 3,000 signs in a line, names with blanks and umlauts: right lines, right numbers. Changed and deleted files: `STALE`, no lines (the branch's own tests) |
| Harm by the scout | It has no tools, an empty folder, and its text is never shown. A program inside the project is not started, also not through a link |
| Failing softly | Provider not reachable (Claude Code 21 s, HTTP 1 s), a hanging scout (21 s), a key that is not set, a cut-off store, one that can not be opened, four at once: answer from the index, with the reason |
| The switch | `off` put settings and git's ignore list back byte for byte. Start text right |
| Use without the scout | flask, gin, express, Django. Names and callers: good. Plain questions: the deciding code was there in most, with side matter; for gin's path parameters mostly wrappers, for express' errors mostly examples. Django (7,109 files): 3.6 s the first time, then 0.3 s; `get` 0.2 s |
| Tests | Full suite: 889, 853 pass, 0 fail, 36 skipped. Types pass. All 16 online jobs of `a05264e` green |
| Breaking the code | 16 places: 12 noticed. Not noticed: see below; one of the four does no harm |
| Joining | `feat/scout` at `acd5c98` and `main` at `2b7cc1d` join without a conflict, types pass. The third repair of the scout may still go on: join again then |

## Fix later

1. No test fails if (a) a moved or copied folder may ask, (b) `--no-scout` asks all the same, (c) a program inside the project is started (the test's file is not executable, so it is refused for that). By hand all three are right today.
2. Outside a git repository (a ZIP from GitHub) a `.gitignore` counts for nothing, and those files are sent. `on` says "nothing that git ignores"; it should say there that nothing is known to be private.
3. Still sent: SendGrid keys, Slack web addresses, `STRIPE_KEY=`, `APP_KEY=`, `_auth=`, `curl -u name:password`, `mysql -p…`, `ENV NAME value`, `.netrc` form, `Authorization: token …`, passwords with `/` or `@` in an address or of two letters.
4. A broken `config.json` stops `find` even with `--no-scout`; a damaged index ends with "file is not a database" and no advice (delete `.hfy`); a damaged record of `on` ends with a bare program error.
5. The test "get is quick" (50 ms) fails on a busy computer.
6. UTF-16 files are shown as rubbish.

## Not checked

A real model, and so whether the scout finds the right place (known, and nothing claims otherwise). Claude Code really signed out. The HTTP kinds against a real provider. Windows and macOS by hand: only the online jobs. An interactive session.

MERGE VERDICT: NO
