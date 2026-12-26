# Second review of `hfy find`: the repair

Code `e49fa43` on `feat/find`; only the points of the first review and what the repair touched. By a separate reviewer, on Linux, with a stand-in scout. No real model was asked, `labels/v1` was not opened.

**In plain words:** the blocker is gone. Ordinary passwords in settings files are no longer sent, and the screen and the guide say plainly that not every secret is recognised. The scout still sees the names and lines it needs. No new blocker was found.

## Blockers

None.

## What was checked

| | Result |
|---|---|
| **1. Secrets**, my own lists, written before I read the rules; made up, in a small git project, read in the prompt that the stand-in got | First list: 70 values in Compose, Spring, .NET, INI, TOML, XML, Kubernetes, Python, JS, Java, PHP, Go, shell and README files. 65 stood in files that were sent, **3 of them went out**. Second list, less usual forms: 37 values, **4 went out**. The other 5 of the first list stood in a Dockerfile and a Terraform file, which were in no prompt. The four of the first review: a test of the branch holds them, green |
| The 7 that went out | `"Jwt": {"Key": "..."}`, `getConnection(url, "shop", "...")`, `docker login -p ...`, `IDENTIFIED BY '...'`, `auth=("shop", "...")`, `basicAuth: "shop:..."`, and `default="..."` on the line below `"--db-password",` |
| **2. The other side** | Django and devise, six plain questions on sign-in, passwords and settings; the stand-in named fitting names from the list it was given. The deciding names and lines were there each time: `def check_password`, `def authenticate`, `> settings.PASSWORD_RESET_TIMEOUT`, `in settings.PASSWORD_HASHERS`, `>= self.class.maximum_attempts`, `remember_for.from_now`, `reset_password_within.ago`. 2 to 12 % of the lines lose a word, mostly texts, test passwords and names of web addresses. What a person sees printed is unchanged |
| **3. Speed** | About 50 pieces of text, alone and in pairs, repeated on one line, three kinds of file: at most 0.7 s for 40,000 signs. One pattern is slow, see "Fix later" 1. An ordinary one-line JSON of 360,000 signs: 0.02 s |
| **4. The words** | `scout on` and `docs/FIND.md` promise nothing that I found untrue. Without git the screen says that no ignore list counts |
| **5. Broken files** | Four kinds of broken `config.json`: `--no-scout` answers, without it the file and the way out are named; `off` still works. Index of rubbish or cut off: named, and deleting it helps. Damaged record: nobody is asked, `scout on` mends it, `off` leaves git clean |
| **6. Tests** | The three new tests fail when their rule is taken out (moved and copied folders also one by one). Full suite: 905, 868 pass, 0 fail, 37 skipped. Of the skipped, the 25 that start Claude Code in `src/scout` and `src/limit` were run by themselves, against the local stand-in: all pass. Types of both folders pass |
| Online, `e49fa43` | 15 of 16 jobs green, among them the scout on Windows and on macOS and the full suite on Linux. The last, `check-skills` on macOS, still waited for a machine at 12:00 UTC; it tests `src/adapt`, which the repair does not touch |
| **7. Joining** | `origin/main` (`270a61a`) is already contained: nothing to join, no conflict |

## Fix later

1. A hostile settings file can make `find` wait: `password: "` and then 150,000 times `\"` without an end took 35 s, also when that line stands above the piece that is sent. The slow pattern for quoted text (`QUOTED`) is older, but the repair now runs it over all lines above the piece. So the 0.2 s in `FIND_REPAIR.md` is not the slowest case. It only waits, nothing is sent that should not be. Idea, not tried: a limit on the length of one quoted text.
2. A short password typed into the question itself is sent as typed (`... with password: Winter2024! fail`): the question goes through the weaker rules. Use the strict ones there too, or say so in `docs/FIND.md`.
3. Add the seven forms above to the rules, or to the list in `docs/FIND.md`.
4. In settings written as code, harmless values go too: `config.reset_password_within = [removed]`. The name stays, so the place is still found.
5. `hfy search` and `hfy pack` still say only "file is not a database" for a damaged index.

## Not checked

A real model, and so whether the scout chooses well. The real providers. Windows and macOS by hand. Secrets in real private projects. The other 12 skipped tests (Windows only, a live scanner, other parts of the project). What the first review passed was not opened again.

MERGE VERDICT: YES
