# Spec discussion: design document

Status: **proposal, not approved, no code written.** Written 2026-12-09 from branch `integrate/six` (spec stage) and
`feat/swarm-part-reviewers` (the contract-between-parts job), read at the commits present on the remote that day.
Audience: the project owner (approves it) and the engineer or cloud agent who builds it later.

Words used here: a **debater** is one agent in the discussion. A **point** is one thing the debaters must settle
(for example "what is the interface between the two parts"). The **writer** is the one agent that writes the final spec.

---

## 1. Summary

1. Today one planner writes the whole spec in one call (`runSpecStage`, `src/osa/spec.ts`). Advisors read it afterwards and their notes are added on top.
2. The proposal: before any solution is proposed, 3 agents agree a **breakdown** (what is built, the parts, where the parts meet).
3. Each agent then proposes an approach for each part of the breakdown **alone**. Two of the three get the ambition push; one does not (control).
4. They **red-team each other** for 2 rounds, plus a final defence round. Attacks need a concrete failing case. A fixed rule settles what they do not agree on.
5. **One writer** turns the settled points into the same four-section reply the planner writes today, including the `## Contract between parts`, `Files:` lines, extra acceptance criteria, out-of-scope lines and tests.
6. **One fresh outside reviewer** (not a debater) attacks the final spec once. Its findings are added by the existing code (`applyRedTeam`).
7. Everything the old spec path checks mechanically still runs on the writer's reply, unchanged.
8. Off by default (`spec.discussion.enabled`). Off means byte-identical to today. Light runs never use it.
9. Cost on paper: about 8 to 10 times today's spec tokens (about 380k against about 40k) and about 20 to 25 minutes against about 10 (section 3, table). Paid once per project.
10. Main risk: more agents may write a longer, vaguer spec, not a better one. The benchmark (section 9) measures that directly and says when to drop the idea.

---

## 2. Where it sits in the pipeline

### Today (`src/osa/pipeline.ts`, spec section, lines about 1346 to 1483)

```
research ──► runSpecStage (ONE planner call; 1 retry; reaskDeclaration for Files/contract)
                 │  writes runs/<id>/spec/context.md + PHASE_1_SPEC.md
                 ▼
   ┌── if providers.pool set and not light: runSpecSwarmStage (SW4)
   │        ONE draft ► critics in parallel (architecture, implication, red-team, fidelity)
   │        ► planner "merge" call ► code appends findings (applyImplications, applyRedTeam)
   └── else, one at a time, each config-gated:
            lateral agent ► runArchitectureDecision (planner rewrites or keeps)
            implication agent (agents.implication, default ON)  ► applyImplications
            red-team agent (agents.redTeam, default OFF)        ► applyRedTeam
                 ▼
         commitPaths ► assertPrdUnchanged ► writeSpecGate (hash) ► approval TL;DR (risky assumptions shown)
                 ▼
         build phases ► (after each accepted phase) pre-mortem ► suite gate
```

### Proposed (only when `spec.discussion.enabled` and the run is `full`)

```
research ──► [NEW] runSpecDiscussion                       src/osa/spec-discussion.ts (new)
               0  fact pack (built by code now; the scout fills it later)
               1  BREAKDOWN   blind x3 ► reconcile x1                 ► Breakdown Sheet
               2  BRAINSTORM  blind x3 (2 pushed, 1 control)          ► proposals per sub-phase
               3  RED-TEAM    round 1 attack, round 2 defend+attack, final defence ► point ledger
               4  SETTLE      ONE writer: the four-section reply + SETTLEMENT lines
                              (runs through validateSpecReply, reaskDeclaration: same checks as today)
               5  OUTSIDE REVIEW  ONE fresh agent ► applyRedTeam (code) [+ one Contract repair if it finds a seam gap]
                 ▼
         same tail as today: commitPaths ► assertPrdUnchanged ► writeSpecGate ► approval TL;DR ► build ► pre-mortem
```

### What changes

| File | Change |
|---|---|
| `src/osa/spec-discussion.ts` (new) | `runSpecDiscussion`: the five stages above. |
| `src/osa/spec-discussion-prompts.ts` (new) | The prompt builders and reply parsers (pure functions, like `buildSpecPrompt` / `parseSpecReply`). |
| `src/osa/spec-discussion-rules.ts` (new) | The pure rules: point ledger, settled/open, resolution rule, repeat detection. No model calls. |
| `src/osa/spec-discussion-ambition.ts` (new) | The ambition text. Imported by the brainstorm prompt builder only (section 5, last paragraph). |
| `src/osa/fact-pack.ts` (new) | The `FactPack` type, the size cap, the renderer, and a deterministic baseline builder. |
| `src/domain/osa-config.ts` | One new optional key `spec` (section 7). |
| `src/osa/pipeline.ts` | In the spec section: `if (discussionOn) { runSpecDiscussion(...) } else { existing runSpecStage call }`, and `swarmOn`, `lateralArchitecture`, `implication`, `redTeam` blocks are skipped when the discussion produced the spec (the same pattern as `!swarmOn` today). |
| `src/osa/spec.ts` | One additive, optional field on `SpecStageInput` so the writer reuses `runSpecStage` (section 4, stage 4). Nothing else. |
| `src/osa/events.ts` | New event names (listed in section 7). |
| `bench/lib/*`, `bench/run.ts` | A spec-layer mode (section 9). |

### What stays untouched

`validateSpecReply`, `parseSpecReply`, `assertPartCount`, `checkCoverage` (`criteria-map.ts`), `ensureDocSources`, `appendSpecAssumptions`,
`assertNoPlantedDirectives`, `reaskDeclaration`, `fixableDeclarationProblem` and `hasContractSection` (`part-split.ts`), `decideParallel`,
`writeSpecGate`, the approval TL;DR, the build, the pre-mortem (`src/premortem/*`), the application agent (`src/agents/application.ts`), SW4 and the old agents (they stay in the repo and still run when the discussion is off).

---

## 3. The stages, in order

### Budget table (paper estimate; every number is an assumption, none was measured)

Assumptions: the shared prefix every debater call carries is **12k tokens** (PRD about 2k, trimmed research report about 4k, fact pack about 6k).
A proposal set per debater is about **3k tokens** (5 sub-phases at about 600 each). Today's spec call is about 8k in and 6k out.
Raw tokens are counted: input plus output, **no cache discount**. Wall time assumes 90 to 180 seconds per call, calls of one step run at once. Real latency was not measured here.

| Stage | Calls | Tokens (in + out) | Wall time | Today's equivalent |
|---|---|---|---|---|
| 0 Fact pack | 0 (code) | 0 | under 5 s | none |
| 1 Breakdown (3 blind + 1 reconcile) | 4 | 3 x (12k+0.8k) + (14k+1k) = about 53k | about 4 min | none |
| 2 Brainstorm (3 blind) | 3 | 3 x (13k+3k) = about 48k | about 3 min | lateral agent: about 8k |
| 3 Red-team: round 1 (attack) | 3 | 3 x (21k+2k) = about 69k | about 3 min | red-team agent: about 10k (off by default) |
| 3 Round 2 (defend + attack) | 3 | 3 x (24k+4k) = about 84k | about 3.5 min | |
| 3 Final defence | 3 | 3 x (24k+3k) = about 81k | about 3 min | |
| 4 Settle (1 writer, 1 retry in 1 of 5 runs) | 1.2 | about 31k x 1.2 = about 37k | about 4 min | planner call: about 14k |
| 5 Outside review (+ fidelity) | 2 | about 11k + 4k = 15k | about 2.5 min | implication agent: about 10k |
| **Total** | about 20 | **about 387k** | **about 22 min** | about 40 to 45k, about 8 to 10 min (planner + lateral + decision + implication, run one after another) |

So the discussion costs about **9 times** today's spec tokens and about **2 to 3 times** the time. Levers if too dear: 2 debaters instead of 3
(about 250k), skip the final defence round when no attack is open (about 80k less), provider prefix caching (savings unknown, see 3.0).
The run's `providers.maxRunTokens` cap is honoured at every step (see failure handling).

### 3.0 Stage 0: the fact pack (interface only; the scout is a separate project)

**Purpose:** debaters should not each explore the repo. One cheap model (Haiku) reads the repo and docs once and writes the pack. Until the scout exists, a deterministic baseline builder in code fills the same shape from what the pipeline already has.

**The shape** (`src/osa/fact-pack.ts`):

```ts
interface FactPack {
  version: 1;
  builtBy: "scout" | "baseline";           // who wrote it
  repo: {
    tree: string[];                        // paths, depth <= 3, dirs first, max 150 lines
    manifests: { path: string; excerpt: string }[];   // package.json scripts/deps names, tsconfig, etc.; max 6, 600 chars each
    testCommand: string | null;            // from pinTestCommand logic (detected, never model text)
    conventions: string[];                 // from AGENTS.md / CLAUDE.md / CONTRIBUTING: max 12 short lines
  };
  existingCode: { path: string; exports: string[]; note: string }[];   // max 20 entries: what a new part could reuse or collide with
  docs: { title: string; url: string; fact: string }[];                // max 12, `fact` <= 300 chars; URLs only from research.docs.sources
  prior: string;                           // the project-memory block, <= 2,000 chars (today's `memory` extra section)
  unknowns: string[];                      // things the scout could not determine; max 10
}
```

