# Review of `adapt pack look` (phase P0)

2026-12-26. Separate review of `feat/pack-look` at `65d9fb3`, against `origin/main` at `2b7cc1d`. No product code was changed.

**In plain words.** The command does only read, and it withstood the hostile packs I made. It finds hooks of the usual kinds very well: all 189 that my own search counted in files it can read. But it has one blocker: some things that start by themselves are passed over in silence, and the screen then says "I found nothing." It happened in one of four fresh packs. The repair is small and I tried it.

## Blocker (one)

**Things that start by themselves are missed, and the screen does not admit it.**

*See it, in a real pack:* clone `OthmanAdi/planning-with-files` (`82adfce`) and look at it with `--details`. `.opencode/plugins/planning-with-files.ts` is not under "WHAT STARTS BY ITSELF". Its own first line says that opening the folder in OpenCode loads it. `.hermes/plugins/…/plugin.yaml` (three hooks) and the extension named in `.pi/…/package.json` are passed over too.

*See it, smallest:* a folder with only a read-me and `.opencode/plugins/a.ts`. The screen says "WHAT STARTS BY ITSELF: I found nothing." The same sentence came for each of these alone: `opencode.json` with `plugin` or `mcp`, `.kiro/hooks/*`, `.clinerules/hooks/*`, `.pi/extensions/*.ts`, `.amp/plugins/*.ts`, `hooks/hooks.yaml`, `.cursor/environment.json`, `.vscode/tasks.json` with `folderOpen`, a dev container's `postCreateCommand`, `.envrc`, `.husky/*`, and a `settings.json` outside `.claude` that holds only `statusLine` or `apiKeyHelper`. The report admits editors and containers, the screen does not.

*Simplest repair (tried, not on this branch):* read none of these, only name them.
1. In `forms.json`, a list `unread`: the paths above, for some with a word that must stand in the file (`folderOpen`, `"plugin"|"mcp"`, `Command":`, `"pi": {… "extensions"`).
2. In `look.ts`, in the loop "settings by what is in them", one line: a file that fits goes into `doubts` ("is started by a tool itself, in a form that this command does not read"). "I found nothing" then goes away by itself.
3. There, `/"hooks"\s*:\s*\{/` becomes `/"(?:hooks|statusLine)"\s*:\s*\{|"apiKeyHelper"\s*:/`.

About 12 lines. With it the three places in the real pack are named, the other three packs get no new warning, the 20 pack tests and a new one pass, and types are clean. The made packs, run again, are all named.

## Four fresh packs

Judged before I looked at the tool's answer. Ten files each by lot (seed 777001), half from all files, half from texts and settings.

| Pack | Kinds right | Starters | Loose: tool / mine |
|---|---|---|---|
| disler/claude-code-hooks-mastery `052ad1c` (project hooks) | 10 of 10 | 22 of 24; the file with the other 2 is named as not readable | 64% / 64% |
| jnMetaCode/agency-agents-zh `d95ccb8` (Chinese, 328 roles) | **1 of 10** | none there, none claimed | 3% / 5% |
| Yeachan-Heo/oh-my-claudecode `d87a913` (plug-in, 11,960 files) | 10 of 10 | 49 of 49, and an example file named as not readable | 1% / 2% |
| OthmanAdi/planning-with-files `82adfce` (one skill for many tools) | 10 of 10 | 118 of 118 in JSON and headers; **3 plug-in places missed in silence** | 1% / 2% |
| **Pass line** | **31 of 40, not met (36)**; above the blocker line of 30 | **not met** | met |

Eight of the nine misses are one question. The Chinese pack's texts are roles for helpers (its read-me and installer say so), but they carry only a name and a description, so the tool says "picked by the assistant". That follows the plan's rule to the letter; by that rule the count is 39 of 40. The ninth is a GitHub workflow called "read by a part". For one file, a maker's work plan, I had allowed two answers.

## What holds

- **Only reads.** In a system trace of one look: two starts of Node (the command and its guarded helper), no network connection, no file opened for writing but the null device. Links to `/etc/passwd`, `/`, a linked `.git` and a pipe were named and not opened.
- **Hostile and huge packs.** Broken headers, millions of brackets, 200 MB of text, 200,000 connectors, 100,000 files, 60,000 links: all ended, the slowest in 48 seconds.
- **The screen can not be forged.** Control signs, line ends and false headings in names, commands, connectors, links and the address all came out as visible codes.
- **`check-skills` is unchanged.** `worker.ts` only moved a function to `tell.ts`; on three real pieces the output of `main` and of the joined code is the same to the letter.
- **Joining.** Merges with `origin/main` without conflict. Full tests on the branch: 773 passed, 0 failed, 30 skipped. Joined: 774 passed, 30 skipped, 1 failed only because of the rights of my scratch folder (`main` fails there too; in an open folder it passes). Types are clean.
- **Online.** All 14 jobs are green for `94f4aa3`, the last commit with code. The run for `65d9fb3`, which adds only documents, was still waiting for machines.
- **The report** is honest about its misses, but "every starter found" does not hold beyond its six packs.

## Fix later

- Name and description plus "you are…" in most files of a pack: call them roles, or say "picked or used as a helper".
- 3,000 skills with the same body and different names are shown as one part with 2,999 copies.
- A connector in `.mcp.json.sample` is said to "start with the assistant"; it is only a sample.
- A header with a folded command (`plan_w_team.md`, first pack) is not read. That is admitted.
- Several unreadable places: the short screen names only the first. Name three.
- Cleaning the text for the screen happens outside the guarded process and has no time limit; 60,000 long links took 48 seconds.
- "This works as one thing" stood on two of four packs, because a mention counts as a need.
- Git submodules that were not downloaded are not mentioned.

## Not checked

A second person's judgement; real packs on Windows and macOS (only the online tests); the needs and the token estimates of the fresh packs; whether each AI tool really starts each form named above (from its documentation as I know it, not tried); more than 60,000 long links.

MERGE VERDICT: NO
