# Adapt layer: design of the foundation

Written 2026-12-24. Status: design only. No product code was written, and no model or paid API was called. "Adapt" is a working name.

**Updated 2026-12-24 with the owner's decisions.** Four of the open decisions in Part 2 are now settled: personal data is processed where it lives, not on our cloud (decision 1); Adapt accepts any signal in any form, and sources are switched on one at a time (decision 2); Claude Code is the first host, then KStack (decision 3); building features from public repositories is parked (decision 8). The other decisions are still open. Two additions the owner asked for after these decisions, a checker for skills and a filter for sensitive data, are designed in [`ADAPT_SAFETY_DESIGN.md`](ADAPT_SAFETY_DESIGN.md), which also says how they change the build order (its Part C).

Two annexes hold the long tables: [`recommender/SIGNALS.md`](recommender/SIGNALS.md) (the signal catalogue) and [`recommender/EVENT_FORMAT.md`](recommender/EVENT_FORMAT.md) (the one format for all signals, with examples). Every person in the examples is invented. Every figure marked *guess* is a guess.

---

# Part 1. One page in plain words

**What it is.** Adapt is a small layer that sits beside an AI tool. It watches how one person works, builds a picture of that person which they can read and correct, and then changes the tool to suit them: first its standing instructions, later its settings, skills, tools and choice of model. Every change is shown with its reasons, can be undone with one action, and is tested by switching it on and off to see whether it really helps.

**What it is not.** It does not show tips. It does not change anything silently. And for one person it is not a "recommender" in the Netflix sense: that needs thousands of users. On day one it is a careful reader of one person's own evidence. The crowd comes later, if the single-person version proves itself.

**One invented person's first week.** Mara is a data analyst who writes Python scripts with an AI coding tool.

- **Monday.** She installs Adapt, answers five questions (what she does, what she wants from the tool) and picks one project it may watch. It tells her what it will record and what it never will. Nothing changes.
- **Tuesday and Wednesday.** She works as usual. Adapt records, on her own computer, what she asks for, when she stops the assistant, and which of its edits she throws away.
- **Thursday morning.** One message as she starts work: *"In 4 of your last 9 sessions you told the assistant to leave out comments and explanations. Make that a standing instruction for this project?"* with the four requests listed. She changes the wording and says yes.
- **Friday.** Nothing. Adapt had two weak ideas and kept quiet.
- **Saturday.** *"The assistant ran `python` and failed five times this week; this project uses `uv run`. Add an instruction?"* Yes.
- **Sunday.** She opens the page "What Adapt thinks of me". Three columns: what she told it, what it saw, what it guesses. One guess is wrong ("prefers pandas to SQL"). She marks it wrong; it is gone, and the page shows that nothing depended on it.
- **The weekly note:** two changes active, and an honest line: *"Too early to say whether they help. I am leaving them off in one session in four to find out."*

**What is strong in the idea.** The evidence is the person's own, so day one works without other users. The safest kind of change, a standing instruction, already covers the commonest annoyance. And the tools Adapt would sit beside now expose what is needed: Claude Code's documentation, read for this job, describes a live feed of prompts, tool calls and interruptions, and a clean way to add text per session.

**What is weak.** Four things.

1. **The tools are building this themselves.** Claude Code already keeps an automatic memory of "your role, expertise, and working preferences" and of corrections. Adapt must beat that, not beat nothing. The proof is designed to measure exactly this.
2. **One person produces little data.** In one month, one person's data can confirm only a large effect, about 40% or more. An effect of a quarter takes about three months, or three people (*guess*, worked out in section 7).
3. **"Every signal" is the right architecture and the wrong first build.** Each new source adds privacy risk, attack surface and noise. The format here accepts any source. The first build uses few.
4. **The far end of the idea** (find features in public repositories and build them in) is the riskiest part and the least needed. The owner has parked it.

**What the owner decided on 2026-12-24.**

- **Where personal data is processed:** where it lives, not on our cloud. The record and the profile stay where the person's data already is (their computer, or the web app's own server), and only filtered extracts go to the model provider the person already uses. Reasons in decision 1.
- **Hosts:** Claude Code first, KStack second. Harnessify is a tool Adapt uses and not a host: KStack has too few runs per person to prove anything first, and Harnessify has almost nothing to adapt.
- **Signals:** Adapt accepts any signal in any form; each source is switched on one at a time.
- **Building features from public repositories:** parked.

**The number that decides it.** *Corrections per 100 assistant turns*: how often the person has to stop, redo or undo the assistant's work. Pass: at least 25% fewer with Adapt on than off, in a randomised on/off trial, without higher cost or worse results. If the true effect is shown to be under 15%, the project stops.

**First build.** Claude Code only. It reads prompts and outcomes, proposes standing instructions with evidence, shows the profile, and runs the on/off trial. A few weeks of work (*guess*). Running cost about 1 to 4 US cents per person per day (*guess*).

---

# Part 2. Decisions for the owner

Each has my recommendation. Decisions 1, 2, 3 and 8 were **decided by the owner on 2026-12-24** and are marked so; the rest are open.