* **Size cap:** 24,000 characters rendered (about 6k tokens) in total; each field has its own cap above; the renderer cuts the largest field first and appends `[cut: N chars]`. The pipeline already has `trimText` for report trimming; the pack reuses it.
* **How it is shared:** rendered once to Markdown, written to `runs/<id>/spec-discussion/fact-pack.md` (outside `runs/<id>/spec/`, so the spec hash does not cover it, like `spec-swarm/` today), and pasted verbatim into every debater prompt.
* **Untrusted:** repo text and docs are data. The pack goes through `wrapUntrusted` with `UNTRUSTED_RULES` (`src/osa/untrusted.ts`), exactly as the research report does in `buildSpecPrompt`. No field may contain a command to run. `assertNoPlantedDirectives` still runs on the final spec.
* **Cache-friendly ordering.** Every debater prompt is `[SHARED PREFIX][ROLE TAIL]`. The shared prefix is byte-identical across debaters and across rounds: frame rules, locked PRD, acceptance criteria, fact pack, research report, Breakdown Sheet (from stage 2 on). Anything that differs (role, stance, board of proposals, attacks received) comes **after** it. Whether the provider CLIs in print mode reuse a cached prefix was **not verified**; `token_breakdown` in `events.jsonl` (see `src/osa/tokens.ts`) reports cache reads separately, so the benchmark can show it.
* **Deterministic baseline:** if no scout ran, `builtBy: "baseline"`: tree and manifests read by code, `docs` from `research.docs`, `existingCode` empty, `unknowns: ["no scout ran; the repo was not read in depth"]`.

### 3.1 Stage 1: breakdown (before any solution)

**Purpose:** agree what is built, the parts and where the parts meet, **before** proposing solutions.

**Inputs:** shared prefix only (no solutions exist yet).

**Agents:** 3 debaters (`spec.discussion.debaters`), blind, in parallel, then 1 reconcile call by the **writer seat** (`spec.discussion.writer`, default `plannerSeatOf(config)`).

**Fixed sub-phase list** (the unit of every later step; fixed in code so every debater uses the same ids):

| id | sub-phase | what it decides |
|---|---|---|
| SP1 | What | behaviour and the acceptance criteria it maps to |
| SP2 | Parts | how the work splits into Part A / Part B (one part when the shape says one), what each owns |
| SP3 | Seams | every name, signature, format, flag or data shape one part provides and the other uses |
| SP4 | Tests | which tests, owned by which part, what proves each AC |
| SP5 | Risks | what is most likely to go wrong, where the hard edge cases are |

