# Adapt phase 0, "Mirror": what was built

Branch `feat/adapt-mirror`, 2026-12-25. It reads Claude Code's session files, your rule files and skill settings. It uses no network and no model.

**Read this first.** Claude Code's `/doctor` already proposes removing every unused skill you installed yourself, and says it never proposes built-in ones (read from its own instructions, version 2.1.356). So what Adapt can take away *beyond* it is mostly built-in skills. In a made-up home, all 13 built-in descriptions together came to about 2,000 estimated tokens. **The plan's mark of 2,000 tokens beyond `/doctor` may well be missed.**

## What you run

You need Node 22.18 or newer and git. Get the code once:

    git clone -b feat/adapt-mirror https://github.com/Kaide-LABS/harnessify.git harnessify-mirror

Then, in your project's folder, with the path to that copy (on Windows the same, in PowerShell):

1. `node --no-warnings "PATH/harnessify-mirror/src/adapt/collect/cli.ts" start --numbers` — reads only, writes nothing, prints no names. You can share it.
2. Open a new Claude Code session there and type `/context`. **Mark 1:** its "Tokens" figure and ours ("begins with N", or "the newest") differ by at most 5%.
3. Type `/doctor` and **answer no / keep everything**; then `/skill-doctor`. Note the skills each offers to remove. Both use your account.
4. `node --no-warnings "PATH/.../cli.ts" start --numbers --offered name1,name2,…` with those names. **Mark 2:** the line "beyond the N names you gave" says at least 2,000. The names are not printed.

To actually take skills away: the same command with just `start`, in your own terminal. It asks before reading and again before writing. `… cli.ts undo` lists changes; `… cli.ts undo chg_0001` puts one back.

Unused skills are offered only after 20 sessions in 30 days (runs by programs don't count). Below that, the figures appear as "not offered yet". Of two skills that say nearly the same, one is offered at any count.

## Requirements

| # | What its tests show |
|---|---|
| R1 | Other keys keep their value and order, and CRLF and a byte-order mark stay. Nothing is written if the file is not valid JSON, would not survive rewriting, changed since read, is or lies behind a link, is tracked, or is not ignored by git; the reason is said. After a write `git status` shows nothing new. |
| R2 | Place, undo: every file and folder of the project and the Claude folder is as before, byte for byte, from four starting states. Changed by another hand: nothing written, the difference shown, no other values printed. |
| R3 | A skill already name-only, off or cut off by the list's limit adds 0. Room that cut-off descriptions would take back is not claimed. |

Also tested: no write without a keyboard, inside Claude Code, or without both yeses; the shared figures hold no name; an unexpected fault shows no path.

## Counts, as printed

- `mirror.test.ts` here: `tests 15, pass 15, fail 0, skipped 0`
- `npm test` here: `tests 393, suites 7, pass 389, fail 0, cancelled 0, skipped 4, todo 0`
- Online on `1753cab`, the last code commit: all 18 jobs passed, among them `mirror` on Linux, Windows and macOS (Intel) and its type check. On Windows two tests skip by design (terminal, unwritable folder), on macOS one (terminal). `macos-latest` found no free machine on the first push and never ran.

13 deliberate damages, each noticed: change-since-read ignored; git-ignore not asked; link followed; line ends lost; undo overwrites; made folder left; name-only counted again; cut-off room claimed; keyboard not required; second yes not required; names in shared figures; typed prompt counted as start; 20 sessions not required.

## Where it differs from the plan

- **Undo is for the whole file.** If anything else in `settings.local.json` changed since (Claude Code writes there when you allow a command for good), undo writes nothing and you remove the lines by hand.
- **The ledger holds a copy of that file**, before and after, including anything private in it. It is in `~/.adapt`, readable by you. `adapt forget everything` does not remove it yet; delete `~/.adapt/ledger.jsonl`.
- Characters per token are measured from your own first request, else 4. The plan's 2.5 would claim up to 60% more savings.
- `--numbers` and `--offered` are new. Built-in skills are offered too.
- "At the keyboard" means a terminal and no `CLAUDECODE`. The parent-process check belongs to phase 2.
- No check-skills state is shown (that code is not on this branch), and nothing is recorded.
- About 1,180 lines with tests, not 800.
- `feat/start-profile` measures some of the same things. It is not on this base and was not reused.

## Not tried

- Your computer, a real account, and both marks. My runs used Claude Code 2.1.356 in a throwaway home with a local stand-in for the model; it showed that "name-only" works for personal, project and built-in skills.
- `/doctor` and `/skill-doctor` in use; real Claude Code on Windows or macOS; the desktop app and editor extensions; other versions (parts they don't record show as "not seen").
- A real saving when the skill list is over its limit.
- Joining with phase 1: both add lines to `src/adapt/collect/cli.ts`.
