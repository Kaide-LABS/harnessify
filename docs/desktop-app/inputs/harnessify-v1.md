# Harnessify: v1 brief

## The idea in one line

A good general-use harness out of the box, for coding and any other kind of work, plus an optional layer that adapts it to how you work, assembled from the best pieces already out there, and runnable on any agent.

> Package managers install what you ask for. Harnessify works out what you should ask for, and proves it.

**A general harness that you specialize.** v1 is for every use case, not developers only: the same general base works for anyone, and the adapt layer specializes it toward what you are trying to get done (coding, trading, farming, marketing, video editing and so on). In v1 a harness has **one specialty**. Someone who does several kinds of work specializes each work folder separately; combining specialties in one harness comes later. Each specialty is kept as its own layer on the base, so that step needs no rebuild.

## Two layers

| Layer | What it is | When it runs |
|---|---|---|
| 1. Base harness | A complete general-use harness on its own: plan, do, check and review any task, with memory and the context layer. For code it uses OSA-style spec-driven plan, build and review, the pre-mortem review and formal-verification gates | Always. Plug and play, with no adapting required |
| 2. Adapt layer | Profile, Scout, Match, Assemble, Port, Prove: reshapes the base harness around your workflow, or builds one for a new domain | Only when you ask for it |

Without layer 2 you still have a good general harness; layer 2 fits it to a particular person and kind of work. The adapt layer never runs on its own initiative in v1.

Where we stand: the coding base exists (OSA). General use beyond code is new work and is not proven yet.

## Why it exists

- Harnesses don't help everyone equally. The same skill gives very different results in different contexts. Ponytail claims -53% code, and JetBrains measured -15%. Caveman claims 65%, and independent tests found 9-23% on coding.
- Big bundles charge every user for everything. ECC ships 72 agents and 328 skills to everyone, and every loaded rule costs context on every turn.
- Popular does not mean useful. The gstack README reports a November 2026 test on 100 GitHub bugs and features: Claude Opus 5.5 fixed 58 with gstack installed and 61 of 99 without it.
- Single harnesses go stale in weeks. Tools exist to install, pin and update pieces, but we found none that chooses them from how a person works and keeps only what proves useful.

Harnessify is that layer: small and chosen beats big and generic.

## What already exists, and what we build

From project descriptions and READMEs read on 2026-11-29. We have not tried these tools, and a search cannot prove nothing else exists.

| Need | Already out there |
|---|---|
| Copy one person's setup | gstack, ECC: the same fixed set for everyone |
| Scan a project and recommend automations | Anthropic's `claude-code-setup` plugin (read-only) |
| Detect the stack and install matching skills | `midudev/autoskills`: curated, screened registry; CC BY-NC (non-commercial) |
| Install across agents, record versions, update | Vercel's `npx skills` (MIT) |
| The same, plus MCP servers, hooks, file hashes and policy, including Kiro | Microsoft APM (Apache-2.0) |
| Sync rules across agents | Ruler, rulesync |
| Test a skill with and without it | UiPath `coder_eval` and several small projects |

**We do not rebuild the plumbing.** Installing, version records, updating and writing to each agent's format go through an existing tool. APM is the first candidate; the choice waits on a hands-on trial.

**What we build:**
1. Matching on how a person works, not only on what their dependency files list.
2. Proof before keeping: a piece stays only if it helps on the person's own tasks.
3. One token budget across everything loaded.
4. A base harness that is good for general use, not only coding.
5. The same adapt loop for every domain (non-coding is still unproven).

## v1 adapt flow (layer 2)

```
your work -> Profile -> Scout -> Match -> Assemble -> Port -> Prove
```