The number of parts comes from `phaseShape(...)` (`src/dispatch/phase-shape.ts`): `parts: 1` on a light run (never reaches this feature), `parts: 2` on full. With `requireFiles` false (swarm off) SP3 still runs; the Contract section is only required when `requireFiles` is true (today's rule on the contract branch).

**Prompt skeleton, role: breakdown** (tail after the shared prefix):

```
You are debater {{SEAT}} in a design discussion for OSA. Nobody else can see your answer. Do NOT propose solutions yet.
Break the work into the five sub-phases below. For each, state only:
 - WHAT must be decided (a question, not an answer), and
 - WHAT IS ALREADY FIXED by the locked PRD, an acceptance criterion or the fact pack (quote the AC id or the fact).
For SP2 list the candidate parts and what each would own. For SP3 list every place the two parts would have to agree on a name or shape.
List anything the PRD leaves silent under UNKNOWN. Do not ask questions of the human; a gap is an UNKNOWN.
Reply with EXACTLY these sections:
=== BREAKDOWN ===
SP1: ...   (one to four lines per sub-phase; each starts with its id)
SP2: ...
SP3: ...
SP4: ...
SP5: ...
=== UNKNOWN ===
- one per line, or "- none"
```

**Prompt skeleton, role: reconcile** (writer seat; sees the three breakdowns):

```
Three agents broke this work down alone. Write ONE Breakdown Sheet. Rules: keep an item that two or more of them wrote; keep any SP3 seam
that ANY of them wrote (a missed seam costs more than an extra one); keep any UNKNOWN that any of them wrote. Do not add items nobody wrote.
Do not propose solutions. Reply with the same sections as the breakdown, then:
=== DISAGREEMENTS ===
- D<n>: <item> | kept|dropped | <one line why>   (or "- none")
```

**Output and parse:** `=== BREAKDOWN ===` (lines `SPn: ...`), `=== UNKNOWN ===`, `=== DISAGREEMENTS ===`. A reply missing `SP1..SP5` is retried once with the reason (the pattern of `runSpecStage`).

**Agreement:** each debater's agreement is asked in the brainstorm call (3.2): the first section is `=== BREAKDOWN_VOTE ===` with `AGREE` or `OBJECT: SPn: <replacement and why>`. An objection becomes an open **point** at sub-phase level and goes to the red-team rounds. The Sheet is not rewritten between stages.

**Failure handling:** a debater call that fails twice is dropped; with at least 2 breakdowns the stage goes on; with fewer than 2 the whole discussion stops and the **fallback** applies (3.7). A failed reconcile call is replaced by code: the union of SP3 seams and UNKNOWN, items of SP1/2/4/5 that two debaters wrote, tagged `built by code`.

### 3.2 Stage 2: brainstorm (alone)

**Purpose:** each agent proposes an approach per sub-phase without seeing the others, so the ideas differ.

**Inputs:** shared prefix including the Breakdown Sheet. **No other debater's output.**

**Agents:** the same 3 debaters. By default two are **pushed** (get the ambition text of section 5) and one is **control** (no ambition text). Order: the last debater in the list is the control. Setting: `spec.discussion.ambition` (`"on"` default when the discussion is on, `"off"`).

**Providers:** default is the run's resolved pool (`resolvePool(config, ...)` in `osa-config.ts`), at most 3 seats. One provider is fine: the same provider on different models if the plan has them, else the same model with different stance text (a pushed or control prompt). `independenceOf` (`src/domain/independence.ts`) already says how weak that is; the run warns the same way `chooseLateralProvider` does.

**Prompt skeleton, role: brainstorm** (tail; the pushed seats get the ambition block of section 5 inserted at `{{AMBITION}}`, the control gets nothing there):

```
You are debater {{SEAT}}. Nobody else can see your answer. The Breakdown Sheet above is agreed; vote on it first, then propose.
{{AMBITION}}
For EACH sub-phase SP1..SP5 give ONE proposal. Each proposal has:
 - APPROACH: what to do, in at most 5 lines. Behaviour, interfaces (signatures, data shapes), constraints. No function bodies.
 - WHY: the deciding reason, citing a PRD/AC id or a fact-pack line.
 - INVARIANT: one thing that must stay true whatever else changes.
 - PROOF: how a test or a command would show the approach works (falsifiable).
 - RISK: the most likely way it fails.
For SP2 give each part's Files: line (repo-relative paths only the part creates or changes). For SP3 write the Contract entries (name, signature,
owner part, user part). Never ask a question; a gap becomes ASSUMES: with a tag [risky], [safe] or [defaulted].
Reply with EXACTLY:
=== BREAKDOWN_VOTE ===
AGREE   or   OBJECT: SPn: <what to change and why>   (one per line)
=== PROPOSALS ===
@SP1
APPROACH: ...
WHY: ...
INVARIANT: ...
PROOF: ...
RISK: ...
ASSUMES: [tag] ... (optional, repeatable)
@SP2 ... (same fields, plus FILES_A: ... / FILES_B: ...)
@SP3 ... (CONTRACT: lines of "name | signature or shape | owner A|B | used by A|B")
@SP4 ...
@SP5 ...
```

**Output and parse:** blocks starting `@SPn`, fields by label. Required fields missing in a block: one retry; after that the block is stored as `INCOMPLETE` and cannot win a point unchanged.

**Failure handling:** as 3.1. A debater that fails here is dropped from all later stages (its seat is not reused).

### 3.3 Stage 3: adversarial rounds (full rules in section 4)

Three calls per round, one per surviving debater, run at once, each sees the **whole board** (all proposals, the ledger so far) after the shared prefix.

**Prompt skeleton, role: red-team attacker** (appears in every round):

```
You are debater {{SEAT}}. You are NOT a reviewer. Your job this round is to BREAK the proposals of the other debaters, and above all {{PRIMARY}}'s.
A polite remark is not an attack. An attack needs ALL of:
 - TARGET: debater and sub-phase (for example B/SP3),
 - SCENARIO: a concrete input, build order or change that makes it fail (not "might be unclear"),
 - TEST: a command, a test case or a reading of the PRD/AC/fact pack that would show the failure,
 - SEVERITY: blocker (a locked AC or the contract fails) | major (rework likely) | minor.
Two builders who cannot talk will build the two parts from the spec alone. For SP2 and SP3 ask: where would they each have to guess?
Attack {{PRIMARY}}'s proposals first and hardest (up to 5 attacks). You may attack each other debater's proposals with at most 2 attacks each.
Do not restate an attack that was already rebutted unless you add NEW_EVIDENCE (a new scenario or test). You may not attack your own proposals.
Reply with EXACTLY:
=== ATTACKS ===
A<round>.<n> | TARGET | SEVERITY | SCENARIO | TEST | NEW_EVIDENCE (or "-")
```

**Prompt skeleton, role: defender / reviser** (rounds 2 and final; same call as the attack in round 2):

```
Attacks were made on your proposals (below). For EACH attack on you answer exactly one of:
 - ACCEPT: <how your proposal changes>           (you will also write the revised proposal block)
 - REBUT: <evidence: a PRD/AC quote, a fact-pack line, or a concrete counter-case that shows the SCENARIO cannot happen or the TEST passes>
 - SPLIT: <the part you accept and the part you rebut>
A rebuttal without evidence counts as no answer. Then rewrite ONLY the proposal blocks that changed. Keep INVARIANT and PROOF fields.
For attacks YOU made last round that were rebutted, answer WITHDRAW or HOLD with NEW_EVIDENCE (HOLD without it counts as WITHDRAW).
=== DEFENCE ===
A<id> | ACCEPT|REBUT|SPLIT | text
=== WITHDRAWALS ===
A<id> | WITHDRAW|HOLD | NEW_EVIDENCE or "-"
=== REVISIONS ===
@SPn (full revised block, same fields as a proposal)
```

**Output and parse:** pipe-separated lines. A line with the wrong field count is dropped and counted (`malformed`); if more than half of a debater's lines are malformed the call is retried once.

**Failure handling:** a failed debater call is retried once, then that debater sits out the round (its open attacks stay open and are resolved by the rule in section 4). If fewer than 2 debaters remain, go to settle with the board as it is. Before every round `scheduler.capReached()` is checked; if the token cap is reached, go straight to settle.

### 3.4 Stage 4: settle (one writer)

**Purpose:** one agent writes the final spec from the settled points, so the result is consistent.

**How (the key engineering choice):** the writer is **`runSpecStage` itself**, called with one new optional input and the board passed through the existing `extraSections` field (`SpecExtraSection { title, body }`, used today for project memory). That gives, for free and unchanged: the four-section reply, one retry, the untagged-assumption retry, `validateSpecReply`, `reaskDeclaration`, doc-source guarantee, assumptions rendering, the files written, `spec_written`. New input: `settle?: { dispositionPoints: Point[] }`. When absent, `buildSpecPrompt` produces the same bytes as today.

Extra sections handed to the writer (rendered by code, in this order, after the usual inputs):

1. `BREAKDOWN SHEET`
2. `SETTLED POINTS` (each: id, sub-phase, the winning proposal text, why it won)
3. `OPEN POINTS AND HOW THE RULE RESOLVED THEM` (section 4.5)
4. `FINAL PROPOSALS` (the surviving revised blocks of each debater, per sub-phase, marked winner / not)
5. `ASSUMPTIONS FROM THE DISCUSSION` (the `ASSUMES:` lines, already tagged)

**Prompt skeleton, role: settler** (added to the rules of `buildSpecPrompt`; the rest of that prompt is unchanged):

```
- THE DISCUSSION: three agents broke the work down, proposed approaches alone, and attacked each other. The sections BREAKDOWN SHEET, SETTLED POINTS,
  OPEN POINTS and FINAL PROPOSALS below are the result. You write the ONE spec. You do not re-argue a settled point. For an open point use the
  resolution already written next to it; you may not choose the other side. Where proposals of different debaters conflict on a name, shape or file,
  the SETTLED/OPEN decision names the one to use. Do not mix two debaters' interfaces.
- PARTS AND FILES: use the Files: lines of the settled SP2 point. They must satisfy the rules above.
- '## Contract between parts' (when the rules above ask for it): write it from the settled SP3 point, ONE line per shared item, in the form
  "- `name` | signature or shape | owned by Part A|B | used by Part A|B". Every name in it must appear in the owning part's section.
- ACCEPTANCE: in '## Implications' write '### Additional acceptance criteria' as lines "S<n>. <falsifiable statement>" for every blocker or major attack that was
  accepted and every SP5 risk the debaters agreed is material, and '### Explicitly out of scope' for what the debaters agreed to leave out. Do not restate PRD criteria.
- TESTS: each part's tests must match the settled SP4 point, and every AC<n> must be mapped.
- Add a fifth section after the four:
=== SETTLEMENT ===
P<n>: addressed: <where in the spec>    or    P<n>: rejected: <why, one line>      (one line for EVERY point in SETTLED and OPEN POINTS)
A point rejected must be rejected with a reason that cites the PRD, an AC or the fact pack; it is reported as a warning, as rejected fidelity findings are today.
```

The `=== SETTLEMENT ===` section is cut from the reply before the four sections go to `validateSpecReply`, the way `spec-merge.ts` cuts `ARCHITECTURE_DECISION` and `FIDELITY_DISPOSITIONS` (`cutSection`, `readDispositions`). Missing or incomplete lines: one retry (the same pattern). The `Architecture decision` section in `context.md` (`renderDecisionSection`) is written from the settled SP2/SP3 points so that the run report's `architecture` field and the approval summary still have what they read today.

**Output format:** the four existing markers `TOTAL_PHASES`, `SPEC_ASSUMPTIONS`, `CONTEXT.MD`, `PHASE_1_SPEC.MD`, plus `SETTLEMENT`.

**Failure handling:** if the writer fails twice, **fallback** (3.7): today's single `runSpecStage` with the same extra sections but without the `settle` rules. The spec always gets written.

### 3.5 Stage 5: outside reviewer (one fresh agent)

**Purpose:** the debaters share the same facts, the same board and (often) the same model, so they converge and share blind spots. One agent that never saw the discussion reads the finished spec cold.

**Inputs:** the locked PRD, `context.md`, the final spec, the fact pack. **Not** the breakdown, proposals or ledger.

**Agent:** 1, on the most independent seat that is not a debater (`chooseReviewerSeat` in `src/domain/independence.ts`, as `chooseLateralProvider` does), or the named `spec.discussion.outsideReviewer`. If no such seat exists the run warns that the check is weak (the existing warning style); it never refuses.

**How:** it is the existing red-team agent code (`runRedTeamAgent`, `RedTeamReportSchema`, `applyRedTeam`), with a built-in role template `OUTSIDE_REVIEWER_TEMPLATE` (the red-team code already takes a replaceable ROLE layer). Findings are applied by code as `R<n>.` acceptance criteria or out-of-scope lines, so `collectCriteria` in `application.ts` keeps reading them. `runFidelityAgent` (`src/agents/fidelity.ts`) runs once beside it (today it only runs inside SW4) and its findings are added as warnings plus, for `missing` items, one writer repair. Role text added to the red-team template:

```
You did not take part in the discussion that produced this spec. Read it as a builder who gets Part A or Part B and nothing else.
Extra check, category "seam": list every place the two parts must use a name, signature, file format, flag or data shape that the
'## Contract between parts' section does not give exactly, or gives differently in two places. Each is a finding with severity "high".
```

**Output format:** the existing red-team JSON (`{ "findings": [ { category, attack, severity, action, text } ] }`).

**Failure handling:** advisory, like today: a failure is a warning, the spec stands. **Seam repair:** if the report has one or more `seam` findings, ONE more writer call (same writer seat) may rewrite **only** the `## Contract between parts` section and the `Files:` lines; the result goes through the same checks, and if it fails them the unrepaired spec stands and the build is sequential if `decideParallel` says so (already today's behaviour for a missing contract).

### 3.6 Budget check against the cap

Each stage is skipped (with a warning and `spec_discussion_skipped`) if `scheduler.capReached()` is true when it would start. Settle is never skipped by the cap: it falls back to the single planner call, which is the same cost as today.

### 3.7 Fallback to today's path

Any condition that makes the discussion unusable (fewer than 2 live debaters, writer failed twice, token cap reached before stage 1) runs the **unchanged** `runSpecStage` and then the old agents exactly as the off setting would, plus one warning. From that point the run is byte-identical to a run with the setting off, apart from the event and the warning.

---

## 4. The adversarial rounds

### 4.1 Rounds

| Round | Each debater does | Calls |
|---|---|---|
| 0 | brainstorm (stage 2) | 3 |
| 1 | attack only (no one has been attacked yet) | 3 |
| 2 | defend the round-1 attacks on it, revise, then attack again | 3 |
| Final | defend the round-2 attacks, revise, withdraw or hold own attacks. No new attacks. | 3 |

`spec.discussion.attackRounds` (1 to 3, default 2) is the number of rounds in which attacks are made. There is always one final defence round. With 3 attack rounds, round 3 is like round 2.
A debater with no attack against it and no pending withdrawal **skips** the final round (saves tokens).

### 4.2 Rotation of roles

Debaters are numbered 0..N-1 in the order of `spec.discussion.debaters`. In round r (r = 1, 2, ...), debater i is **primary attacker** of debater `(i + r) mod N`. With N = 3, round 1: 0 hits 1, 1 hits 2, 2 hits 0. Round 2: 0 hits 2, 1 hits 0, 2 hits 1. So after two rounds every proposal has had every other debater as primary attacker once. The primary attacker may make up to 5 attacks on that proposal; every other pair gets at most 2. The control (non-pushed) seat attacks like the others; the pushed seats are told in the attacker prompt that a proposal that is "different" gets no credit unless it survives (section 5.3).

### 4.3 What a point is

A **point** is one sub-phase (SP1..SP5) of the final board plus any `BREAKDOWN_VOTE` objection. The ledger keeps, per point: every attack (id, target, severity, scenario, test), its answers, and its status.

An **attack** has one of these states:

| State | When |
|---|---|
| `accepted` | the target debater wrote ACCEPT and revised the proposal block (code checks the block changed) |
| `rebutted` | REBUT with evidence, and the attacker answered WITHDRAW, or HOLD without NEW_EVIDENCE, or did not re-raise it after the final round |
| `contested` | REBUT with evidence, and the attacker answered HOLD **with** NEW_EVIDENCE, and the defender had no later round to answer |
| `unanswered` | no answer, or a REBUT with no evidence |

A point is **settled** when it has no attack in `contested` or `unanswered` with severity blocker or major, and exactly one proposal block remains the "winner" (see 4.5). Otherwise it is **open**.

### 4.4 Stopping a debate that only repeats itself

Mechanical, in `spec-discussion-rules.ts`:

1. **Repeat detection.** Two attacks are the same if they have the same target and their SCENARIO word sets (lowercase, stopwords removed) have Jaccard similarity of 0.6 or more. An attack that repeats a `rebutted` one without NEW_EVIDENCE is **dropped by code** and counted.
2. **Early stop.** After a round, if at least 80% of the attacks made were repeats or minor, or if the round produced no attack at blocker/major severity, no further attack round is run; go to the final defence (or straight to settle if nothing is open).
3. **No-change stop.** If a defence round produced no revised block and no ACCEPT, the next round is not run.
4. **Hard stops:** `attackRounds`, the token cap, and `spec.discussion.maxStageMs` (default 1,800,000 ms for the whole discussion; checked between rounds, not inside a call).

### 4.5 When they will not agree: a rule, not "the writer decides"

The rule is applied **by code** to each open point, in this order. The first step that gives an answer wins. The result is written next to the point in the writer's input and the writer may not overrule it.

1. **Blocker with evidence stands.** If an attack of severity `blocker` is `contested` or `unanswered`, the attacked proposal **loses**. The point goes to the best other surviving proposal for that sub-phase (step 2 decides which). A proposal that lost on a blocker cannot win by being "different".
2. **Least shared surface.** Among the surviving proposals, the winner is the one that (a) breaks no locked AC (checked from the debaters' own AC citations; a proposal with no AC citation is last), then (b) makes the Contract between parts **smaller** (fewer lines in its SP3 CONTRACT), then (c) names **fewer files**, then (d) introduces **fewer new concepts** (count of new types/modules in APPROACH, counted by the lines starting `NEW:`; debaters must mark them).
3. **Still tied: the control.** The control seat's proposal wins and the choice is recorded as `[defaulted]`.
4. **Risk tag.** If the point concerns something the PRD is silent on **and** a wrong pick is hard to undo (the `[risky]` definition in `SPEC_TAG_RULES`, `src/osa/spec-risky.ts`), the point is tagged `[risky]` in `SPEC_ASSUMPTIONS` whatever the rule chose. `[risky]` assumptions are listed in the approval summary the person reads before the build (`specRisky` in `pipeline.ts`). This is the existing human gate; it replaces a question.
5. **Breakdown objections.** An `OBJECT` on the Breakdown Sheet is open until two of three debaters wrote the same replacement in their proposals' APPROACH text; otherwise the Sheet's wording stands, tagged `[defaulted]`.

Steps 1 to 3 are deterministic given the board, so two runs of the code on the same board give the same winners. The model's only free choice is in writing the proposals and attacks.

---

## 5. The ambition push, adapted for code

**Where it may be used: the brainstorm only (stage 2), and only for the pushed seats.** It is never given to the breakdown, red-team, settle or outside-review prompts, and never to build, review, merge, checking or attestation (enforced in section 7, "Guard").

### 5.1 The two inputs

**(a) "Be delusional" (credit: Lauren Tan, @poteto: "your prompts should feel a little delusional").** The idea, as the owner described it (the original post was not read for this document): rewrite a tame request to be 10x to 100x more ambitious **on the same axis** (no scope bloat), always with (1) a hard invariant that cannot be broken, (2) a concrete falsifiable proof bar, (3) an honest floor: if the full target hits a real wall, the agent must prove the true ceiling instead of faking it. Four escalation modes: a 10x to 100x metric leap; radical subtraction (delete 50% or more while keeping every required behaviour); total systematization (sweep a whole surface into automated checks); exhaustive proof or counterexample.

**(b) antialgorithm** (https://github.com/mankidev/antialgorithm, MIT, Copyright (c) 2026 mankidev). I read the README and, through a summarising fetch tool, a **summary** of `SKILL.md` (not its verbatim text). What I can say it does, from that: before a creative answer the agent names "the default here is X" in one line and avoids X unless the context truly calls for it; swapping in the well-known opposite does not count as escaping; every choice needs a one-sentence reason drawn from the specific project; escapes can harden into new defaults, so a `moves.py` script logs the main move of each answer to compare with recent ones; final checks are "could this fit a different project?", "is it what most people would make first?", "can I justify it with a project fact?". It lists `seed.py`, `moves.py`, `rough.py`, `check.py` (Python 3, some need numpy/Pillow). **Its stated scope is creative work (names, stories, posters, UI).** The summary says it does **not** apply to code identifiers, bug fixes or fixed-form text. So using it for architecture is an adaptation outside what it was built for. **Marked unverified against the source:** the exact wording, the `visuals.md` content, whether architecture or decomposition choices fall inside or outside its "ideas and design" guidance. The implementer must read `SKILL.md` in full before writing the prompt.

### 5.2 Moves for architecture and decomposition

Each pushed proposal names its **DEFAULT** (the obvious design, one line), then one **MOVE** from this list (or its own), then the three guards. A move is a *kind* of change, so the control seat's plain proposal and the pushed ones differ in kind, not in naming.

| Move | What it means for code | Invariant it must keep | Proof bar (falsifiable) |
|---|---|---|---|
| Invert the obvious design | push instead of pull; derive instead of store; make the caller own the loop instead of the library | every AC still holds | the AC tests pass, plus one test that fails if the inversion is undone |
| Delete a layer | remove the adapter, wrapper, config object or class the obvious design has; call the thing directly | same public interface (signatures in the Contract unchanged) | line count of non-test code drops by a stated amount; same tests pass |
| Change the data representation | one array of tuples instead of a Map plus a list; one sorted structure instead of two indexes | same observable results on every AC example | a property test or table of inputs gives equal outputs for old and new representation |
| Replace a service with a data file | a lookup table, JSON file or constant instead of a module with logic | behaviour unchanged for every listed input | the table is checked by a test that enumerates every key |
| Make the parts share nothing | the Contract between parts has zero shared names; the seam is a file format or a plain data shape both read | the two parts can be built and tested alone | each part's tests run with the other part's directory deleted |
| Total systematization | replace a list of hand-written cases by one generator or table-driven test over the whole surface | every AC is still covered by a named check | the check list is produced by code and its size is stated |
| Exhaustive proof or counterexample | for a small domain, enumerate every input and check the property | the property is stated in one sentence | the enumeration runs and its count is printed, or a counterexample is found and named |
| Radical subtraction | cut 50% of the planned files/functions while keeping every AC | every AC test still passes | stated file and function counts before and after |

### 5.3 The be-delusional rewrite applied to a sub-phase, and the rule that picks the proposal

Prompt block inserted at `{{AMBITION}}` for pushed seats (draft text; the implementer reads antialgorithm's `SKILL.md` first and adjusts the "default" wording to it):

```
AMBITION (brainstorm only; nothing below is a requirement of the build).
For each sub-phase first write one line:  DEFAULT: <the obvious design>.   Do not use it unless this project forces it.
A swap for the well-known opposite is not a different design. Then pick ONE MOVE (invert, delete a layer, change the data representation,
replace a service with a data file, make the parts share nothing, systematize, prove exhaustively, subtract 50%) and rewrite the sub-phase
so that it is 10 times better on the SAME axis the PRD already cares about (fewer files, fewer shared names, fewer moving parts, more
behaviour covered by one check). No new scope, no new features. Every pushed proposal MUST carry:
 (1) INVARIANT  a hard thing that cannot break: the locked ACs and the Contract names stay as stated,
 (2) PROOF      a falsifiable bar: a test, a command or a count that shows it works,
 (3) FLOOR      if the full target hits a real wall, say where, prove the real ceiling, and fall back to it. Never fake it.
Give one sentence of WHY that uses a fact of THIS project (an AC id or a fact-pack line). If it could fit any project, rewrite it.
Also write MOVE: and DEFAULT: lines. Stay inside what coding agents can build with the tools in the fact pack.
```

**The rule that picks a proposal: "different AND still workable."**

* *Different:* the proposal's MOVE is not "none", its DEFAULT line differs from the control's APPROACH (code checks the MOVE line exists and the DEFAULT text is not repeated word for word in APPROACH).
* *Still workable:* it survived the attacks (no `contested`/`unanswered` blocker against it), every AC it touches is cited, its INVARIANT and PROOF fields are non-empty, and it has a FLOOR line if its claim is a number.
* A pushed proposal that is different but not workable **loses to** the control. A pushed proposal that is different and workable wins over the control **only if** step 2 of the resolution rule (4.5) gives it the smaller Contract or fewer files; a tie goes to the control. So ambition earns a win with a measurable gain, not with novelty.

### 5.4 Worked examples (benchmark tasks; both are in `bench/tasks/`)

**Example 1: `wordcount`** (Part A `tokenize(text)`, Part B `countWords(words)` in `bench/tasks/wordcount/task.json`).

*Tame brainstorm answer (control), SP3 Seams:*
```
APPROACH: Part A exports tokenize(text) returning string[]. Part B exports countWords(words: string[]) returning [word, count][].
          A small index.js re-exports both and a CLI file wires them: read stdin, tokenize, count, print.
WHY: matches AC1..AC4. INVARIANT: both functions are pure. PROOF: unit tests per function. RISK: CLI glue untested.
CONTRACT: tokenize | (text: string) => string[] | A | B ... (B takes the array A returns)
```
*Pushed answer (move: delete a layer + make the parts share nothing), SP2/SP3:*
```
DEFAULT: three modules (tokenize, count, an index/CLI that wires them).
MOVE: delete a layer. No index.js. The seam is "an array of lowercase strings" which both parts already use; neither imports the other.
APPROACH: Part A src/tokenize.js (one regex, Unicode letters, digits, apostrophes; trim apostrophes). Part B src/count.js (one Map pass, one sort).
          The two modules do not import each other and nothing wires them in src/. The only shared fact is the data shape "string[]".
INVARIANT: every AC example from the PRD gives the same output; function names and signatures unchanged.
PROOF: a table test in each part; each part's tests pass with the other's directory deleted; non-test source <= 40 lines in total (stated count).
FLOOR: if the Unicode rule cannot be done in one regex, say so and prove the real minimum with a test over the PRD's examples.
WHY: AC1 and AC2 already name the two functions, so a wiring module is a third thing no AC asks for.
CONTRACT: 1 line: "string[] of lowercase words | A produces, B consumes".
```
The pushed seat gets credit only if it survives: an attacker would try `tokenize("don't")` and `countWords([])` against it (the PRD's edge cases). It survives, has a Contract of one line against the control's three, and wins under 4.5 step 2(b).

**Example 2: `lru`** (Part A `LruCache`, Part B `CacheStats` in `bench/tasks/lru/task.json`; `CacheStats` must stay separate from the cache by the task's own text).

*Tame answer (control), SP2:*
```
APPROACH: LruCache with a Map plus a doubly linked list for O(1) get/set/evict. CacheStats counts hits and misses; LruCache takes an optional stats object.
RISK: the optional stats object couples A to B.
CONTRACT: CacheStats.hit() and CacheStats.miss() are called by LruCache.get | owner B | used by A
```
*Pushed answer (move: change the data representation + make the parts share nothing):*
```
DEFAULT: Map + doubly linked list, with a stats hook in the cache.
MOVE: change the data representation. A JS Map already iterates in insertion order, so "least recently used" is the first key:
      get() deletes and re-sets the key to make it newest; set() evicts map.keys().next().value when size exceeds capacity. No linked list.
      And the cache does NOT call CacheStats. The caller does: stats.hit() / stats.miss() around get(). Neither part imports the other.
INVARIANT: keys() returns least to most recently used; has() does not change order; RangeError for capacity < 1 or non-integer.
PROOF: a test that fills a capacity-3 cache, touches keys in a stated order, and checks keys(); a 1,000-operation randomized test against a
       reference list-based model (written in the test); non-test source of Part A <= 25 lines (stated count).
FLOOR: if a hidden AC needs O(1) with deletion under heavy churn, state the measured cost on 100k operations and keep Map (it is amortised O(1) in V8; not verified here).
WHY: AC for keys() order is exactly Map's insertion order; the task says the two modules must not import each other.
CONTRACT: none. (The caller composes them: `if (cache.has(k)) stats.hit(); else stats.miss();`, shown in the README of Part B.)
```
A tame attacker would answer: "has-then-get is a double lookup that changes order" (SCENARIO: `get` after `has` for the stats pattern; TEST: order check). The pushed seat ACCEPTs and changes the README line to `const v = cache.get(k); v === undefined ? stats.miss() : stats.hit();` (wrong if a stored value is `undefined`; the next round's attack finds that, and the fix is "use `has` first, it does not change order", which is already in the PRD). That is the debate working as intended.

**Guard against copying these examples:** they are *illustrations in this document only*. They are not placed in any prompt, because a prompt example becomes the new default the antialgorithm README warns about ("escape becomes a default").

---

## 6. What replaces the contract-between-parts problem

### 6.1 What the contract branch requires (read on `origin/feat/swarm-part-reviewers`, commit `175edb5`, `f8f2e3d`)

* `CONTRACT_HEADING = "## Contract between parts"` (`src/dispatch/phase-shape.ts`). `FILES_DECLARATION_RULES` now says: when the parts are independent (a), the spec MUST have a `## Contract between parts` section of its own (not inside a part), listing EVERY name, function or class signature, module export, file format, CLI flag or data shape that one part provides and the other uses, and which part owns each.
* `hasContractSection(specMd)` (`part-split.ts`) checks the heading (outside code fences) has at least one non-empty line under it. `decideParallel` refuses parallel with no contract. `fixableDeclarationProblem` adds the contract problem, so `reaskDeclaration` asks the author once.
* Builders are told to build against the contract exactly and to record a wrong or missing contract in `open_questions`. The part reviewer and seam check judge against it (`src/dispatch/prompt.ts`, `part-reviewer.ts`).
* Not on `integrate/six` yet: those prompts and the `hasContractSection` function exist only on the branch. This design assumes that branch lands first (build plan, step 0).

### 6.2 How the settle step produces it

1. **Source of the section = the settled SP3 point.** Each debater's SP3 proposal is written as `CONTRACT:` lines (`name | signature or shape | owner | user`). Code merges the winner's lines (4.5) into a list and passes them to the writer under `SETTLED POINTS`.
2. **Source of the `Files:` lines = the settled SP2 point** (`FILES_A:` / `FILES_B:`). Code pre-checks them with `planPartSplit` before the writer is called. A pre-check failure (overlap, shared file, manifest or lockfile named, unsafe path) is an **attack** on SP2 raised by code in the next round (`A<r>.code`, severity blocker, TEST = the refusal text from `planPartSplit`). If there is no round left, the winner is the SP2 proposal that passes, else the fallback (3.7).
3. **The writer writes one line per shared item** in the `- \`name\` | shape | owned by | used by` form. The writer must not add names that are not in the settled SP3 point; the new mechanical ownership check (6.3, check N1) catches that.
4. **The outside reviewer's `seam` category** (3.5) checks the section from the builder's side, with one repair allowed.
5. **If the settled SP3 point is empty** (the parts really share nothing, as in the pushed `lru` answer above) the section is still written, with one line: "The parts share no names. The only seam is: <one sentence>." That satisfies `hasContractSection` (it needs one non-empty line) and tells the builders there is nothing to guess.

### 6.3 Mechanical checks that already exist and still apply, and the new ones

| Check | Where | Status |
|---|---|---|
| Four markers present; phase count; light-run cap | `parseSpecReply`, `validateSpecReply` | exists, unchanged |
| Part A / Part B headings (two parts) or none (one part) | `assertPartCount` | exists |
| Every `AC<n>` mapped; context lists them all | `checkCoverage`, `assertContextListsAll` | exists |
| No planted directives | `assertNoPlantedDirectives` | exists |
| Assumption tags | `SPEC_TAG_RULES`, `tagUntagged` | exists |
| `Files:` per part valid and disjoint; or `Parts are not independent.` + `Reason:` | `planPartSplit`, `fixableDeclarationProblem`, `reaskDeclaration` | exists |
| Contract section present | `hasContractSection`, `decideParallel` (branch `feat/swarm-part-reviewers`) | exists on the branch |
| Doc sources | `ensureDocSources` | exists |
| **N1 contract ownership** | every backticked identifier in the Contract section appears in the section of its owner part (`## Part A` or `## Part B`) as text | **new**, pure, advisory first (warning), blocking after the benchmark shows low false positives |
| **N2 settlement complete** | every point id has one `SETTLEMENT` line | new, mirrors `readDispositions` |
| **N3 Files vs contract** | a Contract item owned by Part A whose name's file is in Part B's `Files:` list is a warning (heuristic: identifier next to a path in the contract line) | new, advisory |

---

## 7. Interaction with existing agents and settings

### 7.1 Table

Corrections to the brief, from reading the code: (1) **SW4 does not merge several whole drafts.** `runSpecSwarmStage` takes **one** draft from `runSpecStage`, runs critics in parallel on it (architecture, implication, red-team, fidelity), then the planner writes one merged spec (`runSpecMerge`). The owner's second worry (critique that arrives after the plan is written just gets defended) **does** apply to it: the critics read `draftSpec`, and the merge writer is the draft's author. (2) **The pre-mortem is not in the spec stage.** It runs after each accepted build phase against the built code in a disposable copy (`createPremortemStage`, `afterPhase`), so it cannot be folded into a spec discussion.

| Existing piece | Where | Decision | Reason from the code |
|---|---|---|---|
| Lateral architecture agent | `src/agents/lateral-architecture.ts`; `runArchitectureDecision` in `spec.ts` | **Fold in** (brainstorm + SP2 point). **Retire only after the benchmark** | It runs after the plan exists and the planner then decides alone ("Keeping your plan is a fine outcome"). Brainstorm before the plan fixes the order. Its output (alternatives with pros/cons, `leaning`) is also what feeds the `Architecture decision` section and the run report's `architecture` field, so the settle step must write that section. Not deleted until measured. |
| Implication agent | `src/agents/implication.ts`, `applyImplications`, `agents.implication` (default ON) | **Fold in.** Becomes a required output of the settle step (`## Implications` with `S<n>.` lines and out-of-scope lines). **Retire only after the benchmark** | `collectCriteria` reads `S<n>.` lines, so the format must be kept. Today it is deterministic after one model call; the settler writing it is cheaper but loses a separate reader, so the benchmark compares counts and usefulness of S-criteria. |
| Red-team agent | `src/agents/red-team.ts`, `agents.redTeam` (default OFF) | **Fold in** as the attack rounds **and keep the code** as the outside reviewer's engine | Its JSON schema, severities and `applyRedTeam` (`R<n>.`) are reused unchanged. Its template layers (frame / role / output / inputs) already allow a new ROLE layer. |
| Fidelity agent | `src/agents/fidelity.ts` (only inside SW4) | **Keep**, run once beside the outside reviewer | It is the only check that compares the final spec with the person's own request wording; debaters could drift from it together. |
| Pre-mortem | `src/premortem/*`, `premortem.mode` (default ON, not on light) | **Keep, untouched** | It attacks built code with commands and its `Finding` records and `SuiteOutcome` feed the suite gate (`evaluatePremortem` closes a finding only when the suite passed). Different object, different time. |
| Spec swarm SW4 | `spec-swarm*.ts`, `spec-merge.ts`, `spec-swarm-stage.ts`; on when `providers.pool` is set and not light | **Mutually exclusive** with the discussion. When `spec.discussion.enabled` is true, `swarmOn` is false. **Retire-after-benchmark** if the discussion wins | The discussion replaces its job. With the discussion off, SW4 is untouched. |
| Interrogation questions | `src/osa/intake.ts` (`recommendedQuestions`, up to 3, only for broad requests, answers optional) and the CLI prompt | **Keep, at intake only. Add none in the spec stage** | The spec stage never asks anyone: `spec.ts` says so at the top, and the run is unattended after the lock. A question there would stop an unattended run. What the discussion cannot settle becomes a tagged assumption, and `[risky]` ones already appear in the approval summary before the build starts. (Owner decision D4.) |
| Application agent | `src/agents/application.ts` | **Keep** | Reads `AC<n>`, `S<n>`, `R<n>` lines. Settle and outside review keep those formats. |

### 7.2 The three caveats

| Caveat | Agree? | Reason from the code |
|---|---|---|
| (i) Keep ONE fresh outside reviewer that did not take part | **Agree** | Debaters share the PRD, the fact pack and the board; `independenceOf` already treats a shared model as weak independence. The outside reviewer is the only agent chosen **for** independence (`chooseReviewerSeat`). Today's SW4 critics are routed away from the planner's provider (`routeSpecCritics`) for the same reason. |
| (ii) Keep the pre-mortem's output format; the suite gate reads its findings | **Agree, with a correction**: the pre-mortem is not part of the discussion at all | `PremortemReportSchema`, `Finding` (`PM<phase>-<n>` ids), `SuiteOutcome` and the closing rule in `evaluatePremortem` are read by the suite gate and by `readOpenFindings` on resume. Nothing in this design writes them. If a spec-time attack were ever to be made pre-mortem-shaped, it would need the same evidence fields (`command`, `output`); the design avoids this. |
| (iii) Retire an old agent only after a benchmark shows the discussion matches or beats it | **Agree** | The old agents are cheap (about 10k tokens each) and their outputs feed other code (`architecture`, `implications`, `S<n>`/`R<n>`). The discussion also changes who writes the spec, so a regression could hide behind a missing check. Section 9 sets the threshold per agent. |

### 7.3 New settings (zod, off by default)

One new optional top-level key, `spec`, in `OsaConfig` (`src/domain/osa-config.ts`). It is `.optional()` (not `.prefault({})`) on purpose: this is the same pattern as `build.parallel.overlapReview` and `partReviewers`, and it means `defaultOsaConfig()` and a parsed `{}` config are **unchanged** (no new key appears), which is what makes "off is byte-identical" cheap to prove. Everything inside is `strictObject`.

| Setting | Type, default | What it does |
|---|---|---|
| `spec.discussion.enabled` | boolean, `false` | Master switch. Absent or false: today's spec stage, byte for byte. |
| `spec.discussion.debaters` | array of `{ provider, model? }`, 2 to 4 entries; absent = `resolvePool(config, ...)` seats, at most 3 | The debaters. Same provider repeated is allowed only with different `model` values; the same seat twice is refused (as `providers.pool` refuses a repeated provider). |
| `spec.discussion.attackRounds` | int 1 to 3, `2` | Rounds in which attacks are made (a final defence round is always added). |
| `spec.discussion.ambition` | `"on"` \| `"off"`, `"on"` | `on`: all debaters except the last get the ambition block. `off`: nobody does (a measurement arm). |
| `spec.discussion.writer` | `{ provider, model? }`, absent = `plannerSeatOf(config)` | The one writer (and the reconcile call). |
| `spec.discussion.outsideReviewer` | `{ provider, model? }`, absent = most independent non-debater seat | The fresh reviewer. |
| `spec.discussion.factPackFile` | repo-relative string, absent | A pack written by the scout. Absent = baseline pack built by code. A file over the size cap is cut and warned. |
| `spec.discussion.factPackMaxChars` | int 4,000 to 60,000, `24000` | The size cap. |
| `spec.discussion.maxStageMs` | int 60,000 to 7,200,000, `1800000` | Wall budget for stages 1 to 3; checked between rounds. |
| `spec.discussion.seamRepair` | boolean, `true` | Allow the one Contract repair after a `seam` finding. |

`roles` (`applyRoles` in `osa-config.ts`) could also name a `specDebater`; not in the first version (Decision D8).

New events (`src/osa/events.ts`): `spec_discussion_started`, `spec_breakdown_done`, `spec_brainstorm_done`, `spec_round_done` (attacks, accepted, rebutted, open, repeats dropped), `spec_discussion_settled`, `spec_outside_review_done`, `spec_discussion_fallback`, `spec_discussion_skipped`. Notes go to `runs/<id>/spec-discussion/` (breakdown, proposals, ledger, rule decisions, per-call token use), outside the approved spec folder.

### 7.4 Guard: where the ambition text may not go

`spec-discussion-ambition.ts` exports one string. Test (`spec-discussion-guard.test.ts`): (1) a static check that no file under `src/` other than `spec-discussion-prompts.ts` (brainstorm builder) imports it; (2) `buildBreakdownPrompt`, the attacker, defender, settler, outside-reviewer, `buildSpecPrompt`, the build prompts in `src/dispatch/prompt.ts`, `part-reviewer.ts`, `premortem.ts` and `application.ts` do not contain a fixed marker line from the ambition text (`AMBITION (brainstorm only`); (3) the control seat's brainstorm prompt does not contain it. This meets "neither input may be used in build, review, merge, checking or attestation".

### 7.5 Attribution for antialgorithm

Harnessify is Apache-2.0 (`NOTICE`); third-party MIT notices live in `docs/osa/ATTRIBUTION.md` (it has the pattern: project, licence, what was adapted, the licence text) and the pre-mortem port is named in `NOTICE`. If any wording of `SKILL.md` is reused (even adapted), MIT requires the copyright notice and permission text to travel with it. Where it would go:

* `docs/osa/ATTRIBUTION.md`: a new section "antialgorithm (MIT)", project URL, **Copyright (c) 2026 mankidev** (the line was returned by a fetch of its `LICENSE`; the implementer must re-read the file and copy the full MIT text exactly), what was adapted (the "name the default, then move away for a project reason" step, the "escape becomes a default" check, the one-sentence project-fact reason), and what was changed (code and architecture instead of creative work; no Python scripts; per-run move log only).
* `NOTICE`: one added sentence pointing to that section.
* A header comment in `src/osa/spec-discussion-ambition.ts`: source, licence, copyright, "changed for Harnessify".
* If the implementer writes the ambition text entirely in their own words from the idea alone, no text is copied and the notice is still advisable as credit. The "be-delusional" idea is credited to Lauren Tan (@poteto) in the same section and in the file header (an idea, not a licensed work; no licence text applies).

This document adds none of those files (the task allows new files under `docs/osa/` only).

---

## 8. Light runs and full runs

| Level | Behaviour |
|---|---|
| `light` (`processLevel === "light"`) | The discussion **never runs**, even if enabled. A light run has `shape.parts === 1`, `maxPhases` cap (default 2), and a cheap single spec call. The pipeline test for the off path already covers light (`light-pipeline-e2e.test.ts`). A one-line warning says the discussion was skipped for a light run. |
| `full`, `spec.discussion.enabled` false | Today's behaviour, byte-identical. |
| `full`, enabled, `parallel.enabled` false | Runs. `shape.requireFiles` is false: SP3 is still discussed (the builders run in sequence and benefit from agreed names), but the `## Contract between parts` section is only required when `requireFiles` is true; if present it is kept. |
| `full`, enabled, `parallel.enabled` true | Runs with the Files and Contract requirements. This is the case the feature is for. |
| A resumed or reused spec (`isReusableSpec`, `--from-spec`, `resumeBuild`) | Not re-run. The reuse path at about line 1298 of `pipeline.ts` reads the saved spec as it does today; the discussion only runs where `runSpecStage` runs now. |

The settings do not change the level classifier (`process-level.ts`).

---

## 9. Measurement plan

### 9.1 Design

**Question:** does the discussion make the build cleaner, enough to pay about 9 times the spec tokens?

**Arms** (same task, same repeat, interleaved like the existing bench):

| Arm | `spec.discussion` | Notes |
|---|---|---|
| S0 baseline | off | today's single planner call, default agents (implication on, lateral on) |
| S1 discussion | on, `ambition: "on"`, 3 debaters, 2 rounds | the proposal |
| S2 discussion, no ambition | on, `ambition: "off"` | isolates what the ambition push adds (the owner may drop it if S1 is not better than S2) |
| S3 padded single | off, but the single planner is given the same extra token budget in a longer prompt asking for self-critique | the honest check that "more tokens" is not the cause |

All arms use `build.parallel.enabled: true` (and `partReviewers: false`, the same for all arms), research and pre-mortem **off** as `BUILD_ONLY` does in `bench/lib/real.ts` (so only the spec layer changes), and the same two providers.

**Tasks:** the five in `bench/tasks/` (`wordcount`, `slug`, `csv2json`, `dateparse`, `lru`). They are tiny and the spec rarely matters on them, so add **two harder tasks** with a real seam (for example a parser plus a renderer with a shared AST, and a CLI plus a storage module with a file format between them). Each task is two parts by design, which is the shape the contract problem lives in. Without the two harder tasks the benchmark cannot show a difference; with only the five, a tie is the likely result (state this in the report).

**Repeats:** 5 per arm per task (the existing `docs/osa/MEASURING.md` asks for at least 3; the spec call is noisy). 7 tasks x 4 arms x 5 = 140 builds. Cost: not estimated from real prices here; the spec part alone at about 387k tokens for S1/S2 x 35 runs each is about 27M tokens, plus the builds (about 100k to 170k each per `task.json`) of about 23M. The runner already prints an estimate and refuses without `--confirm-spend`.

### 9.2 Metrics

| Metric | How measured | Source |
|---|---|---|
| **M1 Reviewer edits** | files the combined review changed (a seam-fix proxy): the paths in `combined_review_suite_rerun` events; count of changed files and lines | `events.jsonl` (event exists on `feat/swarm-part-reviewers`) |
| **M2 Failed builds** | a build that did not finish `ok`, or the suite rerun failed, or `parallel_engaged` false because the spec was refused (no contract / bad Files) | measurement record, `RunRow.error`, `decideParallel` reason in the run warnings |
| **M3 Seam defects** | acceptance checks that fail in this arm and pass, by name, in the same task and repeat of S0 (the existing "extra defects" rule) plus a new check set per task that tests the seam only (a test that imports both parts) | `acceptance.mjs`; new `seam.mjs` per task |
| **M4 Defects missed by the spec** | defects the **pre-mortem** (turned on in a second pass, `--premortem`) confirms against the built code per run | `PremortemVerdict.newlyConfirmed` |
| **M5 Spec time** | wall time of the `spec` stage | `measurements.json` `stages` |
| **M6 Spec tokens** | tokens of the spec stage (the `token_breakdown` event scoped to the stage; if only run-level exists, difference between arms with research and build equal) | `src/osa/tokens.ts`, `events.jsonl` |
| **M7 Spec size and vagueness** | bytes of `PHASE_1_SPEC.md` (`spec_sizes` in the record); count of **concrete tokens** (backticked identifiers, file paths, numbers, `AC<n>` ids) per 1,000 characters; count of hedge words ("should", "may", "appropriate", "as needed", "etc") per 1,000 characters; `Files:` and Contract lines present | pure script over the spec text |
| **M8 Contract exactness** | for each Contract line: does the identifier exist in the built code with the same signature (a script using the task's reference check) | `seam.mjs` |
| **M9 Old-agent parity** | for retiring: number of `S<n>` and `R<n>` criteria, and how many are judged material by a blind reader (a human or a third model that does not see the arm name) | the spec text |

### 9.3 Thresholds (stated as numbers; chosen by the author of this document, the owner may change them, Decision D6)

**Adopt as an opt-in feature** (S1 against S0, per-task medians then summed, as the existing `bench/lib/compare.ts` does):

* M1: at least **30% fewer** changed files in the combined review.
* M2: failed builds **not higher**, and at least 1 fewer in total over the 35 paired runs. (A tie here means no adoption.)
* M3: **no extra** seam defect in more than 2 of 35 paired runs, and total seam defects at least **25% lower**.
* M5: spec time at most **3.0x** S0.  M6: spec tokens at most **12x** S0.
* M7 (anti-vagueness): bytes of the spec at most **1.5x** S0, concrete tokens per 1,000 characters **not lower** than S0 minus 10%, hedge words per 1,000 characters **not higher** than S0 plus 10%.
* S1 must also beat **S3** (padded single) on M1 or M3; if it does not, the gain is from tokens, not from the discussion.

**Retire an old agent** (implication, red-team, lateral): the discussion arm must have, on M9, **at least as many material** S/R criteria as S0's agent set, and no more defects on M4. Until then they stay.

**Keep the ambition push** only if S1 beats S2 by at least 10% on M1 or M3 with M2 not worse. Otherwise set `ambition` default to `"off"` and keep the code as an option.

### 9.4 What result would make us drop the idea

* S1 does not beat S0 on **both** M1 and M3 by the margins above after 5 repeats on the 7 tasks; **or**
* S1 matches S3 (padding) on M1 and M3; **or**
* M7 shows the spec got longer and vaguer (bytes above 1.5x with concrete-token density 10% lower) without a seam gain; **or**
* M2 is worse (the discussion produces more refused parallel declarations or more failed builds); **or**
* M6 above 12x with no clear gain.

On any of these, the feature stays off, the code is not extended, and the report is committed to `docs/osa/`.

### 9.5 The honest risk: more agents may write a longer, vaguer spec

The mechanism is plausible: each debater adds a caveat; the writer includes them all to be safe; "should consider" replaces a decision. How the benchmark detects it: M7 measures size and concreteness directly, **S3** separates "more tokens" from "more agents", and **M8** checks that the Contract names are exact, which a vague spec fails. Design defences already in the plan: attacks need a SCENARIO and a TEST, a rebuttal needs evidence, the writer is told not to restate settled points, size is not capped (`buildSpecPrompt` says length is guidance only, about 15 KB), but the fallback is not triggered by size. If M7 fails, the first fix to try (not applied now) is to let the writer drop every point that no AC or contract line depends on.

### 9.6 Adding a spec-layer mode to `bench/`

Facts read from the bench code: the runner builds two `Variant`s, `"sequential"` and `"swarm"` (`bench/lib/types.ts`); `realConfig(variant, providers, layers)` in `bench/lib/real.ts` writes `osa.config.json` where only `build.parallel.enabled` differs; `BenchLayers` has `research`, `premortem`, `overlapReview`; `bench/run.ts` takes `--mode`, `--tasks`, `--repeats`, `--part-reviewers` (on the contract branch).

1. `types.ts`: add `Variant` values `"spec-single"`, `"spec-discussion"`, `"spec-discussion-plain"`, `"spec-padded"`, behind a new `--layer spec` option (so the existing build comparison is untouched).
2. `real.ts`: for the spec layer, `realConfig` sets `build.parallel.enabled: true` for all arms and the `spec.discussion` block per arm; `BenchLayers` gets `specDiscussion?: { ambition: boolean }`.
3. `measure.ts`: read the spec stage wall time (`stages`), the `spec_sizes` entry, the stage token events; add M7 as a pure function over the spec text (unit tested with fake spec strings).
4. `compare.ts`: a spec-layer comparison table with the thresholds in 9.3 as constants, verdicts `PASS` / `FAIL` / `NO DATA` as today (a missing number is never a pass).
5. Per task `seam.mjs`: a test that imports both parts and exercises the seam; the two new harder tasks.
6. `fake.ts`: fake spec-layer profiles (`typical`, `vague`, `long`) so the comparison logic is tested without models (`bench.test.ts` style). Fake mode proves nothing about the discussion; it tests the harness only, as the bench README already says of the swarm.

---

## 10. Build plan

Each step is one cloud job (a branch, tests, one pull request). **Step 0** is a dependency, not part of this design. Steps marked **P** can run at the same time as others in the same row.

| # | Step | Files to add or change | Tests required | Needs | Parallel? |
|---|---|---|---|---|---|
| 0 | Land `feat/swarm-part-reviewers` (contract section, `hasContractSection`, reask) on the integration branch | (existing work) | its own | | before all |
| 1 | **Config + events.** Optional `spec.discussion.*` zod keys, events, docs of keys | `osa-config.ts`, `events.ts` | schema tests (unknown key refused, defaults, ranges); a test that `defaultOsaConfig()` is deep-equal to the one before the change; `{}` parses with no `spec` key | 0 | **P** with 2, 3 |
| 2 | **Fact pack.** Type, renderer, size cap, deterministic baseline builder | `src/osa/fact-pack.ts` + test | cap cut order, `[cut: N]` marker, untrusted wrapping, stable bytes for the same input | | **P** with 1, 3 |
| 3 | **Pure rules.** Point ledger, attack/defence parsers, repeat detection, settled/open, resolution rule 4.5, rotation | `spec-discussion-rules.ts` + test | table tests for every resolution step; determinism (same board, same winners); repeat Jaccard cases; rotation for N = 2, 3, 4 | | **P** with 1, 2 |
| 4 | **Prompts and parsers**, no model calls: breakdown, reconcile, brainstorm, attacker, defender, settler additions, outside-reviewer template | `spec-discussion-prompts.ts`, `spec-discussion-ambition.ts` + tests | prompt snapshot tests; parser tests incl. malformed lines; **guard test 7.4**; "no ambition text in control prompt" | 3 | after 3 |
| 5 | **Orchestrator** `runSpecDiscussion` with fake `TextCall` | `spec-discussion.ts` + test | full flow with scripted replies; one debater fails; two fail (fallback); cap reached mid-way; stagnation stop; `maxStageMs`; events order; notes files written | 1, 2, 3, 4 | |
| 6 | **Writer via `runSpecStage`**: additive `settle` input and `extraSections`; `SETTLEMENT` cut and N2 check | `spec.ts` (additive), `spec-discussion.ts` | with `settle` absent, `buildSpecPrompt` output equals the current output byte for byte (golden string); settlement missing line retried; rejected point warned | 5 | |
| 7 | **Pipeline wiring** + skip of SW4 / lateral / implication / red-team when the discussion made the spec; fallback; light skip; the `Architecture decision` section | `pipeline.ts`, `spec-discussion.ts` | `pipeline` tests: off = unchanged (existing tests pass untouched); on + fake providers writes a valid spec with Files and Contract; light never runs it; fallback path = off path; resume/reuse untouched | 6 | |
| 8 | **Outside reviewer + fidelity + seam repair** | `spec-discussion.ts`, red-team template string | applies `R<n>.` via `applyRedTeam`; seam finding triggers one repair that only changes the Contract; repair failure keeps the spec | 7 | **P** with 9 |
| 9 | **Contract checks N1 to N3** | `src/dispatch/part-split.ts` or a new `contract-check.ts` | pure tests incl. code fences, identifiers in both parts, empty contract line | 0 | **P**, any time after 0 |
| 10 | **Bench spec-layer mode** (9.6), two harder tasks with `seam.mjs` | `bench/lib/*`, `bench/run.ts`, `bench/tasks/*` | fake-mode tests for arms, M7 function, thresholds; reference solutions pass the new checks | 1 | **P** with 2 to 9 |
| 11 | **Real benchmark run** (spends tokens; owner approves the spend first) and report | `docs/osa/spec-discussion-results.md` | n/a | 7, 8, 10 | |
| 12 | **Docs and defaults entry**: `DEFAULT_CHANGES.md` entry ("opt-in, default off"), README settings row, `ATTRIBUTION.md` + `NOTICE` for antialgorithm, **after** the implementer has read its full `SKILL.md` | docs | the repo's doc tests (`parallel-parts-doc.test.ts` style, if any apply) | 7 | with 11 |
| 13 | **(Separate project)** the scout: a Haiku agent writing `FactPack` | outside this design | | 2 | any time after 2 |

Order in one line: 0, then {1, 2, 3, 9, 10} at once, then 4, then 5, 6, 7, then {8, 11, 12}.

---

## 11. Risks and open questions

### Risks

| Risk | Why | Mitigation |
|---|---|---|
| Longer, vaguer spec | see 9.5 | M7, S3 arm, threshold, evidence rule |
| Cost is high on paper (about 387k tokens) | 20 calls, shared prefix repeated | 2 debaters, skip idle final round, cache (unverified), cap check per round |
| Debaters share blind spots | same providers, same prefix | outside reviewer; at least one control seat; `independenceOf` warnings |
| Ambition produces clever but fragile designs | novelty is rewarded | "different AND still workable" rule; ties go to the control; S2 arm to measure |
| The rule in 4.5 picks the "smaller contract" even when a bigger one is right | it is a heuristic | blockers beat size; the benchmark M3 and M8 show if it hurts; settle may add contract lines the outside reviewer finds missing |
| Prompt injection through fact pack or research text | repo and web text enter 3 more prompts | `wrapUntrusted`, `UNTRUSTED_RULES`, `assertNoPlantedDirectives` on the final spec (all existing); no tool use in debater calls (`webSearch: false`, `tier: "research-grade"` as the spec call) |
| Debater output flooding (a model writes 20k tokens) | free text | per-field caps in the parser; `[cut]`; a call over its cap is retried once with a limit |
| The contract branch changes after this was written | it is open work | step 0; re-read `phase-shape.ts` before step 7 |
| Python scripts of antialgorithm are not usable | Harnessify has no Python dependency (`ATTRIBUTION.md`) | not used; the move log is per run, in TypeScript |
| antialgorithm is a creative-work skill | stated scope excludes code identifiers and bug fixes | unverified adaptation; S2 arm tests whether it helps at all |
| Spec reuse hides a regression | `isReusableSpec` reuses a saved spec | the discussion's settings are part of nothing hashed today; if the owner wants different specs per setting, the spec-gate record would need the setting (open question 3) |

### Open questions (not answered by the code)

1. Do the provider CLIs reuse a cached prefix across calls in print mode? (Unverified; the estimate does not assume it.)
2. What is real per-call latency for a 20k-token prompt on each provider? (The time estimate uses 90 to 180 s; not measured.)
3. Should the saved spec record `spec.discussion.*` so a reused spec says how it was made? (Recommend yes, in the measurement record only; not in the gate hash.)
4. Does `runSpecStage` with a larger `extraSections` stay within each CLI's prompt limit? Prefix 12k + board 12k tokens is well inside Claude's; the smaller providers' limits were not checked.
5. The Kiro CLI runs text calls in an empty scratch directory (`emptyWorkingDirectory` capability in `text-provider.ts`), so a Kiro debater cannot read the repo; it relies entirely on the fact pack. Acceptable by design, but it makes the pack's quality matter more.

---

## Decisions for the owner

| # | Decision | My recommendation | Why |
|---|---|---|---|
| D1 | Build this at all, behind the setting, off by default? | **Yes, as an experiment**: steps 0 to 10 first, then the real benchmark (step 11) before any default change. | The cost is bounded (one project run), the fallback is the current path, and the benchmark has clear numbers to drop it. |
| D2 | Number of debaters: 2 or 3 | **3** (two pushed, one control) | The control gives a baseline inside every run and the tie-break rule needs it; 2 saves about 130k tokens. Revisit after S1 data. |
| D3 | Attack rounds | **2 plus a final defence** | One round gives no answer to attacks; three is more repetition than information (4.4 stops it anyway). |
| D4 | Ask the human when the discussion cannot settle a point? | **No question in the spec stage.** Tag `[risky]` and show it in the approval summary. | The spec stage is unattended by design (`spec.ts` header); `[risky]` assumptions already stop at approval. Intake questions stay as they are. |
| D5 | Keep the outside reviewer separate from the debaters, and run fidelity beside it? | **Yes to both** | See caveat (i); fidelity is the only check against the person's own words. |
| D6 | The benchmark thresholds in 9.3 (30% fewer reviewer edits, 25% fewer seam defects, 3x time, 12x tokens, 1.5x size) | **Accept as the starting bar** | They are mine, not measured. The owner may tighten the cost caps. |
| D7 | Retire the old agents? | **Not now.** Only after step 11 and the M9 rule. | Caveat (iii); they are cheap and other code reads their formats. |
| D8 | Make the ambition push part of the first release? | **Yes, but as the S2 comparison**: shipped with `ambition: "on"`, dropped to `"off"` default if S1 does not beat S2 by 10% | It is the least proven part, and it is built on a creative-work skill I could only read in summary. |
| D9 | Contract ownership check N1: warn or block? | **Warn first, block after** the benchmark shows few false positives | A heuristic over free text will have false positives. |
| D10 | Add two harder benchmark tasks | **Yes** | The five tiny tasks can show no difference. |
| D11 | Who builds the scout and the real fact pack, and when | **Separate project, after step 2** | The baseline pack makes the discussion testable without it. |
| D12 | Spend approval for step 11 (about 50M tokens at 140 builds; estimate, not a quote) | **Approve a smaller first run: 3 repeats, 5 tasks, arms S0/S1 only** (about 12M), then widen | Finds a clear loss cheaply. |

---

## 12. Sources

### Read in this repository (branch `integrate/six`, and `origin/feat/swarm-part-reviewers` where noted)

* `src/osa/spec.ts` (all): `runSpecStage`, `buildSpecPrompt`, `parseSpecReply`, `validateSpecReply`, `reaskDeclaration`, `runArchitectureDecision`, `SpecExtraSection`.
* `src/osa/pipeline.ts` lines about 1290 to 1500 (spec section), plus grep of the premortem and swarm wiring at lines about 1942 to 2180.
* `src/osa/spec-swarm-stage.ts`, `spec-swarm.ts`, `spec-swarm-routing.ts`, `spec-merge.ts` (head and the disposition parsing).
* `src/agents/lateral-architecture.ts`, `implication.ts`, `red-team.ts` (schema, default template), `application.ts` (`collectCriteria`), list of `fidelity.ts`.
* `src/premortem/premortem.ts` (schemas, `evaluatePremortem`, prompt), `src/premortem/stage.ts` (exports), `docs/osa/PREMORTEM.md` (grep).
* `src/dispatch/phase-shape.ts`, `src/dispatch/part-split.ts` (both on the integration branch and, by `git diff`, as changed on `feat/swarm-part-reviewers`: `CONTRACT_HEADING`, `hasContractSection`, `fixableDeclarationProblem`, `FILES_DECLARATION_RULES`); `src/osa/parallel-decision.ts` and `src/dispatch/prompt.ts` diffs of that branch (contract lines).
* `src/domain/osa-config.ts` (`AgentsConfig`, `PremortemConfig`, `ProvidersConfig`, `OsaConfig`, `ProcessConfig`), `src/osa/seats.ts` (head), `src/ports/text-provider.ts`.
* `src/osa/intake.ts` (recommended questions, grep), `README.md` (grep on questions), `docs/osa/DEFAULT_CHANGES.md` (head and the contract-branch version), `docs/osa/ATTRIBUTION.md`, `NOTICE`, `docs/osa/MEASURING.md`, `bench/README.md`, `bench/lib/types.ts`, `bench/lib/real.ts` (parts), `bench/tasks/lru/task.json`, `bench/tasks/wordcount/task.json`.
* `.github/workflows/ci.yml`: CI runs `npm run build`, typecheck, `node --test "src/**/*.test.ts" "bench/**/*.test.ts"` and `doctor --boundary`. There is **no check that validates the format of new Markdown files in `docs/osa/`**. Some existing tests read specific docs (`measuring-doc.test.ts`, `parallel-parts-doc.test.ts`); they name their files, so a new file is not affected. I did not run the suite.
* Searched `docs/` and `README.md` for backlog or design notes on the spec swarm: **found none** (`grep -i "spec swarm|SW4|spec-swarm"` returned nothing outside code), so no backlog note informed this document. Interrogation questions and the pre-mortem have notes in `README.md` and `docs/osa/PREMORTEM.md`, read as listed above.

### Read on the web

* https://github.com/mankidev/antialgorithm: **README read** (through a summarising fetch tool, so the text I have is a summary, not verbatim). MIT licence and "Copyright (c) 2026 mankidev" confirmed from a fetch of its `LICENSE`.
* https://raw.githubusercontent.com/mankidev/antialgorithm/main/SKILL.md: **reachable, but the fetch tool returned only a summary**, not the verbatim text. Everything section 5.1 says about it is from that summary and is **unverified against the source text**. `visuals.md`, `seed.py`, `moves.py` and the other scripts were **not read**.
* Lauren Tan (@poteto), "your prompts should feel a little delusional": **not read**; quoted and described as the owner gave them.

### Could not verify

* Whether CLI print-mode calls reuse a prompt-prefix cache.
* Real per-call latency and real token use of the 20-call flow; every number in section 3 is paper arithmetic with the assumptions stated there.
* The exact `SKILL.md` wording and whether its authors consider architecture work in scope (their summary says code identifiers and bug fixes are out of scope).
* Whether `feat/swarm-part-reviewers` has changed since commit `f8f2e3d`.
* That no other doc discusses the spec swarm (my search covered `docs/` and `README.md` only by text match).
* The full CI result for this branch (no run was started by this document's author before writing; see the final message for any run that started on push).