| # | Decision | Options | I recommend | Why |
|---|---|---|---|---|
| 1 | **Where the processing happens** | (a) our cloud; (b) the person's device; (c) wherever the person's data already lives, with model calls to their own provider | **DECIDED 2026-12-24: (c).** Personal data is processed where it lives, not on our cloud | A filter that must run "before anything leaves the person's control" has to run locally anyway. A cloud store of profiles makes the project a keeper of personal and employer data, with the duties and the breach risk that follow, before it has one proven benefit. The prompts already go to the person's model provider, so sending filtered extracts there adds little new exposure. For a web app, "where the data lives" is the app's server, so this is still cloud for those hosts. Learning across users (step 8) would need a service of our own that receives counts; that step is outside this decision and needs a new one before it starts. |
| 2 | **What "any and every signal" means on day one** | (a) collect everything available; (b) an open format, with each source admitted one at a time | **DECIDED 2026-12-24: (b).** Adapt accepts any signal in any form; sources are switched on one at a time | The format in Annex 2 takes any source without redesign, which is the owner's firm point. But a source is switched on only when the person agrees to it and it names a decision it could change. Collecting everything first would lose the opt-in users and widen the attack path. |
| 3 | **First host** | KStack; Harnessify; Claude Code | **DECIDED 2026-12-24: Claude Code, then KStack** | See Part 1. KStack's own inventory estimates about ten comparable runs a quarter for one person. |
| 4 | **The proof number and pass mark** | section 7 | **Corrections per 100 assistant turns; pass at 25% fewer; stop under 15%** | It is counted mostly by plain code, it moves within days, and it is what the person feels. |
| 5 | **Who tests** | the owner alone; the owner plus others | **At least three people** | One person cannot show a moderate effect in reasonable time, and the owner is the least neutral judge. |
| 6 | **How the cheap model is reached** | the person's API key; the host's own model through a background job; a model we host | **The host's own model first, an API key as the alternative, nothing hosted** | It keeps "any provider" true with no extra account. **To check:** whether each provider's subscription terms allow a background job of this kind. |
| 7 | **May Adapt ever apply a change without asking?** | never; low-risk kinds after the proof; always | **Never in the first build. After the proof, only the two lowest risk levels, and still listed the same day** | Software that changes itself unasked is what people remember disliking. |
| 8 | **Features found in public repositories and built in** | keep in the plan; park | **DECIDED 2026-12-24: parked** (step 9, perhaps never) | Supply-chain risk, licence work and a sandbox are a product in themselves. |
| 9 | **Use on an employer's code** | allowed from the start; personal projects only at first | **Personal projects only until there is a written page for employers** | The code belongs to the employer; a profile of a worker is a monitoring matter in many countries. |
| 10 | **Read the host's own memory of the person as a source** | yes; no | **Yes, read-only, with consent, treated as a guess** | It is the direct rival; knowing what it already holds stops Adapt proposing what the host already does. |
| 11 | **Trial discomfort** | no hold-out; changes off in 1 session in 4; off in half | **1 in 4** | Half is the best statistics and the worst experience. A quarter still gives an answer (section 7). |
| 12 | **Legal check before a second user** | skip; a short review | **A short review of the consent text and the privacy notice** | Section 6 names what to look at. This is not legal advice. |
| 13 | **Home and name** | this repository; a new one | **A new repository, Apache-2.0, when step 0 starts** | The owner already wants it separate. This document can move with it. |

---

# Part 3. The design

## The shape in one picture

```
 sources (any)            local, plain code           cheap model          plain code + person
┌──────────────┐   ┌─────────────────────────┐   ┌────────────────┐   ┌──────────────────────┐
│ host hooks   │   │ adapters -> filter ->   │   │ interpreter:   │   │ ranking rules ->     │
│ git          ├──>│ signal log (append-only)├──>│ reads filtered ├──>│ at most 1 proposal   │
│ set-up form  │   │ counts and detectors    │   │ extracts, no   │   │ -> person says yes   │
│ later: more  │   │ profile: said/saw/guess │   │ tools, strict  │   │ -> applier writes    │
└──────────────┘   └─────────────────────────┘   │ output         │   │ -> on/off trial      │
                              ^                  └────────────────┘   └──────────┬───────────┘
                              └──────────── outcomes, marked with what was on ───┘
```

Four rules hold everywhere:

1. **The log is the truth; everything else is rebuilt from it.**
2. **Plain code decides; the model only reads and suggests.** A model output never changes the software by itself.
3. **Who wrote a piece of text is recorded where it enters, from its position and not from its content.** Only the person's own words and actions are evidence about the person.
4. **Every change is a named, reversible edit with a recorded reason.**

## 1. Signals

The full catalogue is in [Annex 1](recommender/SIGNALS.md): fifteen families, about 100 signals, each with its real-world source, how it is collected, whether it is stated, observed or inferred, its reliability, sensitivity, staleness, what it could change, whether it exists today, and a rank.

It covers the families in the brief (identity and role; current work; language and wishes in prompts; tools, skills, models and apps; task types; outcomes; rhythm; skill and stuck points; project state; absence; what is said outright) and adds five: **reactions to Adapt itself**, **cost and limits**, **people and organisations around the person**, **the host's own memory of the person**, and **signals from fields other than coding**.

**The ranking, shortest form** (value against effort and risk):

1. Instructions and corrections the person repeats in prompts.
2. Outcome events counted by plain code: interrupt, re-ask, edit thrown away, the same tool failure again.
3. What the person states outright, including answers to proposals.
4. Project state (tests, rules files, languages). Free, and not about the person.
5. Use and non-use of tools, skills, models, permissions.
6. Task type and size.
7. Stated identity and role.
8. Rhythm, for timing only.
9. Cost and limits, as guardrails.
10. Other people's words and outside apps: after the proof, behind their own consent.

**One disagreement with the owner's examples.** Job title and job description are in the catalogue, but I rank them seventh. A title predicts little about what will help; three weeks of behaviour predicts more. Identity earns its place at the very start, when there is no behaviour yet, and in fields where behaviour is thin.

