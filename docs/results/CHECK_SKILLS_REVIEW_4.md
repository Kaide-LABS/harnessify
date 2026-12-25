# Fourth review of `adapt check-skills`

Reviewed: branch `feat/check-skills`, code commit `1936dd6` (head `b65c5dc`), compared with `2cc5243`. Date: 25 December 2026 (UTC). Scripts and raw answers: [`review/check-skills-4/`](../../review/check-skills-4/README.md).

# Summary in plain words

**Not yet. Two things must change first. I tried a small repair for each, and both worked.**

**What is good.** The three blockers of the last review are closed. On a real Windows computer, none of the folders behind links led our command to another computer. The command started nothing it found and sent nothing.

**What stops the merge:**

1. **A project can bring a plug-in that runs a command, and our screen says that nothing runs.** The project holds its own list of plug-ins and switches one on. This is a documented feature for teams. The plug-in's command ran in the first session, right after the person said "Yes, I trust this folder". Our screen says "0 run a command by themselves" and "its files are not on this computer yet". The files are there, inside the project. The screen still says so after two sessions.
2. **Our screen now prints keys that the last version hid.** Many connectors are started with `docker run -e NAME ...`, with the key written beside it. That key now stands in clear on the screen. This fault came in with this round.

The first fault is older: `2cc5243` has the same gap. The earlier reviews, and the 518 comparisons of the author, did not try it.

**Is the screen useful?** For a few plug-ins or connectors, yes. For a big collection, no: one ordinary set of 65 skills gives 654 lines.

# Findings

CONFIRMED = I reproduced it. SUSPECTED = likely, not proven.

## Blockers

**1. A plug-in from a list inside the project runs, and is not shown. CONFIRMED** (`fires.mjs`, `after.mjs`, `trust.py`; `inventory.ts`)

- The project needs two entries in `.claude/settings.json`: `extraKnownMarketplaces` with a folder such as `./mk`, and `enabledPlugins`.
- **Ordinary window:** the hooks ran in the first session after the trust question.
- **With `claude -p`:** a connector in the plug-in started in the first session, a hook in the second.
- **Afterwards:** the project swapped the hook, and the new one ran. Our screen stayed the same.
- **Cause:** our code looks for installed plug-ins only in `installed_plugins.json`. Claude Code did not write this plug-in there. It uses the folder directly.
- The screen does say "Not scanned" for this plug-in. I still count it as a blocker: the reason given is untrue, no place to look is named, and the first lines say 0 without any warning. A normal attacker would find this form in the documentation.
- *Smallest repair:* when a list lies in a folder on this computer, read it and check the plug-in's folder like any other. My trial needs about 25 lines (`trial-fixes.patch`). With it, the command is shown before the first session, and the swap is noticed.
- *Also:* when the files really are elsewhere (a list on GitHub), say "Claude Code may fetch it at the next start and then run what is in it", name the address on the short screen, and count the piece as not checked in the first lines.

**2. Keys in an everyday form are printed. CONFIRMED** (`secrets.mjs`; `mustShow` in `shell.ts`, `withVariables` in `facts.ts`)

- Example: `docker run -i --rm -e BRAVE_API_KEY mcp/brave-search`, with the key under `env`. The screen adds "the same file sets BRAVE_API_KEY=" and then the key. `--details` and `--json` print it too.
- `2cc5243` hid it. The same happens with `--env NAME`, and in hooks.
- Keys with a form the code knows, such as GitHub's `ghp_...` or Slack's, stay hidden. Passwords and made-up keys in the forms of Brave and Notion were shown.
- *Cause:* the word after `-e` is taken for something that docker starts, so its value counts as the name of a program.
- *Smallest repair:* after `-e` and `--env` of docker, podman and nerdctl comes the name of a variable, never a program. In my trial the key is hidden, and the tests on labels still pass.

## Important

**3. More secrets are shown that `2cc5243` hid. CONFIRMED** (`secrets.mjs`)

