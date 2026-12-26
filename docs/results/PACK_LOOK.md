# `adapt pack look`: what is in a pack

2026-12-26. Phase P0 of `docs/adapt-layer/SPEC_PACKS.md` (branch `plan/adapt-packs`), on branch `feat/pack-look`. No merge verdict: a separate review decides.

You download a pack that somebody made for AI assistants and point one command at the folder. It tells you what is in it, what would start by itself, what it needs, what it costs, and what it did not understand. It only reads: it starts, installs and writes nothing, and uses no network and no AI model.

It knows the usual starters of Claude Code, Codex, Cursor, GitHub Copilot, Gemini CLI and Windsurf. No such list is complete, so finding nothing is no proof.

```
node --no-warnings src/adapt/cli.ts pack look FOLDER        (more: --details, --json, --for cursor)
```

A real screen, of a pack that was opened only after the code was frozen:

```
The pack "SuperClaude-Org_SuperClaude_Framework" from https://github.com/SuperClaude-Org/SuperClaude_Framework, commit 7fa81ae. I only read it: nothing was started, installed or changed.

I could place 89% of its text. 11% (50 files) is loose: I do not know what it is for.

WHAT STARTS BY ITSELF
  Once the pack is installed:
  - when a session starts: ${CLAUDE_PLUGIN_ROOT}/scripts/session-init.sh
      (plugins/superclaude/hooks/hooks.json, line 8)
  - each time the assistant finishes an answer: asks a model: Before ending, check if there are uncommitted changes or incomplete tasks. If so, briefly note what remains to be done.
      (plugins/superclaude/hooks/hooks.json, line 19)
  - after every tool call (Write|Edit): asks a model: Verify the edit was correct: check for syntax errors, missing imports, or broken logic in the changed file. If issues found, fix them immediately.
      (plugins/superclaude/hooks/hooks.json, line 30)
  - when a session starts: ./scripts/session-init.sh
      (src/superclaude/hooks/hooks.json, line 8)
  - and 1 more (--details)
  2 connectors start with the assistant: context7, sequential-thinking
  What its programs do when they are started, I did not look at. One that installs the pack may set up more.

WHAT IS IN IT
  73 parts for an assistant (and 40 copies of them):
  - 7 are picked by the assistant itself, by their description: Confidence Check, MODE_DeepResearch, brainstorm, deep-research, pm, token-efficiency, troubleshoot
  - 44 are called by their name: agent, analyze, brainstorm, build, business-panel, cleanup, design, document and 36 more
  - 20 are roles for helper assistants: backend-architect, business-panel-experts, deep-research-agent, deep-research, devops-architect, frontend-architect, learning-guide, performance-engineer and 12 more
  - 2 are always there: CLAUDE.md, AGENTS.md
  1 part of these is not in the pack's own list.
  Beside them: 76 files that parts read, 54 programs, 129 files about the pack itself.
  Loose: DELETION_RATIONALE.md, PARALLEL_INDEXING_PLAN.md, PLUGIN_INSTALL.md, PR_DOCUMENTATION.md and 46 more

WHAT IT NEEDS
  - 3 parts call programs of the pack itself.
  - 14 parts pull in more than three others: CLAUDE (8), pm-agent (8), agent (5), help (33) and 10 more
  - Tools: git, uv, make, python, pip, pipx, npm. Not on this computer: pipx.
  - 1 part names tools that Claude Code does not have by that name: apply_patch (Codex)

WHAT IT COSTS (estimates, in tokens)
  - With all parts installed, every request begins with about 1,464 more: their names and descriptions.
  - The 1 text that is always there: 5,168 more, where you put it.
  - A part costs its own length when it is used. The longest: "sc:recommend", 12,931.

Everything about each part: node --no-warnings src/adapt/cli.ts pack look SuperClaude_Framework --details
This tells what is there, not whether it is good or harmless.
```

**Right and wrong on six packs.** The judge was I, the maker, not the person the plan asks for. Each judgement was written down before I looked at the tool's answer.

| Pass line | As frozen, first lot | After one repair, second lot |
|---|---|---|
| 90 of 100 kinds right | **79, not met** (known packs 44 of 50, unseen 35 of 50) | 94 (49 and 45), but the packs were no longer unseen |
| every starter found | 119 of 119, by a search of my own, **on these six packs and in forms the command reads** | the same |
| loose share within 5 points | **not met in 1 of 6**: said 1%, about 10% is right | 11% |

**Too strong, as a later review showed** ([review](https://github.com/Kaide-LABS/harnessify/blob/review/pack-look/docs/results/PACK_LOOK_REVIEW.md)): on a fresh pack, starters in forms the command does not read were passed over and the screen said "I found nothing". Repaired: [PACK_LOOK_REPAIR.md](PACK_LOOK_REPAIR.md), and once more after the second review: [PACK_LOOK_REPAIR_2.md](PACK_LOOK_REPAIR_2.md). The stop line (under 75, or a starter missed twice) was not reached on these six packs. Two faults made 19 of the 21 misses: folders only mentioned in the maker's description counted as "read by a part", and rules in a folder called `prompts` were taken for prompts. **No fresh pack was tried after the repair.**

Still wrong: some pages for the maker are called "read by a part". Of 40 needs drawn by lot, 35 were right; the others took a file of your project for one of the pack. Connector files in a form of their own, 18 in one unseen pack, are not recognised. Hooks that an install program writes are not seen; the screen says so. **For you: twenty links to judge yourself**, with the lots and all numbers, in [pack-look/APPENDIX.md](pack-look/APPENDIX.md).

**Where it differs from the plan.** Parts stand by how they act, not by job, because jobs need the model of P1. What `check-skills` says of a part stands only under `--details`, without the second checker. There are five more files than planned, and `src/adapt/worker.ts` shares one function through `tell.ts`; starters are found by the code of `check-skills`. Also shown: commands at package installation, git's own hooks, and links where an AI tool looks. A bare `GLOSSARY.md` in a part means your project's file.

**Tests.** 20 tests for K1 to K6 and hostile packs. I broke the code in 20 ways and a test failed each time; three tests were too weak at first and were made stricter. All tests here: 803, of them 773 passed, 30 skipped (they need another system or program), 0 failed. Types are clean; there is no lint. Online: [all 14 jobs green](https://github.com/Kaide-LABS/harnessify/actions/runs/51931578448) for commit `94f4aa3`, the last one that changes code; the new tests ran on Linux, Windows and macOS.

**Not checked:** a person's judgement; real packs on Windows and macOS; packs in other languages; the token estimate against a real count; the lists of each AI tool's own tools, partly from memory. Not read, only named: `.codex/config.toml`, start-up tasks of editors and containers, and plug-ins and hooks of further AI tools (the list `unread` in `forms.json`).

**What P1 should change.** Offer nothing from "loose" text, and let the person correct a kind. Count a knot only by parts that are surely needed: today a mention is enough, so a help page is a "knot of 33". Judge P1 on packs nobody has opened, and with a person.