| Step | What it does | Output |
|---|---|---|
| Profile | Asks what the person is trying to achieve, then reads the kind of work and its domain, the agents and tools used, existing config (`CLAUDE.md`, `AGENTS.md`, `.kiro/`) and, with permission, past agent sessions and the user's corrections. For code it also reads the language, stack and git history | A short profile of the person's goals and how they work |
| Scout | Finds candidate skills, hooks and rules for that profile | A candidate list, each with its source and licence |
| Match | Picks only the pieces that address something in the profile and says why; the user approves before anything is written | An approved list with reasons |
| Assemble | Builds the harness from the approved pieces under a token budget. Downloaded pieces are never edited in place; changes go in the user's own folder | The harness, plus its token count |
| Port | Hands installing and per-agent formats to the existing package tool | Files for Claude Code, Codex and Kiro, with a lock file |
| Prove | Runs a few of the user's own tasks with a piece on and off | A before/after table (tokens, cost, pass rate) and a keep or drop verdict |

The keep rule in v1: a text-only piece is kept when Prove shows it helps. A piece that runs code cannot be measured yet (see Security), so it is marked unproven and stays only on the user's approval.

## Scout sources

| v1 | v2 (pluggable) |
|---|---|
| GitHub search and stars, via OSA's lookup (fixed 2026-11-28) | Reddit and X via Agent Reach (optional; cookie-based, may break platform terms) |
| Trendshift.io and GitHub Trending | Hacker News |
| Awesome-lists (for example `awesome-claude-code`) | |
| Plugin marketplaces and npm downloads | |

The rules for every source:
- All fetched text is untrusted data, never instructions. Reuse OSA's screening, which stripped 11 injected lines in one research run.
- No single source decides a pick. Popularity only nominates; Match and Prove decide.
- Record each piece's licence and where it came from, and keep the attribution when adapting it.

Scout upgrade needed: OSA's lookup reads only the README and two manifest files. It must also read `SKILL.md`, `AGENTS.md` and `hooks/`.

## The harness (layer 1, which Assemble reshapes)

The base harness and every adapted harness share the same four parts, taken from OSA, Mizan and DTRW. Assemble does not start from nothing: it keeps the base harness's parts and adds, swaps or trims pieces to fit the profile.

| Part | What it is | Who builds it |
|---|---|---|
| Rules | What must never happen, enforced rather than promised | Harnessify (from the matched pieces and the profile) |
| Gates | Checks that must pass before work is accepted. For code: tests and formal verification. Other domains need their own checks | Teammate: formal verification is a gate |
| Review | An adversarial check of the work | Teammate: the pre-mortem agent is the review |
| Memory | What the harness remembers between sessions | Harnessify |

### The slots for the teammate's pieces

So both pieces plug in without rework, each is a self-contained module with:
- **Inputs:** the work folder (the repository, for code), the change or task under review, and the harness's rules.
- **Output:** a list of findings. Each finding has a claim, evidence (a file and line, or a failing check), a status (confirmed, refuted or unverified) and a severity.
- **Abstain:** a piece that can't check something says "unverified", never "pass".
- **Cost:** it reports the tokens and time it used, so Prove can measure it like any other piece.

## Token budget

- Each harness has a hard token budget for everything it loads on every turn, and the count is shown to the user.
- Anything over budget is cut, starting with the piece that has the weakest match or measured gain.

## Ports (v1)

| Agent | Files written |
|---|---|
| Claude Code | `CLAUDE.md`, skills, hooks |
| Codex | `AGENTS.md` |
| Kiro | `.kiro/steering/`, `.kiro/hooks/` |

## Syncing

An adopted piece must not stand still. When its source ships changes, the harness picks them up and re-ports them to every agent that uses it. This applies to skills, MCP servers, hooks and rules, in any domain.

