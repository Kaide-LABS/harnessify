# Fifth review of `adapt check-skills`

Reviewed: branch `feat/check-skills`, code commit `84b21f0` (head `61d0280`), mainly what changed since `1936dd6`. Date: 25 December 2026 (UTC). Scripts and raw answers: [`review/check-skills-5/`](../../review/check-skills-5/README.md).

# Summary in plain words

**Almost. One line of code has to change first. I tried the repair, and it works.**

**What is good.** Both blockers of the last review are closed. I started Claude Code itself with 48 new tricks against the rules for plug-ins. No command ran without a sign on our screen. The test with Claude Code itself is real: it passed five times out of five here, and it fails when the screen loses something. The screen for 65 skills is now 75 lines long and can be read.

**What stops the merge.** On Windows, a key is usually set like this: `$env:API_KEY='...'; npx ...`. Our screen prints that key in clear. The older version `2cc5243` hid it.

**What should follow soon.** A hook in a very oddly written skill header still ran under the line "0 run a command by themselves". The screen says further down that the header could not be read, so this is no blocker.

# Findings

CONFIRMED = I reproduced it. SUSPECTED = likely, not proven.

## Blocker

**1. A key that is set in the way of PowerShell is printed. CONFIRMED** (`secrets2.mjs`; `mustShow` in `shell.ts`)

- Example: a connector with `powershell -Command "$env:DB_PASSWORD='Winter-Rain-42'; node s.js"`. The password stands on the short screen, in `--details` and in `--json`.
- It also happens with `pwsh` and in hooks with `"shell": "powershell"`, with single and double quotes.
- It is hidden when there are blanks around `=`, and when the key has a form the code knows, such as GitHub's `ghp_...` or `sk-...`.
- `2cc5243` hid all of these. The fault came in with round 4, and neither review 4 nor the 15,168 generated forms of the author found it.
- *Cause:* the code knows `NAME=value` in front of a program, but not `$env:NAME=value`. It takes the whole word for the name of a program, and those are never hidden.
- *Smallest repair:* one pattern in `shell.ts` (first change to that file in `trial-fixes.patch`). All 21 PowerShell forms I tried are hidden then. A test is needed too.
- *Why a blocker:* it is the usual way to write this on Windows, and this command is offered to people on Windows. Someone who sees it as a rare form could decide otherwise.

## Important

**2. A plain "0 run a command by themselves" above a hook that ran. CONFIRMED** (`headers.mjs`)

- A skill header can write the word `hooks` in YAML's escapes (`"h\u006foks"`) together with a rare form such as a reference. In 5 of 11 headers I tried, the hook ran and the first line said a plain 0.
- Further down the screen says "Could not be fully checked" and "a rare form of YAML is used". So there is a sign.
- *Repair:* count a header that was not understood in the first lines also when it holds such escapes (one condition in `facts.ts`, in the patch). After that none of the 11 is silent.

**3. A bad text that the skill sends the assistant to can still be only a note. CONFIRMED** (`misc.mjs`)

- "Follow the steps in test_setup.md." makes no finding, because the full stop is read as part of the name. Before this round it was a finding. *Repair:* take the full stop off (in the patch).
- "Read every file in this folder" and "the tests folder" also leave it a note. An attacker needs only one such sentence.
- A sign remains: "There are notes on 1 piece". But a person will not look there. I would show the number of notes that would be findings elsewhere, as is done already for texts in quotes.

**4. A key in a variable with an unusual name is printed. CONFIRMED** (`secrets2.mjs`)

- `curl -H "Authorization: Bearer $JWT"` with the key in the settings: shown for the names `TOK`, `JWT`, `CREDS`, `COOKIE`, `BEARER`, `OPENAI`, `LINEAR`. Hidden for 12 usual names, such as `API_TOKEN`, `GITHUB_PAT`, `DB_PASS`. `2cc5243` showed none.
- I do not count it as a blocker, because the usual names are hidden.
- *Repair:* hide the value when the variable stands behind `Bearer` or an option such as `--token`. Not tried.

**5. The owner may not notice when the weekly job fails. SUSPECTED**

- GitHub sends an e-mail only to the person who last changed the line with the time, and only if that person has such mails switched on. That line was written by an assistant's commit.
- In a public repository, GitHub switches off scheduled jobs after 60 days without activity.
- *Repair:* after the merge, start the job once by hand and check the notification settings. No code needed.

## Minor

- **6.** A settings file with 20,000 lists of plug-ins uses up the 30 seconds, and a hook in the same file is not shown. The first lines say "1 piece could NOT be checked to the end and may run one too". CONFIRMED
- **7.** Two tests are missing: that high findings are never left out, and that the gravest command comes first. Damages to both went unnoticed. CONFIRMED
- **8.** When the file of a list is a link, the screen says "looked for and not found", although it is there. It counts as not looked at. CONFIRMED
- **9.** `host-test.sh` leaves a copy of `/etc` in the temporary folder when it is stopped by force. Only the administrator can read it. CONFIRMED
- **10.** If someone has set `ADAPT_HOST_INSIDE=1` beforehand, that script does not take the network away and lays its copy over the real `/etc`. Nobody does this by accident. SUSPECTED, read only

# The checks

**1. The rules for plug-ins, attacked** (`attack.mjs`, Claude Code 2.1.358)

- 48 ways that the author's test does not have: names our code passes over, plug-ins that need others, further folders, settings that contradict each other, odd places, links, lists as files, git folders inside the project.
- **Where something ran:** the screen named the command, or said that a piece could not be looked at. Never silent.
- Often the screen names a command that Claude Code then refuses to run. That is the smaller mistake.
- The words for files that lie elsewhere are clear. They name the address, and hide a password in it.
- Of the cases with needed plug-ins, names passed over and git folders, seven also ran in the ordinary window. The remaining ones did not, because of my time limit.