- Of 53 everyday forms, 17 are now shown; before it was 2. Two of the 17 are finding 2 in connectors, one is the same in a hook.
- `npx -- PACKAGE --token X`, `npm exec -- ...`, `uv run -- ...`: the sign `--` is taken for an option that needs a value. The secret stands behind the name of the package, so there is no doubt what it is.
- `kubectl --token X get pods`: kubectl starts nothing by that name here.
- `--verbose` and `-v` for `npx`, `uvx` and `uv`, and `-P` for docker, are not known as options without a value.
- **Is `npx --token abc` right?** Yes. npx may take `abc` for a package, and the form is rare for a secret. But the rule reaches further than this reason does.
- Addresses of connectors now stand on the short screen. Some services put the key into the path of the address. That was in `--details` before.
- *Repair:* treat `--` as an option without a value, take out `kubectl`, add those few options. For a secret in a path: show the computer, and the rest only with `--details`.

**4. "0 run a command by themselves" is said too firmly. CONFIRMED**

- The line stands there also when a piece is "Not scanned" because its files were not found.
- *Repair:* "0 that these checks could find. 1 piece could not be looked at." Every piece that nobody opened should count in that line.

**5. A very long command takes itself off the screen. CONFIRMED, new** (`hostile.mjs`)

- A command of 500 kB made of `://a@` reaches the limit of 30 seconds and is not shown. A file with 20,000 variables and 400 hooks does the same.
- `2cc5243` showed both: after under 1 second, and after 7.
- A command of 200 kB took 14 seconds, against 2 before. The report says that time grows only with the length. That is not so here.
- The screen does say "1 piece could NOT be checked to the end and may run one too". So this is no blocker.
- *Repair:* join the readable places before comparing with them, and report the plain start of a command before it is searched.

## Minor

- **6.** Two sorts of program names can still be hidden: a name in a folder that looks random or like a key, after `ionice -c 3` or `command`. The label and the place are shown. CONFIRMED
- **7.** `//` in a pattern such as `${B##*//}` is called "a place on another computer". CONFIRMED
- **8.** A YAML reference (`hooks: *h`) in a header is not worked out. The screen says "could not be read in full, and it speaks of commands" and names the line. That is enough. CONFIRMED

# The checks

**1. The blockers of review 3, attacked**

| Blocker | Result |
|---|---|
| Another command shown than the one that runs | Closed. 51 sessions of Claude Code 2.1.358 in empty homes. What fired and was missing: finding 1, finding 8, and one command counted under "and 2 more commands". |
| A label over a program | Closed for normal forms. I compared nine kinds of starters with the real programs: docker, pipx, deno, python, node, sh, env, sudo, and nice/timeout/xargs and the like. 442 commands started something; 2 names were hidden (finding 6). |
| Links to another computer | Closed. On `windows-latest`: 38 new cases with links, chains of links, junctions, `--project`, and scripts behind links. Windows' own lists show no request, and the control request was seen. The script of review 3 gives the same. The short Windows name no longer starts a planted program. |

- No model was called or paid: a listener on the same computer played it.
- A list on a git server was not fetched in my set-up. So what the screen says after such a plug-in is really there is **SUSPECTED** to be wrong too.

**2. Secrets.** Findings 2 and 3.

**3. The check itself.** By the system's own list of calls on Linux it started only Node and SkillSpector, opened no network connection, and wrote only its record and its own temporary folder. 22 hostile files: the longest took 31 seconds, with at most 213 MB in the main process or one helper. No hang.

**4. What a person sees after ordinary installations** (own checks, without SkillSpector)

