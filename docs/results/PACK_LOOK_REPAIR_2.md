# `adapt pack look`: the second repair

2026-12-26, branch `feat/pack-look`, code `5c05681`, after merging `origin/main` (no conflict). Answers [PACK_LOOK_REVIEW_2.md](https://github.com/Kaide-LABS/harnessify/blob/review/pack-look-2/docs/results/PACK_LOOK_REVIEW_2.md). No merge verdict.

| | Before | After |
|---|---|---|
| **Blocker:** four forms of Copilot, Codex and Cursor | "I found nothing" | all four named |
| The promise | "I know the starters of … not of every tool" | "I know the usual starters of … No such list is complete, so finding nothing is no proof." Also in the help text and in PACK_LOOK.md |
| Link `CLAUDE.md` -> `AGENTS.md`, or the other way | "may start something" | no warning if the target lies in the pack and was read; still listed as not followed |
| "may start something … may be started" | said twice | said once |

**Per tool.** 98 made packs, one form each: the old code passed over 32 in silence, the new one over 5 (see the limits). **Bold** is new. All six tools stay in the sentence.

| Tool | Hooks | Connectors | Setup scripts, tasks at opening, other |
|---|---|---|---|
| Claude Code | settings, plug-ins, helpers, skills, commands | `.mcp.json`, plug-ins, helpers | `` !`command` `` in skills and commands, status line, key helper, language servers, monitors, `launch.json` |
| Codex | `hooks.json`, `config.toml` (**also without a table**), plug-ins | `config.toml` (**also elsewhere**), plug-ins, **helpers (`.toml`), skills (`openai.yaml`), `.app.json`** | **`.codex/environments`**, `notify`, **sign-in command of a model provider** |
| Cursor | `hooks.json`, plug-ins | `mcp.json`, plug-ins | `environment.json` (**also `build`**), **`worktrees.json`**, `tasks.json` with `folderOpen` |
| GitHub Copilot | `.github/hooks`, `.github/copilot/settings*.json`, plug-ins, helpers | `.mcp.json`, `.github/mcp.json`, `.vscode/mcp.json`, plug-ins, **helpers (`mcp-servers`), dev container, workspace and VS Code settings** | `copilot-setup-steps`, **`github-app.yml` with triggers, extensions, language servers**, `folderOpen`, dev container commands |
| Gemini CLI | settings, extensions | settings (**also `mcp.serverCommand`**), extensions, helpers | `!{command}` in commands, tool discovery, **sign-in command of a remote helper, `sandbox.Dockerfile`** |
| Windsurf (now Devin) | `.windsurf/hooks.json` (with the one for new worktrees), `.devin/`, helpers, skills | `.devin/` (its settings and `mcp_config`), plug-ins, helpers | nothing else found in its pages |

*How sure:* Copilot and Gemini from their documentation repositories, Codex from its source code; Cursor, Windsurf, Claude Code, VS Code and `.codex/environments` only from search extracts, because their sites are closed to this machine. Hooks and connectors in Devin's helpers and skills, and connectors in workspace and VS Code settings, are named without a maker's page that confirms them. I started none of the tools.

**Packs** (nothing from them was run). Starters / unread places / connectors:

| Pack | Before | After |
|---|---|---|
| anthropics/skills `719bc4d` | 0 / 0 / 0 | the same, quiet |
| kepano/obsidian-skills `43d0e1f` | 0 / 0 / 0 | the same, quiet |
| vercel-labs/agent-skills `18e8440` | 0 / 1 / 0 | 0 / 0 / 0, quiet |
| github/awesome-copilot `72b50b3` | 14 / 7 / 8 | 14 / 75 / 8: all 20 helpers with a connector, 48 extensions, 7 as before |
| new: openai/plugins `e9ae26d` | 2 / 0 / 34 | 2 / 35 / 34: 34 `.app.json`, 1 skill |
| new: huggingface/skills `a369959` | 0 / 1 / 1 | the same |

In the two new packs I counted hooks, connectors, apps and skills with my own script before the new look: the same numbers. (The second starter in openai/plugins is a command in a skill, which my script did not look for.) The 48 extensions I counted only after the first try had missed 43 of them, outside `.github`; the list was then widened. In huggingface/skills the one place is an old fault: a Gemini connector with `httpUrl` is called "an unknown form".

**Tests.** 28 new, one adapted to the new sentence, none weakened. 28 of these 29 fail on the old code; the other one only measures time on hostile texts. All here: 935, 899 passed, 36 skipped, 0 failed. Types clean. Online: [all 16 jobs green](https://github.com/Kaide-LABS/harnessify/actions/runs/51946431462) for `5c05681`, the last commit with code, on Linux, Windows and macOS. One of them (pack tests on macOS) got no machine at first and was run again; no test failed.

**Known limits.**
- Still silent: `enabledPlugins` with a foreign marketplace (Claude Code, Copilot); `.gemini/.env`, which can name a sandbox command; `// turbo` steps in a Windsurf workflow, which run once a person calls it; `mcp-servers` in a Devin skill (no page confirms it).
- A named place is not read: no command is shown, and a harmless file there is named too. With 75 places the short screen shows three, and the extensions come first.
- Copilot hooks with `bash` still read "an entry that these checks do not understand". The other "Fix later" points of the review are untouched.
- Not tried: real packs on Windows and macOS.
