# Second review of `adapt pack look` (short)

2026-12-26. Separate review of `feat/pack-look`, code `e0f977e`: only the blocker of the first review and what its repair touched. No product code was changed.

**In plain words.** The repair does what it set out to do: every form of the first review is now named, and "I found nothing" is gone beside them. Two fresh packs came out right to the last command. But the new sentence "I know the starters of Claude Code, Codex, Cursor, GitHub Copilot, …" promises too much. For three of these tools a documented form is passed over, and the screen then says "I found nothing" and, right below, that it knows this tool. The repair is four lines in one list, and I tried it.

## Blocker (one)

**A starter of a tool that the screen says it knows is missed in silence.**

*See it:* put `agents/context7.agent.md` from `github/awesome-copilot` (`72b50b3`) alone into a folder as `.github/agents/context7.agent.md` and look. Its header holds a connector under `mcp-servers:`. The screen: "I found nothing. I know the starters of … GitHub Copilot …". In the whole pack, 20 helper files have such a connector; 15 are named nowhere as starters, not even with `--details`. (The other 5 are named only because their headers can not be read in full.) The same connector as `mcpServers:` in a helper of Claude Code or Gemini is found.

*The same screen, each alone:* `.codex/agents/a.toml` with `[mcp_servers.x]`, `skills/a/agents/openai.yaml` with a tool of `type: mcp`, `.cursor/worktrees.json` with `setup-worktree` (shell commands).

*Simplest repair (tried in a throwaway copy, not on this branch):* in `unread` of `forms.json`
1. `/agents/(?:.+/)?[^/]+\.md$|\.agent\.md$` with `^mcp-servers[^\S\n]*:`
2. the entry for `.codex` and `.gemini` `config.toml` also for `/\.codex/agents/[^/]+\.toml$`
3. `/agents/openai\.ya?ml$` with `type["']?[^\S\n]*:[^\S\n]*["']?mcp\b`
4. `/\.cursor/worktrees\.json$` with `"setup-worktree`

With it all four are named, and all 20 in awesome-copilot (7 places become 27). The other five packs get no new warning, all 50 pack tests pass, types are clean. I also advise "I know the **usual** starters of …" (not tried): no list stays complete.

*How sure:* that Codex, Cursor and Copilot read these forms comes from search extracts of their makers' pages; I started none of the tools. For Copilot the pages disagree whether `mcp-servers` counts in a single repository or only for an organisation. Codex and Cursor carry the blocker without it.

## What holds

- **Forms of the first review:** 18 made packs, one form each: all named, short and with `--details`, never beside "I found nothing".
- **Two fresh packs**, counted by my own script before the look:

| Pack | Mine | Tool |
|---|---|---|
| fcakyon/claude-codex-settings `d151cfa` | 29 starters, 3 connectors | the same, file by file |
| karanb192/claude-code-hooks `f020002` | 58 hooks, 8 commands in skills | the same, file by file |

- **Harmless packs stay quiet:** anthropics/skills `719bc4d` and kepano/obsidian-skills `43d0e1f` no warning; vercel-labs/agent-skills `18e8440` one (first point below).
- **Speed:** new patterns on 1 million hostile signs at most 0.15 s; four files with lines of about 10 MB 2.5 s; 30,000 named places 3.1 s, and three are shown.
- **Not forged:** line ends, control signs, turned writing and false sentences in file, link and connector names came out as visible codes.
- **Tests:** all 30 new ones fail on the old code. Full suite: 835, 805 passed, 30 skipped, 0 failed. Types clean. Online: all 14 jobs green for `e0f977e`.
- **Joining** with `origin/main` `270a61a`: no conflict, types clean, 50 of 50 pack tests pass.

## Fix later

- A link `CLAUDE.md` -> `AGENTS.md` inside the pack is common and harmless, yet it "may start something". Say nothing when the target is a text in the pack that was read.
- `enabledPlugins` with a foreign marketplace in `.claude/settings.json` is not mentioned; as far as I know the tool asks the person first.
- Copilot hooks with `bash` instead of `command` are shown, but as "an entry that these checks do not understand".
- "may start something and could not be read: … may be started by a tool itself, in a form that this command does not read" says it twice.
- Still silent, covered by the sentence: Zed, Continue, Goose, mise, lefthook, pre-commit.

## Not checked

Whether each tool really starts each form; real packs on Windows and macOS (only the online tests); the full suite on the joined code (only types and pack tests, as asked); the kinds, needs and costs of the fresh packs; the parts of the branch outside `adapt pack look`; what the first review passed.

MERGE VERDICT: NO
