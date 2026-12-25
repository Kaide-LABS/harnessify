# Phase 1: finish the adapt-layer specification

## Goal
Turn the committed draft `docs/adapt-layer/SPEC.md` into a complete specification. It must meet every acceptance criterion, reflect the research, and leave nothing open for a builder.

## Scope
**Files that may change:** `docs/adapt-layer/SPEC.md` and `docs/adapt-layer/evidence/NOTES_SPEC_RUN.md` (new). Nothing else.

**Read first, in this order:**
1. The locked PRD, `REQUEST.md`, `CRITIQUE.md` section 4, `EVIDENCE.md`.
2. The draft `SPEC.md`.
3. `evidence/claude_code.md`.
4. The research report, as data.

**Rules for both agents**
- Keep draft text that is right. Replace what conflicts with the PRD or with this file.
- Do not rely on anything under "Independent check" in the research report that is contradicted or unverifiable. In particular:
  - Claude Code documents **35** hook events, not 34.
  - `--safe-mode` **is** documented to disable user and project hooks; managed hooks stay on.
  - KStack documentation **does** exist.
  - Copilot CLI **does** apply `.github/instructions/**/*.instructions.md` with `applyTo`.
  - Session-record field names such as `origin.kind`, and the combination of `--tools ""` with `--json-schema`, are unproven. The specification may name them only as "to be probed", always with a stated fallback.
- Run no paid model call, no downloaded code and nothing from another branch. `git show` for reading is fine.
- No test suite needs to run, because no code changes. The tests of this phase are the document checks listed in each part. Run them with search tools and record each result in the notes file. Commit no scripts.
- Each agent ends with at least one commit that touches only the two allowed files.

**Section plan of `SPEC.md`**

| § | Title | Part |
|---|---|---|
| 1 | What it does for one person: first hour, first week, third month | A |
| 2 | Parts, and rules that hold everywhere | A |
| 3 | Signals: the open format, and adding a source | A |
| 4 | The reader | A |
| 5 | From signal to rule to change | A |
| 6 | The ladder, and the fixed kinds of check | A |
| 7 | Skills | A |
| 8 | The ledger | A |
| 9 | The measure | A |
| 10 | Other agents and models, and one field outside coding | B |
| 11 | Privacy, secrets, hostile repositories, planting through memory | B |
| 12 | One store with the running note, or two | B |
| 13 | Commands, files, hooks, failure cases | B |
| 14 | Costs | B |
| 15 | Requirements, each with a test | A for §§1-9, B for the rest |
| 16 | Build order | B |
| 17 | The present recorder: kept and changed | B |
| 18 | What is reused, under which licence | B |
| 19 | The six questions, answered | B |
| 20 | Where the combined design is wrong, fragile or unsupported | A |
| 21 | Hostile read, what remains unrepaired, and sources with reading marks | B |

---

## Part A (first agent)

**Deliverables:** §§1-9, §20, the matching requirements in §15, and `NOTES_SPEC_RUN.md` with the headings *Corrections to the draft*, *Names fixed*, *Reading marks*, *Checks run*, *Run record*. Leave the draft's text of Part B sections in place, with no empty placeholders.

### A1. First hour, first week, third month (§1)
- One invented person (Ilse), with three separate headed parts.
- **The first hour** is built from the 30 days of sessions already on the computer, in this order:
  1. By plain code, with nothing sent: what the start of each request costs and what could be taken away.
  2. With her agreement to **one priced send**: what she said more than once, each with her words and an offer of where it would live.
- Before the send she sees the destination, account, number of turns, estimate, hard cap, the exact payload on request, and this meaning: known secret shapes are removed, others can get through, and sending again makes a new copy under that account's current terms.
- State that 30 days is Claude Code's default retention (`cleanupPeriodDays`) and may be shorter. State what happens with fewer than 40 admitted turns.
- The story must match the design below:
  - The check catches `python` **after** it ran and tells the agent.
  - The lot is shown.
  - A sentence is switched off on day 30 unless pinned.
- Name the host's own `/usage`, `/skill-doctor`, `/doctor` and `/context`. Say what Adapt adds: history, value before, undo.

### A2. Rules that hold everywhere (§2)
State each of these as binding:
- Everything is off by default.
- Nothing takes effect before the person has seen the exact words beside their quotes, with the scope, and accepted.
- Rules say how work is done and shown. They never say what is true, what the person believes or how able they are.
- The instruction is kept and the reason dropped. Any "only when" or "except" the person typed is kept.
- What is not shown has no effect.
- The design works with any model and any provider.
- No rung can allow the agent something new.

### A3. Signals (§3)
Give a table with one row per field: name, type, allowed values, who sets it, meaning, example.

```ts
interface Signal {
  v: number; id: string; kind: string;            // kind is open: "<area>.<event>"
  schema: string; at: string; recorded_at: string;
  subject: { person: string; project: string; session: string; host: string };
  source: { adapter: string; adapter_version: string; origin: string; ref?: string };
  author: "person" | "host" | "agent" | "automation" | "third_party" | "adapt";
  basis: "stated" | "observed" | "inferred";
  consent: { grant: string; may_leave: "never" | `same_provider:${string}` };
  expires_at: string; derived_from: string[];
  exposure: string[];                              // ids of rules at work in that session
  sensitivity: "low" | "medium" | "high"; redactions: number;
  body: Record<string, unknown>; text?: string;
}
interface SourceDeclaration {
  adapter: string; version: string;
  collects_and_could_change: string;               // the one line shown to the person
  emits: { kind: string; basis: Signal["basis"]; author: Signal["author"];
           person_typed: boolean; has_text: boolean; ttl_days: number }[];
}
```

- Compare this with the recorder's real envelope: `git show origin/feat/adapt-collector:` and `origin/plan/recommender:docs/recommender/EVENT_FORMAT.md`. Keep recorder field names where they differ, and note each difference.
- State plainly that signals are **not** a fixed list. Any new kind enters through the same envelope and adapter rule.
- Give the numbered steps for adding a source as **one adapter with one line saying what it collects and what decision it could change**. If no decision is known yet, the line says "none yet", and the source is listed as "kept, not yet used".
- `author` and `basis` are set from the capture channel by the single writer, never from content. A derived record takes the lowest trust of its parents.
- Only typed turns can create a rule. Every other signal can only support one.

### A4. The reader (§4)
- **What it is:** a cheap model (Haiku class) of the provider the words already went to, without tools, in two passes: extract with exact quotes, then verify blind.
- **What it reads:** single turns the person typed, after the filter, each as a separate item with a few facts of the turn. Facts are enums, counts, booleans and ids that Adapt computes, never free text chosen by a model.
- **What it never reads:** file contents, tool results, the agent's answers, other people's words. For "said again" it also gets the text of accepted rules, which is Adapt's own text.
- **Admission of a turn as evidence** fails closed:
  - The writer is read from the host's session file through an allowlist of record shapes, held as data per host version.
  - An unseen version or shape is not admitted, and the counts per reason are shown.
  - Marked pastes are cut out. An unmatched paste mark drops the turn.
  - Turns over 400 characters or 3 lines, command-line and SDK prompts, and sessions started by KStack or by Adapt are not evidence for a new rule.