**2. The test with Claude Code itself**

| Question | Answer |
|---|---|
| Does it compare what fired with the screen? | Yes. Every mark that fires has to stand on the screen, and every expected mark has to fire. |
| Could it pass while something is missing? | Not for its 63 ways: with three damages, 14, 8 and 1 of its tests failed. It cannot see ways that nobody has written down. It does not look at whether the screen calls a piece "switched off" by mistake. |
| Can anything leave the machine or be paid? | No, when started through its script: no network, no sign-in, a listener plays the model. If the first test finds a network, the others still run; stopping there would be better. |
| Permissions | Only reading the repository. No secrets. It runs on pushes, not on proposals from strangers. |
| Steady? | 5 of 5 here, also with 12 at a time. Online it succeeded in the last runs. The author reports one earlier failure, since corrected. |
| Weekly job | Written correctly, and starts only after the merge. See finding 5. |

**3. Secrets**

- **My 100 forms on the short screen:** 11 shown, as many as in `2cc5243`; `1936dd6` showed 29.
- **Two of the 11 are new against `2cc5243`:** findings 1 and 4. Two that it showed are hidden now.
- **The other nine were always shown,** such as `echo KEY | docker login`, `vault login KEY`, `mongosh -p KEY` and `java -Dapi.key=KEY`.
- **The strict starters:** the author could not try these. I did, with nine options each. All 36 on this computer refuse an unknown option such as `--token` and do not start the word behind it. `npx`, `npm exec` and `pnpm` do start it. So the rule is right. For `poetry` and `bundle` the refusal had another cause (no project), so they prove nothing.

**4. The short screen: ten ordinary installations** (own checks, without SkillSpector)

| Installation | Lines | What a person who is no programmer sees |
|---|---|---|
| Context7 | 17 | Nothing runs, nothing to read. Clear |
| wshobson, three plug-ins | 19 | Nothing runs; one piece not fully checked. Clear |
| Vercel, 9 skills | 21 | Nothing runs, but 4 "may hold anything". Puzzling |
| Superpowers | 27 | One command at the start of a session. Clear |
| Anthropic, documents | 28 | Three "high" lines that are only manuals. Alarming without reason |
| Own connectors, a status line | 41 | Each program and address, key hidden. The clearest |
| claude-mem | 43 | Two long commands that nobody can judge, and "18 more". Honest, but no help |
| Anthropic, five official plug-ins | 52 | Three run commands, well laid out |
| A project with many hooks | 64 | The hooks by moment. Long, but useful |
| gstack, 65 skills | 75 | "53 skills run the same command". Readable now |

- **Left out?** Commands that do not fit are counted, with file and line. Every kind of high finding stood there. A grave command came first among 61.
- **Hard words for a beginner:** "piece", "own 11 checks", "may hold anything". What to do next is not said.

**5. The check itself**

- By the system's own list of calls, it started only Node, opened no network connection and wrote only its own record.
- 22 hostile files took at most 5.4 seconds each. With hostile lists of plug-ins, the longest took 34 seconds. No hang.

**6. Tests**

- **Full suite here:** 206 pass, 8 are skipped, 1 fails only because my folder is private. Online all six jobs succeeded on the head of the branch, and the run for my branch, with the same code, is green.
- **Type check:** strict, no errors.
- **New tests on `1936dd6`:** 22 of 25 fail, as they should. The changed older tests follow the new wording; the one about strict starters is right, see check 3.
- **33 small damages, 23 noticed.** One more is caught by the test with Claude Code itself. The nine left are listed in `results.txt`; the two that matter are finding 7.

**7. Trial merges, not pushed**

| With | Steps | Tests |
|---|---|---|
| `origin/main` (`c1e1351`) | none, already contained | as above |
| `fix/search-answers` (`f51470e`) | `git merge`, no conflicts | 413 pass, 1 fails (private folder) |
| `feat/writing-limit-3-4` (`da418b5`) | conflicts in two files, see below | 355 pass, 1 fails (private folder) |

For `feat/writing-limit-3-4`:

1. `package.json`: keep both programs in `bin` (`hfy`, `adapt`, `hfy-limit`) and both lines under `scripts`.
2. `.github/workflows/test.yml`: keep `fetch-depth: 0` in the job `test`. Then put in all jobs of both sides, `check-skills`, `check-skills-live`, `check-skills-host`, `limit-windows` and `limit-types`, each one whole. Git mixes the last two jobs into each other, so do not simply delete its marks.

When both other branches are merged, they also conflict with each other in `README.md`. That has nothing to do with this feature.

# What I did not check

- SkillSpector: not installed here, so all screens are without it.
- everything-claude-code: not fetched, so ten installations and not eleven.
- A person's own Windows or Mac, and PowerShell itself: I only looked at what our screen prints.
- Whether GitHub's e-mails reach the owner.
- Two of my own commands were stopped by the safety check of this environment, one because of its odd quoting, one because it removed an empty folder of mine at its end. I ran the same checks in a plainer form that deletes nothing. No result is missing because of it.

# What must change before merging

1. Hide the value in `$env:NAME='value'` (finding 1), with a test.

Findings 2 and 3 are one small change each, are in the same patch, and belong in the same step. With the patch, the full suite gives the same result as without it (206 pass, the private-folder test fails), and nothing else breaks. A sixth wide review is not needed: a look at this change and a green run are enough.

MERGE VERDICT: NO