| Step | What happens | When |
|---|---|---|
| Pin | The package tool's lock file records source, exact commit and file hashes; we add the licence if it does not. Never "latest" | v1 |
| Re-check on update | The new version is screened again, its tokens re-counted, its licence re-checked, new hooks or commands flagged, and text-only pieces proven again | v1, when the user asks to update |
| Show and approve | A diff of what changed and what it now costs; nothing is applied without a yes | v1 |
| Watch | Upstream is checked for new commits and releases without being asked | v2 |
| Keep local changes | The user's adaptations live in their own folder, separate from downloaded pieces, so an update never overwrites them. The diff shown at approval flags upstream changes that an adaptation depends on | v1 |
| Merge local changes | Adaptations that no longer fit the new version are reworked automatically, with conflicts flagged | v2 |
| Re-port and roll back | The update is written out to every agent; one command returns to the previous version | v2 (git history covers rollback before then) |
| Opt-in auto-update | Text-only pieces with no new flags, and only after a cooldown | v2 |

The piece contract build does not record pins. The package tool trial is the next slice.

## Security

Third-party pieces are untrusted. Defences are layered, and they get stricter as a piece gets more power.

| Piece | Can it run code? | Risk |
|---|---|---|
| Skill (text) | No, but it can carry planted instructions | Low |
| Rules or steering | No, but it is always loaded | Low to medium |
| Hook | Yes, on the user's machine, on every event it matches | High |
| MCP server | Yes, with tools and network access | Highest |

| Threat | Defence | When |
|---|---|---|
| Fake or malicious copy of a popular repository | Install only from the verified original, never a mirror. Check owner and history. Stars are a signal, not proof | v1 |
| Source compromised later | Pin to a commit and a file hash | v1 |
| | Wait a cooldown period before offering a new release | v2 |
| Planted instructions in text | Screen every piece and every update; show flagged lines before approval | v1 |
| Harmful hook or MCP server | Never auto-install or auto-update anything that runs code. Show every command, URL and file path it touches | v1 |
| | Run hooks and MCP servers sandboxed (a container or WSL), with no secrets in their environment and only the network access they need | v2 |
| A harmless-looking update adds code | Any new command, URL, network call or encoded content forces a manual review | v1 |
| Secrets leaking | Strip secrets from what pieces can see; scan for secret patterns | v1 |
| Licence problems | Record the licence at pin time, keep notices, block licences the user has not allowed | v1 |
| A bad update gets through | Keep the harness in git; roll back; run Prove again after updating | v1 |

Update policy: anything that runs code always needs a person's approval with the diff shown.

Until sandboxing exists, Harnessify never runs a third-party hook or MCP server itself. It installs one only after a person approves each command, and Prove measures text-only pieces.

Limits to state openly:
- Text screening matches patterns, so a clever planted instruction can get through. Approval and diffs are the backstop.
- Reviewing a hook or MCP server does not make it safe: it can do whatever its permissions allow. Sandboxing is the real defence.

## Not in v1

- Several specialties combined in one harness (later). v1 does one specialty per harness.
- Continuous learning that keeps adapting as the user works (v2). v1 reads history once, when asked.
- Our own installer, version records or per-agent format writers.
- Auto-updating when new skills trend, and automatic upstream watching (v2).
- Sandboxed execution of third-party hooks and MCP servers (v2).
- Statecharts for the plan view, and escalation to a bigger model (later).

## Proof that v1 works

- It builds a harness for two different domains: one coding project, and one non-coding project (farming, from DTRW, or finance, from Mizan).
- In at least one Prove run, the measured gain for a piece differs from its advertised claim. That is the thesis, shown live.
- At least one match is explained by something in the person's own history that a dependency scan would miss.

## Kiroween constraints (if this is the entry)

- It must be built using Kiro, in a new public repo with an open-source licence and a committed `.kiro/`.
- The repo must be new (after 2026-10-30). Disclose any pre-existing code that is used: OSA, DTRW and Mizan are prior work.
- Formal verification and the pre-mortem must also be built in the new repo during the window, or be disclosed as prior work.

## Open questions

1. What is the token budget number? (To decide later.)
2. Demo piece: decided on 2026-11-29. Prove measures Caveman on and off, on a real task, and shows the result next to its claim.
3. APM or `npx skills` for the plumbing? Decide after trying both on one skill.
4. How does Prove judge pass or fail on non-coding tasks?