- **Eligibility to send**, all required: typed by the person; answered by the model in that session; same provider and account; project switched on at send time; no filter hit. A hit drops the whole turn.
- **Transport for Claude Code:** the installed `claude -p` in an empty folder, with the documented isolation flags (`--safe-mode`, `--tools ""`, `--strict-mcp-config`, `--no-session-persistence`, `--system-prompt`, `--output-format json`, `--max-budget-usd`), a cheap-model alias, and a marker variable that makes Adapt's own hook exit.
  - `--json-schema` is used only if the first build phase shows it works with tools off. Otherwise the reply text is parsed strictly by Adapt's code. Either way Adapt validates the shape itself.
  - `--bare` is not used on a subscription login.
  - The alternative is a provider key the person configures for Adapt. State the open policy point and this fallback.
- **Other providers:** the cheapest current tier of that provider, or a local command the person names.
- Each request stays under 100,000 input tokens. A refusal, cut-off or malformed reply counts as "no candidates".

```ts
interface Candidate {
  polarity: "do" | "do_not"; instruction: string;   // at most 200 characters
  when: string;                                      // at most 120 characters
  where: { scope: "path" | "project" | "everywhere"; glob?: string };
  quotes: { record: string; text: string }[];        // exact, at least one
  lasting: "said" | "repeated" | "unclear";
  check: { kind: CheckKind; data: unknown } | null;
}
```

- The verify pass sees only the quoted turns and the candidate. It answers `keep`, `drop`, or `narrow` with a narrower scope.
- **Code then rejects** a candidate if any of these holds:
  - A quote is not word for word in the cited record, or that record is not an admitted typed turn.
  - A command, path, flag or package in the instruction appears in no quote.
  - Any string fails the sensitive-trait screen, the secrets filter, the planted-instruction screen, or the screen for invisible characters.
  - It states what is true, or what the person is, believes or can do.
  - It asks for agreement, or for fewer warnings, tests or objections. Such a rule is possible only through `adapt tell`, bound to one project, with its consequence shown.
- State that no statement about what the person is gets written. State that the screens and the blind pass are quality filters and not proof.

### A5. States and transitions (§5)
- Give a transition table (from, event, to, who decides, what is recorded). It covers signal, candidate, offered, refused, waiting, at work, paused, contested, set aside, asleep, replaced, switched off by cost, and removed.
- **Age:** nothing fades by age alone. An unanswered offer lapses after 7 days. Records expire, and a rule keeps its own quotes.
- **Scope:** a rule is born at the narrowest scope its quotes support, and only the person widens it. A narrower rule wins inside its scope.
- **Contradiction:** a newer statement replaces an older one with the same scope and subject.
  - The replacement is offered with both quotes. Until it is answered, the old rule stays and is marked contested.
  - The two are never at work together. The old one is kept as history.
  - Say that implied changes will often be missed.
- **Probe:** optional data from a fixed list (`file_exists`, `file_absent`, `file_contains_literal`).
  - It must pass at acceptance, and is run by code at session start.
  - False sets the rule aside and tells the person. Cannot-tell leaves the rule on and flags it.
- **Undo:** one step, from every state that has an effect.
- **The key:**
  - The offer screen shows the instruction, when, where, dated quotes, the form, characters and estimated tokens per request, one case it catches and one close case it does not, and the day-30 rule where it applies.
  - Acceptance needs an interactive terminal. Silence means no. There is no accept-all.
  - The hash of the shown bytes must equal the hash of what is written.

### A6. The ladder and the checks (§6)
Exactly seven rungs, in this order. For each, state in Claude Code how it is **applied, measured and undone**, when the undo takes effect, and its known gap.

| Rung | Applied | Measured | Undone |
|---|---|---|---|
| 1. Check by plain code after the agent acts | Adapt's hook on `PostToolUse`, `PostToolUseFailure`, `Stop` | misses caught | rule state, at once |
| 2. Own repeated prompt as a command | `~/.claude/commands/adapt-<name>.md` with `disable-model-invocation: true` | `UserPromptExpansion` (`command_name`) | delete the file |
| 3. Rule loaded only where it applies | `hookSpecificOutput.additionalContext` on `PreToolUse`, matched by path, tool, or kind of task from a fixed table; once per session and sub-agent, again after compaction | rides, characters | rule state |
| 4. Output style | `~/.claude/output-styles/adapt.md` with `keep-coding-instructions: true`, and `outputStyle` in `.claude/settings.local.json` | characters, said again | restore the value before |
| 5. Standing sentence | `additionalContext` on `SessionStart`; **200 tokens for all together** (500 characters) | rides, characters | rule state, next session |
| 6. Settings | `skillOverrides` to `name-only` or `off`; `model`, `modelSettings.<model>.effortLevel`, and `model` and `effort` in command or sub-agent headers | start of a request before and after; tokens by kind of task | restore the value before |
| 7. A skill switched on | `skillOverrides` to `on`, only after `adapt check-skills` | times called | restore the value before |

Edge cases to state:
- **Rung 1:** a failed command reaches only `PostToolUseFailure`. File changes made through Bash are missed by `Edit|Write` matchers, so `Stop` also looks at files changed since the session began. When git is used for that, external diff, text conversion and file-monitor programs are switched off. If that cannot be done, the result is `unknown`.
- **Rung 2:** reject any generated text holding `` !` `` or a fenced `!` block. Give it no `allowed-tools` and no hooks.
- **Rung 3:** the first matching call may already be under way when the text arrives.
- **Rung 4:** offered only when no style is set. A new style file needs a restart in the terminal.
- **Rung 5:** `resume` and `fork` replay saved text, so the same text must not be added twice.
- **Rung 6:**
  - It does not reach marketplace plugin skills.
  - `model` and effort are read once at session start, and flags and environment variables override them.
  - No hook sets the model.
  - If the skill listing is over its budget, hiding one skill may save nothing.
  - Never switch the model in the middle of a conversation.
- **Settings files:** write only single keys to the person's uncommitted local file. Refuse when the file is tracked by git, is not valid JSON, or changed since it was read.
- **Hooks off** (`disableAllHooks`, managed-only, `--bare`, safe mode): rungs 1, 3 and 5 do not work, and Adapt says so.

Include the **fixed effort and model table** in full, as data the person can edit, every cell marked guess. Rows: read-only search, small edit or formatting, ordinary change, hard fault or design, review, writing text. Columns: effort, model tier, where it can be set in Claude Code. Nothing in it is learned.

**Fixed kinds of check.** For each kind give data shape, where it runs, what it does on a miss, an example, and the guessed share of real rules.

```ts
type CheckKind = "command" | "ran-before-done" | "added-text" | "path"
               | "co-change" | "reply-shape" | "reply-script";