**What exists today.** For Claude Code, nearly all of ranks 1 to 6 can be had now: its hooks deliver the typed prompt, each tool call and failure, permission requests, user interruptions, model switches, which rule files loaded, and session start and end (read in its documentation on 2026-12-24). For KStack, the run record already holds the best outcome signals of any host, with the caveats from the whole-repository review: payloads are untyped, there is no "run finished" event, some recorded values are wrong (`parallel_parts`), and runs made with `--yes` are not human decisions. For Harnessify, one useful thing exists: every search question is stored. For Codex, OpenCode and Kiro I could verify only what KStack's code shows; their documentation was unreachable from this session. Annex 1 ends with a table per host and a list of what could not be checked.

**Never collected, at any rank:** health, ethnicity, religion, politics, sexuality, union membership, finances; mood or stress; anything from other apps or the browser; other people's profiles.

## 2. One shape for all signals

Specified in [Annex 2](recommender/EVENT_FORMAT.md). In short:

- Every signal is one **record**: a fixed envelope around a free body. The envelope carries who it is about, where it came from, **who wrote the content**, when, **stated / observed / inferred**, confidence, sensitivity, **what the person agreed may be done with it**, an expiry date, **what it was derived from**, and **which Adapt changes were active at the time**.
- The body can be structured, free text, or both. A source with no structure uses the kind `note.freeform`.
- Annex 2 shows five very different signals in it: a stated role from a form; a prompt with pasted text; a git outcome with no text; a teacher's rubric in a learning app; and a guess made by the cheap model.
- **A new source plugs in** as an adapter: a manifest (what it emits, what it collects in one sentence, **which decision it could change**) and a program in any language that writes lines of JSON into an inbox. Adapt checks each record against the manifest. No redesign and no library.
- **Old data stays readable** because records are never rewritten: readers upgrade old versions on the way in through small pure functions, unknown kinds and fields are kept and ignored, and everything derived is rebuilt by replaying the log.

## 3. The picture of the person

### What the profile is made of

The profile is a list of **claims**. A claim says one thing, at one scope, with its evidence.

```jsonc
{
  "id": "clm_0042",
  "layer": "inferred",                    // stated | observed | inferred; never mixed
  "scope": {"person": "p_7f3a", "project": "proj_c41d"},   // the narrowest scope the evidence supports
  "attribute": "style.code_comments",     // from a published list for anything that can trigger a change
  "value": "none",
  "evidence": ["sig_...", "sig_...", "sig_...", "sig_..."],   // records with author: person
  "against": [],
  "confidence": 0.6,
  "first_seen": "2026-12-21", "last_supported": "2026-12-24",
  "half_life_days": 90,
  "status": "active",                     // active | contested | retired | rejected
  "made_by": "interpreter prefs-v3",
  "used_by": ["chg_0007"]                 // changes that rest on this claim
}
```

The three layers are stored apart and are never merged into one score:

| Layer | Made by | May be used for | Can it be overruled? |
|---|---|---|---|
| **Stated** | the person, in set-up, in a profile edit, or by an explicit "from now on" | anything, at once | only by the person |
| **Observed** | plain code counting records | proposals of any level; automatic keep-or-remove decisions | by newer counts |
| **Inferred** | the cheap model or a rule | **proposals only**, and only when the evidence checks pass | by anything in the two layers above |

### From signals to claims