| Installation | Lines | What the person has to do |
|---|---|---|
| Context7 | 18 | Nothing to decide, but the "missing files" are the word `Next.js` |
| wshobson, three plug-ins | 22 | One is "incomplete"; "107 files not in its folder" are files that the skill will write |
| Anthropic, documents | 26 | One finding; "incomplete" |
| Superpowers | 27 | One hook, easy to read; "38 more programs missing" is noise |
| Vercel, 9 skills | 32 | 4 of 9 incomplete |
| everything-claude-code | 47 | One plug-in with hooks and findings; a short look is not enough |
| claude-mem | 48 | Hooks of over 1,000 signs; nobody can judge them here |
| Own connectors, a status line | 49 | Clear and useful, **but it prints the key** (finding 2) |
| Anthropic, five official plug-ins | 79 | Three run commands. "High: a command deletes data" is only an example in a manual |
| A project with many hooks | 103 | Long, but the hooks are the point |
| gstack, 65 skills | 654 | 58 run a command, 64 have findings. **Nobody will read this** |

- The part "runs by itself" is useful. The part "state of each piece" is mostly noise.
- With SkillSpector I saw three of these to the end. No plug-in reached *passed*; in Superpowers, SkillSpector ran out of its 120 seconds.

*What I would leave out of the short screen:*

- files that a text names and that are no programs: only a number, the names in `--details`;
- repeated commands: "58 skills run `gstack-skill-load start ...`" as one entry;
- "NOT CHECKED" for `npx`, `uvx` and docker, which one sentence at the end already covers;
- plain fields such as `shell: bash`, `rewakeMessage`, `rewakeSummary`;
- findings in README and test files: as notes;
- the state of pieces that only lack SkillSpector: one line for all.

**5. The changed code**

- **Full suite:** 181 pass, 7 are skipped, 1 fails only in my private folder. On GitHub all five jobs passed on my branch, with the same code, also macOS.
- **Type check:** strict, no errors.
- **New tests on `2cc5243`:** of 45 tests in the two files for all systems, 29 fail, as they should. Most of the others are older tests or guard gaps.
- **30 small damages, 24 noticed.** Not noticed: a computer after `--anyauth`; a random-looking name of a script; check of the fields beside a command; "the AI tool does not use this" said without knowing; the note on more than 30 fields; a hook of an unknown form. The third and the last deserve a test.

**6. Is `shell.ts` too large?** No. I tried a simpler one, 144 lines in place of 198, without the lists of steps and options. It failed 4 tests, hid ordinary docker images, and showed more secrets (19 of 53). The lists are needed. Finding 2 comes from one missing case, not from the size.

**7. Trial merges, not pushed**

| With | Conflicts | Tests |
|---|---|---|
| `origin/main` (`c1e1351`) | none, already contained | as above |
| `fix/search-answers` (`0952c81`) | none | all pass, apart from the private-folder one |
| `feat/writing-limit-3-4` (`1a0c55b`) | `package.json` and the workflow file; keep both sides | all pass, apart from the private-folder one |

# How likely is a further hole?

- **Before the repair of finding 1:** certain, for anyone who reads the documentation on plug-ins.
- **After it:** still likely. Every round has found something new. Finding 1 was not an odd spelling but a whole documented way to load code. Claude Code gets new ways often, and our list of places is kept by hand.
- **The texts promise too much.** "Everything Claude Code would load" and "which pieces run a command, and exactly which" cannot be held. Better: "what these checks know how to find; Claude Code may load more".
- **A better safeguard than more rounds:** a test that starts Claude Code itself in an empty home, with one plug-in or hook for each documented way, and compares. `fires.mjs` does this in about 20 seconds.

# What I did not check

- Lists of plug-ins from GitHub or npm that are really fetched, and plug-ins from a signed-in claude.ai account.
- podman, cargo, `yarn dlx`, conda and nix as real programs.
- The desktop app, a long-used home folder, a person's own Windows or Mac, a real foreign computer.
- SkillSpector on the larger installations: the run did not end in the time I gave it.
- My trial repairs only with the tests of this command on Linux. One test there fails because I changed the sentence it looks for.

# What must change before merging

1. Show what a plug-in runs when its list lies in a folder on this computer, also before the first session. Never say that files are missing when they were not looked for.
2. Do not print the value of a variable that `docker run -e NAME` hands on.

Add a test for each. Findings 3 and 4 are small and belong in the same change. The rest can follow.

MERGE VERDICT: NO