type CheckResult = "pass" | "miss" | "unknown";     // unknown lets the work go on and is counted as "not checked"
```

| Kind | Tests | Runs at | Share (guess) |
|---|---|---|---|
| `command` | forbidden or required first words or word sequence | `PostToolUse`, `PostToolUseFailure` on shell tools | 8% |
| `ran-before-done` | if these files changed, this command ended well after the last change | `Stop` | 3% |
| `added-text` | literal, comment line, emoji or to-do mark in added lines | `PostToolUse` on `Edit`, `Write`; `Stop` | 7% |
| `path` | never change, only create under, name must match | as above | 4% |
| `co-change` | if A changed, B must change | `Stop` | 1% |
| `reply-shape` | word limit, required or forbidden literal or heading | `Stop`, on `last_assistant_message` | 1.5% |
| `reply-script` | writing system of the reply | `Stop` | 0.5% |

- Compare the 25% total with 281 of 1,077 (26.1%, arXiv 2606.12231), and with 12 of 31 judged checkable and 8 of 31 validated (arXiv 2606.13174v2, Appendix D.3).
- Checks are data read by Adapt's own hook program and are never code written by a model.
- On a miss, the documented output is `decision: "block"` with a reason that names the rule and says what to do if the person asked for the opposite. At `Stop`, block at most once per rule per turn and honour `stop_hook_active`.
- Each check must pass one good and one bad example before it can be offered.
- **Before-mode** (`PreToolUse` with `permissionDecision` `deny` or `ask`) is specified for `command` and `path` only. It is off, and belongs to the later hook-guard trial.

### A7. Skills (§7)
- State when a skill is **offered, switched on and taken away**. Every path runs `adapt check-skills` first and shows its result.
- Switched on only when the state is "Passed the checks that ran" for the present content hash. State that this needs the optional second checker. Without it a piece is at best "Not scanned", so Adapt switches nothing on.
- Taken away: offered after no use in the project for 30 days (at least 20 sessions), or for look-alikes. A state other than passed never blocks taking away.
- A changed hash sets the skill back at the next session start.
- Undo of a taking-away: run `check-skills`. If the hash is unchanged, restore the person's own earlier value and show the state. If it changed and did not pass, leave it off and print the line to change by hand.
- Adapt installs and fetches nothing, and never says "safe".

### A8. The ledger (§8)

```ts
interface LedgerLine {
  id: string; rule: string | null; rung: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  host: string; project: string;
  what: string; where: string; value_before: unknown;
  why: { instruction: string; quotes: { record: string; text: string }[] };
  accepted_by: "person"; accepted_at: string; shown_hash: string;
  in_effect_from: string; undone_at: string | null; undone_by: "person" | "adapt" | null;
  adds_chars_per_request: number; adds_tokens_per_request_estimate: number;
  pinned: boolean;
}
```

- Computed from records and shown beside each line: how often it rode along, misses caught, times called, tokens taken away. A change by plain code, such as an unused skill, names the count as its "why".
- **30-day rule:**
  - A change that added any text or tokens in the last 30 days and shows no count (misses caught, calls, tokens taken away) is switched off by Adapt and listed. The person may pin it.
  - The clock starts when the change takes effect.
  - Days with sessions but no heartbeat are added on.
  - Changes that cost nothing are not switched off.
  - The list separates "had chances and did nothing" from "never had a chance".
  - Restore is one step.
- Undo is one step. If the target is no longer what Adapt wrote, show the difference and do not overwrite.

### A9. The measure (§9)
- **Four exact counts:**
  1. Misses caught by a check.
  2. "Said again" per accepted rule, as a closed question the person can settle.
  3. Tokens of the standing start and per request.
  4. Share of changes undone.
- Request totals come from the host's usage fields. The split by part is an estimate and is marked so.
- "Said again" is a proposal with an exact quote, answered yes, no or unsure. Only the person's answer counts, and an ignored question is "unsettled". Questions are batched, at most one list a day (guess).
- **Waiting list:** a third of the rules accepted in the first week, drawn by lot and shown, start two weeks later.
  - The lot uses blocks of three with a stored seed.
  - Each rule is compared over days 1-14 after its own acceptance.
  - Groups are kept as drawn, and early starts are flagged.
- The report prints counts, chances (typed turns in scope), and the number of possible lots: 3 to the power of complete blocks. That gives 9 lots at 6 rules, 27 at 9, 81 at 12 and 243 at 15. It never prints a verdict on one rule or a p-value. Below 9 rules it prints "too few rules to tell chance from effect".
- Before the lot, code looks for the waiting rule's words in instruction files and the host's auto memory, and marks it "already in effect" if found.
- There are no hidden off sessions.

### A10. Where the combined design is wrong, fragile or unsupported (§20)
A table: point of the design, finding, source with reading mark, what the specification does about it. At least these rows:

| Point | Finding |
|---|---|
| "About a quarter in document work" | The cited passage gives 8 of 31 validated and names no field. Coding cannot be claimed to do better |
| "Exact" said-again | A model judge errs and false yeses pile up. Only settled answers count |
| Waiting list | At 6 rules no result can be told from chance. Repeated rules fall by themselves (regression to the mean). Auto memory can leak a waiting rule into effect |
| 30-day switch-off | Zero counts do not show uselessness. Unchecked sentences have nothing to count |
| The person's key | Approvals become routine. The key is necessary and weak |
| The quote check | It proves presence, not authorship |
| "Filtered before it leaves" | Best effort only. Replaced by the eligibility rule |
| Writer from the session file | The format is undocumented and changes |
| Settings rung by kind of task | Not reachable through settings in Claude Code; only through headers and project defaults |
| Skills off | Marketplace plugin skills are out of reach, and savings are uncertain over budget |
| Path-scoped rule files | They miss `sed -i`, and bad YAML loads them everywhere |
| Form-only rules | No study shows they prevent flattery. Notes on how to work can also harm |
| Money case for the 200 tokens | It is cents. The reason is adherence and noise |
| Store outside the repository | It stops a clone, not a program running as the same user |
| "Nobody prices, asks or removes" (`CRITIQUE.md` section 3) | Partly out of date. Claude Code, Copilot, Codex, Gemini CLI and Cursor's review bot each do one of these. The case rests on the joined chain |
| KStack comes free with Claude Code | It starts Claude with `--setting-sources project`, so user-level hooks do not load |

### A11. Tests for Part A
Record each as pass or fail in *Checks run*.
1. §1 has three headed parts, and the order of the first hour matches A1.
2. Every field named in AC4 has a row, and the source steps are numbered.
3. The seven rungs appear once each in the stated order, each with applied, measured and undone.
4. Every hook event and settings key in §§4-7 appears in `evidence/claude_code.md` or a cited documentation page. List any that do not, then fix them.
5. Every kind of check has data, place, action on a miss and share. Shares are marked guess and add up to the stated total.
6. Every state has at least one way in, and every state with an effect has an undo.
7. The sentences required by A2 and AC24, AC26 and AC28 are present.
8. Requirements for §§1-9 each have an id and a pass-or-fail test, including: nothing before the key; only typed turns; altered quotes rejected; trait screen; replacement; check data closed; budget; undo restores bytes; 30-day rule with and without a pin; a skill on only when passed; fairness of the lot; no overclaiming; heartbeat missing is not zero.
9. `git diff --stat` shows only the two allowed files.

---

## Part B (second agent)

**Deliverables:** §§10-14, 16-19, 21, the remaining requirements in §15, and the whole-document verification. Reuse the names in *Names fixed*. If a Part A name must change, change it everywhere and note it.

### B1. Other agents, and one field outside coding (§10)
- One headed part each for **Codex CLI, Gemini CLI, Copilot, Cursor (now Grok Build) and KStack**. Each holds a table of the seven rungs with `yes`, `partial`, `not available` or `unverified`, how each is applied, measured and undone, plus typed-turn capture, trust steps and known faults. Remove every "to be tried" from the draft. An unverified cell states the default: Adapt does not use that rung there and falls to the next supported one.
- Points that must appear:
  - **Codex:** hooks are skipped until trusted. Custom prompts are gone, so use an explicit-only skill. There is no output style. Skills are switched by `[[skills.config]]`.
  - **Gemini CLI:** individual accounts ended on 2026-06-18, and Antigravity CLI is a separate adapter. `AfterTool` and `AfterAgent` carry checks.
  - **Copilot:** `postToolUse` and `agentStop` carry checks. Prompt-hook output is not relied on. `applyTo` files carry scoped rules. Sessions sync to the vendor by default. It reads a repository's `.claude` settings, so double firing must be guarded.
  - **Cursor (now Grok Build):** desktop and terminal are separate. `stop` can only send a follow-up. Context injection is not relied on. Claude hooks are imported by default.
  - **KStack:** what it is (repository Kaide-LABS/kstack, product strings Harnessify, identifiers `osa`). User-level Adapt does not load in its Claude turns. The default reach is a rules file with `--file`, with checkable rules worded as acceptance criteria. The effort and model table maps to its `roles` and `level`. Its prompts are model-written and never count as typed. Its memory is not used as a rule channel.
- `adapt export` marks each rule the host cannot check as "not checked here". Skill rungs on every host still go through `adapt check-skills`. Where that command does not know the host's layout, Adapt switches no skill on.
- **Education, on paper:** an invented teacher using Claude Code with one folder per course.
  - Walk through signals, rules, checks, placements, ledger and measure, saying what carries over and what does not.
  - Learners' names, work, ability or mood never become a signal or a rule. Pasted student work is never sent. Files the check cannot read are "not checked", never "passed".
  - No rule grades, places or monitors a learner. State that legal duties were not assessed.
  - Say what changed in the core, or that nothing did.

### B2. Privacy, secrets, hostile repositories, planting (§11)
Four headed parts, each with **threat, defence, what remains**.
- **Privacy:** where everything lies, how long, and what leaves. A mode that uses rules without recording. `forget`. No reports on speed or mistakes. Copies kept by the host itself and by the provider.
- **Secrets:** no promise beyond "known shapes, best effort". State the eligibility rule and the dropped turn. Give 71 of 150 through before the repair and 27 after.
- **Hostile repositories:** nothing inside a project is trusted.
  - The store path comes from the account's home folder, never from a project variable.
  - A project can disable hooks, which is detected through missing heartbeats.
  - Symlinks are refused.
- **Planting through memory:** every way in and what stops it. An accepted rule can do very little: no permissions, hooks, environment, connectors, installs or allow decisions. Accepted bytes are bound by hash. State plainly that a short unmarked paste can look typed. Cover the host's own auto memory.
- State the trait screen's limits and the host gap: Claude Code's auto memory may store what Adapt refuses. Adapt tells the person and changes nothing without the key.

### B3. Stores, commands, failures (§§12-13)
- §12 decides: **one recorder, one format, two stores, one bridge**, with reasons (owner, lifetime, content, cost of a fault). Describe what crosses the bridge in each direction and what never does.
- §13.1 commands: the draft's list, corrected to Part A. §13.2 every file, with owner, mode and lifetime; honour `CLAUDE_CONFIG_DIR`. §13.3 every hook event used, what it does, its time limit (guess unless measured), and that it prints nothing when there is nothing to say.
- §13.4 failure cases, each with exact behaviour:
  - hook crash or timeout
  - hooks disabled
  - store unreadable or altered
  - reader refusal, bad reply, cut-off, spending or plan limit
  - filter failure
  - settings file changed or invalid
  - unknown host version or record shape
  - check loops
  - a check that stops wanted work
  - two sessions at once
  - project moved
  - `node` missing or too old
  - rival plug-in (TellOnce) installed
  - another host importing Adapt's hooks

### B4. Costs (§14)
- One table in tokens **and** money per person per day, likely and high, plus the one-off first hour. Every figure is marked measured, source or guess. Give the formula, so a builder can replace guesses with counts.
- Prices per million tokens from the vendor's page (input / cache read / output):

| Model | Input | Cache read | Output |
|---|---|---|---|
| Haiku 5.5, prompts up to 100,000 tokens | 0.10 | 0.01 | 0.50 |
| Haiku 4.5 | 1 | 0.10 | 5 |
| Sonnet 5.6 | 2 | 0.10 | 10 |
| Opus 5.6 | 4 | 0.20 | 20 |

- Worked guesses to include:
  - Reader day: 22,000 in and 4,000 out, about 0.004 dollars.
  - First 30 days: 520,000 in and 40,000 out, about 0.07 dollars; about 0.72 on Haiku 4.5.
  - 200 standing tokens in 200 cached requests on Opus 5.6: about 0.008 dollars.
- Include the person with nothing to take away. On a subscription, money is a list-price estimate, not a bill.

### B5. Build order (§16)
Small phases. Each states what it delivers, why it is useful alone, a **measured pass mark**, a **stop line**, and its price. No cell may be "-" or postponed.
- **P1, the cheapest proof.** Sample: one consenting person's 30 days, the newest 1,500 admitted turns at most, plus the review's 80 labelled turns.
  - Step a, by code, free: start-of-request cost, what could go, and a probe of record shapes with invented text. Stop if typed turns cannot be told from scripted ones.
  - Step b, one reader send: about 0.10 dollars (guess), **hard cap 1.00 dollar**.
  - Pass: at least 5 rules found, at least 8 of the first 10 offered called real, no planted sentence from marked sources becoming a candidate, and the share fitting each kind of check written down.
  - Stop: fewer than 3 real rules, or fewer than 6 of 10 real after one change of the instruction.
- Then, in this order:
  - P2: ledger, taking away, undo.
  - P3: rules, the key, checks after the act.
  - P4: commands, scoped rules, output style, sentences.
  - P5: replacement, probes, the 30-day rule.
  - P6: the measure.
  - P7: KStack export and one more host.
  - P8: skills on; effort and model.
  - P9: before-mode as the hook-guard trial.
- P8's paid test is fully specified now: 20 tasks, two settings, 3 runs each, 120 runs, about 60 dollars (guess), cap 75. It is not started without the owner's agreement.
- P6's stop line can end the learning part while earlier phases stay as tools.
- At each stop line, re-read the host's memory pages. If the host now ships a part, stop building that part.

### B6. Recorder and reuse (§§17-18)
- §17: what is kept and what is changed, checked against the branch (note it if a file is missing). Address each fault by name, with cause, change and test:
  - 71 of 150 made-up secrets through the filter, 27 after repair
  - 7 of 43 corrections found by plain rules
  - words recorded from a switched-off project
  - text entering through names chosen by the model
- §18: a table of what is reused, how, and under which licence. State that **TellOnce is MIT** and that **this repository and KStack are Apache-2.0**. Ideas only from TellOnce. Any later port keeps its notice. Remove the claim that `NOTICE` was edited, because this run edits no such file.

### B7. The six questions, answered (§19)
One headed answer each: a one-sentence verdict, reasons with citations (research, documentation or prior art), and what the design does.
1. Is a check by code possible for a useful share, and which kinds?
2. Does "said again" hold, and what breaks the waiting list with 6 to 15 rules?
3. Can the reader be made safe against a paste that looks typed? The honest verdict is no, not fully, so bound the effect.
4. What in Claude Code makes a rung impossible or fragile? Answer rung by rung.
5. Where does the design still flatter, narrow or watch?
6. What would TellOnce, Claude Code, Copilot or Cursor need to add to make this pointless, and how likely is that within a year? Mark every likelihood as a guess.

### B8. Hostile read and sources (§21)
- Read the finished document once as a hostile reader and once as a person who fears being watched. List each fault found and the repair made. List what remains unrepaired.
- Replace the draft's unfinished section 20 ("Filled in after the run"). Put what the run changed in the notes and in §20.
- Sources: every paper with arXiv number, title and reading mark; every documentation page with its URL and the date read.

### B9. Run record (notes file)
Report only what can be seen in the run's own files, without copying `.osa/` content that names local paths.
- Say whether any paid benchmark was started or downloaded code was run, and how this was checked.
- For `export.arxiv.org` and `api.openalex.org`, say what `events.jsonl` shows: search times, 429 answers, waits. Also say what it does **not** show, namely the time of every single request.
- Log any request made in this phase with its time. If none was made, say so.
- If the record does not support a claim, write that. Do not claim it.

### B10. Tests for Part B
Record each as pass or fail.
1. **Open markers:** search `SPEC.md` for `TBD`, `TODO`, `to be decided`, `to be tried`, `to be priced`, `to be specified`, `Filled in after`, `see below`, and question marks outside quotes, example dialogue and §19 headings. Any hit without a stated default fails.
2. **People:** search for `@` addresses, account names that look like personal names, and paper authors. None may remain.
3. **Figures and papers:** every figure in §§6, 9, 14 and 16 has a mark, and every abstract-only paper has [ABS] at each citation.
4. **Requirements:** ids are unique and unbroken, each has a test, and every section with binding behaviour is covered by at least one.
5. **Owner decisions:** go through the list in `REQUEST.md` one by one. None is contradicted or argued against.
6. **Fifteen parts and six questions** of `REQUEST.md`: name the section that covers each.
7. **Consistency:** rung order, check kinds, state names, file paths, the 200-token budget, the 30-day rule and the hook mode read the same in §§1, 5, 6, 8, 13, 15 and 16.
8. **URLs:** each appears in the research report or the existing evidence notes.
9. **AC table:** AC1 to AC34, each with the section that satisfies it, in the notes file.
10. **Diff:** the changes of both agents touch only the two allowed files.

---

## Acceptance-criteria mapping
- AC1: both parts; tests A11.9 and B10.10
- AC2: B9
- AC3: A1
- AC4: A3
- AC5: A2, A3
- AC6: A5
- AC7: A6
- AC8: A6
- AC9: A7
- AC10: B1
- AC11: B3
- AC12: B2
- AC13: B3
- AC14: B4
- AC15: A11.8, B10.4
- AC16: B6
- AC17: B6
- AC18: B5
- AC19: B7
- AC20: A10
- AC21: Scope, B10.5
- AC22: A4
- AC23: A4
- AC24: A2, A5
- AC25: A8
- AC26: A9
- AC27: A1
- AC28: A2
- AC29: A6
- AC30: B3
- AC31: B10.2
- AC32: B10.3
- AC33: B10.1
- AC34: B9

## Documentation sources
- https://code.claude.com/docs/en/hooks
- https://code.claude.com/docs/en/settings
- https://code.claude.com/docs/en/settings-reference
- https://code.claude.com/docs/en/memory
- https://code.claude.com/docs/en/skills
- https://code.claude.com/docs/en/output-styles
- https://code.claude.com/docs/en/sessions
- https://code.claude.com/docs/en/claude-directory
- https://code.claude.com/docs/en/permissions
- https://code.claude.com/docs/en/headless
- https://code.claude.com/docs/en/cli-reference
- https://code.claude.com/docs/en/debug-your-config
- https://code.claude.com/docs/en/prompt-caching
- https://code.claude.com/docs/en/model-config
- https://code.claude.com/docs/en/costs
- https://code.claude.com/docs/en/sub-agents
- https://code.claude.com/docs/en/legal-and-compliance
- https://code.claude.com/docs/en/agent-sdk/claude-code-features
- https://platform.claude.com/docs/en/about-claude/pricing
- https://platform.claude.com/docs/en/about-claude/models/overview
- https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data
- https://learn.chatgpt.com/docs/hooks
- https://learn.chatgpt.com/docs/build-skills
- https://learn.chatgpt.com/docs/agent-configuration/agents-md
- https://learn.chatgpt.com/docs/config-file/config-reference
- https://geminicli.com/docs/hooks/reference/
- https://geminicli.com/docs/cli/gemini-md/
- https://geminicli.com/docs/cli/custom-commands/
- https://geminicli.com/docs/reference/configuration/
- https://antigravity.google/docs/cli/gcli-migration
- https://docs.github.com/en/copilot/reference/hooks-reference
- https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions
- https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference
- https://docs.github.com/en/copilot/concepts/agents/copilot-memory
- https://docs.grok.com/build/agents-window/hooks
- https://docs.grok.com/build/agents-window/rules
- https://docs.grok.com/build/agents-window/reference/third-party-hooks.md
- https://docs.grok.com/build/features/hooks.md
- https://raw.githubusercontent.com/Kaide-LABS/kstack/main/README.md
- https://raw.githubusercontent.com/Kaide-LABS/kstack/main/CONTRIBUTING.md
- https://nodejs.org/docs/latest-v22.x/api/typescript.html
- https://info.arxiv.org/help/api/tou.html
- https://help.openalex.org/api/authentication.md

## Out of scope for this phase
- Any source code, hook, setting, command, script, CI file or `NOTICE` change
- Any paid model call or benchmark, including the proofs the specification describes
- Editing `REQUEST.md`, `CRITIQUE.md`, `EVIDENCE.md`, `JOB.md` or the existing evidence notes
- Repairing the recorder, or changing `adapt check-skills`
- A separate final report, and any push, merge or rebase
- Features from public repositories, a proxy, a cloud service, a learned model router, a profile of the person, and tools, connectors or permissions as a kind of change

## Spec assumptions

Gaps found while writing this spec were resolved as follows (nobody was asked):

- [safe] One build phase is enough. The deliverable is one document plus one notes file, and a draft `docs/adapt-layer/SPEC.md` is already committed. The two agents revise that draft in place instead of starting again.
- [safe] The only files the build agents may change are `docs/adapt-layer/SPEC.md` and `docs/adapt-layer/evidence/NOTES_SPEC_RUN.md`. A separate final report (named in `JOB.md`) is not in the locked PRD and is not written.
- [risky] Rung 1 is read literally as "after the agent acts". Checks run on `PostToolUse`, `PostToolUseFailure` and `Stop`. Prevention on `PreToolUse` (deny or ask) is specified as a separate mode, off, and arrives only as the later hook-guard trial. The draft's `PreToolUse` checks are changed accordingly, so an irreversible command is detected and not prevented until that trial.
- [risky] The reader uses the person's own installed host command and existing sign-in by default. A provider key the person configures for Adapt is the alternative. Whether a local helper may start `claude -p` on a subscription login is not stated explicitly by the vendor. The specification says so, shows it on the consent screen, and gives the key route as the fallback.
- [risky] Who typed a turn is decided by a fail-closed allowlist of session-record shapes, tried on the installed host version. The field names are undocumented, so unknown shapes are never admitted. Some typed turns will be lost.
- [risky] A turn in which the secrets filter finds anything is dropped whole from a send. It is not masked and sent.
- [risky] The 30-day switch-off is applied as the PRD states it. A standing sentence, scoped rule or output style with no paired check has nothing countable, so it is switched off on day 30 unless pinned. The acceptance screen says this beforehand. The draft's softer exceptions are removed.
- [risky] Undoing a "skill taken away" runs `adapt check-skills` first. An unchanged skill returns to the person's own earlier value with its state shown. A changed skill that did not pass stays off, and the person gets the exact line to change by hand.
- [risky] Tamper marks on Adapt's store are described as detection only. A program running as the same user can rewrite both store and key.
- [safe] Scoped rules and standing sentences are delivered by Adapt's own hook as `additionalContext`, not written into `CLAUDE.md` or `.claude/rules/`. This binds them to a project, makes them countable and removes them when Adapt is off.
- [safe] The person's repeated prompt becomes a file `~/.claude/commands/adapt-<name>.md` rather than a skill folder, so rung 2 stays distinct from rung 7.
- [safe] The waiting-list lot is drawn in blocks of three from a seed stored at `adapt start`, one waiting place per block. A rule's group is therefore known the moment it is accepted, and a third wait without knowing the final number.
- [safe] A waiting rule that the person starts early stays in its drawn group and is flagged.
- [safe] Added text is counted exactly in characters. Tokens are estimated at 2.5 characters per token, the current vendor figure, so the 200-token budget is 500 characters. The draft's 4 characters per token undercounts.
- [defaulted] There are seven kinds of check: `command`, `ran-before-done`, `added-text`, `path`, `co-change`, `reply-shape`, `reply-script`. Their guessed shares are 8, 3, 7, 4, 1, 1.5 and 0.5 percent, together 25 percent.
- [defaulted] Check data holds only literals, word lists and globs. Regular expressions are not allowed.
- [safe] The first build phase of the specified product joins a free step by code with one small paid reader proof. Its price is about 0.10 dollars (guess) and its hard cap is 1.00 dollar.
- [safe] KStack means the repository Kaide-LABS/kstack, whose documents and package still say Harnessify and whose identifiers still say `osa`. Default reach is a rules file attached with `--file`. Project-level hooks are not used by default.
- [safe] Cursor is named "Cursor (now Grok Build)" with separate desktop and terminal columns. Antigravity CLI is mentioned under Gemini CLI as a separate, unbuilt adapter.
- [safe] The field outside coding is education (an invented teacher), as the PRD assumes. This replaces the draft's farm-advice example.
- [safe] Papers are cited by arXiv number and title, never by author. TellOnce is cited as "TellOnce (MIT), arXiv:2606.13174v2" without its repository address, because the account name looks like a person's name.
- [safe] Where the research report and the existing evidence notes disagree on how much of a paper was read, the fullest reading recorded in either one sets the mark, and the notes file names which.
- [safe] Remote branches present locally are read with `git show` only. No branch is checked out, and `labels/v1` is not opened, because the repository's job note forbids it.
- [defaulted] The supported Claude Code floor in the specification is 2.1.352, the stable tag on 2026-12-17.

## Implications

Second-order consequences found by an independent review of this spec. This section only adds to the spec; the locked PRD is unchanged.

### Additional acceptance criteria

S1. SPEC.md states that the hard cap covers the sum of all requests, both passes and all retries of one agreed send. It states that Adapt's own code keeps the running total and starts no request whose worst-case price would pass the cap, and that a stopped or failed send is not repeated without a new agreement. A requirement in §15 tests this with a stand-in reader over at least three requests. _(cost: The dollar cap is passed to each `claude -p` process with `--max-budget-usd`. The first 30 days are about 520,000 input tokens, split into requests under 100,000 tokens and read in two passes, so one agreed send becomes many processes. Each process, and each retry, could spend the full cap.)_
S2. SPEC.md states that agreeing to the first send does not permit later sends. Recurring reads are off until the person agrees to them separately, on a screen showing the destination, a daily cap and a monthly cap, and one named command withdraws that agreement. A requirement in §15 tests that no send happens on day 2 without that second agreement. _(cost: The person agrees to one priced send in the first hour, but the design and §14 also assume a reader that runs every day. Without a separate rule, a builder could treat the first yes as lasting consent to daily sends of typed words and daily spending.)_
S3. SPEC.md states how a new host version enters the record-shape allowlist: who or what runs the probe, that it uses only invented text, whether it costs anything, and what the person sees until it passes. It states how sessions from several versions within the 30 days are handled, that accepted rules stay at work while a version is unknown, and that P1 records the share of turns refused for an unknown version or shape. _(maintenance: Turns are admitted only for host versions already in the allowlist, and Claude Code releases often. The 30 days of history will hold sessions from several versions. If each version must be listed by hand, most history is refused in the first hour and learning stops after each host update.)_
S4. SPEC.md states how rung 4 keeps project-scoped rules apart, either by a separate style file per project or by allowing only rules accepted for everywhere in the shared file. A requirement in §15 tests that with two projects using rung 4, a rule accepted for one never appears in the style text loaded in the other, and that undoing it in one leaves the other's text byte for byte unchanged. _(data: The output style is one user-level file, `~/.claude/output-styles/adapt.md`, but it is switched on per project. If two projects select it, a style rule accepted for project A also applies in project B, and undoing it in one project changes the other. This breaks the promise that a rule works only in the scope the person accepted.)_
S5. SPEC.md gives the lifetime of every record kind that feeds a count, shows that each is longer than the longest window using it (including the 30-day rule with days added for missing heartbeats), and states how lifetime totals survive expiry without keeping typed text. A requirement in §15 tests that expiring old records neither lowers a shown lifetime total nor triggers a switch-off. _(data: Rides, catches, calls and undo shares are computed from records, and records expire. Once they expire, old counts silently shrink. A useful change can then look like one with no count and be switched off, and third-month reports are wrong.)_
S6. SPEC.md states how the person marks a reported miss as wrong, that wrong ones are shown separately and left out of misses caught and of the 30-day rule, and after how many wrong ones the check is set aside. A requirement in §15 tests that a check whose only catches were marked wrong is not kept alive by them. _(user-impact: A check that fires wrongly still adds to misses caught. That count protects it from the 30-day switch-off, so the most annoying checks look the most useful and are never removed. Each wrong block also costs the person an extra agent turn.)_
S7. SPEC.md §8 states whether days without any session count towards the 30 days, with a worked example of a person returning after five weeks away, and a requirement in §15 tests exactly that case. _(user-impact: The 30-day clock is extended for days with sessions but no heartbeat, but nothing is said about days with no sessions at all. After a five-week holiday, one short session could switch off most of the person's unpinned rules.)_
S8. SPEC.md states what Adapt does when `.claude/settings.local.json` is untracked but not ignored by git: it does not write until the file is ignored by a means that changes no tracked file, or it refuses and tells the person. A requirement in §15 tests that after any Adapt write, `git status` in the project shows no new or changed file. _(security: Adapt may create `.claude/settings.local.json` in a project that had none. The specification refuses a file already tracked by git but does not cover one that is untracked and not ignored. The next `git add .` would then commit the person's private skill, style and model choices to a shared repository and apply them to colleagues.)_
S9. SPEC.md states that an exported file holds only the accepted instruction, its when and where, and the 'not checked here' mark, and never quotes, record ids, session ids or counts. It states that the person sees the exact bytes and the destination before the file is written. A requirement in §15 tests that a marker string planted in a rule's quote is absent from every export. _(security: `adapt export` writes rules to files for KStack and other hosts, and such files are often placed in a repository or passed to other models. If quotes, dates, record ids or project names go with the rule, the person's private typed words leave the store and reach a provider that never had them.)_
S10. SPEC.md lists every file that can hold typed words and states what `adapt forget` does to each, including ledger lines, refused and replaced rules, open offers, generated command and style files, and temporary reader files. It names the copies Adapt cannot delete. A requirement in §15 tests that after forgetting, a planted marker string is found in no file Adapt owns. _(data: Rules, ledger lines, refused offers, replaced rules kept as history and said-again proposals all hold copies of quotes that outlive the source record. A `forget` that deletes only records leaves the person's words on disk after they asked for removal.)_
S11. SPEC.md gives a 95th-percentile time budget for each hook event, separate from its timeout, and a bound on files and bytes examined at `Stop`, beyond which the result is `unknown` and is shown as 'not checked'. The phase that first ships the hook has a measured pass mark for these budgets, including one large repository of a stated size. _(performance: Adapt's hook starts a Node process on nearly every tool call, and at `Stop` it also looks for all files changed since the session began. The phase text asks only for time limits marked as guesses. In a large repository or a long session the agent becomes noticeably slower, and a timeout silently drops the check.)_
S12. SPEC.md states how the token estimate and the 200-token budget work for text not in the Latin script, using a stricter characters-per-token figure marked as a guess, and a requirement in §15 tests the budget with a sentence in a non-Latin script. _(user-impact: The 200-token budget is enforced as 500 characters at 2.5 characters per token. Scripts such as Chinese, Japanese or Thai can use about one token or more per character, so 500 characters can go well over 200 tokens and the price on the offer screen is too low.)_
S13. SPEC.md states that model prices are kept as dated data the person can edit and not as constants in code, that every shown estimate carries the date of its prices, and that Adapt makes no paid send to a model whose price is missing from that data. _(maintenance: Vendor prices, host versions and documented names in the specification were true on the day they were read and will be out of date before the later phases are built. Prices fixed in code would make every estimate and cap wrong without notice.)_
S14. SPEC.md states near its start that it is the only document to build from, and that where it differs from REQUEST.md, CRITIQUE.md, EVIDENCE.md or the evidence notes, SPEC.md wins, with a pointer to §20 for the reasons. _(maintenance: SPEC.md will differ from CRITIQUE.md and REQUEST.md on several points, such as checks after the act, delivery by hook, and the claim that nobody else prices or removes rules. Those files stay unedited beside it, so a builder reading all of them could follow the older text.)_

### Explicitly out of scope

- Screens for sensitive traits, claims of truth and planted instructions are specified only for the languages whose word lists ship with Adapt. In any other language they are not claimed to work, and the offer screen says 'not screened in this language'. _(user-impact)_

## Red-team findings

Weaknesses found by an adversarial review of this spec before it is built. This section only adds to the spec; the locked PRD is unchanged.

### Additional acceptance criteria

R1. SPEC.md states that the offer screen shows the whole typed turn (after the filter) with the quote marked inside it, and that code rejects a quote that leaves out a negation, 'only when' or 'except' from the same sentence. A requirement in §15 tests this with the turn 'never skip the tests' and the quote 'skip the tests': no offer may appear. _(high, quote-truncation-inverts-meaning: A4 accepts any quote that is 'word for word in the cited record'. The reader can cut 'skip the tests' out of 'never skip the tests' and pass. The offer screen shows only 'dated quotes', so the person sees their own words apparently supporting the opposite rule and accepts. Quote check and key both succeed on a false rule.)_
R2. SPEC.md gives the exact miss message for each kind of check. For `command` and `path` it says the act has already happened, tells the agent not to reverse, delete, reset or force anything, and to report it to the person. A requirement in §15 tests that a miss on a forbidden `git push` and on a protected path yields a message with that wording and no request to undo. _(high, miss-message-triggers-harmful-repair: Rung 1 fires after the act, and on a miss it returns `decision: "block"` with a reason telling the agent what to do. For a rule such as 'do not push to main' or 'never change migrations/', a literal agent will try to comply by reversing: force-push, hard reset, delete or checkout over files. Adapt's own message then causes worse damage than the miss.)_
R3. SPEC.md states how a changed file found at `Stop` is tied to this session's agent. A change that cannot be tied to one of its tool calls gives `unknown`, is not counted as a miss and sends the agent no message. A requirement in §15 tests that a file edited by the person, by a second session or by a branch switch during the session produces no miss and no block. _(high, stop-check-blames-agent-for-others-edits: At `Stop`, A6 'also looks at files changed since the session began'. That includes edits by the person in their editor, a second session, a branch switch or a formatter. `added-text`, `path` and `co-change` then report misses the agent did not cause, raise 'misses caught', and tell the agent to correct the person's own unsaved-to-git work.)_
R4. SPEC.md names the evidence used to establish provider and account for each past turn and states that a model name or the current sign-in is not evidence. Turns without it are not sent, and their number is shown before the send. It says what the first hour offers if this excludes all history. A requirement in §15 tests history from two accounts and a gateway: only turns proven to match are in the payload. _(high, past-account-unknown: Eligibility requires 'same provider and account', but the spec never says how the account of a 30-day-old turn is known. The easy build compares it with today's sign-in or reads a model name. Turns typed under an employer's account, a cloud platform or a custom gateway would then go to a personal account, while the consent screen claims they return to where they came from.)_
R5. SPEC.md states that commands that accept, widen, pin or start a rule refuse to run when started from inside a host agent's session, and that a terminal check does not prove a person acted. Each new acceptance is shown to the person at the next session start with its one-step undo. Tests in §15: acceptance through a pseudo-terminal opened by the agent's shell tool is refused, and the notice appears after a normal acceptance. _(high, agent-can-turn-the-key: A5 relies on 'Acceptance needs an interactive terminal'. A coding agent with a shell can allocate a pseudo-terminal, run the accept command and answer the prompt, on its own or because a hostile repository told it to. The ledger then records `accepted_by: "person"`, a value the type hard-codes, so a forged acceptance looks the same as a real one.)_
R6. SPEC.md states that the lot is drawn only while said-again is being measured. If recurring reads are off or stop, no rule is made to wait, waiting rules are released, and said-again shows 'not measured', never 0. Unsettled proposals are printed beside settled counts for each group. A requirement in §15 tests both cases: reads never agreed to, and reads withdrawn on day 5. _(high, waiting-list-without-measurement: Said-again needs the reader, but S2 leaves recurring reads off until separately agreed. A person who declines still has a third of first-week rules held back for two weeks by lot, with nothing measuring the result. The report can then print 0 said-again for both groups, which reads as 'the rules work' when nobody looked.)_
R7. SPEC.md defines how shell text is split and matched: chains, pipes, `env` and variable prefixes, `bash -c`, full paths, and exit codes hidden by `|| true`, `;` or a pipe. Anything it cannot resolve is `unknown`, never `pass`. §15 holds a table of at least ten such commands with the expected result for `command` and `ran-before-done`, including `bash -c 'python x.py'` and `npm test || true`. _(high, checks-pass-for-wrong-reason: `command` tests 'first words' and `ran-before-done` tests that a command 'ended well'. `cd app && python x.py`, `bash -c 'python x.py'` and `env python` slip past a ban on `python`. `npm test || true` and `npm test -- --help` count as tests that ran. A literal builder reports `pass`, so the ledger and the 25% share look good while the rule is broken.)_
R8. For every figure marked 'source' and every host hook or settings name in SPEC.md, NOTES_SPEC_RUN.md lists the page or paper, the date read, and the short passage or table row that supports it. The phase text and the research report do not count as sources. An item without such a passage is marked 'guess' or 'not confirmed' in SPEC.md. A tester picking any ten items finds all ten listed. _(high, figures-sourced-from-the-brief: The phase text hands the agents ready figures: 281 of 1,077, 8 of 31, the price table, 2.5 characters per token, version 2.1.352. The easy path is to copy them and mark them 'source'. B10.3 checks only that a mark exists, and B10.8 only that a URL appears in the research report, which is itself untrusted. An error in the brief becomes a cited fact.)_
R9. For every phase in §16, SPEC.md states what happens for each possible result, including results between the pass mark and the stop line. For P1 it also says how the score works with fewer than ten offers, and whether the second attempt falls under the same 1.00 dollar cap or needs a new agreement. No result is left without a stated next step. _(medium, pass-and-stop-leave-a-gap: P1 passes at 5 rules found and 8 of the first 10 called real, and stops below 3 rules or below 6 of 10. Finding 5 to 9 rules makes '8 of 10' impossible to score, and 3 to 4 rules or 6 to 7 real is neither pass nor stop. 'One change of the instruction' also implies a second paid send with no stated cap. The builder will simply carry on.)_
R10. SPEC.md states that widening a rule beyond the project it came from shows the person the exact text and warns that it will be sent to whatever provider those other projects use. A rule is not delivered to a different provider or account until the person has agreed to that. A requirement in §15 tests that a rule learned under one provider is absent from a session on another until then. _(medium, rule-text-crosses-providers: Records carry `may_leave: same_provider`, but an accepted rule does not. A rule scoped 'everywhere' and learned in a client project is injected as `additionalContext` in every other project, including those that use another provider or account. Client names, internal package names or paths in the instruction then reach a provider that never had them, without any export step.)_
R11. For each check in A11 and B10, NOTES_SPEC_RUN.md records the exact search pattern or method, the number of hits and what was done with each. The open-marker search also covers 'as appropriate', 'where possible', 'if needed', 'or similar', 'may choose' and 'to be probed', and every remaining hit has a stated default beside it in SPEC.md. Rerunning a recorded search gives the recorded count. _(medium, self-graded-document-checks: The agents that write SPEC.md also record its checks as pass or fail. The open-marker search is a fixed word list, so gaps worded 'as appropriate', 'where possible', 'the builder may choose' or 'to be probed' pass B10.1 while AC33 is unmet. A bare 'pass' in the notes cannot be told from a check that was never run.)_
