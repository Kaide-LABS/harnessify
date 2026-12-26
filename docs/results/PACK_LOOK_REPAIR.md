# `adapt pack look`: the small repair after the review

2026-12-26, branch `feat/pack-look`, after merging `origin/main` (no conflict). No merge verdict.

| Fault | Before | After |
|---|---|---|
| **Blocker:** starters in forms that are not read | passed over; "I found nothing" | named as a place that may start something (`unread` in `forms.json`, one place in `look.ts`); a `settings.json` anywhere with `statusLine` or `apiKeyHelper` is read |
| The promise hung on a complete list | nothing said | the screen says whose starters it knows, "not of every tool" |
| `--details` said "I found nothing" above unread places (found now) | yes | no; neither screen says it then, nor beside a connector; after an unfinished look it says so |
| Name, description and "you are" in most parts | "picked by the assistant" | "picked by the assistant or used as a helper role" |
| Connector in `.mcp.json.sample` and like | "starts with the assistant" | "only in a sample file, starts nothing as it lies" |
| Several unread places | first one named | three named |

**Decisions.** All forms of the review are in the list, and also: `.cline/`, OpenClaw's `HOOK.md` and plug-in file, `.pi/settings.json`, `.amp/settings.json`, other `hooks*.yaml` and `plugin.yaml` with hooks, `copilot-setup-steps.yml`, `.code-workspace` with `folderOpen`. Read-me files and helpers below a plug-in folder are not named. Links stand last, so that they do not push starters off the short screen. Other GitHub workflows, `pre-commit` and `lefthook` settings are not named.

**Paths.** Seen in the makers' pages or copies of them, by search: OpenCode plug-ins, Kiro hooks, Cline hooks, Pi extensions, packages and settings, Amp plug-ins, Hermes plug-ins, OpenClaw hooks, Cursor's `environment.json`, VS Code `folderOpen`, `postCreateCommand` and `postStartCommand`. Several of them act only after the person allows it. **Not confirmed:** `amp.mcpServers` in `.amp/settings.json`, `.cline/`, `openclaw.plugin.json`, `copilot-setup-steps`, the other dev container commands, `.codex`/`.gemini` `config.toml`, `.husky`, `.envrc`.

**Six packs**, at depth 1; nothing from them was run. Starters / unread places / connectors (+ in samples):

| Pack | Before (`65d9fb3`) | After |
|---|---|---|
| disler/claude-code-hooks-mastery `052ad1c` | 22 / 1 / 1 | 22 / 1 / 0 (+1) |
| jnMetaCode/agency-agents-zh `d95ccb8` | 0 / 0 / 0 | the same; 309 of 329 parts "picked or a helper role" |
| Yeachan-Heo/oh-my-claudecode `d87a913` | 49 / 1 / 1 | the same |
| OthmanAdi/planning-with-files `82adfce` | 118 / 1 / 0 | 118 / 4 / 0: the three places of the review are named |
| new: EveryInc/compound-engineering-plugin `3510187` | 0 / 3 / 0 (links only) | 0 / 7 / 0 |
| new: affaan-m/everything-claude-code `88e768f` | 62 / 9 / 44 | 66 / 28 / 40 (+4) |

The two new ones I judged before looking, by file names and a few searches: every place I expected is named (four in the first; Kiro, OpenCode, Pi and `package.json` in the second). The four more starters are example `statusline.json` files, listed as "once somebody puts this file in its place". The first try on these packs showed three faults of the repair (a read-me and helpers named, links in front); all three are mended and tested.

**Tests.** 30 new tests; all 30 fail on the old code (one of them only for the new sentence). No test was weakened. All here: 835, 805 passed, 30 skipped, 0 failed. Types clean. Online: [all 14 jobs green](https://github.com/Kaide-LABS/harnessify/actions/runs/51941212215) for `e0f977e`, the last commit with code, on Linux, Windows and macOS, at the first try.

**Known limits.** A form that neither the list nor the rules know is still silent; only the new sentence covers it. A named place is not read, so no command is shown, and a harmless file there is named too. In everything-claude-code, JSON schema files still give odd "connector" places such as `"title"`, as before; with 28 places the short screen shows three.

**Not tried.** Whether each AI tool really starts each form; a person's judgement; real packs on Windows or macOS; the kinds of the parts, not judged again; the other "fix later" points of the review.