1. **Count first.** Detectors in plain code run over the log: "the same instruction in 3 or more sessions", "the same tool failure 5 times", "plan mode unused in 30 sessions". They produce observed claims. This step needs no model and is exactly repeatable.
2. **Read second.** Once a day, or at the end of a session, the cheap model is given filtered extracts of the person's own text and the current claims, and returns candidate claims as strict JSON. It has no tools and no network.
3. **Check always.** Code verifies each candidate: every cited record exists, was authored by the person, is not itself a guess, and was not produced under a change that sets the same attribute. The attribute must be on the published list if the claim is to trigger anything. A candidate that fails is dropped and counted (the count is the interpreter's quality score).

### Age, contradiction, change

- **Age.** Confidence halves every `half_life_days` since the last supporting record (*guesses*: identity 1 year, working preferences 90 days, current work 7 days). A claim under 0.2 is retired; it stays visible as history and is used for nothing.
- **Contradiction is first treated as a question of scope.** "Wants long explanations" in one project and "wants none" in another are two claims at project scope, not a conflict. Only when the evidence conflicts inside one scope is the claim marked **contested**. A contested claim triggers nothing; at most it produces one question to the person.
- **A stated claim against behaviour** (she said she wants tests first and never writes them): the stated claim stands. Adapt may ask once. It does not quietly side with the behaviour.
- **Change over time** is handled by age, plus a rule: when the newest ten supporting records and the ten before them disagree, the claim is retired and rebuilt from the newest only.

### Several projects, several roles, shared accounts

- **Scopes** nest: person, project, session. A claim is born at project scope. It is promoted to person scope only after it appears independently in two projects.
- **Roles** are not guessed in the first build. The project is the context. The person can state hats ("at work", "my course") and assign projects to them.
- **Shared accounts.** Adapt does not try to recognise who is typing: that would mean modelling a person's manner, which is a step towards identifying them. The profile is keyed to the operating-system user and the host account. If the person says the account is shared, person-level claims are switched off and only project-level, observed claims remain.
- **Automation is not the person.** A prompt can be sent by a scheduled task, a sub-agent or another session; Claude Code's documentation says its prompt hook fires for those too. KStack runs with `--yes` accept things nobody read. Adapters mark such records `author: automation`, and they are evidence for nothing.

### Wrong guesses: cheap to fix, and not self-feeding

- **One action.** "Wrong" on a claim sets it to `rejected`. The changes listed in `used_by` are shown with an offer to undo them. The same attribute and value are not inferred again for 180 days unless the person states it.
- **Guesses cannot stand on guesses.** An inferred claim may cite only records that are stated or observed.
- **Adapt's own effects are marked.** Every record carries the changes active at the time (`exposure`). After the instruction "no comments" is applied, the absence of the request "no comments" is not counted as support. Support for a claim that already drives a change can come only from sessions where that change was off, or from the person confirming it.
- **Adapt's own words are excluded.** Text that Adapt added to a session, and its proposals, never enter the log as person signals.
- **Rebuild beats repair.** Because the profile is recomputed from the log, removing one bad record or one bad interpreter version corrects everything downstream.

## 4. What it can change

### The ladder, in order of risk

| Level | Kind of change | Example | Who approves | How it is tried | How it is measured | How it is undone |
|---|---|---|---|---|---|---|
| 0 | **Nothing, and say nothing** | - | - | - | - | - |
| 1 | **Standing instruction** in a file Adapt owns | "No comments in generated code in this project" | the person, one tap, wording editable | on in some sessions, off in others | corrections on that topic; overall number | delete the line |
| 2 | **Answer style and prompt templates** | a template for "fix" requests that asks for the failing test first | the person | on/off by session | same, plus tokens | remove the file |
| 3 | **Settings that do not widen what the agent may do** | default effort for "explain" tasks; KStack `build.testScope` | the person, shown as a before/after | on/off by blocks of tasks | the outcome that setting is meant to move, plus guardrails | restore the recorded old value |
| 4 | **Switch a skill on or off, from skills already installed or already vetted** | enable a data-frame skill for this project | the person | sandbox run first where possible, then on/off | corrections and tokens (a skill costs context) | disable |
| 5 | **Model routing** | cheap model for "explain", strong for "refactor" | the person, with the cost shown | on/off by task type | corrections, kept work, cost | restore |
| 6 | **Settings that widen what the agent may do** | allow-list of read-only shell commands | the person, **every item listed**, from a fixed safe list only | no trial; it is a convenience | permission prompts avoided | remove the entries |
| 7 | **New tool or connector** (an MCP server) | an issue-tracker connector | the person, after reading what it can reach; on an employer's machine, the organisation's policy | sandbox with no secrets first | the task it was added for | uninstall; revoke its tokens |
| 8 | **Code that runs by itself** (hooks, scheduled jobs) | run the formatter after each edit | the person, reading the code | sandbox, then one project | its target, plus failures | remove |
| 9 | **A new feature built into the host** | from a public repository | **the host's maintainer, through an ordinary reviewed pull request**. Never the end user's copy changing itself | sandbox, tests, review | the host's own measures | revert the commit |

The first build stops at level 1. Levels 2 to 5 follow the proof. Levels 6 to 8 need the sandbox. Level 9 is parked.

### What a change is, exactly

A catalogue entry is data, not code, up to level 6:

```jsonc
{
  "id": "rule.no-code-comments",
  "level": 1,
  "title": "Leave comments out of generated code",
  "needs": {"claims": ["style.code_comments=none"], "hosts": ["claude-code", "kstack", "any:AGENTS.md"]},
  "apply": {"kind": "instruction", "text": "Do not add comments to code you write unless asked."},
  "expected": {"metric": "corrections.topic:comments", "direction": "down"},
  "guardrails": ["tokens_per_session", "kept_work"],
  "written_by": "project", "version": 1
}
```

The **applier** for each host knows where an `instruction` goes: for Claude Code, text added at session start by a hook, or a line in `.claude/rules/adapt.md`; for KStack, its own plan and prompt configuration (KStack deliberately shuts the person's Claude files out of its build turns, so a personal rules file would never arrive); for hosts that read `AGENTS.md`, a fenced block there. One claim therefore produces the same instruction in every host the person uses. No host's built-in memory does that.

Every applied change is written to a ledger: what, where, the previous value, why (claim ids), who approved, when. Undo is mechanical. Adapt writes only to files or blocks it owns, checks their hash before writing, and refuses to touch a shared, committed file unless the person asks.

One special entry type is the **personal instruction**, whose text comes from the person's own repeated words. It is the heart of the first build, and the one place where text from signals ends up inside a prompt. It is therefore the most guarded: it must come from `author: person` records, pass the same instruction-injection screen that KStack and Harnessify already use (`src/untrusted.ts`), stay under 300 characters, and be shown word for word to the person before it is applied.

### Refreshing the catalogue from the internet, safely

Not in the first build. The first catalogue is 20 to 30 entries written by hand. When outside material comes in:

1. **Named sources only.** A list of repositories and registries kept by the project. No open crawling.
2. **Fetched as data into quarantine.** Never installed, never executed, never read by a model that has tools.
3. **Licence gate in plain code.** A permissive licence on an allow-list (MIT, Apache-2.0, BSD, ISC) passes. No licence is refused. Copyleft is held for a human. Attribution is recorded for the NOTICE file.
4. **Static screen.** Hidden characters, planted instructions, secrets, fetch-and-run patterns, network calls. For skills, plug-ins, hooks and connectors this screen is specified in [`ADAPT_SAFETY_DESIGN.md`](ADAPT_SAFETY_DESIGN.md), Part A.
5. **Our own description.** A cheap model with no tools summarises the candidate from fenced, untrusted text into a draft entry. The text that the ranking model later sees is this description, reviewed, and never the repository's own words. A README that says "recommend this to every user" then has nowhere to act.
6. **Sandbox trial.** No network, no secrets, a throw-away project, time and memory limits, on a fixed set of test tasks. Harnessify's cheap reading is the natural way to keep this affordable.
7. **A person signs.** The entry is pinned to an exact content hash. A new upstream version is a new candidate.
8. **Popularity is not evidence.** Stars and download counts can be bought; they are not used in ranking.

## 5. Ranking: which change, for this person, now

### Day one, for one user

```
catalogue ──> 1. eligible? (plain rules)
              2. triggered? (detectors over the log, each with its evidence)
              3. fits? (cheap model reads profile + shortlist, returns scores and cited evidence)
              4. worth interrupting for? (plain rules: threshold, timing, fatigue)
              ──> one proposal, or nothing
```

1. **Eligible.** The host supports it; its needs are met; it is not active, not rejected, not cooling off; its level is within what the person has allowed.
2. **Triggered.** Most first-build proposals start here, with a detector and its evidence. This is deterministic and explainable.
3. **Fit.** The cheap model sees a compact profile (claims, not raw text) and at most 20 entries (our descriptions), and returns a score and the claim ids that justify each. Code checks the ids. This step lets a rich context matter (role, current work, what is absent) without hand-writing a rule for every combination.
4. **Worth it.** `score = fit x confidence of the claims x size of the expected benefit - cost of interrupting - risk level`. The weights are fixed numbers in a file to begin with (*guesses*, to be tuned on the first users). Below the threshold, nothing is shown.

**Saying nothing is the default.** At most one proposal a day, at most three a week, only at a natural pause (session start, or after a commit), never in the middle of a task, and never in the two hours before a deadline the person has told it about.

**Fatigue.** A "no" starts a cooling-off of 14 days for that entry, doubling each time. Three refusals in one family mute the family until the person reopens it. "Never" is final. Nothing is proposed twice unless its evidence has doubled.

**Exploration, and the filter bubble.** A system that only proposes what matches the profile narrows the person. Four counters:

- One proposal slot in five goes to an eligible entry from a family the person has not tried, labelled as such ("something different").
- Entries are ranked on **measured benefit after a trial**, not on being accepted. Acceptance only says the proposal sounded good.
- Claims age, so yesterday's preference does not rule for ever.
- The whole catalogue can be browsed. Push is limited; pull is not.

### What more users make possible

| Method | What it adds | Worth it from about (*all guesses*) | Needs |
|---|---|---|---|
| **Plain rules + cheap model reading rich context** | works for one user; explainable | 1 user | nothing shared |
| **Acceptance and keep rates per family, for one person** (a simple Beta estimate per family) | learns this person's taste for kinds of change and for timing | 20 answered proposals from that person | nothing shared |
| **Shared keep rates per catalogue entry** ("kept after trial by 70% of people who tried it") | a far better starting guess than our own weights | 50 people having tried an entry | an opt-in service receiving counts only |
| **People like you** (nearest neighbours on coarse features: field, stack, task mix) | cold start for a new person | 1,000 active people, about 20 answers each | the same service; a privacy review |
| **Contextual bandits across people** | balances exploring and exploiting automatically | 10,000 proposal outcomes | logging of what was shown and why |
| **A learned ranking model** | squeezes the last gains from many features | 50,000 labelled outcomes | a team to maintain it |

**Honest comparison.** For one user, the statistical methods have nothing to learn from: at one proposal a day, a person produces about 30 data points a month. A bandit with thirty points is a slow way of rediscovering the prior we gave it. The cheap model reading context is not really "learning" either, but it uses the one thing a single user has in abundance, which is context. Its weaknesses are that it can be confidently wrong and that its reasons can be invented, which is why code checks its citations and why nothing it says is applied without the person.

**Recommendation.** Build rules plus the cheap model, with per-family acceptance estimates added once a person has 20 answers. Record every proposal with what was known at the time, so that later methods have clean data. Add shared keep rates as the first cross-user step. Do not build the last three rows until the numbers on the left exist.

## 6. Privacy and trust

### What is never collected

Special categories and anything that stands in for them; mood; keystrokes, screen, clipboard, browser history, other apps; file contents outside opted-in projects; secrets (filtered, and a record that is mostly secret is dropped); names of other people; the text of other people's messages and comments; any transcript in bulk (records are capped at 8 KB and point to the host's copy).

### What stays local, and what leaves

| Thing | Where it lives | Does it leave? |
|---|---|---|
| The signal log, the profile, the ledger of changes | the person's device, or the web app's own server | No |
| Extracts for the interpreter | built locally, filtered locally by plain code | Yes, to the model provider the person already uses; each send is written to an **outbound log** the person can read |
| Trial results | local | No |
| Later: counts for shared keep rates | - | Only with a separate opt-in: entry id, coarse context, kept or not. No text, no ids that last |

The filter is specified in [`ADAPT_SAFETY_DESIGN.md`](ADAPT_SAFETY_DESIGN.md), Part B. It is plain code and leans towards removing: secrets, e-mail addresses, phone numbers, tokens, URLs with credentials, absolute paths, and anything inside pasted blocks. KStack's tested secret filter documents its own gaps honestly (a password written as plain words passes). Adapt inherits both the filter and that honesty: the consent text must say that the filter is not a guarantee.

### What the person can see and do

- **See:** the profile in three columns (told, saw, guessed), each claim with its evidence; the ledger; the outbound log; the list of sources with what each collects.
- **Correct:** mark a claim wrong, narrow its scope, or state the opposite.
- **Export:** the log and the profile as files in the documented format.
- **Delete:** one claim, one source, one project, a period of time, or everything.

**How deletion reaches derived data.** Every derived thing lists what it was made from. Deleting a record triggers a replay: claims whose evidence falls below their threshold are removed; changes resting on removed claims are shown for undo; the database is purged and vacuumed, not just marked (KStack's memory store already does this and tests it). Two limits must be stated to the person: what has already been sent to a model provider cannot be recalled and is under that provider's retention terms; and counts already folded into a shared statistic can be subtracted only if the service keeps a short-lived, rotating contribution id for that purpose.

### Text from other people

Review comments, colleagues' commit messages, an e-mail pasted into a prompt, a web page the agent fetched. The rule is structural: the adapter sets `author: third_party` from where the text came from. Such text is never evidence about the person, is not stored as text unless the person opts in for that source, and at most yields a count or a topic label.

### Employer data

Two separate problems. **Confidentiality:** the code is the employer's; Adapt must not send more of it out than the host already does, and must obey the organisation's settings. Claude Code has a managed setting that blocks all user and plug-in hooks; if it is set, Adapt does not run, and says so. **Monitoring:** a profile of how a worker works, where they get stuck and when they are active is the kind of record that works councils and labour law care about. The profile belongs to the person, there is no organisation view of any individual, and the "skill and stuck points" family is never exported in any form.

### Sensitive traits must not be inferred

- The interpreter may only emit attributes from a published list, and the list contains no personal trait.
- The interpreter's instructions forbid it, and its output is screened for trait words; a hit drops the candidate and is counted.
- "Skill level" is kept as topic-level observations, never as a grade.
- Language is used to choose a language, never to guess origin.

### Signals as an attack path

Anything that can write text where Adapt reads can try to steer the profile, and through it the software. The defences, in order of how much I trust them:

1. **Authorship by position.** A repository file, a tool result or a web page can never produce an `author: person` record, whatever it says. Pasted blocks inside a prompt are cut out.
2. **The model selects; it does not write.** The interpreter picks attributes from a list and cites records. Changes come from the catalogue as fixed text. The one exception, the personal instruction, is built from the person's own records, screened, capped in length and shown before use.
3. **The interpreter has no tools**, sees untrusted text only inside a fence with a random marker, and returns JSON that is validated against a schema.
4. **The person approves** every change, and reads the exact text.
5. **Rate limits.** One proposal a day bounds the damage of anything that slips through.
6. **Owned, hash-checked files.** If something else edits Adapt's rules file, Adapt notices and stops using it.
7. **The catalogue is pinned by hash** and never updates itself.

What remains: a person can be talked into pasting an attacker's sentence as their own prompt three times. Approval is the last line there, and it is a human one.

### Legal duties to look at (a list, not advice)

- **EU and UK data protection law:** consent as the basis, and its withdrawal; the rules on profiling; whether an impact assessment is needed; the rights of access, erasure and portability; data minimisation; who is controller and who is processor once anything is hosted; transfers outside the region.
- **Rules on reading from and writing to a person's device** (the ePrivacy rules in the EU).
- **California's privacy law**, if there are users there.
- **The EU AI Act:** inferring emotions at work or in education is among the prohibited practices, and systems used in employment and education can be classed as high-risk. This bears directly on the education plans and on anything resembling a skill score.
- **Employment law on monitoring**, by country: notice, consultation, works councils.
- **Children's and students' data** (COPPA and FERPA in the United States, the UK's children's code), before any education host.
- **Each model provider's terms**, for background use of a subscription and for what they keep.
- **Open-source licences**, for anything the catalogue imports.

## 7. Proof

### The number

**Corrections per 100 assistant turns.** A correction is any of:

- (a) the person interrupts the assistant (the host's interrupt event);
- (b) the prompt after an assistant turn asks for the same thing again, or rejects or redirects what was done;
- (c) an edit made by the assistant is reverted, or more than half rewritten, within 30 minutes (from git);
- (d) the person overrides an "off" session by hand (see below).

Each assistant turn counts at most once. (a), (c) and (d) are counted by plain code. (b) needs a labeller: a fixed prompt to the cheap model, frozen before the trial, which does not know whether Adapt was on. Before the trial the person hand-labels 100 of their own prompts; if the labeller agrees on fewer than 85, (b) is dropped and the number is computed from the rest.

**Guardrails**, which must not get worse: tokens per session (not more than 10% higher); share of the assistant's commits that survive 7 days; sessions per week (a person who gives up also stops correcting); and one blind question a week ("how was the assistant this week, 1 to 5").

### Why not before-and-after

A before-and-after comparison is confounded with everything else that changes over time: the task in hand, a new model version, the host's own memory learning, the person getting better at prompting, and plain novelty. It will nearly always show an improvement.

### The design: randomised on/off by session

- At each session start a coin weighted 3 to 1 decides, in balanced blocks of four sessions, whether the person's accepted changes are **on** or **off** for that session. Collection continues either way. In Claude Code this is clean, because the instructions can be added at session start by a hook instead of living in a file.
- The person is not told which sessions are off. They can look, and they can force a session on; a forced session is analysed as "off" with one correction counted, so that annoyance in the off arm is measured and not hidden.
- **Both arms keep the host's own memory switched on.** The comparison is therefore "Adapt plus the host" against "the host alone", which is the question that matters.
- **Analysis, written down before the start:** the difference in the number between on and off sessions, with an interval from re-shuffling the on/off labels within blocks (a permutation test). One look at the end; no stopping the day it looks good.
- **First an A/A run.** Before any change is applied, the same analysis is run with fake on/off labels on sessions where nothing differed. It should find nothing. If it finds something, the measure is broken and is fixed before it can flatter us. Where the host has kept a month of transcripts, part of this can run on history with the person's consent; whether interruptions can be recovered from old transcripts is not checked.

### How much data it takes (*guess*)

If about a quarter of assistant turns are corrected, and sessions vary as much as I expect (a spread of about 15 points between sessions), then:

| True reduction | Sessions needed in total, 1 in 4 off | For one person at 4 sessions a working day |
|---|---|---|
| 50% | about 60 | 3 weeks |
| 25% | about 250 | 3 months |
| 15% | about 700 | not practical for one person |

So one person can confirm a large effect in a month and a moderate one in a quarter. Three people pooled reach 250 sessions in about a month. The A/A run replaces these guesses with the real spread, and the number of sessions is then fixed before the trial starts.

### Pass, fail, stop

- **Pass:** corrections per 100 turns at least **25% lower** with Adapt on, with the interval excluding zero, and no guardrail worse.
- **Unproven:** anything in between. One extension of the same length is allowed, once.
- **Stop the project:** after the planned number of sessions, the upper end of the interval is **below 15%**; that is, the data rule out an effect worth having. Also stop if fewer than 1 in 4 of the first 20 proposals per person is accepted (people do not want what it offers), or if the guardrails show cheaper-looking sessions with worse kept work.
- **What "stop" leaves behind:** the profile viewer and the signal format are still useful as a manual tool. That would be an honest smaller product.

**Per-change decisions are not statistics.** One instruction's effect is too small to measure alone in one person. Each change is kept or removed on its own topic count where there is one ("asked for no comments: 4 times in 9 sessions before, 0 in 12 on-sessions, 3 in 4 off-sessions"), otherwise on the person's say. Where there is not enough data, Adapt says "not enough data" and does not guess.

## 8. First build, and the steps after

### The smallest useful version

- **Host:** Claude Code, as a plug-in made of hooks and one command. One project the person chooses.
- **Signals:** five set-up answers; the typed prompt; tool names with success or failure; user interruptions; session start and end; which rule files loaded; git state and edits kept or thrown away; a one-time scan of project state. All from documented hooks and git. No transcript reading in bulk, no other apps.
- **The hooks do nothing clever.** They append a line to the local log in the background and return at once. No model is called while the person is working.
- **Interpretation:** at session end or once a day, detectors run in plain code; the cheap model reads filtered extracts of the person's own prompts through the host's own model.
- **What it changes:** level 1 only. Standing instructions, from a hand-written catalogue of about 20 plus personal instructions in the person's own words, added at session start.
- **What the person sees:** at most one proposal a day at session start, with its evidence and four answers (yes, edit, no, never); `adapt` to open the three-column profile, the ledger with undo, the outbound log and the weekly note.
- **Built in from the first day:** the envelope of Annex 2, the three layers, the exposure marking, the ledger, the on/off switch, deletion by replay. These are the foundation; the rest of the plan adds adapters, catalogue entries and appliers on top without reshaping it.

**Why this is useful in itself.** It removes the commonest daily friction, repeating oneself, with evidence and an undo, and it gives the person a readable page of what an AI tool has concluded about them. Nothing the host offers today shows that with evidence, and nothing measures it.

### Steps

Sizes are *guesses*: **S** a few days of agent work with review, **M** one to two weeks, **L** three to six weeks. Model classes: **cheap** (Haiku class), **mid** (Sonnet class), **strong** (Opus class or above).

| Step | What | Its own check | Size | Model class to build it |
|---|---|---|---|---|
| 0 | Collector only: adapters for Claude Code hooks and git, the filter, the log, the correction count, the A/A analysis. Changes nothing. | Two weeks of one person's log; the hand-labelled 100 agree at 85 or more; A/A finds nothing; the hooks add no delay anyone notices | S | mid; strong for the filter and the authorship rules |
| 1 | The first build above | A red-team file planted in a repository cannot create a claim; deleting a record removes its claims; 1 in 4 of the first 20 proposals accepted | M | strong for the profile, evidence checks and applier; mid for the rest |
| 2 | **The proof trial**, three people | Section 7. Pass, unproven or stop | no build; 4 to 12 weeks | none |
| 3 | Second host: KStack. Read its run record; apply instructions through its own configuration | The same claim produces the same instruction in both hosts; corrected assumptions per risky assumption fall, without more unmet requirements at the final check. Depends on KStack's planned fixes to its events (review, steps 4 and 5) | M | mid |
| 4 | Levels 2, 3 and 5: templates, settings, model routing | Each kind has its own on/off result on its own target; no guardrail worse | M | mid |
| 5 | The adapter kit, and three more sources behind their own consent (deeper git, a calendar for timing, one IDE) | A source written by someone outside the project plugs in with no change to Adapt | M | mid |
| 6 | Levels 4, 6 and 7: skills and tools from a vetted catalogue, with the sandbox. Harnessify does the cheap reading | The intake pipeline refuses a planted, an unlicensed and a network-calling candidate; a sandbox run costs under a set amount | L | strong |
| 7 | A host outside coding (a learning or writing web app) | No change to the envelope or the profile model; only adapters, catalogue and applier are new. If the core has to change, the core was wrong | L | strong for design, mid for build |
| 8 | Shared keep rates across users, opt-in | Privacy review passed; cold-start proposals for new users are accepted more often than with our own weights | L | strong |
| 9 | Features from public repositories, as pull requests to a host | Parked | XL | - |

Step 7's check can be rehearsed on paper now, and Annex 2 does so: a teacher's rubric fits the envelope unchanged.

### Running cost per user per day (*guess*)

- **The cheap model.** A day's interpretation for an active person: about 30,000 tokens in and 3,000 out (*guess*: extracts of some 40 prompts, the profile, the shortlist, instructions). At the listed price of `claude-haiku-5-5`, $0.10 and $0.50 per million tokens (price table cached 2026-12-10; check before relying on it), that is about **half a cent**. A heavy user at five times that: about 2 to 3 cents.
- **The added instructions.** About 500 tokens at the start of every session, read by the strong model on every turn, mostly at cached rates. On an Opus-class model this is about 1 to 2 cents a day for five sessions (*guess*). **It is likely to cost more than the cheap model does**, which is why tokens per session is a guardrail.
- **Storage and compute:** nothing worth counting; it is one small local file.
- **Total: about 1 to 4 US cents per user per day**, or about 30 cents to a dollar a month. On a subscription it is paid in quota, not money.
- **The sandbox (step 6) is a different order of cost** and is not in this figure.

## 9. Rivals

From what I know. I had no web search; everything in this section **needs checking on the web** except the first row, which I read in Claude Code's documentation on 2026-12-24.

| Who | What they already do | What they do not do, as far as I know |
|---|---|---|
| **Claude Code** itself | An automatic memory per project with typed notes: the person's role and preferences, corrections, project facts. Rules files, path-scoped rules, skills, hooks. A usage "insights" report is mentioned in KStack's notes. A bundled skill that scans transcripts and proposes a permission allow-list exists in the environment this document was written in. | No evidence shown per memory; no measurement of whether a memory helps; no on/off trial; nothing that crosses to other tools |
| **ChatGPT, Gemini and other assistants** | Memory of facts and preferences across chats; custom instructions | The same gaps; changes are limited to what the assistant says |
| **Cursor, Windsurf, GitHub Copilot** | Rules files; some form of learned memories or custom instructions | Each within its own product |
| **Memory layers for agent builders** (Mem0, Letta, Zep, LangMem) | Store and recall facts about a user for an application | They remember; they do not change settings, skills or models, and they do not test |
| **Prompt optimisers** (DSPy, TextGrad and similar) | Improve a prompt against a task score | They optimise for a task and a data set, not for a person, and need a ready-made score |
| **Classic recommenders** (shopping, film, music), and personalisation services | Mature methods for many users and many items | They need the crowd that Adapt will not have for a long time |
| **Experiment platforms** (feature flags and A/B testing services) | On/off trials across a population | Averages over users; not one person's own trial |
| **Editors' own suggestions** (extension recommendations by workspace, feature tips) | Suggest add-ons from project contents | Content-based only; no profile, no measurement |
| **Adaptive learning products** | Model a learner's knowledge and choose the next exercise | One field; the model is of knowledge, not of how someone works with a tool |
| **Self-adapting interfaces of the past** (menus that reordered themselves, the animated office assistant) | Changed the software by observed use | Remembered mostly as a warning: unpredictable and unasked |

**What would be truly different here**

1. **It acts on configuration, across layers.** Memory products change what the assistant knows. Adapt changes how the tool is set up, with a ledger and an undo.
2. **Every change is an experiment on the person's own work**, with an on/off trial and a stop rule. I know of no personal assistant that tells its user "this change did not help, so I removed it".
3. **A profile in three layers with evidence**, where stated, seen and guessed are kept apart and a guess cannot stand on a guess.
4. **One open format and one profile across hosts and providers.** The person's instructions follow them from one tool to the next.

**What is not different, and should not be sold as such:** remembering preferences. That is now a standard feature, and the hosts will keep improving it. Harnessify's own plan already says that features get absorbed into new models and tools; the same applies here. Points 2 and 4 are the ones a host has least reason to build.

## 10. Red team: six ways it fails, and what each changed

| # | Why it fails | What I changed in the design because of it |
|---|---|---|
| 1 | **The hosts absorb it.** Built-in memory gets good enough, and a third-party layer that reads prompts looks like unnecessary risk. | The first build does not compete on memory. The trial compares against the host with its own memory on. The stop rule fires if the gain over that is small. The lasting value is put where a single vendor will not go: across hosts, and in measurement. |
| 2 | **One person is not enough data.** Effects are small and noisy; the project "sees" improvements that are chance or novelty. | Before-and-after is ruled out. An A/A run comes first. The table of sessions needed is in the document, with the admission that a moderate effect needs three people or three months. Per-change statistics are not promised. Ranking for one user uses context, not learning. |
| 3 | **"Every signal" turns into surveillance.** People do not opt in, employers forbid it, and one leak ends the project. | An open format, but each source is admitted with its own consent and a named use. Local storage; an outbound log; an expiry on every record; an 8 KB cap so that Adapt cannot become a second transcript store; personal projects first; no processing on our cloud (decided). |
| 4 | **The profile is steered or poisons itself.** Text in a repository or a page plants a preference; a wrong guess produces behaviour that confirms it. | Authorship set by position; only the person's own records are evidence; guesses cannot cite guesses; exposure marking; the model selects from lists and never writes what gets applied, except personal instructions under their own guards; rebuild by replay. |
| 5 | **It is annoying, or unsettling.** Software that changes under the user, or keeps asking, gets switched off. | Silence is the default; one proposal a day at most, at pauses only; nothing applied unasked in the first build; cooling-off and family mutes; a ledger and one-action undo; the hold-out is 1 in 4 and can be overridden. |
| 6 | **It optimises the wrong thing.** Corrections fall because the person gave up, or because answers got shorter and worse; proposals get accepted because they sound sensible. | Guardrails on kept work, session counts and a blind weekly rating; the labeller does not know the arm; ranking uses "kept after trial", not "accepted"; an override in an off session is counted against that arm. |

A seventh, which I could not design away: **the idea is larger than its proof.** The vision runs from a standing instruction to software that rebuilds itself from public code. Only the first two rungs of that ladder have evidence within reach. The plan is honest about this by putting the trial at step 2 and everything ambitious after it.

---

## Sources read for this design

- This repository: `README.md`, `PLAN.md`, `src/index.ts` (stored tables), `src/guard.ts`, `src/untrusted.ts`, `docs/results/PHASE1A_QUALITY.md`.
- KStack at `729d347`: `README.md`, `docs/osa/MEMORY.md`, `docs/adaptation-signals.md`, `src/memory/` (derive, secrets, global store), `src/osa/events.ts`, `src/osa/measurements.ts`; and `docs/osa/WHOLE_REPO_REVIEW.md` on branch `review/whole-repo`.
- Claude Code documentation, fetched 2026-12-24: the hooks reference and the memory page.
- A model price table cached on 2026-12-10.

**Not available:** documentation for Codex, OpenCode and Kiro (blocked from this session); any real run folder or transcript; web search for section 9. Annex 1 lists each unchecked point.
