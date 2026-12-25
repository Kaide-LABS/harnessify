# Review of the collector

**Not ready to merge: seven blockers.** Six have a small repair, tried together in [repairs.patch](raw/review/repairs.patch): the 68 collector tests, the type check and 6 of 6 fresh Windows machines pass with it. The seventh is mostly text in the guide. Reviewed: code `fb98478`, head `8928622`. Scripts: [raw/review](raw/review).

## Blockers

All CONFIRMED.

1. **The red online job is a real fault, and also a weak test.** When Claude Code ends, it kills our background hook, sometimes while that holds our lock. The hook at the end of the session then waits a second for a dead process and gives up.
   - *Harm:* the person waits about 1.06 s (the report says up to 0.3 s). The events come with the next hook or `count`. If no earlier hook had noted the session, they never come, unless `history` is on.
   - *Rate:* the unchanged test failed on 5 of 18 fresh Windows machines. Repeated on the same machines, 1 of 220 runs was late.
   - *Repair:* the lock names its owner, and a dead owner's lock is free at once (1,060 ms became 80). That left 1 failure in 12: an event written twice, which the test has to count once. With both, 22 of 22 passed.
2. **Words from a project that is off are recorded.** In the real Claude Code, `/cd` moves a running session to another project, and what is typed there goes into the first one's record. `history` does the same. And `adapt on` in `~/notes`, with a home folder that is in git, switches on the whole home folder, with every project in it.
   - *Repair:* check the folder of each entry, and stop at a `.git` folder in between.
3. **`forget everything` does not forget while `count` is reading.** It said "Everything is gone"; 32 MB with prompts stood there afterwards, on Linux and Windows. *Repair:* remove the settings first, then take each project's lock.
4. **`forget EVENT` leaves the event in a half-written copy** (`events.jsonl.*.tmp`) of a killed program. I planted that copy; I did not see one arise. *Repair:* delete such copies under the lock.
5. **Any text can enter through names.** Claude chooses the name of a tool or skill, so a planted file can get its words stored there (shown in the real program). `ref` and `session` are not checked either. *Repair:* accept only what looks like a name or number.
6. **After `off`, names of edited files stay for ever.** The guide says 30 minutes, or the next look; after `off` nobody looks. *Repair:* `off` deletes what the sources remember.
7. **The guide is untrue or too kind.** *Repair:* change the text, or the code.
   - *Pastes:* it speaks of "a single pasted line". Three lines, or one of 790 characters, also count as typed, and so does a prompt that a script gives on the command line.
   - *Filter:* it promises home paths and passwords beside a telling word. `~/Clients/...`, `$HOME/...`, `redis://:PASSWORD@`, `pw is ...` and `contraseña: ...` come through. The last is a plain bug, repaired in the patch.
   - *`ask`:* answers lie unfiltered in `about-answers.txt`, a password too, and stay after a year.
   - *Names of files* are stored when typed, as in `@notes.md`.
   - *Sessions already open* are recorded after `on hooks` if another project had it on before.

## Privacy

- **150 made-up secrets: 71 came through word for word.** For 25 the guide admits that kind. For 46 it does not: 16 passwords and codes, 10 identity numbers and contacts, 10 paths and links, 10 others such as health, salary and licence keys.
- **Nothing leaves the computer:** no network code, and it works without a network.
- **Who can read it:** only the person; on Windows administrators too, as the guide says.
- **A renamed project** can be neither switched off nor forgotten alone. Let both commands take the old path.

## Who wrote it

Tried in the real program and **not** taken for the person: bodies of commands and skills, hooks, a sub-agent, output of `!` commands, a false end mark in a paste, a summary. The branch's own test covers a planned prompt. Not settled: a suggestion by Claude accepted with Tab, and approving a plan in a fresh session.

## No harm

- **Middle times online in ms** (end of a turn / next prompt / end of a session): Linux 58 / 57 / 50, Windows 116 / 130 / 82, as reported, apart from blocker 1.
- **An 800 MB session file** took 3.2 s once, then 0.06 s. On a busy machine it took 5.3 s; Claude Code stops us at 5, so it could start over each time (SUSPECTED).
- **Broken settings or store:** silent. **Planted git and node, 15 hostile git settings:** none ran. I did not repeat the full disk.

## The count

I labelled 80 turns before the comparison, but after reading the rules, and I am not a real user.

- **By my labels 54 of 100 are corrections; the program says 19** (range 10 to 58). It found 7 of 43. Agreement where both are clear: 74 of 100; the design asks for 85.
- **It would mislead.** It mostly sees a blunt "no, ...", so a person who only becomes more polite looks like progress. It found none of five in German, French and Spanish.
- **What helps most:** let the person settle the unclear ones, and use those answers in the count. Today labels are only compared. Here that gives 43 of 100, with agreement in 86.

## Open list of signals

- **One new file is enough,** also for a new moment of Claude Code. But a `.mjs` source is accepted and records nothing live, and one broken source stops every command, even `off`. A calendar or a job would be stored once for each project.
- **Store now, because session files go after about 30 days:** model, effort, version, permission mode, tokens, time taken, git branch and commit, local time zone, a fingerprint of the active instructions, and whether Claude's last answer ended with a question. None of it is text.

## Damages, suite, merges

- **21 small damages: 12 noticed,** three harmless. Tests are missing for six: switched off, or forgotten, while a hook waits; a hook that names a file elsewhere; a session file that was cut; the 50 MB limit; old session paths.
- **Suite:** one failure, `finding 16`, an older search test that runs only as root.
- **With `origin/main`:** no conflict. **With `check-skills`, then `writing-limit-5`:** three files conflict. The joined tree passes 744 tests (only `finding 16` fails) and the type check.
  - `test.yml`: keep all jobs; take `test` from `writing-limit-5` ([join.py](raw/review/join.py)).
  - `README.md`: keep both new sections, and the heading "The retrieval core" once.
  - `package.json`: keep `test:check-skills` and all three commands, with `adapt` as `src/adapt/main.ts`.
- **One command:** [adapt-main.ts](raw/review/adapt-main.ts) passes `check-skills` to that branch's program and every other word to the collector. Neither changes. In the joined tree help, `on`, `status`, `check-skills`, a wrong word and `forget` worked.

MERGE VERDICT: NO
