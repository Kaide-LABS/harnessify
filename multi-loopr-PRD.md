# multi-loopr -- Product Requirements Document

**Status:** MODERNISED (Step 10 pass, 2026-08-16; Phase 6 driver-feature modernization pass,
2026-08-18; Phase 7 role-pinning pass, 2026-08-18; Phase 8 MCP-server pass, 2026-08-18; Phase 9
installer-bundling pass, 2026-08-18; Phase 10 persistent-chat-log pass, 2026-09-06; Phase 11
Antigravity-CLI-provider pass, 2026-09-07 -- see the seven
`## MODERNIZATION CHANGELOG` entries below, in that order). This is the single canonical PRD. The
pre-modernization
seed was assembled from the confirmed loopr interrogation (`.claude/loopr/baby_prd.md`,
`.claude/loopr/context.md`); this revision grounds it in verified external reality, resolves the open
questions the seed flagged, and is the reference the automated phase loop verifies against.

**Verification key used throughout:**
- `[VERIFIED-LOCAL]` -- confirmed by executing the tool on this machine; the command and observed output are named.
- `[VERIFIED-DOC]` -- confirmed against the vendor's current official documentation; URL inline.
- `[VERIFIED-REGISTRY]` -- confirmed against the npm registry via `npm view <pkg> version` on 2026-08-16.
- `[UNVERIFIED]` -- could not be traced to a primary source; what was searched is stated.

---

## 1. Problem statement

I want to be able to complete a spec-disciplined build that spans two different AI coding providers --
without losing context, discipline, or continuity when work hands off from one to the other, and
without depending on a closed or hosted orchestrator to make that handoff work. That becomes true for
the operator first, as the person running it day to day, and -- once open-sourced -- for any other
Claude Code / Codex user who wants multi-provider spec discipline on their own machine instead of
inside someone else's platform.

Current best guess at how: a local harness where Claude Code and Codex CLI run loopr's discipline
together end to end, one starting a phase and the other continuing it.

## 2. Acceptance criteria (V1)

1. Run a single toy build task through multi-loopr V1 end to end: Claude Code starts a
   loopr-disciplined phase, hands off, and Codex CLI picks it up and continues it on the same repo --
   observable as two agents' commits on one git history where the second's work demonstrably builds on
   the first's (not a redo, not ignoring it).
2. The entire run completes with zero browser/interactive prompts after initial credential setup --
   observable as a scripted run producing exit 0 with no human interaction mid-run.
3. loopr's own phase artifacts (`baby_prd.md`, `context.md`, `PHASE_N_SPEC.md`) are genuinely produced
   and read by both agents during the run, not bypassed -- observable by diffing what each agent
   actually referenced against what it was handed.

**Modernization note on AC1.** "Demonstrably builds on" was the one criterion the loopr judge flagged as
carrying interpretive judgment. Step 10 removes that judgment by defining it as a deterministic,
five-part git+hash predicate (§9, `ContinuityVerdict`). AC1 is now mechanically checkable, in line with
the §7 determinism invariant. This is a tightening of the criterion's *measurement*, not a change to the
criterion itself.

## 3. Scope

### Out of scope / deferred (V1)

1. ~~More than two providers (deferred) -- V1 proves the premise with exactly two; N-provider routing is
   a different, harder problem not worth solving before two works.~~
   **AMENDED (Step 10, Phase 11 pass, 2026-09-07).** This item conflated two different things, and
   the distinction is now load-bearing. It is revised, not removed:
   - **Provider *identities* are no longer capped at two.** Phase 11 admits a third recognised
     provider identity, **`antigravity-cli`** (Google's Antigravity CLI, binary `agy`), alongside
     `claude-code` and `codex-cli`, on equal footing across config validation, role pinning, prompt
     construction, process invocation, result interpretation, chat-log capture, and
     boundary/conformance checks. `PROVIDER_IDS` becomes a three-member closed enum. Confirmed via a
     fresh loopr interrogation at `.loopr-state/antigravity-provider-feature/`.
   - **Concurrently *active* providers per run remain capped at exactly two, and this cap is now
     enforced deterministically at parse time rather than accidentally by the enum's size.** One
     `multi-loopr run` still dispatches exactly two executor slots (whose providers are
     `RunConfig.executor_providers`, a two-tuple of distinct ids) plus one reviewer slot drawn from
     that same pair. N-provider routing, three-or-more-active-provider runs, and any dynamic
     provider-selection logic remain **out of scope**, per the Phase 11 confirmed boundary. See §6.6
     and §7 I8.
   The reason this had to be stated rather than inherited: several shipped call sites derived "the
   other provider" and "the executor pool" from the *global* `PROVIDER_IDS` set rather than from the
   run's own two-tuple, which is correct only while the enum happens to have exactly two members.
   That is a real structural finding of this pass, not a hypothetical -- see the Phase 11 changelog
   section `AH. The arity-2 assumptions widening the enum would have silently broken`.
2. Sophisticated routing/model-selection logic (deferred) -- V1 is a fixed Claude Code <-> Codex CLI
   pairing, no dynamic provider choice.
3. Cost optimization or budget enforcement (out) -- no token/spend tracking or budget gating in V1.
   (Note: both CLIs expose spend surfaces -- Claude Code's `--output-format json` payload carries
   `total_cost_usd` and it accepts `--max-budget-usd`; Codex's `turn.completed` JSONL event carries a
   `usage` object. V1 deliberately does not consume either. [VERIFIED-DOC]
   https://code.claude.com/docs/en/headless , https://learn.chatgpt.com/docs/non-interactive-mode)
4. The V2 auditor subagent + severity/confidence escalation tier (deferred) -- V1 runs loopr's core
   discipline without it.
5. Indexing, knowledge graphs, or any retrieval layer (out) -- context relay is file-based handoff
   artifacts only, not a search/retrieval system.
6. A GUI (out) -- CLI/headless only.
7. Traycer, or any hosted/closed orchestrator dependency (out, PERMANENTLY -- an architectural
   rejection made before this build started, not a V2 deferral; see §5).
8. **Concurrent/parallel agent execution (out, V1).** V1's handoff model is strictly sequential, one
   agent active at a time, enforced by an exclusive on-disk lock (§9, FM6). Asynchronous mid-execution
   agent-to-agent messaging is a real and measured improvement for *parallel* multi-agent code
   comprehension, but it is orthogonal to, and strictly harder than, the sequential handoff V1 exists
   to prove. See §8 for the literature note.
9. **Multi-phase autonomous looping across a target build's own phases (V1 restriction -- AMENDED,
   Step 10 modernization pass, 2026-08-18; see below).** ~~One `multi-loopr run`/`multi-loopr
   evidence` invocation dispatches exactly one target-build loopr phase's turn sequence and then
   returns; advancing to the next target-build phase is a fresh, separately-invoked `multi-loopr run`
   with a new config, never automated by multi-loopr itself.~~
   **Provenance note (modernization finding, logged rather than silently corrected):** this
   restriction was never previously stated in this PRD's own text. It was established at
   `PHASE_3_SPEC.md` §9 item 4 ("Multi-phase autonomous looping... Building that re-dispatch
   automation is out of Phase 3's scope"), restated unchanged by `PHASE_4_SPEC.md`, and restated again
   by `PHASE_5_SPEC.md` §9 item 8 ("Multi-phase autonomous looping, still.../ this restriction
   (`PHASE_3_SPEC.md` §9 item 4, restated by every phase since) is honoured, not tested against"), and
   summarized in `COMPREHENSION.md`'s Phase Log ("`run`/`evidence` invocation with no autonomous
   looping across phases"). A careful read of this PRD's own §1-§10 (performed as part of this
   modernization pass, not assumed) found no prior verbatim statement of it at the PRD level -- it
   governed V1's entire phase-plan architecture (§10) as an unstated implication of "Phase 3:
   Sequential dispatch engine" delivering a single turn loop per invocation, never as PRD text a
   reader could point to directly. This pass closes that documentation gap by stating the restriction
   here, in the PRD, for the first time, in the same motion as amending it.
   **AMENDMENT.** This restriction is revised, not removed: multi-loopr still dispatches exactly one
   target-build phase's turn sequence per `runDispatch()` call (that mechanism, `runDispatch`/
   `runTurnLoop`, is untouched -- see `PHASE_6_SPEC.md` §9 non-goals), but a new, separate, additive
   **driver** (Phase 6, `multi-loopr drive`) now sits strictly above `runDispatch()` and calls it once
   per target-build phase in a sequential loop, inspecting the target repo's filesystem after each
   call and halting loudly on anything ambiguous or incoherent rather than guessing. The operator is
   no longer required to manually re-invoke `multi-loopr run` after every single phase to walk a
   target build from Phase 1 to its own `BUILD_COMPLETE.md`. See `PHASE_6_SPEC.md` for the full
   blueprint. `multi-loopr run` and `multi-loopr evidence` themselves are unmodified: the driver is a
   new, optional entry point, not a replacement for either.

## 4. Locked architectural decision -- do not reopen

A two-hour spike against `traycerai/traycer` (findings: `C:\Users\hp\traycer-spike\TRAYCER_SPIKE_FINDINGS.md`)
established that Traycer's actual orchestration engine ("the Host") is a closed binary in a private
repo, not the open-source client. It offers no per-agent instruction injection (no exposed system-prompt
field), and its agent-to-agent context sharing is gated to GUI agents plus Claude Code TUI only --
Codex and other TUI harnesses have no inbox transport at all, which is exactly the multi-provider case
multi-loopr exists to serve.

DECISION: multi-loopr owns its own orchestration. It spawns and manages agents directly, owns
role-profile injection, and owns the context relay. It does not depend on Traycer or any other closed
orchestrator. This is a permanent rejection, not revisited in V2.

**Step 10 corroboration (not a reopening).** The two capabilities the spike found missing in Traycer are
both natively available in the provider CLIs multi-loopr drives directly, which is what makes owning the
orchestration cheap rather than expensive:

- *Per-agent instruction injection.* Claude Code exposes `--append-system-prompt`,
  `--append-system-prompt-file`, `--system-prompt`, and `--system-prompt-file` in print mode.
  [VERIFIED-LOCAL] `claude --help` on Claude Code 2.1.211 lists `--append-system-prompt <prompt>` and
  `--system-prompt <prompt>`. [VERIFIED-DOC] https://code.claude.com/docs/en/cli-reference
  Codex CLI has no system-prompt flag; role-profile injection for Codex is done by composing the role
  profile into the `codex exec` prompt payload (prompt argument or piped stdin). [VERIFIED-LOCAL]
  `codex exec --help` on codex-cli 0.128.0 exposes no system-prompt flag; `[PROMPT]` is documented as
  "read from stdin" when omitted or `-`.
- *A transport that works for both.* Files on the operator's own disk plus each CLI's own working
  directory. No inbox, no broker, no network hop.

## 5. Boundary (confirmed)

multi-loopr V1 covers: a local, headless harness that runs loopr's spec discipline across exactly two
AI coding provider CLIs -- Claude Code and Codex CLI (**AMENDED, Phase 11 pass, 2026-09-07: across
exactly two AI coding provider CLIs *per run*, chosen from three recognised provider identities --
Claude Code, Codex CLI, and Google's Antigravity CLI (`agy`). "Exactly two" was always a statement
about how many providers are active in one handoff, and it is unchanged; "which two" is now an
operator choice among three. See §3 item 1 as amended, §6.6, and §7 I8**) -- operating on a single
repository. It includes a
file-based context relay that lets one provider's agent hand off a loopr-disciplined build phase to the
other and have it genuinely continue that work (not restart it, not ignore it), verifiable via git
commit history and loopr's own rendered phase artifacts actually being produced and referenced by both
agents. It runs entirely on the operator's own machine against their own repo, using each provider's
own existing (BYOA) credentials/subscriptions, with no hosted account, no proxying or reselling of
provider access, and no interactive/browser step required mid-run once credentials are set up once.

It explicitly does NOT cover: routing/selecting among more than two providers; sophisticated
model-selection logic; cost optimization or budget enforcement/tracking; the V2 auditor subagent and
its severity/confidence-based escalation tier; indexing, knowledge graphs, or any retrieval layer; a
GUI. It also does not, and will not, depend on Traycer or any other hosted/closed orchestrator.

### PROJECT HARD BOUNDARY

No hosted, closed, or third-party orchestration dependency. multi-loopr must never require a hosted
account, a proxied or resold provider credential, a closed/signed-binary orchestration engine, or any
network dependency beyond each provider's own official CLI/API used under the operator's own BYOA
credentials. Code VIOLATES this boundary if it: imports or shells out to a Traycer client/SDK/CLI;
requires an interactive browser OAuth flow at any point in the normal (post-setup) run path;
introduces a hosted multi-loopr service, account, or API key multi-loopr itself issues or brokers; or
proxies/resells a provider's own credentials rather than using the operator's ambient CLI login or API
key directly.

**The boundary outranks modernization.** Any enhancement this or a later research pass surfaces that
touches the boundary is auto-rejected, not applied.

#### 5.1 Mechanised boundary rules (deterministic, greppable)

The boundary is enforced by executable code, not by reviewer goodwill. `multi-loopr doctor --boundary`
(Phase 1) scans `src/**` and `package.json` and exits `7` on any hit. The complete Phase 1 ruleset is
specified in `PHASE_1_SPEC.md` §7. In summary, the following are boundary violations:

| ID | Rule | Rationale |
|----|------|-----------|
| B1 | Any case-insensitive occurrence of `traycer` in `src/**` or in `package.json` dependencies | §4 locked rejection |
| B2 | Any runtime `dependencies` entry in `package.json` outside the allowlist -- **AMENDED, Phase 8 (MCP server) pass, 2026-08-18: `zod` and `@modelcontextprotocol/sdk`, and no other runtime dependency.** Previously `zod` only (V1 through Phase 7). This is a deliberate, one-time, explicitly-confirmed exception for the MCP server feature alone; a third runtime dependency, for any reason, is not authorized by this amendment and needs its own separate operator confirmation. See `PHASE_8_SPEC.md` for the full blueprint and `## MODERNIZATION CHANGELOG -- 2026-08-18 pass (Phase 8, MCP server)` below for the grounding. | Prevents a hosted/closed orchestration SDK entering by the side door |
| B3 | Any import of `node:http`, `node:https`, `node:net`, `node:tls`, `undici`, `axios`, `got`, `node-fetch`, or any call to global `fetch(` / `XMLHttpRequest` in `src/**` | multi-loopr itself makes **zero** network calls. All network access belongs to the provider CLIs, under the operator's own credentials. |
| B4 | Any `http://` or `https://` string literal in `src/**` (comments and `*.md` excluded) | Same as B3; catches a URL smuggled into a spawn argument |
| B5 | Any import of `open`, `opn`, `openurl`, `open-cli`, or a spawn of `start` / `xdg-open` / `rundll32 url.dll` | An interactive browser flow in the run path is a boundary violation (§5) |
| B6 | Any invocation of `claude auth login`, `claude setup-token`, `codex login` (without `status`), or `codex auth` from `src/**` | multi-loopr never performs or triggers credential setup; it only *observes* credential state |
| B7 | Any concrete provider model-name literal (`claude-opus*`, `claude-sonnet*`, `claude-haiku*`, `claude-fable*`, `gpt-5*`, `o3*`, `o4*` -- **EXTENDED, Phase 11 (Antigravity CLI) pass, 2026-09-07: plus `gemini-<digit>*` and `gpt-oss*`**) or bare tier alias string (`"opus"`, `"sonnet"`, `"haiku"`, `"fable"`) anywhere outside `src/adapters/**` | FM4, §6 portability constraint |
| B8 | Any commit-attribution string (`Co-Authored-By: Claude`, `Co-authored-by: Codex`, `Generated with [Claude Code]`, `Generated with Codex`) in a commit-message template under `src/**` | §7 neutral-commits invariant |

**Phase 9 (installer bundling) note -- B1--B8 are UNCHANGED by that feature.** Unlike Phase 8, the
Phase 9 installer-bundling pass amends no boundary rule at all. B2's allowlist stays exactly the
two keys Phase 8 left it (`zod`, `@modelcontextprotocol/sdk`); Phase 9 adds no third runtime
dependency and is not authorized to. Three of the existing rules bind that feature's new code
particularly tightly and are restated here so `PHASE_9_SPEC.md` §7's guards are traceable to rule
text rather than to spec prose:
- **B3/B4** -- the setup command registers *stdio* servers only. It must never emit
  `--transport http`, `--transport sse`, a URL argument, `--header`, `--client-id`,
  `--client-secret`, or `--callback-port` to `claude mcp add`, and must never place an `http://`
  or `https://` literal in `src/**` (upstream project references in remediation text use package
  names, never URLs).
- **B5** -- the setup command must never invoke `claude mcp login` / `claude mcp logout`, which are
  the provider CLI's own browser-OAuth entry points for remote servers. An interactive browser flow
  in the post-setup run path is a boundary violation, and this feature deliberately stays on the
  one MCP transport (`stdio`) that has no authentication surface at all.
- **B6** -- unchanged and untouched. `claude mcp add`/`get`/`list` are *configuration* commands, not
  credential-setup commands; they are the same category of shell-out to a provider's own official
  CLI that B3 already permits, and they establish no credential.

**Phase 10 (persistent chat log) note -- B1--B8 are UNCHANGED by that feature.** Like Phase 9 and
unlike Phase 8, this pass amends no boundary rule. B2's allowlist stays exactly the two keys Phase 8
left it (`zod`, `@modelcontextprotocol/sdk`); Phase 10 adds **no** third runtime dependency and is
not authorized to. Durable, appended-as-it-goes file writing is done with Node's own built-in
`node:fs/promises` `appendFile`/`mkdir` -- the identical mechanism `appendDriverLog()`
(`src/dispatch/driver-loop.ts`) has already used in shipped code since Phase 6, so this feature
introduces no new I/O technique either. Two of the existing rules bind this feature's new code
particularly tightly and are restated here so `PHASE_10_SPEC.md` §7's guards are traceable to rule
text rather than to spec prose:
- **B2** -- if an implementation concludes it needs a logging, serialisation, rotation, or
  file-locking library to write this log, that is a **HALT-and-escalate** condition
  (`## OPEN ARCHITECTURE QUESTIONS`), never a silent third `dependencies` entry. A `package.json`
  diff in a Phase 10 review is a defect signal, not an expected change.
- **B3/B4** -- the chat log is a local file in the operator's own target repository. It is never
  uploaded, posted, mirrored, or transmitted anywhere, and no `http://`/`https://` literal, socket
  import, or `fetch(` call may appear in any file this feature adds. "Durable" here means "written
  to the operator's own disk as the run proceeds", and nothing else.

## 6. Archetypes (confirmed soft context)

The canonical five-archetype set for this build (supersedes any earlier 3- or 4-archetype notion):

1. **ARCHITECT/CONTROLLER/DISPATCHER** -- the persistent main session. Owns the spec chain and scratch
   files, routes escalations, dispatches every other archetype. A router, not an adjudicator. Operator
   -controlled, always the same provider/session -- not swapped across providers.
2. **RESEARCHER/PLANNER (Step 10)** -- PRD modernization: verifies real versions/API signatures against
   current docs, escalates contradictions rather than silently resolving them. Model floor is
   non-negotiable and structural. Does research/verification only -- does not own the spec chain, does
   not overrule a locked architectural decision, escalates to the human instead.
3. **EXECUTOR** -- writes code against the spec it's given. Highest output volume; checked immediately
   downstream, which is why a low-effort tier is correct for it.
4. **REVIEWER** -- verifies phase output against phase spec, generates the next phase spec. High
   verification effort is non-negotiable -- it IS the check. ISOLATION RULE: receives only the phase
   spec and the diff, never the executor's conversation/reasoning/justifications. It flags, never
   overrules; the architect adjudicates.
5. **AUDITOR** -- on-demand only, dispatched by the architect (never self-escalated by the reviewer)
   when the reviewer halts, or when an item touches a correctness-critical path regardless of
   confidence. Context-scoped to only the flagged items, their referenced spec clauses, and their
   referenced code. Out of scope for V1 entirely (§3.4).

### 6.1 Portability constraint (load-bearing)

Archetype roles, escalation chain, isolation rules, dispatch gating, and model tiering must live in a
host-agnostic layer, with the actual spawning mechanism (Claude Code subagent, Codex CLI invocation,
etc.) behind an adapter. A port to a new provider must be a mechanism swap, not a redesign. Model tiers
must NOT be recorded as concrete Anthropic/OpenAI model names directly on role definitions -- that welds
roles to mechanism the same way an unabstracted spawn call would. Record tier as an abstract property,
with each provider's adapter mapping that to its own concrete setting.

### 6.2 RESOLVED (Step 10): tier maps to *effort*, not to a model name

Modernization finding: concrete model identifiers are the single most volatile string in this system,
and both vendors' own docs used different example model strings within the same doc set during this pass
(`gpt-5.6` in the config-basic page, `gpt-5.5` in the config-reference page --
[VERIFIED-DOC] https://learn.chatgpt.com/docs/config-file/config-basic ,
https://learn.chatgpt.com/docs/config-file/config-reference ). Pinning a model name would guarantee
staleness and would weld the role layer to mechanism.

Both providers, by contrast, expose a **stable, enumerated effort/reasoning axis**:

| Provider | Setting | Allowed values | Source |
|---|---|---|---|
| Claude Code | `--effort <level>` | `low`, `medium`, `high`, `xhigh`, `max` | [VERIFIED-LOCAL] `claude --help`, v2.1.211. The published CLI reference additionally lists `ultracode`; treat any value not present in the locally installed binary's help output as unavailable. [VERIFIED-DOC] https://code.claude.com/docs/en/cli-reference |
| Codex CLI | `model_reasoning_effort` (via `-c`) | `minimal`, `low`, `medium`, `high`, `xhigh` | [VERIFIED-DOC] https://learn.chatgpt.com/docs/config-file/config-reference |

**DECISION.** `ModelTier` is an abstract enum with exactly three members --
`research-grade`, `verification-grade`, `high-volume-low-effort` -- attached to role definitions in the
host-agnostic layer. Each adapter maps tier to that provider's *effort* value. Model *selection* is
delegated to the provider CLI's own configured default unless the operator explicitly overrides it in
the run config; multi-loopr never hardcodes a model name. Rule B7 (§5.1) makes this mechanically
enforceable.

### 6.3 RESOLVED (Step 10): which archetypes cross-provider-dispatch in V1

**DECISION.** V1 cross-provider-dispatches the **EXECUTOR archetype only**.

- ARCHITECT stays fixed as the operator's own persistent session (per §6.1 soft context) and is not
  dispatched by multi-loopr at all in V1.
- RESEARCHER/PLANNER is **not instantiated** in V1. Step 10 is run by the operator's architect session,
  as it is being run now.
- EXECUTOR is dispatched through the adapter to *both* providers within a single phase. This is the
  handoff AC1 measures.
- REVIEWER **is** instantiated in V1 and **is** dispatched through the same `ProviderAdapter` port, but
  its provider is a run-config parameter rather than a fixed cross-provider swap. Default: the reviewer
  runs on whichever provider did *not* produce the diff under review, which satisfies the §6.4 isolation
  rule at the process level as well as the payload level (a separate process cannot inherit the
  executor's conversation because it never had it). Because it already goes through the port, crossing
  it deliberately in V2 is a config change, not a redesign.
- AUDITOR remains fully out of V1 (§3.4).

Rationale: AC1 describes an executor-shaped handoff. Adding a mandatory reviewer crossing would add an
axis of variation without adding evidence for any acceptance criterion, while the port-based dispatch
keeps the portability constraint honoured.

### 6.3a AMENDED (Step 10, Phase 7 pass, 2026-08-18): role pinning is a real, additional configuration mode

**This amends §6.3 above; it does not replace it.** §6.3's DECISION and its default resolution rule
(`planTurnSequence`: `executor(executor_providers[0])` -> `executor(executor_providers[1])` ->
`reviewer(reviewer_provider ?? otherProviderId(executor_providers[1]))`) remain exactly correct and
byte-identical as *the default behavior when no operator pinning is configured* -- confirmed as Phase
7's own AC2. What was previously left implicit -- that this fixed three-turn alternation was the
*only* mode a `RunConfig`/`DriveConfig` could express -- is no longer accurate as of Phase 7 and this
amendment corrects it here at the PRD level, the same kind of V1-*usage*-restriction correction §3
item 9 already made for the driver (§H below).

**AMENDED DECISION.** An operator may additionally pin either provider exclusively to the executor
role, exclusively to the reviewer role, or leave it unpinned (§6.3's existing default). A pinned
executor is never selected as reviewer; a pinned reviewer never takes an executor turn; an unpinned
provider behaves exactly as §6.3 already specifies. This is a genuinely different operating mode from
the fixed alternation -- clean single-role separation instead of an alternating cross-provider handoff
-- confirmed via `.claude/loopr-role-pinning/baby_prd.md`'s own problem statement: "the configuration
people already assume exists when they hear 'two-provider dispatch'." It sits entirely inside the
V1 `ProviderAdapter` port and the existing three-slot `TurnPlan` shape §6.3 already established --
pinning changes which provider fills a slot, never the number of slots, the dispatch mechanism, or the
boundary. The existing "reviewer is whichever provider did not produce the diff under review" property
(§6.3's default) is preserved as a real, checked property under pinning: where a pinned configuration
would force the same provider to fill both roles for one turn sequence, the run does not silently
proceed as though nothing unusual happened -- its own output states this plainly. An impossible pinning
(no provider left eligible for the executor role, or none left eligible for the reviewer role) is
rejected before any turn is dispatched or the run lock is acquired, as a `RunConfig`/`DriveConfig`
validation failure -- the same failure class and exit code (`UsageError`, exit `2`) every other
`RunConfig` schema violation already uses, not a new failure mode invented for this feature alone.

**Full technical blueprint:** `PHASE_7_SPEC.md`. Grounding for this amendment: §8.6 below.

### 6.5 CLARIFIED (Step 10, Phase 10 pass, 2026-09-06): the isolation rule constrains what CROSSES between turns, never what multi-loopr may persist for the operator

**This clarifies §6's archetype-4 ISOLATION RULE; it does not amend, weaken, or renumber it.**

*A numbering note first, stated rather than left to be discovered.* This PRD, every phase spec, and
`src/domain/relay.ts`'s own error text all cite "**PRD §6.4**" for the isolation rule. There is no
numbered subsection §6.4: the citation refers to the **ISOLATION RULE bullet inside §6's archetype
4 (REVIEWER)** -- "receives only the phase spec and the diff, never the executor's
conversation/reasoning/justifications." That citation is long-established across shipped code and
five prior phase specs and is **not** retargeted here; this new subsection is numbered §6.5
precisely so no existing "§6.4" reference changes meaning. Same treatment as §3 item 9's provenance
note: the documentation gap is closed by stating it, not by silently renumbering.

**THE CLARIFICATION.** The isolation rule is a constraint on the **relay** -- on what one turn is
allowed to receive about another turn. It has never been, and is not, a prohibition on multi-loopr
retaining a record of a run for its own operator. Phase 10 (`PHASE_10_SPEC.md`) introduces a
durable, verbatim, per-run chat log written into the target repository, and a reader who has
internalised §6.4 will reasonably ask whether persisting exactly the conversational material the
relay forbids is a violation. It is not, and the distinction is mechanical rather than a matter of
interpretation:

- **Direction.** The relay is a *transport between agents*. The chat log is a *sink for the human
  operator*. Nothing reads it back. `PHASE_10_SPEC.md` §6 requires the chat-log module to expose
  **write-only** functions -- there is deliberately no `readChatLog`/`parseChatLog` export anywhere
  in `src/**`, so there exists no mechanism by which its contents could re-enter a constructed
  prompt or a `HandoffRecord`, and a reviewer can verify that by grep rather than by reasoning.
- **Unchanged mechanism.** `assertNoTranscriptFields` / `FORBIDDEN_RELAY_KEY_PATTERN`
  (`src/domain/relay.ts`) are **not modified, relaxed, extended, or bypassed** by this feature, and
  a chat-log entry is never passed to `parseHandoffRecord()`. The reviewer's turn payload continues
  to be assembled only from `spec_ref` + git diff + the previous record's allow-listed fields (FM2),
  byte-identically to before Phase 10.
- **An active tripwire, not merely a passive rule.** The chat-log entry schema deliberately nests
  its free-text payload under a top-level key literally named `transcript`, a name that **matches**
  `FORBIDDEN_RELAY_KEY_PATTERN`. If any future code ever merged a chat-log entry into a relay
  payload, `assertNoTranscriptFields()` would throw `IsolationLeakError` (exit `5`) immediately,
  naming the isolation rule. The existing invariant is thereby converted from a rule a future author
  must remember into a guard that fires on its own. See §9 FM16.

A Phase 10 implementation that is technically working but lets the log become readable back into a
turn's own input violates this clarification even where every other check passes -- that is the
single most important thing this subsection exists to say.

### 6.6 RESOLVED (Step 10, Phase 11 pass, 2026-09-07): a provider *identity* is not a provider *slot*

The portability constraint (§6.1) promised that "a port to a new provider must be a mechanism swap,
not a redesign." Phase 11 is the first real test of that promise, and this subsection records what
the test actually found, in the terms §6.1 set.

**The promise held for the port itself, and did not hold for the arity.** Writing
`AntigravityCliAdapter` genuinely is a mechanism swap: a new implementation of the unchanged
`ProviderAdapter` port (`src/ports/provider-adapter.ts`), with no change to `Invocation`,
`PreflightReport`, `TurnRequest`, `RawInvocationResult`, `TurnOutcome`, `HandoffRecord`,
`ChatLogEntry`, or any layer above the adapters. Every schema that names a provider does so through
`ProviderIdSchema`/`PROVIDER_IDS` rather than a literal pair, so all of them widen for free --
`RunConfig.role_pins`, `RunConfig.model_overrides`, `DriveConfig`'s equivalents, `ChatLogEntry`,
`HandoffRecord`, and the handoff-record field-spec text the executor prompt renders
(`src/dispatch/prompt.ts`, which reads `PROVIDER_IDS` at runtime precisely so it can never drift).

What did **not** hold is the assumption, unwritten until now, that `PROVIDER_IDS` and "the providers
active in this run" are the same set. They are not, and several shipped call sites conflated them.
This subsection makes the distinction explicit and normative:

1. **`PROVIDER_IDS` is the set of provider identities multi-loopr can drive.** It is a closed enum
   of, as of Phase 11, three members. It may grow again. Its size is not a claim about run shape.
2. **A run's *active provider set* is derived from that run's own config**, never from
   `PROVIDER_IDS`: it is exactly `RunConfig.executor_providers` (a two-tuple of distinct ids), which
   `reviewer_provider` -- when set -- must be a member of. Its size is **always exactly two**, in
   every V1 phase and in every phase since.
3. **Every piece of logic whose meaning depends on "how many providers are there" must read the
   active provider set, not `PROVIDER_IDS`.** That is the whole of the correction: `otherProviderId`,
   `planTurnSequence`'s executor pool, and the RP1/RP2/RP4 role-pinning refinements were all written
   against `PROVIDER_IDS` while meaning the active pair.
4. **Anything that must be true of *every recognised provider* -- and only that -- keeps reading
   `PROVIDER_IDS`**: the adapter registry's key completeness, the boundary scanner's provider-model
   patterns, the preflight report's per-provider rows, and the prompt's enumeration of legal
   `provider` values.

**Three or more concurrently active providers in one run remains out of scope**, per the Phase 11
confirmed boundary, and is now refused deterministically at parse time (two new `RunConfig`/
`DriveConfig` refinements, RP5 and RP6 -- `PHASE_11_SPEC.md` §3) rather than being prevented only by
the accident of the enum having two members. That is a strictly stronger guarantee than V1 had.

**Honesty note, recorded because the confirmed soft context asked for it.** This project's public
GitHub Pages site frames multi-loopr's architecture as "adapter count, not an architectural ceiling."
That framing is **substantially but not entirely accurate**, and Phase 11 is the evidence. The
adapter port really is the only thing a new provider must implement, and no layer above the adapters
was redesigned. But adding the third identity was *not* a pure adapter addition: it required
correcting four arity-2 assumptions in shipped code (`src/dispatch/plan.ts`, `src/domain/run.ts`,
`src/domain/driver.ts`, `src/adapters/conformance.ts`) and one health-check policy
(`src/verify/preflight.ts`), none of which live in `src/adapters/**`. Those corrections are real and
are catalogued in `PHASE_11_SPEC.md` §1/§6 rather than under-reported. The claim to make going
forward is the narrower true one: *the provider port is stable; the two-slot run shape is a
deliberate, now-explicit constraint, not an accident of the enum's size.*

## 7. Universal invariants

These bind both the modernised PRD and every phase spec. A phase that violates one is rejected
regardless of whether its own acceptance criteria pass.

### I1 -- Stack and type-safety discipline

**RESOLVED (Step 10):** multi-loopr is implemented in **TypeScript on Node.js**, run directly by Node's
native type stripping with **no build step**.

*Why this stack.* The seed PRD's constraint was that the harness must not impose a new heavy toolchain
beyond what BYOA use of the two provider CLIs already implies. Both provider CLIs are published to npm --
`@anthropic-ai/claude-code` (latest `2.1.233`, stable tag `2.1.224`) and `@openai/codex` (latest
`0.147.0`) [VERIFIED-REGISTRY] `npm view <pkg> version dist-tags`, 2026-08-16 -- and npm/`npx` is the
documented primary install path for both, so Node is the least-surprising runtime for the target
audience and `npx multi-loopr` matches how they already install these tools. Caveat, stated honestly:
both vendors *also* ship native standalone binaries (`claude install` exists as a subcommand
[VERIFIED-LOCAL] `claude --help`; `@openai/codex` publishes per-platform binary dist-tags such as
`0.147.0-linux-x64` [VERIFIED-REGISTRY]), so a Node runtime is *likely* but not *guaranteed* on an
operator's machine. Mitigation: declare `engines.node` and fail preflight with an actionable message
(§9, FM1) rather than assume.

*Verified toolchain* -- every element below was executed on this machine during the Step 10 pass:

| Element | Pin | Verification |
|---|---|---|
| Node.js | `>=24.0.0` (Active LTS "Krypton") | [VERIFIED-LOCAL] `node --version` -> `v24.15.0`. [VERIFIED-DOC] https://nodejs.org/en/about/previous-releases -- v24 is LTS; v20 is EOL; v22 is maintenance |
| TypeScript | `7.0.2` (dev dependency, type-check only) | [VERIFIED-REGISTRY] `npm view typescript version` -> `7.0.2`. [VERIFIED-LOCAL] installed and `tsc --noEmit` run to exit 0 against a probe using the exact tsconfig in `PHASE_1_SPEC.md` §2 |
| `@types/node` | `26.2.0` | [VERIFIED-REGISTRY] |
| zod | `4.4.3` -- runtime dependency #1 of 2 as of Phase 8; **the only runtime dependency through Phase 7** | [VERIFIED-REGISTRY]; [VERIFIED-LOCAL] `.strict()` object rejection type-checks and runs under the pinned tsconfig |
| `@modelcontextprotocol/sdk` | `1.30.0` -- runtime dependency #2 of 2, added Phase 8 (MCP server) only, per the amended B2 (§5.1) | [VERIFIED-REGISTRY] `registry.npmjs.org/@modelcontextprotocol/sdk/latest`, checked 2026-08-18, `license: "MIT"`. Full grounding: `## MODERNIZATION CHANGELOG -- 2026-08-18 pass (Phase 8, MCP server)` below and `PHASE_8_SPEC.md` §2. |
| Test runner | Node built-in `node:test` -- zero dependency | [VERIFIED-LOCAL] `node --test "src/**/*.test.ts"` ran a zod `.strict()` assertion to exit 0 with no transpiler, no vitest, no tsx |
| Build step | **None.** Node executes `.ts` directly via type stripping | [VERIFIED-LOCAL] `node src/a.ts` printed correct output on v24.15.0 |

**Phase 9 (installer bundling) dependency note.** The runtime dependency list above is
**unchanged** by Phase 9: still exactly `zod@4.4.3` and `@modelcontextprotocol/sdk@1.30.0`
[VERIFIED-LOCAL] `package.json` read 2026-08-18. The two servers Phase 9's setup command bundles
(`arxiv-mcp`, `paper-search-mcp`) are **not dependencies of multi-loopr in any sense** -- multi-loopr
never imports them, never links them, never installs them, and never calls them. They are separate
processes the *operator's own agent* runs, registered into the operator's own agent config by one
shell-out to the provider CLI's own `mcp add` command. A `package.json` diff in a Phase 9 review is
therefore a defect signal, not an expected change. Their versions are recorded in
`docs/modernization_log.md` §7 as *environment facts observed on this machine*, deliberately kept out
of this table so nobody mistakes an observed third-party version for a multi-loopr pin.

**Phase 10 (persistent chat log) dependency note.** The runtime dependency list above is
**unchanged** by Phase 10: still exactly `zod@4.4.3` and `@modelcontextprotocol/sdk@1.30.0`
[VERIFIED-LOCAL] `package.json` read 2026-09-06. Durable append is Node's own built-in
`fsPromises.appendFile(path, data[, options])`, whose `flag` option defaults to `'a'` and whose
`encoding` defaults to `'utf8'`, and which "append[s] data to a file, creating the file if it does
not yet exist" [VERIFIED-DOC] https://nodejs.org/docs/latest-v24.x/api/fs.html#fspromisesappendfilepath-data-options .
No logging, serialisation, rotation, or file-locking library is added, needed, or authorized
(boundary rule B2, §5.1 Phase 10 note). A `package.json` diff in a Phase 10 review is a defect
signal, not an expected change.

**Phase 11 (Antigravity CLI provider) dependency note.** The runtime dependency list above is
**unchanged** by Phase 11: still exactly `zod@4.4.3` and `@modelcontextprotocol/sdk@1.30.0`
[VERIFIED-LOCAL] `package.json` read 2026-09-07. The Antigravity CLI is **not a dependency of
multi-loopr in any sense** -- multi-loopr never imports it, never links it, never installs it, and
never publishes against it. It is a binary the operator installs themselves, which multi-loopr shells
out to exactly the way it already shells out to `claude` and `codex`. There is no npm package to pin:
Antigravity CLI is distributed as a Go-compiled standalone binary through Google's own installer
script, not through npm [VERIFIED-DOC] https://antigravity.google/docs/cli/install/ (install is
`irm https://antigravity.google/cli/install.ps1 | iex` on Windows PowerShell,
`curl -fsSL https://antigravity.google/cli/install.sh | bash` on macOS/Linux; binary name `agy`;
installed to `%LOCALAPPDATA%\agy\bin` on Windows or `~/.local/bin/agy` on Unix)
[VERIFIED-LOCAL] the binary resolves at `C:\Users\hp\AppData\Local\agy\bin\agy.exe` on this machine.
Its *observed* version is recorded in `docs/modernization_log.md` §3 and §9 as an environment fact,
deliberately kept out of this table so nobody mistakes an observed third-party version for a
multi-loopr pin. A `package.json` diff in a Phase 11 review is a defect signal, not an expected
change. Zero new runtime dependencies; the new adapter uses only `node:` built-ins already in use
(`node:fs/promises`, `node:os`, `node:path`) plus the existing `runProcess()` helper.

*Type-safety invariant (the mypy --strict equivalent).* `tsc --noEmit` must exit 0 with, at minimum,
`strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`,
`noImplicitOverride: true`, `noFallthroughCasesInSwitch: true`, `verbatimModuleSyntax: true`,
`erasableSyntaxOnly: true`, `isolatedModules: true`. `erasableSyntaxOnly` is not optional: without it a
developer can write `enum` or parameter properties, which Node's type stripping cannot execute, and the
no-build-step property silently breaks. The `any` type is banned in `src/**` outside explicitly
annotated boundary-parsing sites, which must immediately narrow via a zod schema.

TypeScript 7.0.2 is one month old at time of writing (released 2026-07-08, RC 2026-06-18) and makes
`strict` the default while turning several deprecated flags into hard errors [VERIFIED-DOC]
https://www.infoq.com/news/2026/08/typescript-7-released/ . Risk is contained because (a) multi-loopr
uses only the `tsc` CLI for `--noEmit` checking and never the programmatic API (which is documented as
not stable until 7.1), (b) there is no bundler or transpiler in the dependency graph to be incompatible
with it, and (c) the tsconfig in `PHASE_1_SPEC.md` §2 sets every relevant flag explicitly rather than
relying on any 7.0 default.

### I2 -- Determinism where it matters

Every correctness-critical claim multi-loopr makes is decided by deterministic code operating on git
object identity and content hashes. **No LLM self-report, no agent's say-so, and no LLM-as-judge is
permitted anywhere in the verification path.** Specifically:

- **AC1 continuity** is decided by `verifyContinuation()` -- five git/hash predicates, `ContinuityVerdict`,
  specified in §9 and `PHASE_1_SPEC.md` §6.
- **AC3 artifact attestation** is decided by SHA-256 comparison between what a turn recorded as written
  and what the next turn recorded as read, not by asking an agent whether it read the file.
- **AC2 non-interactivity** is decided by process exit code plus the absence of a TTY on the child's
  stdin, not by observation.
- **The hard boundary** (§5.1) is decided by a static scanner, not by review judgment.
- **Neutral commits** are decided by `assertNeutralCommits()` scanning the commit range a turn produced
  for attribution trailers, not by trusting a provider's attribution setting. Claude Code does expose
  `attribution: { commit: "", pr: "" }` in `settings.json` [VERIFIED-DOC]
  https://code.claude.com/docs/en/settings and adapters should set it, but that is defence in depth. A
  `commit_attribution` key for Codex is claimed by third-party blogs and is **[UNVERIFIED]** -- it does
  not appear in the official config reference (https://learn.chatgpt.com/docs/config-file/config-reference,
  searched for "commit", "attribution", "co-author"). The deterministic check is therefore the load-bearing
  mechanism and the provider setting is not.

This invariant is directly supported by the literature; see §8.

### I3 -- LLM routing: N/A

multi-loopr's providers are fixed by the confirmed boundary (Claude Code + Codex CLI, BYOA, no hosted
routing of any kind). There is no LLM-routing decision for multi-loopr's own code to make, and
multi-loopr's own code makes no LLM API calls whatsoever -- rules B3/B4 (§5.1) enforce this mechanically.

**Phase 11 note (2026-09-07): unchanged, and the third provider makes it sharper, not weaker.**
Adding `antigravity-cli` adds a third *recognised binary to shell out to*, not a routing decision:
which provider fills which slot is still 100% operator-supplied config (`executor_providers`,
`reviewer_provider`, `role_pins`), never inferred, never dynamic, never model-chosen. Antigravity is
the first provider whose vendor also publishes a directly-callable model HTTP API that multi-loopr's
own credential story touches (`GEMINI_API_KEY`, and `GOOGLE_GEMINI_BASE_URL` for a custom endpoint),
so the prohibition is restated in the form the review agent must grep for: **an HTTP call to
`generativelanguage.googleapis.com`, to any Vertex AI endpoint, or to any value of
`GOOGLE_GEMINI_BASE_URL` is a B3/B4 boundary violation, no matter how convenient.** The only legal
use of `GEMINI_API_KEY` anywhere in `src/**` is *observing whether it is set* during preflight
(`process.env["GEMINI_API_KEY"]`, read, never written, never forwarded, never logged, never placed in
`Invocation.env`) -- because the `agy` binary reads it from the inherited environment itself. See §9
FM19 and `PHASE_11_SPEC.md` §7.

### I4 -- Commits stay neutral

No AI attribution in any commit multi-loopr or its dispatched agents produce. Enforced by
`assertNeutralCommits()` (see I2) and boundary rule B8.

### I5 -- Isolation is a payload property, not a promise

The relay record schema is closed (`.strict()`), and transcript-shaped keys are rejected with a
dedicated error before schema parsing so the failure names the isolation rule rather than surfacing as a
generic "unrecognized key". See §9 FM2.

### I6 -- Observability is never a new failure surface (new, Phase 10 pass, 2026-09-06)

Anything multi-loopr records **about** a run -- the Phase 6 dispatch log, and now the Phase 10 chat
log -- is observability, not orchestration. A failure to record must never abort, retry, reorder,
corrupt, or change the exit code of the turn or run it was trying to record. Concretely, and
checkably:

- Every chat-log write is individually failure-isolated: it catches every error, never rethrows, and
  never propagates a rejected promise into the turn loop. A full disk, a read-only working tree, a
  path the operator has made unwritable, or an antivirus file lock changes **nothing** about whether
  the build succeeds.
- A logging failure is **never silent** either -- silence read as evidence is the failure this
  project's own G3/FM-D3 discipline already forbids. It is surfaced through the existing, already-
  non-fatal `RunResult.warnings` / `RunReport.warnings` channel (Phase 7), never through `problems`
  (this project's established "something is wrong with the build" channel, whose use here would state
  the opposite of the truth -- the same reasoning FM12(b) already applies to the optional research
  servers), and never through an exit code.
- No multi-loopr behaviour may gate, branch, retry, or degrade on whether logging succeeded.

### I7 -- Verbatim means verbatim, and its scope is stated exactly (new, Phase 10 pass, 2026-09-06)

The Phase 10 chat log exists to be lossless. It **writes exactly the bytes multi-loopr already
holds** for a turn -- the constructed prompt string, and the child process's captured stdout and
stderr -- adding nothing and removing nothing. Summarizing, truncating, eliding, sampling,
compacting, size-capping, or redacting captured content is a **violation of this invariant, not an
optimisation**, however well-motivated (`.claude/loopr-chat-log/baby_prd.md` scope edges 1 and 5).

*The scope of this invariant is deliberately bounded, and the bound is load-bearing.* It governs
**this feature's own conduct**. It does **not** retroactively require the rest of multi-loopr to
capture more than it already captures, and an implementation must not "achieve verbatim-ness" by
widening what already exists. Two pre-existing, shipped, deliberate caps are in this class and are
**out of scope, unchanged, and not to be raised or removed by Phase 10**:

- `runProcess`'s `DEFAULT_MAX_OUTPUT_BYTES = 10_000_000`, applied independently to stdout and stderr,
  which inserts its own in-band `...[stdout truncated at N bytes]...` marker (`src/util/exec.ts`,
  Phase 1). The chat log records whatever that produced, marker included -- it is part of the real
  bytes, and a reader can see it happened.
- `truncateDiff`'s `DIFF_CAP_CHARS = 20_000` in the reviewer prompt (`src/dispatch/prompt.ts`,
  Phase 3), likewise self-marking. The prompt the chat log records is the prompt the provider was
  actually given, cap included -- recording a hypothetical un-capped prompt would be *less* faithful,
  not more.

Raising either cap changes what a provider receives and how much memory a run consumes; it is a
change to run behaviour dressed as a logging improvement, and it is explicitly a `PHASE_10_SPEC.md`
§9 non-goal. See §9 FM18.

### I8 -- Run arity is read from the run, never from the enum (new, Phase 11 pass, 2026-09-07)

`PROVIDER_IDS.length` is **never** a proxy for how many providers a run uses. Any expression whose
correctness depends on the number of providers -- "the other provider", "the executor pool", "is
every provider pinned to reviewer" -- must be computed from that run's own
`executor_providers`/`reviewer_provider`, not from the global enum. Restated as the property a
reviewer can check mechanically:

- **Adding a member to `PROVIDER_IDS` must not change the behaviour of any run whose config does not
  name that member.** This is a regression test, not a slogan: every pre-Phase-11 `RunConfig` and
  `DriveConfig` fixture must produce a byte-identical `planTurnSequence` result, a byte-identical
  set of zod validation issues, and a byte-identical dispatch outcome before and after the widening.
- **Removing a member from `PROVIDER_IDS` must be the only reason a `Record<ProviderId, …>` lookup
  can fail to typecheck.** Every provider-keyed table (`ADAPTER_REGISTRY`, `PROVIDER_COMMAND`,
  `PROVIDER_VERSION_RANGES`, and the effort-value-set table this phase introduces in
  `src/adapters/conformance.ts`) must be a total `Record<ProviderId, …>` so `tsc --noEmit` -- not a
  human -- is what catches a forgotten provider. A binary `id === "claude-code" ? A : B` ternary over
  a closed set of more than two members is a **defect**, because it silently routes every
  non-`claude-code` provider to `B`; this phase converts every such ternary in shipped code to an
  exhaustive table or an exhaustive `switch` with an `InternalError` default, matching this
  codebase's own established `getRole()`/`resolveEffort()` idiom.
- **A provider identity being unusable on this machine is not, by itself, a build failure.** An
  operator who uses two of the three providers must not have `multi-loopr doctor` start reporting
  their setup as broken because a third provider they never asked for is not installed. See §9 FM21.

The reason this is an invariant rather than a Phase 11 implementation note: the enum will grow again,
and every one of the three bullets above is a rule about *the next* provider as much as this one.

## 8. Research grounding

**[RESEARCH FOCUS]** extracted from §1--§6: sequential multi-agent handoff between heterogeneous
autonomous coding agents; structured (non-transcript) context relay; deterministic verification of
inter-agent continuity; role/archetype abstraction with provider adapters.

### 8.1 The determinism + structured-handoff invariants are validated by current literature

**Xu, Zhang, Mitra, Hruschka, "Verification-Aware Planning for Multi-Agent Systems" (VeriMAP),
arXiv:2510.17109, 2025-10-20.** https://arxiv.org/abs/2510.17109 -- §2 (the full method section) read
during this pass, not only the abstract. VeriMAP's stated findings map onto four of multi-loopr's design
decisions:

1. *Handoff failure is the dominant failure class, and it is distinct from reasoning failure.* The paper
   states execution failures "frequently arise not from flawed reasoning alone, but from subtle
   misalignments in task interpretation, output format, or inter-agent handoffs," and that "existing
   verification rarely captures such interpretation or handoff failures." This is FM3 and FM5 named in
   the literature, and it justifies spending Phase 1 on the relay contract rather than on agent quality.
2. *Structured I/O with named variables at every handoff boundary.* VeriMAP §2.1 enforces "(i) Structured
   I/O, requiring that agent inputs and outputs adhere to well-defined formats, such as JSON objects; and
   (ii) Named Variables, requiring that each I/O object has a unique, consistent name across all nodes."
   This is exactly multi-loopr's versioned `HandoffRecord` and is the direct counter to FM5.
3. *Programmatic verification functions give the guarantee; LLM verification does not.* VeriMAP §2.1
   distinguishes "Python VFs ... Being programmatic, they provide deterministic and reproducible
   guarantees" from natural-language VFs used only "for tasks requiring semantic or open-ended
   judgments." Every multi-loopr correctness check (§I2) is in the first category and none is in the
   second. Further, VeriMAP §2.3 adopts "a strict logical AND strategy, where a subtask is marked as
   failed if any VF fails" -- adopted verbatim as multi-loopr's `ContinuityVerdict` aggregation rule
   (§9): any failing check fails the turn.
4. *Withholding upstream reasoning from the downstream agent is a deliberate, validated design, not
   merely a safety preference.* VeriMAP §2.2: "To limit scope and reduce reasoning complexity, Executors
   are not exposed to the original global task," and §2.1 notes this "allows smaller models to
   participate effectively, avoids redundant correction of upstream errors." This is the same mechanism
   as the §6.4 ISOLATION RULE and as multi-loopr's high-volume-low-effort executor tier -- the
   spec-and-diff-only payload is what makes a cheap executor tier correct rather than reckless.

**Enhancement applied within the locked architecture** on the strength of (3): the `ContinuityVerdict`
aggregation rule is now explicitly strict-AND with the failing check IDs enumerated in the verdict, so a
retry has a machine-readable failure signal rather than a boolean. Logged in the changelog.

### 8.2 Protocol classification -- multi-loopr's deliberate divergence from the field

**Sander, Gidey, Lenz, Knoll, "A Technical Taxonomy of LLM Agent Communication Protocols,"
arXiv:2606.19135, 2026-06-17.** https://arxiv.org/abs/2606.19135 -- §5 (Results: Taxonomy Design, all
five accepted dimensions and the rejected ones) read during this pass. Classifying multi-loopr's relay
on the paper's own five dimensions: counterparty = `agent`; payload = `structured data and artifacts`;
interaction state = `session state`; discovery = `static`; schema flexibility = `single`.

The paper's empirical finding across its nine-protocol sample is that "all sampled agent-to-agent
protocols combine hybrid payloads with session-state persistence," where `hybrid` payload means text is
carried alongside structure. multi-loopr deliberately diverges on exactly that axis: `structured data and
artifacts` only, never `hybrid`, because carrying free text is precisely what would let an executor's
rationalisations reach the reviewer (FM2 / §6.4). This is recorded as an intentional, argued divergence
from the prevailing pattern, not an oversight. Likewise `single` schema flexibility is intentional -- the
paper's `evolving` category (runtime schema negotiation) is a direct route to FM5 and is rejected.

### 8.3 Falsification check on the sequential-handoff premise -- no escalation

**Ren, Zang, Wang, Forder, Deb, Carroll, Guo, "AgentRadio: Passive Awareness for Long-Horizon
Multi-Agent Collaboration," arXiv:2607.28430, 2026-07-30.** https://arxiv.org/abs/2607.28430 --
**abstract only; the full text was not retrieved during this pass, and this citation is scoped
accordingly.** The abstract argues that "existing multi-agent systems support such exchange only between
phases, through staged handoffs or synchronized rounds," and reports 62.1% vs 32.3% single-agent task
resolution on SWE-Atlas QnA for four agents with asynchronous mid-execution messaging.

**Assessed: does not falsify multi-loopr V1.** The paper's claim concerns *concurrent* agents whose
subtasks are interdependent and who therefore need mid-execution correction. multi-loopr V1 is explicitly
sequential with exactly one agent active at a time (§3.8, FM6), so there is no concurrent peer to be
passively aware of. What the result does establish is that the sequential/staged model is a *ceiling*,
not an endpoint -- recorded in §3.8 as an argued V2+ direction rather than an open architecture question.
No escalation raised.

### 8.4 Null findings, stated

No paper was found that specifically addresses **heterogeneous-vendor** coding-agent handoff (one
vendor's agent CLI continuing another vendor's agent CLI's work on a shared git repo under the
operator's own credentials). Searched: arXiv `cs.MA`/`cs.AI`/`cs.SE`, 2024-01-01 onward, for
`"multi-agent" AND ("handoff" OR "context transfer" OR "agent communication protocol") AND ("LLM agents"
OR "coding agents")` (11 results, none on-point for the heterogeneous-vendor case). The prior art that
exists is either single-vendor multi-agent (Claude Code Agent Teams, cited as a baseline in
arXiv:2606.00953) or vendor-neutral protocol work (§8.2). **[UNVERIFIED]** as to whether such prior art
exists outside the searched venues. This null result is consistent with the premise in §1 that this is a
gap worth building into; it is not evidence that the approach is correct.

No relevant literature was found for the narrower question of git-commit-ancestry-based verification of
agent continuation. The design in §9 is engineering, not a reproduction of a published method, and is
labelled as such.

### 8.5 Phase 6 (multi-phase driver) research grounding -- 2026-08-18 pass

**[RESEARCH FOCUS]**, per the confirmed Phase 6 interrogation (`.claude/loopr-driver/baby_prd.md`,
`.claude/loopr-driver/context.md`): deterministic state-machine controller design for multi-step agent
dispatch loops; unattended/autonomous multi-agent build-loop orchestration; halt-on-ambiguity design for
agentic systems. The operator directed this design to genuinely reuse loopr's own Phase 3 dispatch
controller (`src/loopr/dispatch/controller.py`, `CUSTOMIZATION_PHASE_3_SPEC.md`, both in the separate
`kaide-loop` repo) rather than reinventing it; both were read directly and are the primary prior-art
source, not literature -- see `PHASE_6_SPEC.md` §6 for how their `check_coherence`/`decide()` split and
`typing.assert_never`-enforced totality carry over into this codebase's TypeScript idiom.

**Capabilities used for the literature arm:** `mcp__arxiv-mcp__search_papers` (two constrained queries,
`cs.MA`/`cs.SE`/`cs.AI`, 2024-01-01 onward), `mcp__paper-search-mcp__search_arxiv`,
`mcp__paper-search-mcp__search_google_scholar`, then `mcp__arxiv-mcp__download_paper` +
full-text read on the one on-point hit. Reconciled below.

**Madatha, "A Deterministic Control Plane for LLM Coding Agents," arXiv:2606.26924, 2026-06-25.**
https://arxiv.org/abs/2606.26924 -- §3.3 and §4.5 read in full (not only the abstract) via
`download_paper`. §4.5 ("Deterministic phase-gated lifecycle with hard invariants") describes a
governance layer whose "deterministic state machine enforces invariants and blocks on violation" over a
closed set of phase-lifecycle checks (an ordering invariant, an end-without-start invariant, gate
checks), stating explicitly that "these checks are hard-coded in the control plane, they cannot be
bypassed via persuasive LLM prompting." §3.3/§4.1 additionally specify an "append-only, hash-chained
audit log" of every state transition, JSONL, one record per mutation.

This validates two of Phase 6's design decisions directly, found independently via the kaide-loop prior
art and corroborated here, not derived from this paper:
1. *A deterministic, hard-coded control layer sitting above an LLM agent harness -- never delegated back
   to further LLM/agent judgment -- is an actively published pattern for this exact problem class in
   2026,* not merely this project's own house style. The paper's closing framing ("Governance of this
   layer must be deterministic and tool-agnostic -- not delegated to further LLM orchestration") is the
   same design stance as PRD §7 I2 and kaide-loop's own G1 guard, applied to a different but structurally
   identical problem (phase-lifecycle gating for coding-agent harnesses).
2. *An append-only, durable, machine-readable transition log is the field's own convention for this kind
   of controller,* supporting baby_prd.md's acceptance criterion 7 (the driver's dispatch log) as
   consistent with, not idiosyncratic to, this project.

**Assessed: no falsification, no escalation.** Nothing in this paper contradicts the closed six-state
enumeration `PHASE_6_SPEC.md` specifies; the paper's own phase-gating invariants are an instance of the
same family (block on violation, never guess). Adopted as a second corroborating citation alongside
kaide-loop's controller.py, logged in the changelog.

**Other search results, assessed and set aside as tangential (not padded in):** the arXiv `cs.MA` query
for "halt AND ambiguity AND autonomous AND agent AND orchestration" returned zero results. Google
Scholar hits for deterministic-routing/halt-on-ambiguity agent systems (an IEEE agent-native-computing
paper, an industrial predictive-maintenance MCP paper, an LLM-fault-diagnosis paper, an agent-harness
governance report, and others) surfaced the same vocabulary in adjacent but non-generalizing contexts
(security, industrial control, fault diagnosis) and were read at the abstract level only; none was
methods-verified or cited, consistent with this section's own discipline of not padding a thin literature
base to look thorough.

### 8.6 Phase 7 (role pinning) research grounding -- 2026-08-18 pass

**[RESEARCH FOCUS]**, per the confirmed Phase 7 interrogation (`.claude/loopr-role-pinning/baby_prd.md`,
`.claude/loopr-role-pinning/context.md`): role/capability assignment and validation in multi-agent LLM
orchestration, specifically (a) whether an LLM reviewer exhibits measurable bias when the work under
review is its own (the property `reviewer_provider`'s default and Phase 7's own pinning invariant both
exist to preserve) and (b) startup-time, rather than runtime, configuration validation for agent role
assignment.

**Capabilities used for the literature arm:** `mcp__arxiv-mcp__search_papers` (three constrained
queries, `cs.CL`/`cs.AI`/`cs.SE`/`cs.MA`, 2024-01-01 onward), `mcp__paper-search-mcp__search_arxiv`,
`mcp__paper-search-mcp__search_google_scholar` (zero results for this query), then
`mcp__arxiv-mcp__download_paper` + full-text read (methods and discussion/conclusion sections, not
only the abstract) on the two on-point hits below. Reconciled below; no disagreement between the arxiv
MCP and paper-search MCP result sets was found -- both surfaced the same self-preference-bias
literature cluster once the query was narrowed past generic "multi-agent orchestration" phrasing,
which returned mostly off-topic MARL/coordination papers on both tools (set aside, see below).

**Panickssery, Bowman, and Feng, "LLM Evaluators Recognize and Favor Their Own Generations,"
arXiv:2404.13076, 2024-04-15.** https://arxiv.org/abs/2404.13076 -- read in full via `download_paper`
(abstract, introduction, and §5 "Limitations, Discussion, and Conclusion"). Establishes, via fine-tuned
controlled experiments across GPT-4 and Llama 2, "a linear correlation between self-recognition
capability and the strength of self-preference bias" when an LLM acts as both evaluator and evaluatee,
and states the risk generalizes to "reward modeling... and constitutional AI... for similar reasons:
the reward model gives higher scores to models similar to itself, leading to weaker oversight and
supervision." This is the founding result for the self-preference-bias literature this pass searched;
it is cited as the primary source establishing the phenomenon exists and has a causal (not merely
correlational) mechanism, not as evidence specific to code review.

**Chen, Wei, Zhu, Feng, and Meng, "Do LLM Evaluators Prefer Themselves for a Reason?," arXiv:2504.03846,
2025-04-04.** https://arxiv.org/abs/2504.03846 -- read in full via `download_paper` (abstract,
introduction, and the results/conclusion discussion of "harmful" vs. "legitimate" self-preference).
Directly on point: this paper's verifiable benchmarks include **code generation** specifically (alongside
math and factual QA), letting it distinguish self-preference that tracks genuine quality from
self-preference that does not. Its central, directly load-bearing finding for Phase 7: **"Harmful
self-preference persists when evaluator models err as generators, and stronger models display more
pronounced harmful self-preference bias when they do err. This suggests stronger models struggle more to
recognize when they are wrong."** This is precisely the failure mode Phase 7's `reviewerReviewedOwnWork`
guard exists to catch and surface loudly rather than trust silently: the risk is not that a model reviewing
its own work is *always* wrong, but that it is measurably worse at catching its own genuine errors than an
independent reviewer would be -- exactly when catching the error matters most.

**Assessed: validates, with one deliberately logged complication -- no falsification, no escalation.**
Together these two papers support §6.3a's amendment and Phase 7's AC3 guard as consistent with, not
idiosyncratic to, this project: process-level reviewer/executor isolation (already a V1 invariant, §6.3,
§7 I5) is doing real work, and a configuration that collapses that isolation must not be allowed to do so
silently. **Complication, logged honestly rather than omitted:** a third, more recent paper -- Guey and
Bougault, "Self-Preference Is Weak or Absent in Verifiable Instruction-Following Revision: A Four-Model
Test Under Genuine Authorship," arXiv:2606.20093, 2026-06-18, https://arxiv.org/abs/2606.20093 (abstract
read; not downloaded in full, as the abstract alone is sufficient to state the qualification honestly
without overclaiming its scope) -- finds "no detectable self-preference" in a setting closer in kind to
multi-loopr's own reviewer payload than either bias paper above: a genuine author evaluating a
*deterministically verified* candidate edit to their own draft, gap "-5.1 pp, 95% CI [-12.9, +2.7]." This
does not falsify Phase 7's design: multi-loopr's reviewer is not asked to judge a single deterministically
pre-verified edit, it performs open-ended code review against a spec, which is the harder, less-verifiable
regime Chen et al. specifically studied and found the bias in. But it is honest to record that the
self-preference effect size in the current literature is context-dependent, not a settled universal, and
that multi-loopr's own deterministic checks (`verifyContinuation`'s C1-C5, §9 FM3) already independently
cover the narrower "did the agent revert/ignore/diverge" question the Guey/Bougault setting resembles --
`reviewerReviewedOwnWork` exists for the residual, non-mechanically-checkable judgment the reviewer turn
still performs (spec conformance, code quality, the next-phase spec it writes), where Chen et al.'s
finding is the more analogous one.

**Other search results, assessed and set aside as tangential (not padded in):** "Dynamic Role Assignment
for Multi-Agent Debate" (arXiv:2601.17152, 2026-01-23) studies *capability-aware* role assignment (which
model is most competent for a role, chosen via a meta-debate) -- a different problem from Phase 7's
*operator-declared, integrity-checked* pinning, and is not cited as support for either. A `cs.MA`/`cs.AI`
query for "role assignment validation multi-agent orchestration startup configuration" returned mostly
MARL/coordination papers (Hanabi conventions, transformer action-ordering, communication-topology papers)
with no genuine overlap with configuration-integrity validation; read at the abstract level only, none
cited. No literature was found specifically on *startup-time* validation of agent role configuration as
its own topic -- this pass reports that as a null result rather than stretching the self-preference
literature to cover it: the startup-validation design (§6.3a, `PHASE_7_SPEC.md` §6/§7) is grounded
instead in this codebase's own existing, unmodified precedent (`RunConfig`'s `executor_providers`
distinctness check, already a schema-level `.refine()` evaluated before any turn is dispatched -- the
same mechanism this phase extends, not a new one).

**Capability skipped:** GitHub MCP (read-only dependency-source verification) -- not present in this
environment's tool registry (`ToolSearch` for GitHub repository/file-content tools returned no match),
the identical finding both the 2026-08-16 and 2026-08-18 (Phase 6) passes already recorded. Substituted,
as before: direct reading of `package.json` (§below, item 8) is the stronger, and only, fact this pass
needed from a dependency-source check (no new runtime dependency), and no broader claim is made from the
substitution.

### 8.7 Phase 8 (MCP server) research grounding -- 2026-08-18 pass

**[RESEARCH FOCUS]**, per the confirmed Phase 8 interrogation (`.claude/loopr-mcp-server/baby_prd.md`,
`.claude/loopr-mcp-server/context.md`): the current Model Context Protocol specification (tool
definitions, JSON-RPC framing, the stdio transport, the initialize handshake) and the current
`@modelcontextprotocol/sdk` TypeScript package's own public API for implementing a stdio MCP server.
Unlike Phase 6/7's own internal-design-question research, this is a genuinely external-dependency-facing
verification target: every API shape `PHASE_8_SPEC.md` proposes must be grounded in real, current SDK
documentation and shipped source, not a remembered or guessed shape (this pass's own governing
instruction, restated here as the standard this section is held to).

**Capabilities used:** native web search (WebSearch, three queries: current `@modelcontextprotocol/sdk`
npm version; the official MCP specification's stdio transport/JSON-RPC/initialize-handshake shape;
`McpServer`/`StdioServerTransport`/`registerTool` usage) -- direct `curl` reads of the npm registry's own
JSON metadata for `@modelcontextprotocol/sdk` (`registry.npmjs.org/@modelcontextprotocol/sdk/latest` and
the unscoped package document, for `dist-tags`/publish dates) -- direct reads of the exact pinned
version's own shipped TypeScript declaration files and compiled source via `unpkg.com` (`README.md`,
`dist/esm/server/mcp.d.ts`, `dist/esm/server/mcp.js`, `dist/esm/server/stdio.d.ts`,
`dist/esm/server/zod-compat.d.ts`, `dist/esm/types.d.ts`) -- `mcp__arxiv-mcp__search_papers` (one
constrained query, `cs.AI`/`cs.SE`/`cs.MA`, 2024-01-01 onward, 15 results) -- `mcp__paper-search-mcp__
search_arxiv` and `search_google_scholar` (one query each, zero results) -- direct local reading of
every file `.claude/loopr-mcp-server/conformance-ledger.md` names as the touched surface, plus
`COMPREHENSION.md`, `PHASE_1_SPEC.md`-`PHASE_7_SPEC.md`, `BUILD_COMPLETE.md`,
`DRIVER_BUILD_COMPLETE.md`, `ROLE_PINNING_BUILD_COMPLETE.md`, `src/cli/run.ts`, `src/cli/drive.ts`,
`src/cli/doctor.ts`, `src/cli/evidence.ts`, `src/cli/main.ts`, `src/domain/run.ts`, `src/domain/driver.ts`,
`src/domain/errors.ts`, `src/verify/boundary.ts`, `src/verify/boundary-rules.ts`, and `README.md` --
direct local reading of `package.json` to confirm the pre-Phase-8 dependency baseline.

**Capability skipped:** GitHub MCP (read-only dependency-source verification) -- not present in this
environment's tool registry (`ToolSearch` for GitHub repository/file-content tools returned no match),
the identical finding every prior pass has recorded. **Substituted, and stronger than the prior passes'
own substitution:** this phase's own research target is the SDK's *exact shipped API surface*, not a
single dependency-count fact, so `curl`-fetched npm-registry JSON plus `unpkg.com`-served `.d.ts`/`.js`
files from the exact pinned tarball (`@modelcontextprotocol/sdk@1.30.0`) were used in GitHub MCP's place
-- these serve the identical published package contents a GitHub MCP read of the same tagged release
would have, and are arguably a stronger primary source for *this exact installed version's* API than the
`main` branch of the source repository would be (the SDK's `main` branch, per the version note directly
below, already targets a newer, unreleased protocol/package generation).

**Version and package-line finding, corrected from an initial web-search assumption (a real correction
caught by this pass, not left standing):** web search alone reported "the latest version... is 1.30.0"
without volunteering that a second, incompatible package line exists. Direct npm-registry and SDK-blog
verification clarified the full picture: the MCP TypeScript SDK is mid-transition. `@modelcontextprotocol/
sdk` (the monolithic v1.x package, the exact name the operator's own confirmed B2 amendment names) is
the **stable, currently-published line** -- `1.30.0`, published 2026-07-28 per npm registry `time` data,
continuing to receive support -- while a **separate, differently-named** v2 package split
(`@modelcontextprotocol/server`, `@modelcontextprotocol/client`) ships alongside the newer 2026-07-28 MCP
specification release candidate. [VERIFIED-DOC] https://blog.modelcontextprotocol.io/posts/sdk-betas-2026-07-28/
, [VERIFIED-REGISTRY] `registry.npmjs.org/@modelcontextprotocol/sdk` `dist-tags.latest = "1.30.0"`,
checked 2026-08-18. **Decision, not a judgment call left open:** `PHASE_8_SPEC.md` targets
`@modelcontextprotocol/sdk@1.30.0` specifically -- it is the exact package name the operator's own
confirmed amendment (`.claude/loopr-mcp-server/context.md`) names, and adopting the differently-named v2
split packages instead would silently substitute a different dependency than the one actually confirmed,
which this pass's own governing instruction (§4 above) forbids doing silently. [VERIFIED-LOCAL] confirmed
directly from the exact pinned tarball's own `dist/esm/types.d.ts`: `LATEST_PROTOCOL_VERSION =
"2025-11-25"` -- `@modelcontextprotocol/sdk@1.30.0` implements the MCP specification through
**2025-11-25**, not the newer 2026-07-28 release candidate; `PHASE_8_SPEC.md` is scoped to exactly what
this pinned version actually ships.

**MCP protocol shape, verified against the exact pinned SDK's own shipped types (the strongest available
primary source for what this specific dependency actually speaks), corroborated by the official
specification site via web search:** JSON-RPC 2.0 over newline-delimited stdio (client writes to the
server subprocess's stdin, server writes responses to stdout, stderr reserved for logs); session start is
a client-initiated `"initialize"` request/response exchange carrying `protocolVersion` +
capabilities/`Implementation` info, confirmed by the client's `"notifications/initialized"` notification;
tool discovery and invocation are the `"tools/list"` and `"tools/call"` methods. [VERIFIED-LOCAL] all four
method-name literals (`InitializeRequestSchema.method`, the `"notifications/initialized"` notification
schema, `ListToolsRequestSchema.method`, `CallToolRequestSchema.method`) read directly from
`dist/esm/types.d.ts` of the pinned tarball. [VERIFIED-DOC] https://modelcontextprotocol.io/docs/learn/architecture
corroborates the same shape from the specification's own site (stdio transport, JSON-RPC 2.0, the
initialization lifecycle, `tools/list`/`tools/call` discovery-and-invocation split).

**SDK server API, verified directly from the pinned tarball's own compiled output and type
declarations, not a remembered or web-search-summarized shape:**
- `import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"` and
  `import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"` -- both resolve via
  the package's own `"./*"` wildcard `exports` map (`registry.npmjs.org` package document, `exports`
  field, [VERIFIED-REGISTRY]) to `dist/esm/server/mcp.js` / `dist/esm/server/stdio.js`.
- `new McpServer(serverInfo: Implementation, options?: ServerOptions)`, where `Implementation` requires
  at minimum `{ name: string, version: string }`. [VERIFIED-LOCAL] `dist/esm/server/mcp.d.ts` line 24,
  `dist/esm/types.d.ts` `ImplementationSchema`.
- `server.registerTool(name, config, handler)`, where `config.inputSchema`/`config.outputSchema` accept
  **either** a raw shape record (`Record<string, ZodSchema>`) **or a full, already-constructed Zod object
  schema instance** -- confirmed directly from `dist/esm/server/zod-compat.d.ts`:
  `AnySchema = z3.ZodTypeAny | z4.$ZodType`, and `registerTool`'s own generic bound is
  `InputArgs extends undefined | ZodRawShapeCompat | AnySchema`. **This is the load-bearing finding for
  I1 compliance**: a `z.strictObject({...})` instance (including a `.refine()`-chained one, e.g. this
  project's own `RunConfig`/`DriveConfig`) satisfies `AnySchema` and may be passed as `inputSchema`
  directly -- the tool layer never has to fall back to a bare, unvalidated raw-shape record to satisfy
  the SDK's own types. [VERIFIED-LOCAL] `dist/esm/server/mcp.d.ts` line 150 (`registerTool` signature),
  `dist/esm/server/zod-compat.d.ts` (`AnySchema`, `normalizeObjectSchema`).
- Validation timing and failure shape, read directly from the **compiled implementation** (not only the
  `.d.ts`), `dist/esm/server/mcp.js` lines 100-181: on `tools/call`, `validateToolInput()` calls
  `normalizeObjectSchema(tool.inputSchema)` then `safeParseAsync(schema, args)` **before** the registered
  handler is ever invoked; a failure throws `McpError(ErrorCode.InvalidParams, ...)`, which the outer
  handler wraps into a normal (non-protocol-level-error) `CallToolResult` --
  `{ content: [{ type: "text", text: <message> }], isError: true }` -- via `createToolError()`. This is
  the mechanical, verified answer to this phase's own required FM guard ("a malformed MCP tool input that
  isn't caught by a `z.strictObject` schema before reaching `RunConfig`/`DriveConfig`," §7 below): when
  `inputSchema` is `RunConfig`/`DriveConfig` directly, an invalid tool call **never reaches the registered
  handler at all** -- the SDK's own `registerTool` machinery rejects it first, including every RP1-RP4
  `.refine()` failure, with zero new code required to enforce it. [VERIFIED-LOCAL].
- `await server.connect(transport: Transport): Promise<void>` attaches and starts the transport;
  `new StdioServerTransport()` (no required constructor arguments) reads `process.stdin`/writes
  `process.stdout` by default. [VERIFIED-LOCAL] `dist/esm/server/mcp.d.ts` line 40,
  `dist/esm/server/stdio.d.ts`.
- `CallToolResult = { content: ContentBlock[], structuredContent?: Record<string, unknown>, isError?:
  boolean, _meta?: ... }`, where `content` entries include a `{ type: "text", text: string }` variant.
  [VERIFIED-LOCAL] `dist/esm/types.d.ts` `CallToolResultSchema`.

**[UNVERIFIED], stated plainly rather than guessed:** the exact behaviour of `validateToolOutput()` when
`outputSchema` is set and a handler's returned `structuredContent` fails that schema (the `.d.ts`/`.js`
read confirms it throws `McpError(ErrorCode.InvalidParams, ...)` for a *missing* `structuredContent`,
`dist/esm/server/mcp.js` line ~197 onward, but this pass did not trace the remaining branches of that
function in full); and the precise end-to-end wire behaviour of a real MCP client (e.g. Claude Code
itself) reconnecting to, or restarting, a `multi-loopr mcp` subprocess mid-session. Both are flagged for
the executor/reviewer agents to confirm empirically (a real `tools/call` round-trip against the built
server) rather than relying on this pass's own static-source reading alone -- consistent with this pass's
own governing instruction to mark anything not fully traced as `[UNVERIFIED]` rather than assume it.

**Dependency-license and transitive-dependency check (the operator's own confirmed research
requirement, §2/§3 above):**
- **License: MIT**, compatible with multi-loopr's own MIT license (`LICENSE`, `package.json`
  `"license": "MIT"`). [VERIFIED-REGISTRY] `registry.npmjs.org/@modelcontextprotocol/sdk/latest`
  `license` field, checked 2026-08-18.
- **`engines.node >= 18`** -- compatible with, and strictly weaker than, multi-loopr's own pinned
  `>=24.0.0` floor (§7 I1); no toolchain conflict. [VERIFIED-REGISTRY].
- **Transitive-dependency finding, logged honestly rather than silently reconciled to the hoped-for
  answer:** `.claude/loopr-mcp-server/context.md`'s own soft context asks this pass to confirm the SDK
  "genuinely has no runtime dependency of its own." Read directly from the npm registry's own
  `dependencies` field, this is **not** the case: `@modelcontextprotocol/sdk@1.30.0` carries sixteen of
  its own direct runtime dependencies (`ajv`, `ajv-formats`, `content-type`, `cors`, `cross-spawn`,
  `eventsource`, `eventsource-parser`, `express`, `express-rate-limit`, `hono`, `@hono/node-server`,
  `jose`, `json-schema-typed`, `pkce-challenge`, `raw-body`, `zod-to-json-schema`), plus `zod` itself as a
  non-optional peer dependency (range `^3.25 || ^4.0`, satisfied cleanly by multi-loopr's own pinned
  `zod@4.4.3`). [VERIFIED-REGISTRY].
  **Assessed: does not falsify or threaten the locked B2 amendment -- no escalation, logged as a factual
  correction instead.** Three independent reasons, stated rather than asserted:
  1. B2's own mechanical enforcement (`src/verify/boundary.ts`'s `scanManifest()`, unchanged by this
     finding) has only ever scanned multi-loopr's own `package.json` top-level `dependencies` object, never
     the installed `node_modules` tree -- the same scope every prior dependency (`zod` itself) has always
     been checked at. Adding one `package.json` entry, `"@modelcontextprotocol/sdk"`, keeps the mechanical
     allowlist at exactly two keys regardless of what that one package transitively installs; this has
     always been true of npm dependency management generally and is not a new gap this phase opens.
  2. The bulk of the transitive footprint (`express`, `hono`, `@hono/node-server`, `cors`,
     `express-rate-limit`, `jose`, `pkce-challenge`) exists to support the SDK's **HTTP/Streamable-HTTP
     transport and OAuth-based remote-auth flows** -- capabilities `PHASE_8_SPEC.md` never imports or
     constructs (only `@modelcontextprotocol/sdk/server/mcp.js` and `.../server/stdio.js` are ever
     imported, §4/§9 there). This is now written into `PHASE_8_SPEC.md` §7 as an explicit, additional
     failure-mode guard beyond what B3's mechanical scan already covers by construction (B3 scans
     `src/**`'s own imports; it was never designed to, and does not, inspect a legitimate dependency's own
     transitive `node_modules` tree).
  3. Nothing about this finding is disqualifying in the sense §4 reserves for an escalation (an
     incompatible license, an abandoned package, a security advisory) -- `@modelcontextprotocol/sdk` is
     the actively maintained, Anthropic-authored, officially designated reference implementation, MIT
     licensed, on a normal release cadence. A larger-than-hoped dependency tree is a real, disclosed cost
     of choosing standard-practice protocol compliance over a hand-rolled implementation -- exactly the
     trade-off `.claude/loopr-mcp-server/context.md` already named as the operator's own confirmed choice
     -- not a new fact that reopens that choice.

**Literature search, performed and null, per this pass's own required discipline (query first, don't
skip to "no relevant literature found"):** `mcp__arxiv-mcp__search_papers` (`"Model Context Protocol"
tool calling agent interface`, categories `cs.AI`/`cs.SE`/`cs.MA`, 2024-01-01 onward, 15 results) returned
papers on MCP tool-use benchmarking (MCPToolBench++, FinMCP-Bench), MCP security (tool poisoning red
-teaming, attested tool-server admission), tool-description quality, error propagation through sequential
MCP tool calls, and a general four-protocol interoperability survey (arXiv:2505.02279) -- none addresses
this phase's actual design question, a thin, logic-free protocol-translation wrapper over an already
-verified, already-shipped orchestration system. `mcp__paper-search-mcp__search_arxiv` and
`search_google_scholar` (one constrained query each) both returned zero results. **Assessed: no relevant
literature found for this phase's own research focus.** Consistent with §8.5's own precedent ("MCP server
implementation is an engineering/API question, not a research question") being borne out empirically
rather than merely predicted -- this pass queried the tools for real, per its own governing instruction,
rather than skipping to that conclusion. No paper is cited as support for this phase's design; the
grounding for `PHASE_8_SPEC.md`'s own design decisions is the verified SDK API shape above plus this
project's own existing, unmodified conventions (`runRunCommand`/`runDriveCommand`/`runDoctor`/
`runEvidenceCommand`'s `{report, exitCode}`-returning, `process.exit`-free shape; `z.strictObject`
throughout; the `mkdtemp`/`rm` temp-directory idiom `src/cli/doctor.ts`'s own `lockSmokeTest()` already
established).

**Assessed: no falsification, no escalation, no `## OPEN ARCHITECTURE QUESTIONS` block.** Nothing in this
pass's research contradicts the operator's own confirmed B2 amendment or any other locked architectural
decision (§4). The transitive-dependency finding above is logged as a disclosed, non-disqualifying cost
of the confirmed choice, the same discipline §8.6's own "complication, logged honestly" precedent
established for a different, unrelated finding one feature earlier -- not treated as grounds to reopen a
decision the operator already made.

### 8.8 Phase 9 (installer bundling) research grounding -- 2026-08-18 pass

**[RESEARCH FOCUS]**, per the confirmed Phase 9 interrogation (`.claude/loopr-installer-bundling/
baby_prd.md`, `.claude/loopr-installer-bundling/context.md`): (a) the real, current MCP-server
registration command surface of the already-installed Claude Code CLI (`claude mcp add`/`get`/`list`,
its scope model, and its success/failure contract); (b) the real, current install and invocation
commands for the two bundled third-party servers (`arxiv-mcp`, `paper-search-mcp`); (c) whether any
literature exists on install-by-default-but-never-required optional components and per-component
failure isolation in developer-tool setup. This is an installer/setup-tooling and third-party-
degradation problem, not an algorithm -- (c) is expected to be thin, and this section reports what was
actually searched rather than assuming that outcome (see the null finding below, which is a real
search result).

**Capabilities used:** native web search (`WebSearch`, three queries: the Claude Code `mcp` subcommand
scope model; the `arxiv-mcp-server` PyPI package's real name and invocation; the `paper-search-mcp`
PyPI package's real name and invocation) -- `WebFetch` against three primary sources (Claude Code's own
official `mcp-quickstart` documentation page, and the two bundled servers' own upstream `README.md`
files served raw from their repositories) -- direct `curl` reads of the PyPI registry's own JSON
metadata (`pypi.org/pypi/<pkg>/json`) for both bundled packages -- **direct local execution of the
installed `claude` CLI's real MCP surface** (`claude mcp --help`, `claude mcp add --help`, `claude mcp
remove --help`, `claude mcp add-json --help`, `claude mcp list`, `claude mcp get <name>` for four real
and one deliberately-absent server, plus a full reversible add/duplicate-add/get/remove probe cycle at
both `local` and `user` scope, cleaned up afterward) -- direct local reads of the installed
distributions' own packaging metadata (`pip show`, `importlib.metadata` entry points) -- a direct
structural read of the operator's own `~/.claude.json` project-key set -- `mcp__arxiv-mcp__
search_papers` (three constrained queries, `cs.SE`/`cs.AI`/`cs.HC`, 2024-01-01 onward),
`mcp__paper-search-mcp__search_arxiv` (three queries) and `mcp__paper-search-mcp__
search_google_scholar` (one query), then `mcp__arxiv-mcp__download_paper` + section-level full-text
reads of the two on-point hits -- direct local reading of `src/cli/main.ts`, `src/cli/run.ts`,
`src/cli/drive.ts`, `src/cli/doctor.ts`, `src/util/exec.ts`, `src/adapters/claude-code.ts`,
`src/verify/preflight.ts`, `src/verify/boundary.ts`, `src/verify/boundary-rules.ts`,
`src/domain/errors.ts`, `src/mcp/server.ts`, `src/mcp/tools/run.ts`, `src/mcp/tools/drive.ts`,
`PHASE_8_SPEC.md`, and `package.json`.

**Capability skipped:** GitHub MCP (read-only dependency-source verification) -- still not present in
this environment's tool registry (`ToolSearch` for GitHub repository/file-content tools returned only
Google Drive and arXiv tools), the identical finding all four prior passes recorded. **Noted honestly,
because this pass found the discrepancy directly:** a `github` MCP server *is* registered and reports
`✔ Connected` in this operator's own `claude mcp list` output, yet no GitHub tool is reachable from
this session's tool registry -- registration and per-session availability are genuinely different
facts, which is itself a finding this feature's own design has to respect (see the "registered is not
available" note below). **Substituted:** PyPI registry JSON plus the upstream projects' own raw
`README.md` files (the same upstream source a GitHub MCP read would have served) plus the *actually
installed* distributions' own metadata -- which for this pass's questions is the stronger source,
since the failure class here is "what command actually launches this server on a real machine," not
"what does a repository's main branch claim."

**Also skipped, reported rather than silently substituted:** `mcp__paper-search-mcp__
search_google_scholar` returned zero results for its one query, matching every prior pass's finding
(`docs/modernization_log.md` §6). Treated as *unavailable*, not as a null literature result.
`mcp__paper-search-mcp__search_arxiv` returned results for one of its three queries and empty sets for
the other two; where it returned results it agreed with the arXiv MCP (both surfaced arXiv:2607.25635
as the on-point MCP-configuration study), so no reconciliation conflict arose.

#### 8.8.1 The `claude mcp` registration surface, verified

Every fact below was confirmed **both** by executing the installed binary (Claude Code `2.1.211`) and
against the vendor's own current documentation. Where the two differ, that is stated.

| Fact | Evidence |
|---|---|
| `claude mcp add [options] <name> <commandOrUrl> [args...]`; everything after a `--` separator is the command Claude Code runs to start the server | [VERIFIED-LOCAL] `claude mcp add --help`. [VERIFIED-DOC] https://code.claude.com/docs/en/mcp-quickstart -- "Everything after the `--` separator is the command Claude Code runs to start the server." |
| `-s, --scope <scope>` accepts `local`, `user`, or `project`; **default `local`** | [VERIFIED-LOCAL] `claude mcp add --help` prints `(default: "local")`. [VERIFIED-DOC] same page |
| `-t, --transport <transport>` accepts `stdio`, `sse`, `http`; **defaults to `stdio`** and may be omitted for a local server | [VERIFIED-LOCAL] `claude mcp add --help`. [VERIFIED-DOC] "There's no `--transport` flag, because local servers use the default `stdio` transport." |
| Scope -> storage: `local` = `~/.claude.json` under **the entry for this project**; `user` = `~/.claude.json` under **the top-level `mcpServers` key**; `project` = `.mcp.json` in the project root | [VERIFIED-DOC] the "Find your configuration on disk" table on the same page. [VERIFIED-LOCAL] corroborated by `claude mcp add`'s own output: a `local` add prints `File modified: C:\Users\hp\.claude.json [project: C:\Users\hp\multi-loopr]`, a `user` add prints `File modified: C:\Users\hp\.claude.json` with **no** `[project: ...]` suffix |
| On Windows `~/.claude.json` resolves to `%USERPROFILE%\.claude.json`; `CLAUDE_CONFIG_DIR` relocates it | [VERIFIED-DOC] same page |
| `claude mcp add` exits **`0`** on success and **`1`** on a duplicate name, printing `MCP server <name> already exists in <scope> config` | [VERIFIED-LOCAL] reversible probe, add then immediate re-add of the same name at `local` scope. [VERIFIED-DOC] the "Server already exists" troubleshooting entry: "You've already added a server with that name at the same scope." |
| `claude mcp get <name>` exits **`0`** when a server of that name is configured (**in any scope, and regardless of whether it actually works**) and **`1`** when no such server exists | [VERIFIED-LOCAL] `get` on four real servers -> `0`; `get` on a deliberately absent name -> `1` with `No MCP server named "..."`; `get` on a *registered but non-functional* server -> `0` with `Status: ✘ Failed to connect` |
| `claude mcp list` exits `0` and health-checks **every** configured server, including remote ones | [VERIFIED-LOCAL] observed connecting to nine servers, several of them hosted |
| `claude mcp remove <name> [-s <scope>]` exits `0` on success, `1` when no such server exists in that scope | [VERIFIED-LOCAL] probe cleanup |
| The default MCP server startup timeout is **30 seconds**, overridable via the `MCP_TIMEOUT` environment variable (milliseconds) | [VERIFIED-DOC] same page |
| Status glyphs are **not** a stable machine-readable signal: "Some legacy Windows consoles ... show `√` and `×` in place of `✔` and `✘`" | [VERIFIED-DOC] same page. Consequence for `PHASE_9_SPEC.md`: never parse the glyph; key every predicate on the process exit code |

**The single most load-bearing finding of this pass, and the vendor states it in its own words:**
`claude mcp add` **does not validate that the command it records can actually run.** Registering a
server whose command does not exist on `PATH` succeeds with exit `0` and the ordinary
`Added stdio MCP server ...` confirmation [VERIFIED-LOCAL, probe with a deliberately nonexistent
binary]. Claude Code's own documentation says the same thing explicitly: **"The `Added` confirmation
means the entry was saved, not that the command runs."** [VERIFIED-DOC]
https://code.claude.com/docs/en/mcp-quickstart . A setup command that reports "configured" on the
strength of `claude mcp add`'s exit code alone is therefore reporting something it has not checked.
`PHASE_9_SPEC.md` §6/§7 requires a separate, deterministic post-registration verification step and
requires the two outcomes to be *named differently* in the report.

#### 8.8.2 The project-path-key landmine, mechanically confirmed (not merely inherited as folklore)

`.claude/loopr-installer-bundling/context.md`'s soft context reports that `local`-scope registrations
are keyed by the literal project path string and that the key is case-sensitive even though Windows
paths are not. **This pass confirmed that directly rather than taking it on trust:** a structural read
of this operator's own `~/.claude.json` found **seven** distinct project keys that differ only by drive-
letter case, including both `"C:/Users/hp/multi-loopr"` and `"c:/Users/hp/multi-loopr"`, each carrying
its own separate `mcpServers` object. [VERIFIED-LOCAL] (`ConvertFrom-Json` on the same file fails
outright with `DuplicateKeysInJsonString` -- the collision is real enough to break a standard JSON
parser.)

**Claude Code's own documentation names this failure and prescribes the fix.** Under "`/mcp` shows
No MCP servers configured": "Local-scoped servers are tied to the project where you added them: the
repository root, or the exact directory if you weren't in a git repository. Re-add the server from the
project you're in now, **or add it with `--scope user` so it isn't tied to a project.**"
[VERIFIED-DOC] same page.

**Resolution adopted, and it is a design decision rather than a mitigation:** Phase 9's setup command
registers all three servers at **`user` scope**, never `local`. A `user`-scope entry lives under
`~/.claude.json`'s top-level `mcpServers` key and is not keyed by a project path at all
[VERIFIED-LOCAL: a `user` add's `File modified:` line carries no `[project: ...]` suffix], so it is
*structurally* immune to the collision rather than defensively hardened against it. This is
independently corroborated by the upstream `arxiv-mcp-server` project's own documented registration
command, which itself prescribes user scope: `claude mcp add --transport stdio --scope user arxiv --
uvx arxiv-mcp-server` [VERIFIED-DOC] the project's own `README.md`. It also matches where this
operator's own working `arxiv-mcp`, `paper-search-mcp`, and `github` registrations already live
(`Scope: User config (available in all your projects)`, [VERIFIED-LOCAL] `claude mcp get`), whereas the
one registration that *did* silently split across two case variants was the `local`-scope `multi-loopr`
entry -- i.e. the observed evidence points the same way the docs do.

**"Registered" is not "available", and the setup command must not claim otherwise.** This pass observed
a server (`github`) that is registered at user scope and reports `✔ Connected` under `claude mcp list`,
yet exposes no tools to this particular agent session. Whatever the cause (session start time, per-
session tool filtering), the general fact matters: a setup command can guarantee *registration*, and
can verify *what the config now says*, but cannot guarantee that any given later agent session will
surface the tools. `PHASE_9_SPEC.md` §4/§7 requires the report's wording to claim only what was
actually verified.

#### 8.8.3 The two bundled servers, verified -- and a real correction to the operator's own reference commands

| Package (PyPI) | Latest published | License | Requires-Python | Installed on this machine | Module entry point | Console script |
|---|---|---|---|---|---|---|
| `arxiv-mcp-server` | `0.6.3` (uploaded 2026-08-14) | Apache-2.0 | `>=3.11` | `0.4.11` | `arxiv_mcp_server` | `arxiv-mcp-server = arxiv_mcp_server:main` (declared, **not on `PATH` here**) |
| `paper-search-mcp` | `0.1.4` (uploaded 2026-07-02) | MIT | `>=3.10` | `0.1.3` | `paper_search_mcp.server` | **none declared** |

[VERIFIED-REGISTRY] `pypi.org/pypi/<pkg>/json`, read 2026-08-18. [VERIFIED-LOCAL] `py -m pip show`,
`importlib.metadata.distribution(...).entry_points`, and module-resolution probes on Python 3.14.4.

**Correction, and this is exactly the class of error this step exists to catch.**
`.claude/loopr-installer-bundling/context.md` offers this operator's own working config --
`py -m arxiv_mcp_server` and `py -m paper_search_mcp.server` -- as "real, working reference commands
for what this feature's setup step needs to reproduce for a fresh installer." Checked against primary
sources, **they are not the current documented invocation, and reproducing them verbatim in a shipped
installer would be a defect**:

1. **`py` is the Windows Python launcher and does not exist on macOS or Linux.** [VERIFIED-LOCAL]
   `where py` -> `C:\Windows\py.exe`. A setup command that hardcodes `py` produces a registration that
   can never start on a non-Windows machine, silently (per §8.8.1, `claude mcp add` would still report
   success).
2. **`python -m arxiv_mcp_server` is not documented upstream at all.** The `arxiv-mcp-server` project's
   own current `README.md` documents `uvx arxiv-mcp-server` as the invocation and
   `claude mcp add --transport stdio --scope user arxiv -- uvx arxiv-mcp-server` as the Claude Code
   registration; it documents no module-form invocation. [VERIFIED-DOC] the project's own `README.md`.
   The module form happens to work on the installed `0.4.11` but is undocumented and version-fragile --
   and the machine is already two minor versions behind (`0.4.11` vs `0.6.3`), which is precisely the
   FM9 drift hazard in a new place.
3. **`python -m paper_search_mcp.server` *is* documented**, as one of six installation methods, with
   `"command": "python"` -- not `py`. Its primary documented registration is `uvx paper-search-mcp`.
   [VERIFIED-DOC] the project's own `README.md`. This package declares **no console script at all**
   [VERIFIED-LOCAL], so the module form is its only non-`uv` invocation.
4. **`uv`/`uvx` is not installed on this machine.** [VERIFIED-LOCAL] `where uv`, `where uvx` -> not
   found. So the upstream-documented invocation would not work here, which is exactly why this
   operator's own config ended up on the module form in the first place.

**Resolution (specified concretely in `PHASE_9_SPEC.md` §6, not left to the executing agent):** the
launch command for each optional server is **resolved deterministically from probed facts about the
machine**, in a fixed, total order -- `uvx` if present (the upstream-documented, cross-platform, no-
prior-install path), else a resolved Python interpreter that can actually import the module
(`py -3` on `win32`, else `python3`, else `python`) with the module form, else the server is **skipped
by name with a stated reason and an exact remediation line**, never registered with a command known not
to run. The interpretation half of that resolution is a pure function over a probe-fact record, unit-
testable with literally-constructed inputs -- the same "test the pure interpretation with a constructed
input" precedent `src/verify/preflight.ts`'s `parseClaudeAuthResult`/`parseCodexAuthResult` already
established.

**Server names are fixed, not free choice, and the reason is in this document.** Claude Code's docs
call the server name "a name you make up" [VERIFIED-DOC], but multi-loopr's own PRD text already names
the resulting tool identifiers: §8.5, §8.6, and §8.7 above each cite `mcp__arxiv-mcp__search_papers`,
`mcp__arxiv-mcp__download_paper`, `mcp__paper-search-mcp__search_arxiv`, and
`mcp__paper-search-mcp__search_google_scholar` as the tools a Step 10 pass runs. Those identifiers are
derived from the registered server names. Registering under any other name (for example upstream's own
suggested `arxiv`) would silently invalidate this project's own documented research procedure.
`PHASE_9_SPEC.md` therefore fixes the three names as `multi-loopr`, `arxiv-mcp`, and
`paper-search-mcp`, matching both this operator's existing working registrations [VERIFIED-LOCAL] and
this PRD's own prior text.

#### 8.8.4 A structural finding about who actually consumes the two optional servers

Reading `src/adapters/claude-code.ts` directly surfaced a fact that governs this feature's scope and
that a naive implementation would get wrong: every executor/reviewer turn multi-loopr dispatches is
invoked with **`--strict-mcp-config`** (an unconditional element of `buildInvocation`'s argv, present
in every branch, part of the FM8 "determinism without `--bare`" decision). A dispatched turn therefore
does **not** load the operator's own MCP server configuration at all. Registering `arxiv-mcp` and
`paper-search-mcp` consequently has **no effect whatsoever on multi-loopr's own dispatch path** -- and
must not be given one.

The genuine consumer is the operator's own architect session, exactly as §6.3 already states
("RESEARCHER/PLANNER is **not instantiated** in V1. Step 10 is run by the operator's architect
session, as it is being run now"). That is a *consistency* finding, not a contradiction: the feature's
value is real and lands precisely where §6.3 says the research role lives. `PHASE_9_SPEC.md` §9 makes
it an explicit non-goal to wire either optional server into `buildInvocation`, `runDispatch`,
`runTurnLoop`, or `--strict-mcp-config` -- doing so would be a boundary-adjacent determinism
regression (FM8) dressed up as a feature.

#### 8.8.5 Literature: two on-point citations and one honest null

**Owotogbe, Kumara, van den Heuvel, Tamburri, Iannillo, Natella, "A Taxonomy of Runtime Faults in
Model Context Protocol Servers," arXiv:2606.05339, 2026-06-03.** https://arxiv.org/abs/2606.05339 --
downloaded and read at section level (§V-D "State and Configuration", §V-K "Timeout and Cancellation",
§V-L "Validation Results" incl. Table I, and §VI "Discussion / Implications"), not abstract-only. Two
findings are directly load-bearing here:

1. The paper's own `Configuration Handling` fault subcategory "captures faults arising from improper
   interpretation or enforcement of server-level configuration parameters. It includes ignored
   configuration flags and invalid parameter values that result in behavior inconsistent with the
   documented semantics" (§V-D), with a worked example in which a configuration parameter was
   "silently ignored". Its abstract names the same class as the paper's motivating example:
   "configuration parameters that are accepted but not enforced at runtime, leading to unintended
   default behavior". This is **the published form of the exact behaviour §8.8.1 verified locally** --
   `claude mcp add` accepting and persisting a configuration that cannot function, and reporting
   success. 33% of the paper's 55 surveyed MCP server developers reported encountering this
   subcategory in practice (§V-L, Table I).
2. §VI states the generalisation that justifies this feature's verification design: "We also observe
   instances where servers return well-formed ... success responses despite incorrect behavior. No
   error object is emitted, yet the coordination contract is violated. This mirrors the gray failure
   phenomenon in distributed systems," and, under *Implications for Researchers*, "Many confirmed
   faults yield structurally valid responses while violating coordination semantics, making detection
   strategies based solely on crashes or explicit errors insufficient... **Correctness must therefore
   be asserted at the behavioral level.**"

**Enhancement applied within the locked architecture on the strength of (2):** `PHASE_9_SPEC.md` does
not treat `claude mcp add`'s exit `0` as the success predicate. Each server's outcome is decided by a
separate post-registration behavioural assertion (`claude mcp get <name>`, whose exit code is the
verified registered/absent discriminant per §8.8.1), and the report distinguishes
`registered-and-verified` from `registration-command-succeeded-but-unverified` as *different* outcomes
rather than collapsing them. Logged in the changelog. This is the same "gray failure" class the paper
names, guarded the way the paper prescribes.

**Majeed, Mahmoud, Nadi, "An Empirical Study of Model Context Protocol Applications,"
arXiv:2607.25635, 2026-07-28.** https://arxiv.org/abs/2607.25635 -- read at section level (§I
Introduction and §V-D "RQ3: What Human-in-the-Loop Controls Are Present?" incl. Table IV), not
abstract-only. Surfaced independently by **both** `mcp__arxiv-mcp__search_papers` and
`mcp__paper-search-mcp__search_arxiv`; no disagreement between the two tools. Two findings support
Phase 9's confirmed scope edges rather than merely decorating them:

1. §I: "unlike traditional dependencies resolved through package managers, developers integrating MCP
   servers face no conventions for configuration, communication, or human oversight," and "MCP has no
   equivalent layer [to a package manager], leaving MCPApps to manage server dependencies through
   application-specific conventions." This is the published statement of *why* scope edge 4 ("no new
   runtime dependency; use the already-present provider CLI's own MCP registration surface") is the
   correct mechanism and not a workaround: there is no package-manager layer to declare an MCP server
   dependency in, so an application that wants a server present must arrange it through the host's own
   configuration surface. multi-loopr's choice to shell out to `claude mcp add` is the ecosystem's only
   real option, not a shortcut around a better one.
2. §V-D / Table IV: "77.2% of MCPApps maintain some form of explicit enable/disable control over
   servers or tools. This control is configured in advance: at each tool call, the application
   automatically checks whether the requested server or tool is enabled, without involving the user. In
   contrast, only 37.2% implement a blocking approval gate." The ecosystem-dominant pattern is
   **configure-in-advance, check-silently-at-use-time** rather than interrupt-the-user. That is
   precisely the shape Phase 9's confirmed scope edge 6 mandates (a single non-interactive setup
   command, no interactive wizard) combined with its "used if present, skipped with a visible note if
   absent" runtime rule -- corroborated as the field's convention, not idiosyncratic to this project.

**Null finding, searched for and reported rather than assumed.** No literature was found addressing
this feature's actual design question -- *install-by-default-but-never-required* optional third-party
components, or per-component failure isolation in a multi-component setup command. Searches run:
`mcp__arxiv-mcp__search_papers` with `"graceful degradation" optional feature software "not installed"
fallback developer experience` (`cs.SE`/`cs.HC`, 2024-01-01 onward, 12 results) and `"opt-out" OR
"enabled by default" optional component installation "failure isolation" partial success setup`
(`cs.SE`, 2024-01-01 onward, 10 results); `mcp__paper-search-mcp__search_arxiv` with two equivalent
queries (both empty); `mcp__paper-search-mcp__search_google_scholar` (empty -- treated as tool
unavailability, per §6 of `docs/modernization_log.md`). What came back instead was LLM-agent-driven
environment setup (EnvBench arXiv:2503.14443, PIPer arXiv:2509.25455, Installamatic arXiv:2412.06294,
SetupX arXiv:2605.26186, BootstrapAgent arXiv:2605.15815 -- all about *agents figuring out how to
install a repository*, a different problem), install-time supply-chain security (arXiv:2607.15143), and
developer-experience survey work. None was read past the abstract and none is cited.

**One paper assessed and deliberately set aside rather than stretched.** Salerno, Treude,
Thongtatunam, "Open Source Software Development Tool Installation: Challenges and Strategies For Novice
Developers," arXiv:2404.14637 (2024-04-23), abstract read only, reports that "unclear documentation ...
and inadequate feedback during the installation process are common challenges faced by novice
developers." That is thematically adjacent to this feature's acceptance criterion 2 (name the specific
server that failed and what broke), but it is an observational study of novices installing tools, not a
design result about optional-component degradation or per-component failure reporting. Citing it as
support for a design decision it does not make would be exactly the padding §2's own discipline
forbids, so it is recorded here as searched-and-set-aside and is not cited in §9 or in
`PHASE_9_SPEC.md`.

**Assessed: no falsification, no escalation, no `## OPEN ARCHITECTURE QUESTIONS` block.** Nothing in
this pass contradicts §4's locked orchestration decision, §5's hard boundary, the B2 allowlist Phase 8
left in place, or any prior phase's shipped mechanism. The one genuine contradiction this pass found --
that the confirmed soft context's own "real, working reference commands" are not the current documented
invocation and are not portable (§8.8.3) -- concerns an *implementation detail supplied as helpful
context*, not a locked architectural decision, and is resolved inside the confirmed scope edges by a
deterministic launcher resolution rather than by overruling anything. It is logged as a correction, per
§4's "correct hallucinated or outdated syntax" instruction, not escalated.

### 8.9 Phase 10 (persistent chat log) research grounding -- 2026-09-06 pass

**[RESEARCH FOCUS] for this pass**, extracted from the confirmed interrogation
(`.claude/loopr-chat-log/baby_prd.md`/`context.md`) and this codebase's own touched surface: durable
append-only capture of verbatim prompt/response exchanges in a multi-provider agent handoff loop, for
the operator's own later retrospective study of their own usage; crash-consistency of appended file
writes under abrupt process termination; and the documented failure modes of verbatim agent-loop
logging, including credential exposure through captured stdout.

#### 8.9.1 Capabilities: what actually ran, and what was skipped

Stated plainly because a pass that ran on web search alone must never read identically to one that
did not (§2 HALT CONDITIONS):

- **Native web search + `WebFetch` primary-source reads: USED.** Four `WebFetch` reads of primary
  sources (three arXiv papers at abstract/`html` section level, one Node.js API doc page), plus web
  search for discovery.
- **Direct local execution: USED, heavily.** Real `git` 2.54.0.windows.1 probes of the ignore
  mechanism, and two real Node v24 `SIGKILL`-during-append crash probes (§8.9.3, §8.9.4). These are
  the load-bearing verifications of this pass.
- **Direct local codebase reading: USED.** `src/dispatch/turn.ts`, `run-loop.ts`, `driver-loop.ts`,
  `prompt.ts`, `src/domain/relay.ts`, `run.ts`, `driver.ts`, `src/util/paths.ts`, `exec.ts`,
  `src/cli/run.ts`, `drive.ts`, `main.ts`, `src/mcp/tools/run.ts`, `src/verify/boundary-rules.ts`,
  `package.json`, `.gitignore` -- all read in full or in the relevant part this pass.
- **arXiv MCP (`mcp__arxiv-mcp__search_papers`): SKIPPED -- BROKEN this pass, not merely absent.**
  Two attempts with two different queries both failed at the transport layer:
  `SSLCertVerificationError ... [SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed:
  self-signed certificate in certificate chain (_ssl.c:1081)` against `export.arxiv.org`. That is a
  TLS-interception/trust-store condition on this machine, not an empty result set. This is a **new**
  finding: the same tool worked in the 2026-08-16 and 2026-08-18 passes.
- **paper-search MCP (`mcp__paper-search-mcp__search_arxiv`): SKIPPED -- BROKEN this pass.** Two
  attempts, both `ProxyError('Unable to connect to proxy', RemoteDisconnected(...))` against
  `127.0.0.1:18765`.
- **paper-search MCP (`mcp__paper-search-mcp__search_google_scholar`): ATTEMPTED, returned empty** --
  the identical behaviour every prior pass recorded (`docs/modernization_log.md` §6); treated as tool
  unavailability, not as a null literature finding.
- **GitHub MCP: SKIPPED.** Present in this session's configured server list but reported
  `CONNECTION_CLOSED` ("Connection closed") and exposed no tools. This is the sixth consecutive pass
  in which GitHub MCP was unusable, though for the first time the cause is a reported connection
  failure rather than absence from the registry. Its narrow role this pass would have been confirming
  Node's own built-in `fs` append semantics -- which was instead verified **more strongly**, by
  running the real thing on the real runtime (§8.9.4) rather than by reading its source.

**Substitution stated, not hidden.** Because both literature MCPs were down, the literature arm of
this pass was carried out on **native web search plus direct `WebFetch` of arXiv abstract and HTML
full-text pages**. The three papers cited below were each fetched and read at abstract and, where the
HTML full text was available, Introduction/Method/Appendix level -- not summarized from search-result
snippets. This substitution is weaker than the two MCPs in *recall* (a keyword web search over arXiv
is a poorer index than arXiv's own API), so the null claims below are stated as "not found by these
searches", never as "does not exist".

#### 8.9.2 Verbatim agent-log capture IS a studied practice, and it has a documented failure mode

The §2 brief asked specifically whether structured verbatim capture of agent exchanges for later
retrospective study is itself studied, and whether it has a documented failure mode. It is, and it
does -- this is a **real finding, not a null result**.

**Wang, Wu, Wang, Wang, "From Flat Logs to Causal Graphs: Hierarchical Failure Attribution for
LLM-based Multi-Agent Systems," arXiv:2602.23701 (2026-02-27).**
https://arxiv.org/abs/2602.23701 -- abstract plus Introduction, Method §4.1.2 and Appendix E read
via the `html/2602.23701v1` full text, not abstract-only. Verbatim, from the abstract: existing
failure-attribution methods "typically treat execution logs as flat sequences. This linear
perspective fails to disentangle the intricate causal links inherent to MAS." From the Introduction:
"raw MAS logs exhibit a dense entanglement of tool executions, environmental feedback, and
inter-agent communications. Without structural parsing, the implicit dependencies and causal links
are submerged in this verbose text."

*What this validates, precisely.* The documented failure mode of agent-loop logging is **capturing
everything as undifferentiated verbose text**. The paper's own reconstruction depends on structure
being recoverable from the log: it formalises a trajectory as `τ = {s_t, (i_t, a_t)}` where agent
identity `i_t` and timestep `t` are the fundamental units, and its Method §4.1.2 requires steps to
"maintain chronological ordering and explicit predecessor relationships." **Enhancement applied
within the locked architecture:** `PHASE_10_SPEC.md` §4 specifies the log as **structured JSONL with
first-class attribution fields** (`provider`, `role`, `phase`, `turn_index`, `run_id`,
`written_at`, monotonic append order) carrying the verbatim payload as a *field*, rather than as a
prose transcript file with the metadata embedded in text. That is exactly agent identity + step index
+ chronological order, and it is the difference between a log the operator can actually study and the
"verbose text" this paper names as the problem. Note this is a *capture-format* validation only --
the paper's own contribution is an analysis/attribution technique, which is confirmed scope edge 3
("no analysis, dashboard, or reporting tool built on the log") and is **not** adopted here.

**Chen, Wang, Liu, Wang, Zheng, Wang, "From Failed Trajectories to Reliable LLM Agents: Diagnosing
and Repairing Harness Flaws," arXiv:2606.06324 (2026-06-04).** https://arxiv.org/abs/2606.06324 --
abstract read. Verbatim: HarnessFix "compiles raw execution traces and harness artifacts into a
Harness-aware Trace Intermediate Representation (HTIR), which normalizes fragmented trajectory
evidence, captures step-level data-flow and control-flow relations, and **aligns runtime steps with
the harness artifacts that shape their behavior**."

*What this validates, precisely.* First, it independently corroborates that diagnosing flaws in **the
harness** (as distinct from the model) from its own execution traces is a real, published research
activity -- which is verbatim the operator's own stated purpose for this feature ("that history as
the real input to improving the tool itself"). Second, and concretely: **a trace is only useful when
each step can be aligned with the artifact that shaped it.** *Enhancement applied:*
`PHASE_10_SPEC.md` §4 requires every chat-log entry to carry the turn's own `spec_ref`
(repo-relative path **and** SHA-256) and the `baby_prd`/`context` paths, so a later reader can align
any recorded exchange with the exact spec bytes that produced it -- a field multi-loopr already holds
in `TurnRequest.specRef` and would otherwise have discarded. Cheap, lossless, and the difference
between "here is what was said" and "here is what was said, and here is what it was said about".

#### 8.9.3 Credential exposure via captured stdout is empirically the dominant leakage channel

This is the grounding for §9 FM17 and for the design tension the confirmed soft context raised.

**Chen, Zhang, Liu, Deng, Li, Zhang, Ning, Zhang, Ma, Li, "How Your Credentials Are Leaked by LLM
Agent Skills: An Empirical Study," arXiv:2604.03070v2 (2026-06-19).**
https://arxiv.org/abs/2604.03070 -- abstract and findings sections read via the `html/2604.03070v2`
full text. Verbatim: "**Stdout leakage is the dominant channel, affecting 394 skills (75.8%), where
credentials surface through log and stdout output captured and injected into the LLM context**"; and
"Information Exposure via print/console.log accounts for 73.5% of all vulnerability issues
(1,007/1,371)."

*Why this matters here, and the load-bearing distinction it produces.* The chat log's response
payload is literally `RawInvocationResult.stdout`/`stderr` -- the exact channel this study measures
as dominant. The risk the operator's own soft context flagged is therefore **empirically real, not
hypothetical**, and this pass records it as such rather than waving at it.

But read the paper's harm model precisely: its measured harm is credentials "captured **and injected
into the LLM context**", and its own prescribed mitigation is to "extract recognized credential
patterns from the stdout stream **before it enters the LLM's conversational memory**", because "agent
frameworks capture stdout into the LLM context window, making logged credentials retrievable through
natural language queries." **That specific harm is structurally impossible in multi-loopr**, and by
pre-existing design rather than by anything Phase 10 adds: the relay carries no raw text (§6.4 /
FM2), the reviewer's payload is assembled only from `spec_ref` + diff + allow-listed record fields,
and §6.5 requires the chat-log module to be write-only with no reader anywhere in `src/**`. The
paper's own recommended mitigation target is already satisfied by architecture.

What genuinely remains is the *narrower* residual: bytes persisted to a file in the operator's own
working tree, which the confirmed scope permits them to un-ignore and commit. That is a
**publication** risk, not a context-poisoning risk, and it is controlled by a publication control --
see §9 FM17.

*Corroborating evidence that redaction is the wrong control here, gathered in the same search.*
Reporting on August 2026 reasoning-trace research describes an analysis of 6,708 public agent
trajectory datasets which found 704 privacy artifacts including 62 API keys, 33 passwords and 24
access tokens, and -- the load-bearing part -- that 64 of those artifacts "appeared exclusively
inside the reasoning blocks, in no other part of the visible session", so a redaction pass over the
visible text would not have caught them. Traced to arXiv:2608.09867 ("Stealing Reasoning Traces from
Proprietary LLM APIs") and secondary security-industry write-ups. **[UNVERIFIED]** at primary-source
section level -- the specific 704/62/33/24/64 figures come from secondary reporting of that paper and
were not confirmed against the paper's own text this pass (the arXiv MCP was down, and this claim was
not fetched directly). It is recorded as *corroboration of a decision made on other grounds*, never
as the basis for one: the decision not to redact rests on confirmed scope edge 1, which forbids
alteration outright, and would be unchanged if this figure were wrong.

#### 8.9.4 The mechanism, verified by running it rather than by reading about it

Every fact below was produced on this machine during this pass.

1. **`fsPromises.appendFile` is the whole mechanism, and it is built in.** Signature
   `fsPromises.appendFile(path, data[, options])`; `options.encoding` **Default: `'utf8'`**;
   `options.flag` **Default: `'a'`**; "Asynchronously append data to a file, creating the file if it
   does not yet exist." [VERIFIED-DOC]
   https://nodejs.org/docs/latest-v24.x/api/fs.html#fspromisesappendfilepath-data-options . No third
   dependency is required or permitted (B2).
2. **The most relevant precedent is this project's own, not an external library.**
   `appendDriverLog()` (`src/dispatch/driver-loop.ts`, Phase 6) already does exactly this -- `mkdir`
   with `{ recursive: true }` then `appendFile(logPath, JSON.stringify(entry) + "\n", "utf8")`, one
   JSON object per line, written as the driver proceeds rather than at the end, sole-writer by
   construction because the loop is strictly sequential. `PHASE_10_SPEC.md` reuses that shape rather
   than inventing a second logging convention. [VERIFIED-LOCAL] direct read, 2026-09-06.
3. **Awaited appends survive `SIGKILL` intact -- measured, not assumed.** A Node v24 child looping
   `await appendFile(...)` of one JSON object per line was `SIGKILL`ed mid-loop from a parent. Result:
   **11 lines present, 11/11 parsed as valid JSON**, first and last lines complete, no torn or
   partial line. Repeated with **5 MB per line**: the file ended at exactly 10,000,034 bytes with
   **2 complete lines, 0 torn**. [VERIFIED-LOCAL], 2026-09-06. This is the direct mechanical grounding
   for acceptance criterion 2 (a forced mid-run halt leaves everything before it intact).
   *Honest bound on the claim:* this demonstrates durability against **process** death -- the bytes of
   an already-awaited append are in the OS page cache before the next append begins. It is **not** a
   durability claim against OS crash or power loss: neither `appendFile` nor this feature calls
   `fsync`, and the Node docs make no flush guarantee for `appendFile`. That is the correct trade for
   this feature (an `fsync` per turn would buy nothing against the failure this feature actually
   models) and it is stated rather than glossed. Correspondingly, the log format's own contract is
   *"every line except possibly a final partial line is a complete JSON object"* -- a reader must
   tolerate a truncated final line, and `PHASE_10_SPEC.md` §8 says so.
4. **The gitignore-by-default-with-override mechanism, verified end to end against real git.** A
   directory-local `.gitignore` containing `*` ignores the directory's entire contents **including
   itself**, with no root-`.gitignore` edit and no effect on any other path. Measured on this machine
   with `git` 2.54.0.windows.1: with `.multi-loopr/chat-log/.gitignore` containing `*`,
   `git status --porcelain -uall` showed neither the log nor the ignore file; `git check-ignore -v
   .multi-loopr/chat-log/abc.jsonl` exited `0` naming `.multi-loopr/chat-log/.gitignore:2:*`; the same
   command exited `0` for the `.gitignore` itself; and `git add -A` staged nothing from that
   directory. Deleting that one file immediately made the log appear as `?? .multi-loopr/chat-log/
   abc.jsonl`. [VERIFIED-LOCAL], 2026-09-06. This is why `PHASE_10_SPEC.md` §6 puts the log in its own
   `.multi-loopr/chat-log/` directory rather than under `.multi-loopr/runs/<id>/`: an ignore file
   placed in `runs/<id>/` would newly ignore that run's `HandoffRecord` files too, which is a
   behaviour change to a shipped feature and is not this feature's to make.

#### 8.9.5 Null findings, genuinely searched and reported as null

- **No literature was found on the specific design question of gitignore-by-default-with-override for
  a locally-persisted development artifact**, or on log-artifact publication controls in agent
  harnesses. Searched via native web search (the two literature MCPs being down, §8.9.1). Nothing
  on-point; nothing cited. Null evidence, reported as such.
- **No paper was found that falsifies or casts doubt on append-only JSONL as the format**, or that
  recommends a different durable-capture mechanism for this use case. The design rests on §8.9.4's
  local measurements and on this project's own Phase 6 precedent, which is the stronger evidence here
  in any case.
- **No paper was stretched to fill either gap.** In particular, arXiv:2602.23701 and arXiv:2606.06324
  are cited **only** for their capture-format and artifact-alignment findings, and explicitly **not**
  as support for building any analysis, attribution, or dashboard capability -- which their own
  contributions are, and which confirmed scope edge 3 forbids. Citing them as warrant for that would
  be the exact padding §2's discipline prohibits.

**Assessed: no falsification, no escalation, no `## OPEN ARCHITECTURE QUESTIONS` block.** Nothing in
this pass contradicts §4's locked orchestration decision, §5's hard boundary, the B2 allowlist, the
§6.4 isolation rule, or any prior phase's shipped mechanism. The one genuine design tension this pass
had to resolve -- verbatim capture versus credential exposure -- is resolved **inside** the confirmed
scope edges and disclosed in full as §9 FM17, rather than escalated, because both horns were already
settled by confirmed scope (no alteration of captured content; the log is written into the target
repo) and what remained was choosing a control that respects both. See §9 FM17 for the resolution and
its stated residual risk.

### 8.10 Phase 11 (Antigravity CLI as a third provider) research grounding -- 2026-09-07 pass

**[RESEARCH FOCUS]** for this pass, extracted from §1--§6 and the Phase 11 confirmed boundary:
*heterogeneous-vendor sequential handoff between autonomous coding agents on a shared repository via
a provider-adapter port; whether adding an Nth provider identity to a closed enum degrades handoff
fidelity; whether cross-vendor (as opposed to same-vendor) handoff helps or hurts continuation
quality; headless/non-interactive agent-CLI invocation contracts and structured-output parsing
reliability.*

#### 8.10.1 Capability report for this pass (stated because a degraded pass must not read like a clean one)

| Capability | Outcome |
|---|---|
| Native web search / fetch | **Used, worked.** The floor this pass ran on for all vendor-documentation grounding. |
| Local execution of the real `agy` binary | **Used, worked, and is this pass's strongest evidence.** `agy --help`, `agy --version`, `agy models`, `agy changelog` were all executed on this machine. See §8.10.2. |
| `agy -p` live smoke test under a **piped, non-TTY** stdout | **ATTEMPTED AND BLOCKED.** The harness running this Step 10 pass refused to spawn another coding agent (permission classifier). This is the single most important thing this pass could **not** verify, and it is carried forward as a mandatory Phase 11 implementation gate rather than assumed. See §8.10.3 and §9 FM20. |
| `/arxiv` MCP | **FAILED, skipped.** `search_papers`/`get_abstract` returned `[SSL: CERTIFICATE_VERIFY_FAILED] ... self-signed certificate in certificate chain`; `semantic_search` returned `Pro feature dependency missing`. Environment-wide TLS interception, confirmed outside MCP (`curl https://arxiv.org` fails with schannel `CRYPT_E_REVOCATION_OFFLINE`). Not a finding about the literature. |
| `/paper-search` MCP | **FAILED, skipped -- and one mode failed *silently*, which is worth recording.** `search_arxiv` returned a `ProxyError` against `127.0.0.1:18765`; `download_arxiv` hit the same self-signed-chain error. `search_google_scholar` returned **no error and an empty result set**, including for a deliberately broad control query (`"large language model agents"`) -- proving it was blocked, not empty. An unwary caller would have read that as "no literature exists". |
| GitHub MCP (read-only) | **FAILED, skipped.** The configured `github` server reported `CONNECTION_CLOSED` for this session. Substituted, **with this substitution stated rather than silent**, by unauthenticated `WebFetch` against the public `google-antigravity/antigravity-cli` repository for issue and release data. That is a weaker source than reading packaging metadata via the API, and the two facts drawn from it are marked accordingly below. |

Both literature MCPs being down is the **third consecutive pass** (Phase 9, Phase 10, Phase 11) in
which at least one was unusable. The literature arm below therefore rests on native web search plus
direct reading of the papers' own HTML, which has weaker recall than an arXiv API query. Its nulls
are stated as "not found by these searches", never as "does not exist".

#### 8.10.2 Antigravity CLI's real contract, verified against the installed binary

Every row below was produced by executing the real binary on this machine on 2026-09-07, except where
marked otherwise. This section supersedes any doc-derived assumption; per
`docs/modernization_log.md` §1's established rule, **a value absent from the installed binary's own
help is treated as unavailable.**

| Fact | Value | Source |
|---|---|---|
| Binary name | `agy` | [VERIFIED-LOCAL] `agy --help` -> `Usage of agy.exe:` |
| Installed version here | `1.1.20` | [VERIFIED-LOCAL] `agy --version` -> `1.1.20` |
| Latest released version | `1.1.27`, released 2026-09-05 | [VERIFIED-DOC, via WebFetch substitute for GitHub MCP] https://github.com/google-antigravity/antigravity-cli/releases |
| Headless entry point | `--print` / `-p` / `--prompt` ("Run a single prompt non-interactively and print the response"). There is **no** `--headless` flag. | [VERIFIED-LOCAL] `agy --help` |
| Output shapes | `--output-format` ∈ {`text` (default), `json`, `stream-json`} | [VERIFIED-LOCAL] `agy --help` |
| Input shapes | `--input-format` ∈ {`text` (default), `stream-json`}; help text states verbatim: *"stream-json reads one NDJSON message per line from stdin and runs a turn for each; it requires `--output-format stream-json`"* | [VERIFIED-LOCAL] `agy --help` |
| stdin NDJSON message shape | `{ "event": "user", "message": { "content": "…" } }` (a content-block array form is also documented) | [VERIFIED-DOC] https://antigravity.google/docs/cli/headless/ |
| `--output-format json` envelope | `conversation_id`, `status`, `response`, `error`, `duration_seconds`, `num_turns`, `structured_output`, `json_schema`, `usage{input_tokens,output_tokens,thinking_tokens,cache_read_tokens,total_tokens}` | [VERIFIED-DOC] https://antigravity.google/docs/cli/headless/ |
| `--output-format stream-json` event types | `init` (once, at stream start), `step_update` (per step transition / text delta), `result` (once, at the end) | [VERIFIED-DOC] https://antigravity.google/docs/cli/headless/ |
| `status` vocabulary | `SUCCESS`, `ERROR`, `CANCELED`, `INTERRUPTED`, `INVALID`, `WAITING`, `RUNNING` | [VERIFIED-DOC] https://antigravity.google/docs/cli/headless/ |
| Reasoning effort | `--effort` ∈ {`low`, `medium`, `high`} -- **three values, not Claude Code's five or Codex's five** | [VERIFIED-LOCAL] `agy --help` |
| Model selection | `--model <slug>`; real slugs include `gemini-3.8-flash-{high,medium,low}`, `gemini-3.7-flash-*`, `gemini-3.6-flash-*`, `gemini-3.1-pro-{high,low}`, `claude-sonnet-4-6`, `claude-opus-4-6-thinking`, `gpt-oss-120b-medium` | [VERIFIED-LOCAL] `agy models` |
| Permission bypass | `--dangerously-skip-permissions` ("Auto-approve all tool permission requests without prompting") | [VERIFIED-LOCAL] `agy --help` |
| Sandbox | `--sandbox` ("Run in a sandbox with terminal restrictions enabled"), a **boolean**, unlike Codex's `--sandbox <mode>` | [VERIFIED-LOCAL] `agy --help` |
| Internal print timeout | `--print-timeout`, **default `5m0s`** | [VERIFIED-LOCAL] `agy --help` |
| Conversation continuation | `-c` is a **short alias for `--continue`** ("Continue the most recent conversation"); `--conversation <id>` resumes by id | [VERIFIED-LOCAL] `agy --help` |
| Slash-command expansion in print mode | real, and suppressible via `--disable-slash-commands` ("Disable slash command and skill expansion in print mode") | [VERIFIED-LOCAL] `agy --help` |
| System-prompt injection | **None. No `--system-prompt`/`--append-system-prompt` flag of any kind exists.** | [VERIFIED-LOCAL] `agy --help` (full flag list read; absent) |
| Working-directory flag | **None.** There is `--add-dir` (add a directory to the workspace) and `--project`, but no `-C`/`--cwd` equivalent | [VERIFIED-LOCAL] `agy --help` |
| Auth subcommand | **None.** No `auth`, `login`, `logout`, or `status` subcommand exists; `/logout` is an in-TUI slash command only | [VERIFIED-LOCAL] `agy --help` subcommand list |
| Headless (no-sign-in) auth mode | Set `"modelProvider": "gemini"` in `~/.gemini/antigravity-cli/settings.json` **and** export `GEMINI_API_KEY`; `GOOGLE_GEMINI_BASE_URL` overrides the endpoint. Added in `1.1.13`. | [VERIFIED-LOCAL] `agy changelog` -> 1.1.13: *"Added support for `GEMINI_API_KEY`, so the CLI can run against the Gemini API directly without signing in. Set `modelProvider: \"gemini\"` in `settings.json`, export `GEMINI_API_KEY` …"*; corroborated [VERIFIED-DOC] https://antigravity.google/docs/cli/install/ |
| Both halves are required | Setting `GEMINI_API_KEY` alone has no effect; setting `modelProvider` without the key prevents startup | [VERIFIED-DOC] https://antigravity.google/docs/cli/install/ |
| Settings file path | `~/.gemini/antigravity-cli/settings.json` | [VERIFIED-LOCAL] the file exists and parses on this machine; [VERIFIED-DOC] same install page |
| Auth state on **this** machine | **Not in headless mode.** The local `settings.json` contains no `modelProvider` key, and `GEMINI_API_KEY` is unset in the environment. | [VERIFIED-LOCAL] file read + env read, 2026-09-07 |

**AC3 is therefore answered, and answered in two parts.** The headless Gemini-API-key mode that
acceptance criterion 3 requires **exists, is documented, and is a first-class supported path** -- so
Antigravity CLI does *not* fail this project's B6 rule the way an OAuth-only provider would. But it is
**not currently configured on this machine**, and configuring it is the *operator's* action, never
multi-loopr's (B6: observe auth, never establish it). Phase 11's preflight therefore *observes* both
halves of that configuration and reports honestly; it never writes `settings.json`, never sets an
environment variable, and never invokes a sign-in path. See `PHASE_11_SPEC.md` §6.3 and §9 FM19.

#### 8.10.3 The one thing this pass could not verify, stated as a gate rather than an assumption

A GitHub issue in the CLI's own repository -- *"`agy --print / -p` silently drops stdout when run with
a non-TTY (pipe, subprocess, redirect)"*, reported against `1.0.0`, **now closed** -- describes
exactly the failure class that would make this entire feature non-functional: multi-loopr spawns every
provider with piped stdio and no TTY. [VERIFIED-DOC, via WebFetch substitute for GitHub MCP]
https://github.com/google-antigravity/antigravity-cli/issues/76

Two changelog entries address that class directly, and both are **already in** the locally installed
`1.1.20`:
- `1.1.18`: *"Fixed print mode (`-p`) exiting successfully with an empty response when the agent state
  stream was dropped mid-run, which reported a failed turn as a clean success; it now surfaces the
  stream error and exits non-zero."* [VERIFIED-LOCAL] `agy changelog`
- `1.1.20`: *"Fixed print mode (`-p`/`--print`, including `--output-format json` and `stream-json`)
  treating benign tool execution errors and permission denials as fatal run failures."*
  [VERIFIED-DOC, via WebFetch] the releases page above. **Note the local `agy changelog` output on
  this machine begins at `1.1.19` even though the binary reports `1.1.20`** -- the embedded changelog
  lags the binary by one release, which is itself an FM9-class drift observation worth recording.

**This is corroboration, not verification.** A closed issue and two changelog lines are not the same
as observing the real binary produce real bytes on a real pipe. The live smoke test was attempted and
blocked (§8.10.1). Accordingly, `PHASE_11_SPEC.md` §8 makes an executed non-TTY smoke test a
**blocking acceptance criterion** for the phase, and §7 specifies the guard for the failure it would
expose (empty stdout with exit `0` must be interpreted as a failure, never a success). This mirrors
exactly the precedent `src/adapters/claude-code.ts` already set, where an `[UNVERIFIED-P2]` stdin
assumption was closed by a live smoke test at Step 12 review rather than left implicit.

#### 8.10.4 The literature, and what it actually supports

**(c) Cross-vendor sequential handoff: measured, and it validates this feature's premise -- with a
condition.** *Handoff Debt: The Rediscovery Cost When Coding Agents Take Over Interrupted Tasks*, KC
and Budathoki, arXiv:2606.02875 (v1 2026-06-01, v2 2026-08-30), https://arxiv.org/abs/2606.02875 .
Methods and Table 2 were read, not just the abstract. Design: a fixed `Qwen3.6-27B` predecessor hands
off to three successors -- `Qwen3.6-27B` (same-family), `gemma-4-31B-it`, and `Devstral-Small-2-24B`
(cross-vendor) -- across 181 handoff-point tasks and 724 takeover runs per successor, under four
handoff views. Findings, with the numbers as read:
1. **Cross-vendor handoff genuinely does cost something when the successor gets no handoff artifact.**
   Repository-state-only solve rates: same-family 46.4%, cross-vendor 42.5% and 34.3% -- a 12.1pp
   spread. Cost diverged further: 175 agent events / 3.94M prompt tokens for the worst cross-vendor
   pair versus 99 / 1.63M same-family.
2. **A context-bearing handoff artifact almost eliminates that penalty.** With a handoff artifact
   supplied, the same three land at 52.5% / 49.2% / 49.2% -- the spread collapses from 12.1pp to
   3.3pp, and the *cross-vendor* successor gains most (+14.9pp versus the same-family successor's
   +6.1pp).
   **This is the strongest external support this project has yet found for its own central design
   claim**, and it is on point for Phase 11 specifically: it says that a harness which always supplies
   a structured, context-bearing handoff artifact is precisely the thing that makes adding a
   *differently-vendored* third provider safe rather than costly. multi-loopr's `HandoffRecord` relay
   (§9 FM5, `PHASE_1_SPEC.md` §6) is that artifact, and it is supplied unconditionally on every turn.

**A complication in the same paper, logged rather than buried.** The paper's fourth result is that
**a raw predecessor trace outperformed both summarized and structured notes on solve rate for all
three successors** (cross-vendor successor: 49.2% raw versus 43.6% summary and 44.8% structured).
That is genuine evidence that curating a handoff artifact into structure *loses* information which
would have helped the successor.

*Assessed, and deliberately not escalated -- with the reasoning stated so a human can disagree with it
in one read:*
- It does **not** test §6.4's ISOLATION RULE at all. That rule governs what the **reviewer** receives,
  and its justification is verifiability and self-preference bias (§8.6, arXiv:2404.13076 and
  arXiv:2504.03846), not continuation solve rate. The paper studies task *continuation*, not
  adversarial review.
- Where it *does* bear -- the executor→executor structured relay -- it does not falsify the design; it
  **prices** it. multi-loopr's relay sits at the paper's "structured notes" point (44.8% cross-vendor)
  rather than its "repository-state-only" floor (34.3%) or its "raw trace" ceiling (49.2%). The
  design's measured cost against that ceiling is roughly 4.4pp of solve rate, deliberately paid for
  determinism, isolation, and a schema that `parseHandoffRecord()` can actually verify. §8.2 already
  records this class of choice as an argued divergence from the field; this pass is the first to
  attach a number to it.
- It is **orthogonal to Phase 11.** The tension is identical for the two providers already shipped;
  adding a third neither creates nor worsens it, and resolving it would mean reopening the locked
  structured-relay decision -- which is not this phase's to reopen.
- It is therefore recorded here as a **named, unresolved, quantified tension** and flagged as a
  candidate for a future dedicated pass, not as a `## OPEN ARCHITECTURE QUESTIONS` escalation. If a
  future reader disagrees with that judgement, this paragraph is the place to argue with.

**(d) Structured-output contracts: partially supported, and it argues *for* a per-adapter contract.**
*Output Format × Model Identity: Interaction Effects in Single-Round Coding Agent Performance*, Yang,
arXiv:2607.21674 (2026-07-23), https://arxiv.org/abs/2607.21674 . Table 3 and the results text were
read. 3 models × 6 tasks × 20 repetitions = 4,013 Docker-isolated, pytest-verified runs comparing
`full_file`, `json_patch` and `unified_diff` output contracts. Success by model: 35/42/66%, 27/94/77%,
50/37/36%; reported as a statistically significant format × model interaction (e.g. `h = 1.57,
p<0.001` for the strongest pairing), with the paper stating outright that *"There is no universally
optimal format."* **What this supports for multi-loopr:** the `ProviderAdapter` port's decision to let
each adapter own its own `interpretResult` and its own output-format flag -- rather than forcing one
shared wire contract across providers -- is the correct shape, and Phase 11's choice of
`stream-json` for `agy` (versus `--output-format json` for `claude` and `--json` JSONL for `codex`) is
a per-provider decision the architecture already anticipates. **Two caveats carried forward
explicitly:** the paper measures single-round *API* calls, not headless CLI invocation, so it says
nothing about `--print` semantics, exit codes, or transport; and it does **not** quantify parse-failure
rates -- its Limitations section only concedes that malformed-JSON parse errors are folded into the
end-to-end success numbers. It is cited for contract-heterogeneity, and for nothing else.

**(a) Prior art for the adapter-per-vendor shape: a design precedent, and explicitly not an efficacy
claim.** *ESAA-Conversational: An Event-Sourced Memory Layer for Continuity, Handoff, and Curation
Across Heterogeneous LLM Coding Agents*, dos Santos Filho, arXiv:2606.23752 (2026-06-22),
https://arxiv.org/abs/2606.23752 . Cited **only** for the fact that normalising vendor-specific agent
output through a per-vendor deterministic adapter into a single append-only log is a named, published
architecture (its pipeline is `native agent log → deterministic adapter → conversation_turn →
activity.jsonl`, across Codex, Claude and Grok), and that the problem it names -- state drift across
vendor-private logs -- is real. **It is cited for nothing else, deliberately:** the body has no
evaluation section. Its only evidence is a self-referential snapshot of the authors' own log (570
events; Codex 304, Claude 79, Grok 67). No benchmark, no error rate, no before/after measurement of
whether adding a vendor preserved continuity. Reporting it as support for *"adding a third provider is
safe"* would be exactly the padding §2's discipline forbids, so it is not.

#### 8.10.5 Null findings, genuinely searched and reported as null

- **(b) Nothing was found on whether adding an Nth provider adapter to a closed provider enum degrades
  handoff fidelity.** Searched for extensibility/ablation work on adding agent backends and its effect
  on existing pipeline quality, and for handoff-fidelity as a function of provider-set size. The
  nearest hits (arXiv:2602.06511 backend-adapter abstraction for heterogeneous MAS; arXiv:2604.25602
  ablation over orchestration additions) concern *generating and orchestrating* systems, not handoff
  fidelity under provider-set growth. They were **not** verified and are **not** cited, because citing
  them would be padding. The closest genuine evidence is indirect and is an inference, not a
  measurement: because arXiv:2607.21674 shows there is no universally optimal output contract across
  models, a single shared contract cannot stay optimal for every member as an enum grows -- which is an
  argument for per-adapter contracts (which multi-loopr already has), not a measured result about enum
  extension. Flagged as an inference in exactly those terms.
- **Nothing was found on headless/non-interactive coding-agent CLI *invocation contracts*** -- exit-code
  conventions, non-TTY behaviour, or piped-stdio reliability -- as a studied phenomenon. Two leads
  surfaced in search snippets only (arXiv:2607.09510 on CLI agent failure trajectories; arXiv:2603.24755,
  which reportedly evaluates Claude Code and Codex in headless mode and reportedly observes that models
  are trained for their own provider's harness -- which, if it held up, would bear directly on (b)).
  **Neither was read beyond a snippet and no claim is attributed to either.** They are recorded as
  named follow-up leads for a pass in which the literature MCPs actually work, not as evidence.
- **No paper was found that falsifies the premise of this feature** -- that a third, differently-vendored
  provider can participate in this handoff architecture on equal footing. The one paper that bears on
  the risk (arXiv:2606.02875) supports it, conditional on the handoff artifact multi-loopr already
  supplies unconditionally.
- **No paper was stretched.** arXiv:2606.23752 is cited for architecture precedent and explicitly not
  for efficacy; arXiv:2607.21674 is cited for contract heterogeneity and explicitly not for CLI
  transport or parse-failure rates; arXiv:2606.02875's raw-trace result is reported **against** this
  project's own design rather than omitted.

**Assessed: no falsification of a locked decision, no escalation, no `## OPEN ARCHITECTURE QUESTIONS`
block.** §4's locked orchestration rejection, §5's hard boundary, the B2 allowlist, and §6.4's
isolation rule are all untouched and all reinforced by this pass. The two genuine tensions --
(i) the raw-trace-versus-structured-relay result, and (ii) the unverified non-TTY output contract --
are handled inside the confirmed scope: (i) is priced, named, and deferred with its reasoning stated
(§8.10.4); (ii) is converted into a blocking Phase 11 acceptance gate and a modelled failure mode
(§8.10.3, §9 FM20) rather than assumed away.

## 9. Failure-mode analysis (Step 10 verified and extended)

Each failure mode below now carries the deterministic detection mechanism, not only a description.
`PHASE_1_SPEC.md` §7 binds each to a specific Phase 1 guard and a specific reviewer check.

- **FM1 -- credential expiry / absence mid-run.** A provider's ambient CLI credential expires or is
  invalid during a run. Must fail loudly with a clear, actionable message; must never silently fall back
  to an interactive browser flow (would violate §5).
  *Detection, deterministic and locally verified:*
  - Claude Code: `claude auth status` exits `0` and emits machine-readable JSON on stdout. Observed shape
    on this machine: `{"loggedIn": true, "authMethod": "claude.ai", "apiProvider": "firstParty",
    "email": ..., "orgId": ..., "orgName": ..., "subscriptionType": "max"}` [VERIFIED-LOCAL].
    Preflight predicate: exit 0 **and** parsed `loggedIn === true`.
  - Codex CLI: `codex login status` exits `1` and prints `Not logged in` when unauthenticated
    [VERIFIED-LOCAL] -- this machine is currently in that state. Preflight predicate: exit 0. The
    *authenticated* stdout shape was **[UNVERIFIED]** (could not be observed on this machine), which is
    precisely why the predicate keys on exit code only. Env-var BYOA (`CODEX_API_KEY`) is accepted as an
    alternative satisfying path [VERIFIED-DOC] https://learn.chatgpt.com/docs/non-interactive-mode .
  - Escalation on failure is exit code `3` with the exact remediation command printed. multi-loopr
    **never** runs `claude auth login`, `claude setup-token`, or `codex login` itself (boundary rule B6).
- **FM2 -- isolation leak.** The relay passes an agent's raw conversation/reasoning where only a
  structured handoff should cross, violating §6.4.
  *Detection:* `HandoffRecord` is `.strict()`, and a pre-parse denylist check rejects any key matching
  `/transcript|conversation|reasoning|chain[_-]?of[_-]?thought|rationale|thinking|scratchpad|messages/i`
  with a dedicated `IsolationLeakError` (exit `5`) naming §6.4, so the failure is legible rather than a
  generic unknown-key error. Additionally, the reviewer's turn payload is assembled only from
  `spec_ref` + git diff + the previous `HandoffRecord`'s allow-listed fields -- never from provider log
  files. Validated by literature, §8.1(4).
- **FM3 -- silent redo.** A receiving agent restarts or ignores the prior agent's phase work instead of
  genuinely continuing it -- what AC1 exists to catch.
  *Detection:* `verifyContinuation(prev, next, repoDir)` -> `ContinuityVerdict`. Five checks, aggregated
  strict-AND (§8.1(3)); the verdict enumerates every failing check ID.
  - **C1 ANCESTRY** -- `git merge-base --is-ancestor <prev.repo.head_after> <next.repo.head_after>` must
    exit `0`. (Exit `1` = not an ancestor; exit `128` = bad object, which is a distinct hard error.)
    [VERIFIED-LOCAL] the `128` path was observed on this repo's empty history.
  - **C2 ADVANCEMENT** -- `next.repo.head_after !== prev.repo.head_after` and
    `next.repo.commits.length >= 1`.
  - **C3 NO-REVERT** -- let `P = git diff --name-only <prev.repo.head_before>..<prev.repo.head_after>`
    (the paths the prior agent touched). For each `p in P`, compare the blob OID of `p` at
    `prev.repo.head_before` with its blob OID at `next.repo.head_after`. If **every** `p` has reverted to
    its pre-A OID, the verdict is `REDO`. If **some** have, the verdict is `PARTIAL_REVERT` with the path
    list. This is the literal, deterministic definition of "not a redo".
  - **C4 SPEC CONTINUITY** -- `next.spec_ref.path === prev.spec_ref.path` and
    `next.spec_ref.sha256 === prev.spec_ref.sha256`. Proves B worked the same phase spec, unmodified,
    rather than starting a new phase.
  - **C5 ARTIFACT ATTESTATION** -- every entry of `prev.artifacts_written` appears in
    `next.artifacts_read` by path, with matching `sha256`. This is AC3's mechanical form.
  - Verdict is `CONTINUED` only if C1--C5 all pass; otherwise `REDO`, `PARTIAL_REVERT`, `IGNORED`, or
    `DIVERGED`, plus the failing IDs. Failure exits `6`.
- **FM4 -- model-tier welding.** A concrete model name gets hardcoded into a role definition or the
  adapter-agnostic layer instead of an abstract tier resolved per-provider (§6.1--6.2).
  *Detection:* boundary rule B7 (§5.1), exit `9`. Note the exit code is distinct from the generic
  boundary exit `7` so the reviewer can distinguish a portability regression from a hard-boundary breach.
- **FM5 -- relay schema drift.** The format the writing agent produces and the format the reading agent
  expects diverge silently.
  *Detection:* the record carries a required `schema_version` literal; the reader rejects any other value
  with `RelaySchemaVersionError` (exit `4`) rather than best-effort parsing. Round-trip property tests
  (write -> read -> deep-equal) are a Phase 1 acceptance criterion. Structurally mandated by §8.1(2).
  *Modernization note:* multi-loopr deliberately does **not** rely on either provider's native
  structured-output mode to produce the record. Codex's `--output-schema` has a reported failure mode
  where it and `--json` are "silently ignored when tools/MCP servers are active, resulting in malformed
  outputs" (openai/codex issue #15451, reported against codex-cli 0.116.0, now closed;
  https://github.com/openai/codex/issues/15451). Relying on it would make the relay contract hostage to a
  provider's structured-output implementation. Instead, the agent is instructed to **write the record to a
  known file path**, and multi-loopr validates that file deterministically -- a mechanism that is
  identical across providers and independent of any structured-output feature.
- **FM6 -- concurrent write collision.** Two agents write to the same repo concurrently. V1's model is
  sequential only; this must be enforced, not assumed.
  *Detection:* exclusive lock file created with `fs.open(path, "wx")` (fails if the file exists -- an
  atomic filesystem primitive, not a check-then-act race). Lock content records `{pid, run_id, host,
  acquired_at}`; a lock whose pid is dead is reclaimable, a live one is not. Held lock exits `8`.
- **FM7 (new, Step 10) -- silent interactive fallback.** A provider CLI blocks on a prompt because the
  invocation did not fully specify its non-interactive posture, hanging the run and violating AC2.
  *Detection and prevention:*
  - Every child process is spawned with `stdio.stdin` set to a pipe that is closed immediately when the
    turn carries no stdin payload -- never inherited from the parent TTY. A CLI that tries to prompt
    reads EOF instead of blocking.
  - Every turn carries a wall-clock timeout; on expiry the process tree is terminated and the turn fails
    with a distinct `TurnTimeoutError`, so a hang is never mistaken for slow progress.
  - Claude Code non-interactive posture: `-p/--print` plus an explicit `--permission-mode`
    (allowed values `default`, `acceptEdits`, `plan`, `auto`, `dontAsk`, `bypassPermissions`, `manual`
    [VERIFIED-LOCAL] `claude --help` v2.1.211 lists `acceptEdits, auto, bypassPermissions, manual,
    dontAsk, plan`; [VERIFIED-DOC] https://code.claude.com/docs/en/cli-reference adds `default`) and an
    explicit `--allowedTools` set. Exit 0 on success, non-zero on failure; SIGTERM yields exit `143`
    [VERIFIED-DOC] https://code.claude.com/docs/en/headless .
  - Codex CLI non-interactive posture: `codex exec` **defaults to `approval_policy = "never"` and a
    read-only sandbox**; a writing turn must pass `--sandbox workspace-write` explicitly [VERIFIED-DOC]
    https://learn.chatgpt.com/docs/non-interactive-mode .
  - **Corrected syntax (a real hallucination caught by this pass):** widely-circulated guidance says to
    run `codex exec -a never -s workspace-write`. On the installed binary this is **wrong** --
    `codex exec` accepts no `-a/--ask-for-approval` flag. [VERIFIED-LOCAL] `codex exec -a never --help`
    on codex-cli 0.128.0 returns `error: unexpected argument '-a' found`, and `codex exec --help` lists
    no approval flag. `-a` exists only on the top-level interactive `codex` command. If an approval
    policy must be set for `exec`, it goes through the config override: `-c approval_policy="never"`.
    Adapters must not emit `-a` for `exec`. Also note `--full-auto` is deprecated in favour of explicit
    `--sandbox workspace-write` [VERIFIED-DOC] https://learn.chatgpt.com/docs/non-interactive-mode .
- **FM8 (new, Step 10) -- credential-mode regression via `--bare`.** Claude Code's `--bare` is documented
  as the recommended mode for scripted/SDK calls, and is tempting for a harness that wants reproducible
  startup. But: "In bare mode, Claude Code never reads OAuth credentials or the system keychain. For the
  Anthropic API, set `ANTHROPIC_API_KEY`" [VERIFIED-DOC] https://code.claude.com/docs/en/headless .
  Adopting `--bare` would silently break BYOA-by-subscription (the operator's `claude.ai` /
  `subscriptionType: max` login observed above) and force an API key, changing the credential model the
  boundary depends on.
  *Decision:* multi-loopr V1 does **not** pass `--bare`. Determinism of startup context is instead
  obtained by explicitly passing `--setting-sources`, `--strict-mcp-config`, and an explicit
  `--allowedTools` set. If a future phase proposes `--bare`, it must be treated as a credential-model
  change and escalated, not applied as an optimisation.
- **FM9 (new, Step 10) -- version drift between the pinned provider CLI and the installed one.** The
  installed CLIs on this machine (`claude` 2.1.211, `codex-cli` 0.128.0 [VERIFIED-LOCAL]) already lag the
  current npm latest (`2.1.233`, `0.147.0` [VERIFIED-REGISTRY]). Flags and defaults verified against one
  version are not guaranteed in another; the `-a` finding above is exactly this class of hazard in
  reverse.
  *Detection:* preflight records the observed `--version` string for each provider into the run record
  and compares it against a declared `minimum_supported` range. Outside the range is a preflight failure
  (exit `3`) with the observed and required versions printed. multi-loopr never auto-updates a provider
  CLI.
- **FM10 (new, Phase 9) -- registration reported as success while the configured server cannot run.**
  `claude mcp add` persists a server entry and exits `0` without ever checking that the recorded
  command exists or starts. A setup command that reports "configured" from that exit code alone is
  asserting something it never verified -- the "gray failure" class §8.8.5 documents in the MCP
  ecosystem (arXiv:2606.05339 §V-D/§VI) and that Claude Code's own docs state outright ("The `Added`
  confirmation means the entry was saved, not that the command runs", [VERIFIED-DOC]
  https://code.claude.com/docs/en/mcp-quickstart).
  *Detection, deterministic:* every registration attempt is followed by an independent
  `claude mcp get <name>` assertion, whose exit code is the verified registered/absent discriminant
  (`0`/`1`, §8.8.1). The per-server outcome recorded in the report is a closed enumeration in which
  `registered-and-verified` and `registration-command-succeeded-but-unverified` are **distinct**
  members that render as different sentences. The rendered `Status:` glyph is never parsed -- Claude
  Code's own docs warn it degrades to `√`/`×` on legacy Windows consoles [VERIFIED-DOC, same page].
- **FM11 (new, Phase 9) -- a registration written under a project key the operator's own session never
  reads.** `local`-scope MCP registrations are keyed by the literal project path string, and that key
  is case-sensitive even where the filesystem is not; this operator's own `~/.claude.json` contains
  seven such colliding key pairs, `"C:/Users/hp/multi-loopr"` and `"c:/Users/hp/multi-loopr"` among
  them [VERIFIED-LOCAL, §8.8.2]. A setup command that registers at the default `local` scope inherits
  this silently for every server it writes.
  *Prevention, structural rather than defensive:* Phase 9's setup command passes `-s user`
  unconditionally on every `claude mcp add` it issues, and never `local` or `project`. A `user`-scope
  entry is stored under `~/.claude.json`'s top-level `mcpServers` key and is not keyed by a project
  path at all, so the collision cannot occur. This is the vendor's own prescribed remediation for this
  exact symptom ("add it with `--scope user` so it isn't tied to a project", [VERIFIED-DOC] same page)
  and the upstream `arxiv-mcp-server` project's own documented registration command. A `PHASE_9_SPEC.md`
  implementation that emits `-s local`, omits `-s` (whose default *is* `local`), or derives a scope
  from a flag or from `process.cwd()` reintroduces FM11 and must be rejected.
- **FM12 (new, Phase 9) -- an optional enhancement silently becoming load-bearing.** The two bundled
  research servers are optional by construction, and the operator's own confirmed soft context names a
  technically-passing implementation that makes them *feel* required as a failure regardless of which
  acceptance criteria pass: "'I personally can't imagine building without these' is true for the
  operator and must not become a constraint on someone evaluating the repo cold."
  *Prevention, enumerated so it is checkable rather than aspirational:* (a) neither optional server's
  absence, failure, or indeterminate probe may ever contribute to a non-zero exit code from any
  multi-loopr command, including `setup` itself; (b) neither may ever appear in a `problems` array --
  `problems` is this project's established "something is wrong" channel and using it here would state
  the opposite of the truth; (c) the absence note must say, in its own text, that multi-loopr does not
  require the server; (d) no multi-loopr feature may gate, branch, retry, or degrade its own behaviour
  on either server's presence -- the only permitted effect of absence is one additional informational
  line. `PHASE_9_SPEC.md` §7/§8 binds each of (a)-(d) to a concrete reviewer check.
- **FM13 (new, Phase 9) -- the optional-server availability probe becoming a new failure or latency
  surface of its own.** The probe that produces FM12's note is itself a child-process shell-out to the
  provider CLI, i.e. exactly the class of call FM7 (silent interactive fallback) and FM9 (version
  drift) already model, and `claude mcp get` health-checks the server it names (default 30s startup
  timeout, `MCP_TIMEOUT`-overridable, [VERIFIED-DOC] same page).
  *Prevention:* the probe runs through the single sanctioned `runProcess` wrapper (so stdin is closed
  and a mandatory `timeoutMs` is always armed, FM7), is issued at most once per command invocation, is
  never retried, and resolves to a three-state result -- `present` / `absent` / `indeterminate` --
  mirroring `AuthProbeState`'s own existing precedent that a probe which failed is not the same fact as
  a thing which is missing (`src/verify/preflight.ts`). An `indeterminate` probe produces an
  explicitly-inconclusive note and, per FM12(a), still never affects an exit code. If the `claude` CLI
  is absent entirely, the probe is skipped without a note, because a machine with no Claude Code
  install has nothing to say about Claude Code's MCP config.
- **FM14 (new, Phase 10) -- a logging failure aborting, corrupting, or re-shaping the run it logs.**
  The chat log writes to a real file in a real working tree on every turn. Disks fill, working trees
  go read-only, antivirus takes file locks, an operator makes `.multi-loopr/` unwritable. If any of
  that can throw into the turn loop, this feature has converted pure observability into a new,
  build-failing dependency -- the precise inversion §7 I6 forbids.
  *Prevention, structural:* every chat-log write is wrapped so that it **cannot** throw. The append
  function catches every error and returns a problem *string* rather than rejecting; it never
  rethrows, and its return value is never used to branch. `runTurn`'s existing control flow is
  unchanged by its outcome -- same steps, same order, same early returns, same exit codes.
  *Detection, and the anti-silence rule:* a failed write is surfaced in the existing
  `RunResult.warnings` / `RunReport.warnings` array (Phase 7) with the failing path and the OS error
  text, and **never** in `problems` and **never** in an exit code -- the same channel discipline
  FM12(b) already established for the optional research servers, for the same reason. `warnings` is
  already `z.array(z.string())` in `RunReport`, so nothing about the MCP `run` tool's declared
  `outputSchema` changes.
- **FM15 (new, Phase 10) -- the turns most worth studying being the ones silently dropped.** The
  operator's own problem statement names failed, halted and rejected turns as "the ones most likely
  to get silently lost and most worth studying." The obvious implementation writes a turn's log entry
  once the turn has succeeded -- which drops exactly those turns, and does so invisibly. Three real
  paths in `src/dispatch/` make this concrete: `runTurn()` returns early at step 5 when
  `interpretResult()` reports `!outcome.ok` (a timeout, a non-zero provider exit, unparseable
  stdout); a `RelaySchemaError`/`IsolationLeakError` converts a turn into a modelled failure at
  step 6/7; and `runTurnLoop()` abandons a non-`CONTINUED` attempt and **hard-resets the repository**,
  destroying that attempt's commits (`resetHard`, `src/dispatch/run-loop.ts`) -- after which the
  rejected attempt's own exchange exists nowhere else at all.
  *Prevention, structural rather than defensive:* the response entry is appended inside `runTurn()`
  **immediately after `interpretResult()` and before any `return`**, on the single code path every
  outcome passes through -- so "the turn failed" and "the turn was logged" are not orderable events
  that could be got wrong. The prompt entry is appended **before the spawn**, so a turn killed
  mid-flight still leaves its own prompt behind. The entry records the outcome
  (`ok`/`exit_code`/`timed_out`/`signal`) as data; it never gates the write on it.
  *Reviewer check:* a Phase 10 implementation in which any `return` inside `runTurn` can be reached
  without a corresponding response entry having been appended is rejected, whatever its tests say.
- **FM16 (new, Phase 10) -- the chat log becoming a path back into a turn's own input.** The log
  contains precisely the raw conversational material §6.4's isolation rule keeps out of the relay. A
  later change that reads it back -- to "give the next turn more context", to "recover from a failed
  handoff", to build a resume feature -- would silently defeat FM2 and I5 while every existing check
  still passed, because those checks guard the `HandoffRecord`, not the file this feature writes.
  *Prevention, three independent mechanisms, in decreasing strength:*
  (a) **No reader exists.** The chat-log module exports write-only functions; there is no
  `readChatLog`/`parseChatLog`/`loadChatLog` anywhere in `src/**`. You cannot leak what nothing can
  read, and a reviewer verifies this by grep, not by judgment.
  (b) **No importer.** `src/dispatch/prompt.ts`, `src/domain/relay.ts`, `src/verify/continuity.ts`
  and `src/dispatch/record.ts` must not import the chat-log module. Also greppable.
  (c) **An active tripwire.** The entry's free-text payload is nested under a top-level key literally
  named `transcript`, which **matches** `FORBIDDEN_RELAY_KEY_PATTERN`. Any future merge of a
  chat-log entry into a relay payload throws `IsolationLeakError` (exit `5`) at
  `assertNoTranscriptFields()`, before schema parsing, naming the isolation rule (§6.5).
  `assertNoTranscriptFields`/`FORBIDDEN_RELAY_KEY_PATTERN` themselves are **not modified, relaxed, or
  bypassed** by this feature.
- **FM17 (new, Phase 10) -- verbatim capture persisting credential-shaped content into the target
  repository's working tree. THE DISCLOSED DESIGN TENSION, AND ITS RESOLUTION.**
  *The tension, stated without softening either side.* Unlike `HandoffRecord` -- which carries only
  structured facts and content hashes, never raw text -- this feature writes the full, real,
  verbatim exchange, including whatever a provider's response actually contained, into a physical
  file in the target repository, which confirmed scope permits the operator to un-ignore and commit.
  Captured stdout is empirically **the dominant credential-leakage channel** in agent systems
  (75.8% of studied skills, arXiv:2604.03070, §8.9.3), so this risk is measured, not imagined. The
  obvious mitigation -- redact anything credential-shaped before writing -- is **forbidden**:
  confirmed scope edge 1 rules out summarization or truncation of captured content *ever*, and
  redaction is alteration of exactly that kind. Doing it quietly would violate confirmed scope;
  doing nothing would leave a real, foreseeable risk unaddressed. Neither is acceptable, and this
  PRD does not pretend the tension away.
  *RESOLUTION -- separate the content from its exposure. Never alter the content; control the
  publication.* Three layers, in order of load-bearing-ness:
  1. **Primary control -- ignored by default (a publication control, not tidiness).** The log lives
     in its own `.multi-loopr/chat-log/` directory carrying a directory-local `.gitignore` whose sole
     content is `*`, which git ignores everything under, itself included (verified against real git,
     §8.9.4). The default state of a chat log is therefore *not committable*, and it takes a
     deliberate, documented operator action to change that. This is the control that actually does
     the work, and it is chosen precisely because it costs the log **zero bytes of fidelity**.
  2. **Secondary control -- detect and warn, never alter.** Each entry's verbatim payload is scanned
     with this project's own existing `CREDENTIAL_LOOKING_PATTERN` (`/(sk-|ghp_|xoxb-)[A-Za-z0-9_-]+/`,
     already used in `src/cli/doctor.ts` and `src/adapters/conformance.ts` -- reused, not reinvented).
     A hit sets a **boolean flag field on the entry** and raises a run-level `warnings` entry naming
     the phase and turn index. **Not one byte of the payload is changed**: no redaction, no masking,
     no elision. The operator is told; the record stays whole. When the ignore has been overridden
     *and* credential-shaped content was detected, the warning says so explicitly and in stronger
     terms -- but multi-loopr still does not refuse, alter, or delete anything, because overriding a
     control the operator was warned about is the operator's decision to make, and refusing would
     re-import the failure I6 forbids.
  3. **Third layer -- honesty in the documentation.** The override's own doc comment, the README
     section documenting it, and the human-readable warning all state plainly that multi-loopr does
     **not** claim this log is safe to commit, and that the operator should read it before making it
     trackable.
  *Residual risk, stated rather than buried.* `CREDENTIAL_LOOKING_PATTERN` recognises three token
  shapes. It will miss a credential of any other shape, and secondary reporting on trace-leakage
  research indicates that a meaningful fraction of real leaked secrets appear only in places a
  pattern scan over visible text does not reach (§8.9.3, **[UNVERIFIED]** at primary-source level).
  Layer 2 is therefore **advisory, and explicitly not a guarantee** -- layer 1 is the control that is
  relied upon. This is stated here so that no reader, and no later phase, mistakes the presence of a
  scanner for a safety claim.
  *Alternatives considered and rejected, recorded so they are not silently retried:* redaction
  (violates confirmed scope edge 1); writing the log outside the target repository (violates the
  confirmed boundary -- the log goes "into the target repo", and moving it would also break the
  operator's stated workflow of reading it beside the code); encryption or hashing (unreadable
  defeats the entire purpose, and no cipher may be added under B2); refusing to run when credentials
  are detected (converts observability into a build failure, violating I6).
- **FM18 (new, Phase 10) -- the log silently becoming non-verbatim, in either direction.** Two
  opposite regressions land here, and both are real.
  *(a) Trimming.* A later change adds a size cap, a "keep the last N lines", a summarizer, or an
  elision for long stdout, to keep the file manageable. That is confirmed scope edges 1 and 5
  (no truncation ever; no rotation, size-capping, or compaction) and §7 I7, and it destroys the one
  property this feature exists for.
  *(b) Over-reaching in the name of verbatim-ness.* An implementing agent reads "never truncate",
  notices that `runProcess` caps captured stdout/stderr at `DEFAULT_MAX_OUTPUT_BYTES = 10_000_000`
  and that `truncateDiff` caps the reviewer's diff at `DIFF_CAP_CHARS = 20_000`, and raises or
  removes those caps to comply. That changes what a provider is actually sent and how much memory a
  run holds -- a **change to run behaviour disguised as a logging improvement**, and out of scope.
  *Prevention:* §7 I7 fixes the scope of "verbatim" to this feature's own conduct -- write exactly
  the bytes multi-loopr already holds -- and `PHASE_10_SPEC.md` §9 makes both directions explicit
  non-goals. Both caps already insert their own in-band marker, so a reader of the log can see that a
  cap was hit; that marker is part of the real bytes and is itself recorded verbatim.
  *Reviewer check:* any diff touching `DEFAULT_MAX_OUTPUT_BYTES`, `DIFF_CAP_CHARS`, or `truncateDiff`
  in a Phase 10 implementation is rejected, as is any new cap, cap constant, `slice(`, or
  summarisation applied to chat-log payload content.
- **FM19 (new, Phase 11) -- the Gemini API key turning multi-loopr into an LLM client.** Antigravity
  is the first provider whose vendor publishes a directly-callable model HTTP API that multi-loopr's
  own credential story touches. The failure is an implementation that, finding `GEMINI_API_KEY` in
  the environment, "helpfully" calls `generativelanguage.googleapis.com` (or a Vertex endpoint, or
  whatever `GOOGLE_GEMINI_BASE_URL` points at) directly -- to probe auth cheaply, to list models, to
  validate the key, or to retry a failed turn. Any of those makes multi-loopr an LLM client, which is
  §7 I3 and the §5 hard boundary, not a style preference.
  *Prevention (structural, three layers).* (1) Boundary rules B3 and B4 already fail the build on any
  socket import, any `fetch(`, and any `http://`/`https://` literal in `src/**` -- the check is
  `multi-loopr doctor --boundary`, exit `7`, and it needs no new rule to catch this. (2) The only
  legal use of the key anywhere in `src/**` is `process.env["GEMINI_API_KEY"]` read as a **presence
  test** during preflight: read, never written, never forwarded, never logged, never placed into
  `Invocation.env`. The `agy` binary reads it from the inherited environment itself, which is exactly
  what `Invocation.env`'s "additive overlay, never a full replacement" contract already guarantees.
  (3) `assertAdapterConformance`'s existing check 6 already fails any adapter that puts a
  credential-looking value into `Invocation.env`.
  *Reviewer check:* grep the phase diff for `generativelanguage`, `googleapis`, `aiplatform`,
  `GOOGLE_GEMINI_BASE_URL`, `fetch(`, and `node:https`. Any hit outside a `*.md` file is a HALT.
  `GEMINI_API_KEY` may appear **only** in `src/verify/preflight.ts` (or the adapter's own preflight
  path) and **only** as a presence test; it must never appear in `buildInvocation`, in any
  `Invocation.env` value, or in any chat-log or error `details` payload.
- **FM20 (new, Phase 11) -- a headless turn that produces nothing and reports success.** `agy`'s own
  issue tracker carries a closed report of `-p` silently emitting zero bytes on stdout under a
  non-TTY pipe while exiting `0` (§8.10.3). multi-loopr spawns every provider with piped stdio and no
  TTY, so this is the exact shape of the environment that triggered it. Two later fixes (`1.1.18`,
  `1.1.20`) address the class and are present in the version pinned here, **but this pass could not
  execute the confirming smoke test** (§8.10.1). A turn that returns nothing and is read as a success
  is worse than a turn that fails: it produces an empty `HandoffRecord`, the continuity gate has
  nothing to compare, and the run advances on a fiction.
  *Prevention.* `AntigravityCliAdapter.interpretResult` treats **exit `0` with no parseable `result`
  event** as a failure, unconditionally and before any exit-code branch -- the same "the event stream
  is the more specific signal" ordering `CodexCliAdapter.interpretResult` already uses. Empty stdout
  is never a success in any branch. Independently, `PROVIDER_VERSION_RANGES["antigravity-cli"]`'s
  minimum is set at or above the release that fixed the class, so an operator on an affected build
  fails preflight with an actionable message rather than producing silent empties.
  *Reviewer check:* `PHASE_11_SPEC.md` §8 AC-A5 requires an **executed** non-TTY smoke test whose real
  output is recorded in the phase's own implementation notes. A Phase 11 that ships without that
  evidence is not approvable, however green its unit tests are. A unit test asserting
  `interpretResult({exitCode: 0, stdout: ""}).ok === false` is necessary and is **not** sufficient.
- **FM21 (new, Phase 11) -- a provider the operator does not use breaking the operator's `doctor`.**
  `runPreflight()` probes every member of `PROVIDER_IDS` and computes `ok` as "every provider has zero
  problems". Widening the enum to three therefore makes `multi-loopr doctor` report NOT OK -- and
  `runDispatch` fail preflight with `ExitCode.PREFLIGHT_FAILED` -- for every existing operator who has
  only two provider CLIs installed. That is a shipped-feature regression introduced by a feature that
  was supposed to be additive, and it is the single most likely way this phase breaks working setups.
  *Prevention.* `ok` is redefined once, in one place, as "at least `MIN_HEALTHY_PROVIDERS` (= 2)
  providers are fully healthy", which is **byte-identical** to today's meaning while `PROVIDER_IDS`
  has exactly two members and is the correct meaning once it has more. Every provider's problems are
  still reported in `PreflightSummary.problems` -- nothing is hidden, only the *verdict* changes.
  Separately and additively, `runExtendedPreflight` (`src/dispatch/run-loop.ts`) asserts that the
  specific providers **this run will actually dispatch** are healthy, which is a genuine tightening:
  today a run can pass preflight on aggregate health without that being checked per-slot.
  *Reviewer check:* a regression test that constructs a `PreflightSummary` in which
  `antigravity-cli` is absent and the other two are healthy, and asserts `ok === true`; plus its
  mirror, in which a provider named by `executor_providers` is unhealthy, asserting the run fails
  preflight with the problem naming that provider. See §7 I8's third bullet.
- **FM22 (new, Phase 11) -- silent conversation continuation smuggling transcript state across the
  handoff boundary.** `agy` exposes `-c` as a **short alias for `--continue`** ("Continue the most
  recent conversation") and `--conversation <id>` to resume by id. Neither existing provider has a
  default-reachable session-resume flag of that kind. Two concrete routes to the failure: an
  implementation adds `--continue` believing it improves continuity across turns; or -- more likely --
  an implementer copies `CodexCliAdapter.buildInvocation`, where **`-c` means something entirely
  different** (`codex exec -c key="value"` is a config override), and lands `-c` in the `agy` argv
  where it silently enables conversation continuation. Either way, the receiving turn inherits the
  previous turn's raw agent conversation -- which is precisely the transcript-shaped context §6.4's
  ISOLATION RULE and §7 I5 exist to forbid, arriving through a channel no relay check can see because
  it never touches the `HandoffRecord` at all.
  *Prevention.* Every turn is a **fresh conversation**: `--continue`, `-c`, and `--conversation` are
  never emitted by `AntigravityCliAdapter.buildInvocation` under any `TurnRequest` value -- an
  unconditional property of every branch, not a flag gated behind an `if`, exactly as
  `--dangerously-skip-permissions` is and exactly as the existing FM7/FM8 "never emitted, under any
  input" guards are written.
  *Reviewer check:* the adapter conformance suite gains an `antigravity-cli` branch asserting
  `!args.includes("-c")`, `!args.includes("--continue")`, and `!args.includes("--conversation")`,
  mirroring the existing `codex-cli` branch's `-a`/`--ask-for-approval`/`--full-auto` assertions. A
  bare grep for `"-c"` in `src/adapters/antigravity-cli.ts` must find nothing.
- **FM23 (new, Phase 11) -- the provider's own internal timeout silently truncating a turn.** `agy
  --print-timeout` defaults to **`5m0s`** [VERIFIED-LOCAL] `agy --help`, while
  `RunConfig.turn_timeout_ms` defaults to `1_800_000` (30 minutes) and may be set as high as
  `7_200_000` (2 hours). Neither existing provider has an internal wall-clock of its own that
  multi-loopr must reconcile: `claude -p` and `codex exec` are bounded only by `runProcess`'s own
  `timeoutMs`. An adapter that omits `--print-timeout` therefore hands the operator a turn that dies
  at five minutes for reasons the operator's own configuration does not explain -- and, worse, dies
  *inside* the provider rather than at multi-loopr's boundary, so `RawInvocationResult.timedOut` is
  `false` and the failure is misattributed.
  *Prevention.* `buildInvocation` emits `--print-timeout` **unconditionally**, derived purely from
  `req.timeoutMs` as a Go duration literal (`` `${req.timeoutMs}ms` ``), so multi-loopr's own timeout
  is always the authority and the provider's internal bound can never be the tighter of the two.
  Purity is preserved: this reads only `req`, never the clock.
  *Reviewer check:* assert `--print-timeout` is present in every `buildInvocation` output for every
  fixture, and that its value is a pure function of `req.timeoutMs` (two fixtures differing only in
  `timeoutMs` must produce two different `--print-timeout` values).
- **FM24 (new, Phase 11) -- multi-loopr's own prompt being eaten as a slash command, or refused by
  argv.** Two failures with one root: `agy` treats print-mode input as a place where slash commands
  and skills expand, and it takes its prompt as the **value of `--print`/`-p`** rather than from a
  positional argument or from plain stdin.
  *(a) Slash-command expansion.* multi-loopr's constructed prompts embed this build's own customized
  loopr Step 11/12 prompt text (`RunConfig.executor_prompt_path`/`reviewer_prompt_path`), which
  routinely contains literal `/arxiv`, `/paper-search`, `/loop` and similar strings. `agy` documents
  non-interactive answers for read-only slash commands in print mode, and an explicit refusal for
  interactive-only ones -- so a prompt whose content trips that path can be answered as a command
  instead of executed as a turn, or refused outright. *Prevention:* `--disable-slash-commands`
  ("Disable slash command and skill expansion in print mode", [VERIFIED-LOCAL] `agy --help`) is
  emitted **unconditionally in every branch**, the direct analogue of `claude`'s
  `--strict-mcp-config`/explicit-`--allowedTools` determinism (FM8).
  *(b) The argv length wall.* Both shipped adapters pass the prompt via `Invocation.stdin`. `agy` in
  its default `--input-format text` has no documented stdin path, and `1.1.18`'s changelog records
  that a valueless prompt flag and a stray trailing argument are now **errors**. Putting the prompt on
  argv instead is not viable on this project's primary platform: a reviewer turn's prompt carries the
  Step 12 prompt text plus a diff capped at `DIFF_CAP_CHARS = 20_000`, comfortably exceeding Windows'
  ~32,767-character command-line limit, and this project has already shipped one Windows
  argument-quoting defect (`src/util/exec.ts`). *Prevention:* the adapter drives the documented NDJSON
  stdin path -- `--input-format stream-json --output-format stream-json`, one
  `{"event":"user","message":{"content":<prompt>}}` line on stdin -- keeping the prompt off argv
  entirely and keeping `Invocation.stdin` the single prompt channel for all three providers.
  *Reviewer check:* assert `--disable-slash-commands` is present for every fixture; assert
  `Invocation.args` contains no element longer than 1,024 characters (i.e. the prompt is provably not
  on argv) for a fixture whose `prompt` is 50,000 characters; assert `Invocation.stdin` parses as a
  single-line JSON object with `event === "user"`. `PHASE_11_SPEC.md` §8 AC-A5 additionally requires
  the real invocation shape to be confirmed against the real binary, and §7 specifies the
  HALT-and-escalate path if it is not accepted -- because the only fallback, argv, is closed by the
  length wall above.

## 10. Phase plan (V1, the Phase 6 driver feature, the Phase 7 role-pinning feature, the Phase 8 MCP-server feature, and the Phase 9 installer-bundling feature)

Phase 1 of **5**. `PHASE_1_SPEC.md` is the blueprint for Phase 1 only.

| Phase | Title | Delivers |
|---|---|---|
| 1 | Host-agnostic core substrate | Toolchain; relay schema; role/tier registry; deterministic verifiers (continuity, preflight, boundary, neutral-commits); `ProviderAdapter` port (interface only); lock primitive; `multi-loopr doctor` |
| 2 | Provider adapters | `ClaudeCodeAdapter` + `CodexCliAdapter` implementing the port; pure argv construction; exit-code interpretation; adapter conformance suite |
| 3 | Sequential dispatch engine | Turn loop, lock acquisition, relay write/read cycle, halt/escalation signals, timeouts |
| 4 | loopr artifact integration | `baby_prd.md` / `context.md` / `PHASE_N_SPEC.md` production and reference attestation (AC3) |
| 5 | End-to-end acceptance harness | The toy build task; AC1/AC2/AC3 evidence collection; open-source packaging |

V1 (phases 1-5) is complete, reviewed, and comprehension-verified -- see `BUILD_COMPLETE.md`, written
at the time phase 5 closed with no further phase spec outstanding. **Phase 6, below, begins a second,
separate feature series** (the multi-phase driver, confirmed via a fresh loopr interrogation at
`.claude/loopr-driver/`), continuing this project's existing phase numbering rather than restarting it,
exactly as `.claude/loopr-driver/baby_prd.md` directs. `BUILD_COMPLETE.md`'s own "There is no Phase 6"
line was accurate as V1's own closing statement at the time it was written and is not retroactively
edited by this addition; it recorded V1's own completion, not a permanent ceiling on this project's
phase numbering.

| Phase | Title | Delivers |
|---|---|---|
| 6 | Multi-phase autonomous driver | `multi-loopr drive`: a total, side-effect-free decision function over a closed six-state set (`PHASE_6_SPEC.md` §3, §6); dispatches `runDispatch()`/`run` once per target-build phase in a sequential loop; halts on an ambiguous or incoherent filesystem read rather than guessing; a configurable max-phases cap; a durable, append-only, machine-readable dispatch log. See `PHASE_6_SPEC.md` for the full blueprint. Role pinning and an MCP server are explicitly out of scope for this phase -- separate, later feature series with their own eventual loopr interrogations (`.claude/loopr-driver/baby_prd.md` scope edges). |

**Phase 7, below, begins a third, separate feature series** (role pinning, confirmed via a fresh loopr
interrogation at `.claude/loopr-role-pinning/`), continuing this project's existing phase numbering per
that interrogation's own explicit instruction, the same precedent Phase 6 itself set one series earlier.
`PHASE_6_SPEC.md` §0's own "There is no Phase 7 or Phase 8 of *this* feature" line was accurate as the
driver feature's own closing statement about *its own* series and is not retroactively edited by this
addition; it recorded that the driver feature itself is single-phase, not a permanent ceiling on this
project's phase numbering -- the same distinction `BUILD_COMPLETE.md`'s "There is no Phase 6" line
already established one series earlier (§ immediately above).

| Phase | Title | Delivers |
|---|---|---|
| 7 | Role pinning | An operator-configurable `role_pins` field on both `RunConfig` and `DriveConfig` letting either provider be pinned exclusively to the executor role, pinned exclusively to the reviewer role, or left unpinned (today's default alternation, unchanged and byte-identical when no pin is set). `planTurnSequence` (`src/dispatch/plan.ts`) resolves a pinned configuration deterministically; an impossible pinning is rejected at config-validation time, before any turn is dispatched or the run lock acquired; a pinned reviewer that would review its own prior work is detected and surfaced plainly in the run's own output rather than silently proceeding. `DriveConfig`/`runDrive()` thread pinning unchanged into every phase's own `RunConfig`. See `PHASE_7_SPEC.md` for the full blueprint. An MCP server remains explicitly out of scope -- a separate, later feature series with its own eventual loopr interrogation (`.claude/loopr-role-pinning/baby_prd.md` scope edges). |

**Phase 8, below, begins a fourth, separate feature series** (the MCP server, confirmed via a fresh
loopr interrogation at `.claude/loopr-mcp-server/`), continuing this project's existing phase numbering
per that interrogation's own explicit instruction -- the same precedent Phase 6 and Phase 7 each already
set one and two series earlier. `PHASE_7_SPEC.md` §0's own "There is no Phase 8 of *this* feature" line
was accurate as the role-pinning feature's own closing statement about *its own* series and is not
retroactively edited by this addition; it recorded that the role-pinning feature itself is single-phase,
not a permanent ceiling on this project's phase numbering -- the same distinction `BUILD_COMPLETE.md`'s
and `PHASE_6_SPEC.md` §0's own equivalent lines already established for the two series before this one
(§ immediately above). ~~**This is the third and last of the three feature series the operator directed
built in this exact order (driver, then role pinning, then the MCP server); there is no Phase 9 planned
beyond it.**~~ **SUPERSEDED, Phase 9 pass, 2026-08-18:** that sentence was accurate when written -- it
recorded the three-series batch the operator had directed *at that time*, which was genuinely complete
when Phase 8 shipped. It was never a permanent ceiling on this project's phase numbering, exactly as
`BUILD_COMPLETE.md`'s "There is no Phase 6", `PHASE_6_SPEC.md` §0's "no Phase 7 or Phase 8 of *this*
feature", and `PHASE_7_SPEC.md` §0's "no Phase 8 of *this* feature" each turned out not to be. Phase 9
below is a **fourth, separately-directed feature series**, filed by the operator after Phase 8 shipped
and precisely *because* Phase 8's MCP server gave multi-loopr an install-time surface worth extending.
The original sentence is struck through rather than deleted, the same treatment §3 item 9's superseded
restriction already received, so the record of what was true when remains readable.

| Phase | Title | Delivers |
|---|---|---|
| 8 | MCP server | `multi-loopr mcp`: a local, stdio-only Model Context Protocol server exposing `run`, `drive`, `doctor`, and `evidence` as MCP tools -- a thin translation layer that validates/translates each tool call's input into an existing `RunConfig`/`DriveConfig` (or, for `doctor`/`evidence`, existing plain command options) and calls the existing `runRunCommand`/`runDriveCommand`/`runDoctor`/`runEvidenceCommand` function unmodified, translating its `{report, exitCode}` result back into a `CallToolResult`. Adds this project's one confirmed exception to the zod-only dependency invariant: `@modelcontextprotocol/sdk` (amended boundary rule B2, §5.1). Reimplements no orchestration, dispatch, or role-resolution logic of its own; introduces no new network-facing transport (stdio only), no remote/multi-client deployment, and no new authentication surface. See `PHASE_8_SPEC.md` for the full blueprint. |

**Phase 9, below, begins a fifth, separate feature series** (installer bundling, confirmed via a fresh
loopr interrogation at `.claude/loopr-installer-bundling/`), continuing this project's existing phase
numbering per that interrogation's own directive -- the same precedent Phase 6, Phase 7, and Phase 8
each already set one, two, and three series earlier. It is a direct consequence of Phase 8: having an
MCP server at all is what gives multi-loopr an install-time registration surface worth formalising. The
`claude mcp add multi-loopr -- node <path> mcp` invocation that puts Phase 8's server in front of an
agent today is a manual, undocumented step performed by hand; Phase 9 turns it into an actual command,
and bundles the operator's two research servers into the same single non-interactive action.
`PHASE_8_SPEC.md` §0's own "there is no Phase 9 planned" line is superseded, per the § immediately
above.

| Phase | Title | Delivers |
|---|---|---|
| 9 | Installer bundling | `multi-loopr setup`: one non-interactive command that registers three stdio MCP servers into the operator's Claude Code configuration at **`user` scope** (FM11) -- multi-loopr's own (`multi-loopr`), plus `arxiv-mcp` and `paper-search-mcp` -- by default, with **per-server failure isolation** (one server's failure names that server and what broke, and never prevents the other two from being attempted) and **behavioural verification** of each registration rather than trust in `claude mcp add`'s exit code (FM10). The two research servers are optional runtime enhancements to loopr's own Step 10 research step, used if present and skipped with a visible, explicitly-non-required note if absent (FM12, FM13); no multi-loopr feature ever fails, refuses, gates, or degrades because either is missing. Adds **no** runtime dependency and makes **no** further change to boundary rule B2 (§5.1), and no change at all to multi-loopr's own MCP tool surface or the `run`/`drive`/`doctor`/`evidence` tool schemas. Registers stdio servers only -- never an HTTP/SSE transport, never `claude mcp login`, never a credential (B3/B4/B5/B6, §5.1). See `PHASE_9_SPEC.md` for the full blueprint. Explicitly out: any server beyond these two; auto-repair of a broken third-party install; Codex CLI's own `codex mcp add` mechanism (deferred); an interactive wizard. |

**Phase 10, below, begins a sixth, separate feature series** (a persistent chat log per project,
confirmed via a fresh loopr interrogation at `.claude/loopr-chat-log/`), continuing this project's
existing phase numbering per that interrogation's own directive -- the same precedent Phase 6 through
Phase 9 each already set. `PHASE_9_SPEC.md` §0's own closing statement about the installer-bundling
feature being single-phase was accurate about *its own* series and is not retroactively edited by
this addition, exactly as `BUILD_COMPLETE.md`'s "There is no Phase 6", `PHASE_6_SPEC.md` §0's "no
Phase 7 or Phase 8 of *this* feature", `PHASE_7_SPEC.md` §0's "no Phase 8 of *this* feature", and
`PHASE_8_SPEC.md` §0's "there is no Phase 9 planned" each turned out not to be permanent ceilings.
**Phase 10 is the first of two features the operator has directed built in this exact order:** the
persistent chat log (this phase), and then a **separate implications-review subagent feature**, which
is scoped separately, has its own eventual loopr interrogation, and is **not begun, designed, or
anticipated by Phase 10 in any way** -- `PHASE_10_SPEC.md` §9 makes that an explicit non-goal.

| Phase | Title | Delivers |
|---|---|---|
| 10 | Persistent chat log | A durable, appended-as-it-goes, **verbatim** log written into the **target** repository for every `run` and every `drive` invocation: for each turn, the exact constructed prompt the provider was given and the full captured response (stdout and stderr), plus which provider handled it, the operator's model override if any, the abstract model tier, the run id, phase, turn index, role/archetype, the turn's own `spec_ref` path and SHA-256, an ISO-8601 UTC timestamp, and the turn's real outcome -- **including turns that failed, halted, timed out, or were rejected by the continuity gate** (§9 FM15), which are the entries the operator most wants and the ones an obvious implementation loses. Append-only JSONL via Node's own built-in `fsPromises.appendFile`, written as each turn happens rather than at the end, so a forced mid-run kill leaves every prior entry complete and parseable (§8.9.4, measured). **Gitignored by default** via a directory-local `.gitignore` in the log's own directory, with a documented, operator-settable override on `RunConfig`/`DriveConfig` (§9 FM17 layer 1). Adds **no** runtime dependency and makes **no** change to boundary rule B2 (§5.1 Phase 10 note). A logging failure can never abort, corrupt, or change the exit code of the run it logs (§7 I6, §9 FM14); the log is **write-only** and can never become a path back into a turn's prompt or the `HandoffRecord` relay (§6.5, §9 FM16). See `PHASE_10_SPEC.md` for the full blueprint. Explicitly out: any summarization or truncation of captured content; any relay/isolation bypass; any analysis, dashboard or usage-reporting tool built on the log; any cross-run aggregation or indexing; any log rotation, size-capping or compaction; any change to how multi-loopr logs its own internal development; and the separately-scoped implications-review subagent feature. |
| 11 | Antigravity CLI as a third provider | **`antigravity-cli`** (Google's Antigravity CLI, binary `agy`) recognised as a third, fully-fledged provider identity on equal footing with `claude-code` and `codex-cli`, end to end: `PROVIDER_IDS` widened to three, a new `AntigravityCliAdapter` implementing the unchanged `ProviderAdapter` port, per-provider preflight (version range + a *headless-mode observation* auth probe that reads `modelProvider`/`GEMINI_API_KEY` and never establishes anything, B6), pure argv construction driving the documented **NDJSON-stdin / `stream-json`-stdout** print-mode contract with `--dangerously-skip-permissions`, `--disable-slash-commands` and a `req.timeoutMs`-derived `--print-timeout` unconditional in every branch (FM23, FM24), event-stream result interpretation in which **exit `0` with no `result` event is a failure** (FM20), chat-log capture and boundary/conformance checks working identically to the existing two. Widening the enum also requires correcting five arity-2 assumptions in shipped code that read `PROVIDER_IDS` where they meant *this run's own two providers* -- `otherProviderId`, `planTurnSequence`'s executor pool, the RP1/RP2/RP4 refinements on both `RunConfig` and `DriveConfig`, `assertAdapterConformance`'s effort-value-set ternary, and `runPreflight`'s `ok` derivation (§6.6, §7 I8, FM21) -- plus two **new** parse-time refinements (RP5, RP6) that keep "three or more concurrently active providers" out deterministically rather than by the accident of the enum's size. Boundary rule **B7 is extended** (`gemini-<digit>*`, `gpt-oss*`) -- a tightening, never a weakening. Adds **no** runtime dependency and makes **no** change to boundary rule B2 (§5.1). See `PHASE_11_SPEC.md` for the full blueprint. Explicitly out: Antigravity's desktop app, SDK, or enterprise cloud integration; its own Agent Skills/Hooks/Subagents/plugin system; any interactive browser-OAuth or system-keyring auth flow; generalizing `role_pins`/`model_overrides` beyond the two-slot executor/reviewer structure to three or more concurrently active providers; any Gemini CLI compatibility or migration path; and extending `multi-loopr setup` to install the Antigravity binary itself. |

**Phase 11 begins a seventh feature series**, confirmed via a fresh loopr interrogation at
`.loopr-state/antigravity-provider-feature/` (Gate 1 and Gate 2 both confirmed; boundary hash
`36be1405…`), continuing this project's existing phase numbering rather than restarting it -- the same
treatment Phases 6, 7, 8, 9 and 10 each received. Its blueprint file is `PHASE_11_SPEC.md`; the ten
existing `PHASE_1_SPEC.md`--`PHASE_10_SPEC.md` files are historical records of shipped phases and are
not modified by this pass.

---

## MODERNIZATION CHANGELOG

**Pass date:** 2026-08-16. **Capabilities used:** native web search (WebSearch/WebFetch), arXiv MCP
(`search_papers`, `download_paper`), paper-search MCP (`search_arxiv`, `search_google_scholar`), and
direct local execution of the installed provider CLIs and toolchain. **Capability skipped:** GitHub MCP
(not present in this environment's tool registry -- see the HANDOFF report). Where GitHub source
verification would have been used, local binary probing was substituted, and that substitution is stated
at each such claim.

### A. Model strings and SDK/library versions pinned

1. **Implementation stack chosen and pinned** (§7 I1) -- resolves seed §8 open question 1. Node.js
   `>=24.0.0`, TypeScript `7.0.2`, `@types/node` `26.2.0`, zod `4.4.3` as the sole runtime dependency,
   `node:test` as the test runner, **no build step**. Every element executed locally to confirm it
   works together, including a `tsc --noEmit` pass and a `node --test` pass over a `.ts` file with a zod
   `.strict()` assertion. [VERIFIED-REGISTRY] + [VERIFIED-LOCAL]
2. **Node LTS status corrected** -- v20 is EOL, v22 is maintenance, v24 "Krypton" is Active LTS.
   [VERIFIED-DOC] https://nodejs.org/en/about/previous-releases
3. **Provider CLI versions recorded** -- installed: Claude Code `2.1.211`, codex-cli `0.128.0`
   [VERIFIED-LOCAL]. npm latest: `@anthropic-ai/claude-code` `2.1.233` (stable `2.1.224`),
   `@openai/codex` `0.147.0` [VERIFIED-REGISTRY]. The drift itself is now a modelled failure mode (FM9).
4. **Concrete model names deliberately NOT pinned** (§6.2) -- and pinning them is now a boundary
   violation (rule B7). The two vendor doc pages disagreed with each other on the example model string
   during this same pass (`gpt-5.6` vs `gpt-5.5`), which is the evidence for the decision. Tier maps to
   the stable *effort* enum instead.

### B. Hallucinated or outdated syntax/config corrected

5. **`codex exec -a never` is wrong and is now explicitly banned** (§9 FM7). The installed binary rejects
   `-a` on the `exec` subcommand: `codex exec -a never --help` -> `error: unexpected argument '-a' found`
   [VERIFIED-LOCAL, codex-cli 0.128.0]. Correct forms: rely on `exec`'s documented `never` default, or
   use `-c approval_policy="never"`. This directly contradicts widely-circulated third-party guidance
   surfaced by web search, and is the single highest-value correction of this pass.
6. **`codex exec --full-auto` is deprecated** -- replaced by explicit `--sandbox workspace-write`.
   [VERIFIED-DOC] https://learn.chatgpt.com/docs/non-interactive-mode
7. **`codex exec` default posture recorded** -- read-only sandbox and `approval_policy = "never"` by
   default; a writing turn must opt in to `--sandbox workspace-write`. [VERIFIED-DOC] same source.
8. **Codex config key names and value sets pinned** -- `approval_policy` = `untrusted|on-request|never|{granular=...}`;
   `sandbox_mode` = `read-only|workspace-write|danger-full-access`; `model_reasoning_effort` =
   `minimal|low|medium|high|xhigh`. [VERIFIED-DOC] https://learn.chatgpt.com/docs/config-file/config-reference
9. **Claude Code non-interactive surface pinned** -- `-p/--print`; `--output-format text|json|stream-json`;
   `--json-schema`; `--permission-mode` value set; `--allowedTools`; `--append-system-prompt`;
   `--session-id` (UUID) / `--resume`; `--effort low|medium|high|xhigh|max`; exit 0 on success, non-zero
   on failure, `143` on SIGTERM; piped stdin capped at 10MB. [VERIFIED-LOCAL `claude --help` v2.1.211] +
   [VERIFIED-DOC] https://code.claude.com/docs/en/headless , https://code.claude.com/docs/en/cli-reference
10. **`--bare` explicitly rejected for V1 and the reason recorded as FM8** -- it is the vendor-recommended
    scripting mode but it disables OAuth/keychain credential reading, which would break BYOA-by-subscription.
    [VERIFIED-DOC] https://code.claude.com/docs/en/headless . Without this pass, an executor agent
    following the vendor's own "recommended for scripted calls" note would have silently changed the
    project's credential model.
11. **Commit-attribution mechanism corrected** (§7 I2/I4) -- Claude Code's key is
    `attribution: { commit, pr }` in `settings.json` [VERIFIED-DOC] https://code.claude.com/docs/en/settings .
    A Codex `commit_attribution` key is claimed by third-party blogs but is **[UNVERIFIED]**: it does not
    appear in the official config reference (searched that page for "commit", "attribution",
    "co-author"). Consequently neutrality is enforced by a deterministic git check owned by multi-loopr,
    with provider settings as defence in depth only.
12. **Auth-probe commands and their exact exit/output contracts pinned** (§9 FM1) -- `claude auth status`
    -> exit 0 + JSON with `loggedIn`; `codex login status` -> exit 1 + `Not logged in` when
    unauthenticated. Both [VERIFIED-LOCAL]. The authenticated Codex stdout shape is [UNVERIFIED] because
    this machine is not logged in to Codex, so the predicate keys on exit code only.

### C. Approach validated against literature

13. **Deterministic-over-LLM verification: validated, and the aggregation rule enhanced.** VeriMAP
    (arXiv:2510.17109, §2 read) distinguishes programmatic verification functions that "provide
    deterministic and reproducible guarantees" from LLM verification reserved for open-ended judgment,
    and aggregates with "a strict logical AND strategy, where a subtask is marked as failed if any VF
    fails." **Enhancement applied within the locked architecture:** `ContinuityVerdict` is now specified
    as strict-AND over five named checks (C1--C5) that each return a machine-readable ID on failure,
    rather than a boolean.
14. **Structured, named-variable handoff payloads: validated.** VeriMAP §2.1's Structured I/O + Named
    Variables requirement is the published form of multi-loopr's versioned `HandoffRecord`; cited inline
    at §8.1(2) as support for FM5's guard.
15. **The reviewer isolation rule: validated as a performance mechanism, not only a safety one.**
    VeriMAP §2.2 withholds the global task from executors and reports this "allows smaller models to
    participate effectively." Cited inline at §8.1(4) as the justification for pairing the
    high-volume-low-effort executor tier with a spec-and-diff-only payload.
16. **Structured-only payload recorded as a deliberate divergence from the field.** The protocol taxonomy
    (arXiv:2606.19135, §5 read) finds all nine sampled agent-to-agent protocols use `hybrid` (text +
    structure) payloads with session state. multi-loopr chooses `structured data and artifacts` only and
    `single` schema flexibility, and §8.2 now argues why rather than leaving the divergence unexplained.
17. **Falsification check on sequential handoff: performed, no escalation.** AgentRadio
    (arXiv:2607.28430, **abstract only**) shows asynchronous mid-execution messaging beating staged
    handoffs for *concurrent* agents. Assessed as out of scope for V1's strictly sequential model and
    recorded as an argued V2+ direction in §3.8, not as an open architecture question.
18. **Null finding recorded, not padded** (§8.4) -- no literature found on heterogeneous-vendor coding
    agent handoff, and none on git-ancestry-based continuation verification. The search performed is
    stated. No tangential papers were added to fill the space.

### D. Open questions resolved (seed §8)

19. **Implementation language/stack** -- RESOLVED, §7 I1. See changelog item 1.
20. **Which non-architect archetypes cross-provider-dispatch in V1** -- RESOLVED, §6.3. EXECUTOR only;
    REVIEWER instantiated and dispatched through the same port but provider-parameterised; RESEARCHER
    not instantiated; AUDITOR out.
21. **Exact content/format of the context-relay handoff artifact** -- RESOLVED, §9 FM5 + `PHASE_1_SPEC.md`
    §3. The seed's proposal (spec artifacts + compact structured record + git SHA/diff as ground truth,
    never a raw transcript) survives verification and is adopted, with three modernization-driven
    changes: (a) the record is a **file at a known path written by the agent and validated by
    multi-loopr**, not a provider structured-output payload, because Codex's `--output-schema` has a
    reported silent-failure mode with tools active (openai/codex#15451); (b) it carries a required
    `schema_version` literal; (c) transcript-shaped keys are rejected by a dedicated pre-parse denylist
    so an isolation leak surfaces as an isolation error, not an unknown-key error.

### E. Categories with no change

22. **Locked architectural decision (§4)** -- unchanged. Research corroborated it; nothing falsified it.
23. **Boundary text (§5 prose)** -- unchanged. §5.1 *adds* a mechanised ruleset beneath it; it does not
    weaken or restate the boundary.
24. **Acceptance criteria (§2)** -- unchanged in substance. AC1's measurement was made deterministic; the
    criterion itself was not altered.
25. **Scope out-list (§3.1--3.7)** -- unchanged. §3.8 was added to make an already-implicit sequential
    constraint explicit and testable.

### F. Open architecture questions

**None.** No research finding in this pass falsified or cast serious doubt on a locked architectural
decision. The one candidate (AgentRadio's asynchronous-messaging result, §8.3) was assessed against
V1's strictly sequential scope and does not contradict it. No `## OPEN ARCHITECTURE QUESTIONS` block is
raised and no human decision is pending.

---

## MODERNIZATION CHANGELOG -- 2026-08-18 pass (Phase 6, multi-phase driver)

**Scope of this pass.** PRD modernization + Phase 1 technical blueprinting for the multi-phase driver
feature confirmed via `.claude/loopr-driver/baby_prd.md`/`context.md`/`conformance-ledger.md`. This is a
**second, separate** modernization pass layered on top of the 2026-08-16 pass above (Section A-F, which
is unchanged and not re-litigated); it does not reopen V1's own scope, boundary, or locked architecture.

**Capabilities used:** native web search (WebSearch, two queries: TypeScript exhaustiveness-checking
current guidance; Node.js `fs.appendFile` atomicity/JSONL append-only-log guidance) -- `mcp__arxiv-mcp__
search_papers` (two constrained queries) -- `mcp__paper-search-mcp__search_arxiv` and `search_google_
scholar` -- `mcp__arxiv-mcp__download_paper` + full-text read of the one on-point hit
(arXiv:2606.26924) -- direct local reading of `C:\Users\hp\kaide-loop\src\loopr\dispatch\controller.py`
and `CUSTOMIZATION_PHASE_3_SPEC.md` (the operator-directed prior-art source, §8.5) -- direct local
reading of every file this project's own `.claude/loopr-driver/conformance-ledger.md` names as the
touched surface, plus `COMPREHENSION.md`, `BUILD_COMPLETE.md`, `PHASE_1_SPEC.md`-`PHASE_5_SPEC.md`, and
`docs/modernization_log.md` -- direct local reading of `package.json` to confirm zero dependency drift.

**Capability skipped:** GitHub MCP (read-only dependency-source verification) -- not present in this
environment's tool registry (`ToolSearch` for GitHub repository/file-content tools returned only
arXiv/paper-search/notebook/web-search tools), the identical finding the 2026-08-16 pass already
recorded (`docs/modernization_log.md` §6). Substituted, as before: direct reading of `package.json`
(§below, item 3) is stronger for the one fact this pass needed from it (no new runtime dependency) than
a GitHub source read would have been, and no claim beyond that fact is made from the substitution.

### G. Dependency drift check (Phase 6)

1. **No dependency-version drift.** `package.json` read directly this pass: `dependencies: { "zod":
   "4.4.3" }` only, `devDependencies: { "typescript": "7.0.2", "@types/node": "26.2.0" }` -- byte-identical
   to the pins this PRD's §7 I1 and `docs/modernization_log.md` §2 already recorded on 2026-08-16. The
   driver adds no new runtime dependency (boundary rule B2 unaffected) and no new devDependency.
   [VERIFIED-LOCAL], `package.json` read 2026-08-18.

### H. The V1 non-goal amendment (the one substantive PRD change this pass makes)

2. **§3 item 9 added, then immediately amended.** See §3 above for the full text. Summary: the "one
   `multi-loopr run` invocation per target-build phase, no automated re-dispatch" restriction --
   previously stated only at `PHASE_3_SPEC.md` §9 item 4 and restated by every phase spec since, never
   at the PRD level -- is now stated in this PRD for the first time and amended in the same motion: a new
   Phase 6 driver (`multi-loopr drive`) is layered strictly above the unmodified `runDispatch()`
   mechanism, dispatching it once per target-build phase in a sequential loop instead of requiring manual
   re-invocation between phases. `PHASE_6_SPEC.md` is the forward pointer. This is a revision of a V1
   *usage* restriction, not a reopening of any §4-locked architectural decision or a change to
   `runDispatch`/`runTurnLoop`/the per-phase turn mechanism itself, both of which remain exactly as V1
   shipped them.

### I. Approach validated against literature and prior art (Phase 6)

3. **State-enumeration + fixture-verification approach validated against loopr's own Phase 3
   controller.** `src/loopr/dispatch/controller.py` and `CUSTOMIZATION_PHASE_3_SPEC.md` (kaide-loop repo,
   read directly, not summarized secondhand) establish the precedent this Phase 6 design carries over:
   a total, side-effect-free `decide()` over a closed enumerated state set with a `typing.assert_never`
   totality proof, a separate `check_coherence()` run before it for cross-fact checks `decide()` cannot
   itself classify, and an escalation-by-default guard (G1) that treats an unclassifiable state as a HALT
   signal, never a guess. §8.5 (new, above) records this as the operator-directed prior-art source per
   `.claude/loopr-driver/context.md`'s soft context. `PHASE_6_SPEC.md` §6 carries the same two-function
   split (`checkDriverStartCoherence` / `decideDriverStep`) and the same totality-via-`never` discipline
   into this project's TypeScript idiom, and documents where the target problem's shape genuinely differs
   (§below, item 5) rather than force-fitting an identical structure where it would not honestly apply.
4. **Corroborating literature finding, not the primary source.** arXiv:2606.26924 (Madatha, "A
   Deterministic Control Plane for LLM Coding Agents," §3.3/§4.5 read in full) independently validates
   the same design stance -- a hard-coded, deterministic phase-gating control layer above an LLM agent
   harness that blocks on violation, paired with an append-only hash-chained JSONL transition log -- as
   an actively published 2026 pattern for this problem class, not an idiosyncratic house style. Full
   detail and the reconciled search record (arXiv MCP vs. paper-search MCP, and the tangential hits set
   aside) are in §8.5.
5. **Where this pass genuinely extends past a literal copy of the prior art, logged rather than left
   implicit.** kaide-loop's `check_coherence()` exists because its `DispatchState` carries accumulated
   persisted fields (`build_round`, `consecutive_spec_violating`) that can drift out of sync with live
   disk facts in ways `decide()`'s own match arms cannot express. multi-loopr's driver has no such
   accumulated field -- its classification is a pure function of a small, flat fact tuple (run outcome +
   two artifact-existence booleans) that is already total and fully enumerable inside one `decide()`-
   shaped function, exactly matching `.claude/loopr-driver/baby_prd.md` acceptance criterion 1's own
   literal six-state list. `checkDriverStartCoherence()` is therefore specified in `PHASE_6_SPEC.md` §6
   for a different, genuine purpose -- catching `BUILD_COMPLETE.md` already present *before* the driver's
   very first dispatch in a run, a hazard the six-state post-dispatch enumeration does not cover -- not
   as a mechanical duplication of kaide-loop's own reason for having the function. This distinction is
   spelled out in `PHASE_6_SPEC.md` §6 so a downstream reviewer can verify the reuse was genuine
   engineering judgment, not a superficial structural copy.
6. **TypeScript exhaustiveness-checking guidance confirmed current** (WebSearch, 2026-08-18): a
   `never`-typed exhaustiveness assertion in a switch's default/final arm (`const _exhaustive: never =
   value` or an equivalent `assertNever(value: never): never` helper) remains the standard, current
   pattern for compile-time totality proofs over a closed union in TypeScript, and is `typing.
   assert_never`'s direct analogue. `PHASE_6_SPEC.md` §6/§7 specify this exact pattern for
   `decideDriverStep()`.
7. **Node.js append-only JSONL log behaviour confirmed current** (WebSearch, 2026-08-18): a single
   `fs.appendFile`/`fs.promises.appendFile` call is the correct, sufficient primitive for an append-only,
   one-record-per-line log written by a single process with no concurrent writers -- which the driver's
   dispatch log always is, by construction: `.claude/loopr-driver/baby_prd.md`'s own scope edges confirm
   cross-run parallelism is out of scope, and the driver runs strictly sequentially within one Node
   process per invocation (no new lock primitive is introduced; the existing FM6 run lock, acquired and
   released once per `runDispatch()` call, already prevents any concurrent writer). Multi-writer
   coordination (a queue, a dedicated logging library, or lock-then-append) is a documented consideration
   for genuinely concurrent writers only and is correctly not needed here -- recorded so a future feature
   that *does* introduce concurrency (Feature 2 or 3, per `.claude/loopr-driver/context.md`) does not
   silently inherit this assumption without re-checking it.

### J. Open architecture questions (Phase 6)

**None.** Nothing in this pass's research or codebase reading falsified or cast serious doubt on a
locked architectural decision (§4) or on V1's shipped `runDispatch`/`runTurnLoop` mechanism. The one
genuine design ambiguity this pass surfaced by close reading -- `RunConfig.is_final_phase` is
operator-supplied and never inferred by multi-loopr (`src/domain/run.ts`, `src/dispatch/prompt.ts`'s
`buildArtifactProductionInstructions`), which is in tension with a driver that must decide it per phase
without manual input -- was resolved within Phase 6's own existing scope boundaries (an operator-supplied
target phase count on `DriveConfig`, from which `is_final_phase` is computed deterministically per
dispatch; any divergence between that expectation and the reviewer's actual behaviour surfaces through
the driver's own existing HALT states rather than needing new mechanism) without touching
`runDispatch`/`runTurnLoop`/`RunConfig` itself. This is not an open architecture question because it did
not require overruling a locked decision -- see `PHASE_6_SPEC.md` §3/§6 for the resolution in full. No
`## OPEN ARCHITECTURE QUESTIONS` block is raised and no human decision is pending.

## MODERNIZATION CHANGELOG -- 2026-08-18 pass (Phase 7, role pinning)

**Scope of this pass.** PRD modernization + Phase 7 technical blueprinting for the role-pinning feature
confirmed via `.claude/loopr-role-pinning/baby_prd.md`/`context.md`/`conformance-ledger.md`. This is a
**third, separate** modernization pass layered on top of the 2026-08-16 pass (Section A-F) and the
2026-08-18 Phase 6 pass (Section G-J), neither of which is reopened or re-litigated here. It amends one
existing PRD section (§6.3, via new §6.3a, item K below) and does not touch V1's or Phase 6's own locked
architecture or boundary.

**Capabilities used:** native web search (WebSearch, two queries: TypeScript discriminated-union/`zod`
strict-validation current guidance; `zod` 4.4.3 latest-version confirmation) -- `mcp__arxiv-mcp__
search_papers` (three constrained queries) -- `mcp__paper-search-mcp__search_arxiv` and
`search_google_scholar` -- `mcp__arxiv-mcp__download_paper` + full-text read of the two on-point hits
(arXiv:2404.13076, arXiv:2504.03846) -- direct local reading of every file
`.claude/loopr-role-pinning/conformance-ledger.md` and this spec's own §1 (`PHASE_7_SPEC.md`) name as the
touched surface (`src/domain/run.ts`, `src/domain/roles.ts`, `src/dispatch/plan.ts`,
`src/dispatch/run-loop.ts`, `src/cli/run.ts`, `src/cli/main.ts`, `src/domain/driver.ts`,
`src/dispatch/driver-loop.ts`, `src/domain/errors.ts`, and their existing test files), plus
`COMPREHENSION.md`, `PHASE_1_SPEC.md`-`PHASE_6_SPEC.md`, `BUILD_COMPLETE.md`, `DRIVER_BUILD_COMPLETE.md`
-- direct local reading of `package.json` to confirm zero dependency drift.

**Capability skipped:** GitHub MCP (read-only dependency-source verification) -- not present in this
environment's tool registry, the identical finding both the 2026-08-16 and 2026-08-18 (Phase 6) passes
already recorded. Substituted, as before, by direct reading of `package.json`.

### K. The turn-plan-description amendment (the one substantive PRD change this pass makes)

1. **§6.3a added.** See §6.3a above for the full text. Summary: §6.3's own DECISION described the fixed
   `executor(providers[0])` -> `executor(providers[1])` -> `reviewer` alternation as the resolution
   `planTurnSequence` produces, without stating whether it was the *only* mode `RunConfig` could express.
   It was, until this pass: role pinning is a new, additional, operator-opt-in configuration mode, not a
   replacement for the default. `PHASE_7_SPEC.md` is the forward pointer. This is a revision of a V1
   *usage* restriction (what a `RunConfig`/`DriveConfig` can express), not a reopening of any §4-locked
   architectural decision, and not a change to the three-slot `TurnPlan` shape, the `ProviderAdapter`
   port, or `runDispatch`/`runTurnLoop`'s own mechanism, all of which remain exactly as V1 and Phase 6
   shipped them.

### L. Dependency drift check (Phase 7)

2. **No dependency-version drift.** `package.json` read directly this pass: `dependencies: { "zod":
   "4.4.3" }` only, `devDependencies: { "typescript": "7.0.2", "@types/node": "26.2.0" }` --
   byte-identical to the pins this PRD's §7 I1 and the two prior passes already recorded. [VERIFIED-LOCAL],
   `package.json` read 2026-08-18. [VERIFIED-REGISTRY] WebSearch confirms `zod@4.4.3` remains the current
   published stable version (newreleases.io / npmjs.com, checked 2026-08-18; a `4.5.0-canary` pre-release
   exists but is not adopted). Role pinning adds no new runtime dependency (boundary rule B2 unaffected)
   and no new devDependency.

### M. Approach validated against literature, with a logged complication

3. **Reviewer/executor process isolation is validated, not merely house style, as a safeguard against a
   documented LLM-evaluator bias.** Panickssery, Bowman, and Feng, "LLM Evaluators Recognize and Favor
   Their Own Generations," arXiv:2404.13076 (2024-04-15), https://arxiv.org/abs/2404.13076, read in full,
   establishes a causal (fine-tuning-demonstrated) link between an LLM's self-recognition capability and
   self-preference bias when the same model evaluates its own output. Chen, Wei, Zhu, Feng, and Meng, "Do
   LLM Evaluators Prefer Themselves for a Reason?," arXiv:2504.03846 (2025-04-04),
   https://arxiv.org/abs/2504.03846, read in full, extends this specifically to **code generation** as one
   of its verifiable benchmarks and finds harmful self-preference (favoring an objectively worse response)
   "persists when evaluator models err as generators," with stronger models showing it more, not less, when
   they are wrong. Full detail, the reconciled search record (arXiv MCP vs. paper-search MCP; no
   disagreement found), and a third paper's genuinely complicating finding (self-preference measured as
   weak/absent in a narrower, deterministically-verified revision setting -- Guey and Bougault,
   arXiv:2606.20093, logged rather than omitted, and distinguished from Phase 7's own open-ended reviewer
   payload) are in §8.6.
4. **Assessed: no falsification, no escalation.** Nothing in this literature contradicts §4's locked
   orchestration decision or §6.3's own process-level isolation design (§7 I5); it corroborates the
   existing default ("the reviewer runs on whichever provider did not produce the diff under review",
   §6.3) as addressing a real, measured risk rather than an assumed one, and directly motivates
   `PHASE_7_SPEC.md` §6's `reviewerReviewedOwnWork` guard (§7 there) for the specific new case pinning can
   introduce: an operator-configured pin that forces the reviewer and the diff-writer to be the same
   provider for one turn sequence. Per §4's own escalation rule, this is applied as a documented,
   surfaced-not-silent guard within the existing locked architecture, not treated as grounds to overrule
   it.
5. **Startup-time (not runtime) configuration validation confirmed as this codebase's own existing,
   unmodified convention, not a new pattern this phase invents.** `RunConfig.executor_providers`'s own
   `.refine(([a, b]) => a !== b, ...)` (`src/domain/run.ts`, unchanged by this phase) already rejects an
   invalid provider configuration at `RunConfig.safeParse()` time, before `runDispatch()` is ever called --
   i.e., before any turn is dispatched or the run lock acquired. `PHASE_7_SPEC.md` §3/§6/§7 extends this
   exact mechanism (additional object-level `.refine()` calls on `RunConfig` and `DriveConfig`, named
   RP1-RP4) for role-pin validity, rather than introducing a new validation pathway, a new error class, or
   a runtime/mid-dispatch check. No literature search was needed to ground this choice specifically -- it
   is a direct, verifiable continuation of code already in this repository (`src/domain/relay.ts`'s
   `HandoffRecord.refine(...).refine(...).refine(...)` chain is the same object-level-refinement idiom,
   confirmed by direct reading, §1 above).
6. **TypeScript discriminated-union / `zod` strict-validation guidance confirmed current** (WebSearch,
   2026-08-18): `z.strictObject`/`z.looseObject` remain the current top-level Zod v4 constructors for
   strict-vs.-permissive object parsing, and `z.discriminatedUnion` remains the current, O(1)-dispatch
   pattern for a discriminator-keyed union. **Applied narrowly, not adopted wholesale:** Phase 7's own
   `role_pins` field is a sparse `z.partialRecord(ProviderIdSchema, RolePin)` (mirroring
   `RunConfig.model_overrides`'s own existing, unmodified pattern) rather than a discriminated union --
   the two-provider, two-role shape does not need a discriminator, and reusing the codebase's own existing
   per-provider-sparse-record convention is more consistent with this project's own established idiom than
   introducing a second config-representation pattern for a structurally similar field. `RolePin` itself
   (`z.enum(["executor", "reviewer"])`) is the minimal closed set this confirmation supports.

### N. Open architecture questions (Phase 7)

**None.** Nothing in this pass's research or codebase reading falsified or cast serious doubt on a locked
architectural decision (§4), on V1's shipped `runDispatch`/`runTurnLoop` mechanism, or on Phase 6's own
driver design. The self-preference-bias literature (§8.6, item M above) surfaced a genuine complication
(effect size is context-dependent across the three papers reconciled) but not a falsification of Phase
7's own design, which already treats the risk as "detect and surface loudly," never as "assume it cannot
happen" or "assume it always does" -- both of which would have been the failure modes a stronger or
weaker literature finding could have exposed. No `## OPEN ARCHITECTURE QUESTIONS` block is raised and no
human decision is pending.

## MODERNIZATION CHANGELOG -- 2026-08-18 pass (Phase 8, MCP server)

**Scope of this pass.** PRD modernization + Phase 8 technical blueprinting for the MCP-server feature
confirmed via `.claude/loopr-mcp-server/baby_prd.md`/`context.md`/`conformance-ledger.md`. This is a
**fourth, separate** modernization pass layered on top of the 2026-08-16 pass (Section A-F), the
2026-08-18 Phase 6 pass (Section G-J), and the 2026-08-18 Phase 7 pass (Section K-N), none of which is
reopened or re-litigated here. Unlike the three passes before it, this one makes a substantive amendment
to a mechanised boundary rule (B2, §5.1) rather than only to a usage restriction or a turn-plan
description -- the operator's own confirmed, one-time exception to the zod-only dependency invariant,
recorded here, not re-litigated (§3/§4 of this pass's own governing Step 10 prompt).

**Capabilities used and skipped:** see §8.7 above for the full account (native web search; direct
npm-registry-JSON and unpkg-served `.d.ts`/`.js` reads of the exact pinned `@modelcontextprotocol/sdk@
1.30.0` tarball, substituting for GitHub MCP, which remains absent from this environment's tool registry
-- the identical finding all four passes have now recorded; `mcp__arxiv-mcp__search_papers` and
`mcp__paper-search-mcp__search_arxiv`/`search_google_scholar`, queried and null; full local codebase
reading of the confirmed touched surface). Not repeated verbatim here to avoid duplicating §8.7's own
detail; this section states only the PRD-level changes that detail supports.

### O. The B2 boundary-rule amendment (the one substantive PRD change this pass makes)

1. **§5.1's B2 table row amended.** See §5.1 above for the full amended text. Summary: boundary rule B2
   changes from "any runtime `dependencies` entry in `package.json` outside the allowlist (`zod` only in
   V1)" to "`zod` and `@modelcontextprotocol/sdk`, and no other runtime dependency" -- a deliberate,
   one-time, explicitly operator-confirmed exception (`.claude/loopr-mcp-server/context.md`'s own soft
   context) to the zod-only invariant every phase before this one held unmodified. This is a genuine
   amendment to a **mechanised, code-enforced** rule, not merely a usage restriction stated in PRD prose:
   `src/verify/boundary-rules.ts`'s own B2 description and `src/verify/boundary.ts`'s `scanManifest()`
   allowlist check must both be updated to match (`PHASE_8_SPEC.md` §3/§7), and `multi-loopr doctor
   --boundary` must continue to exit `0` afterward against the new, still-closed, exactly-two-key
   allowlist -- never loosened to "any number of dependencies." §7 I1's own dependency table (above) is
   amended in the same motion, for the same reason §3 item 9 and §6.3a were each amended in their own
   passes: leaving the superseded "the only runtime dependency" text standing unamended while
   `PHASE_8_SPEC.md` and the shipped `package.json` contradict it would be exactly the documentation gap
   this project's own modernization discipline exists to close, not create.
2. **A third runtime dependency is explicitly not authorized by this amendment.** Stated in the amended B2
   text itself (§5.1) and restated here for emphasis: this is a one-time, two-package exception, not a
   loosening of the invariant's spirit. Any future feature proposing a further runtime dependency needs
   its own separate, explicit operator confirmation, the same way this one required one.

### P. Dependency pin and license/transitive-dependency check (Phase 8)

3. **`@modelcontextprotocol/sdk` pinned at `1.30.0`, MIT licensed, verified compatible.** Full detail,
   including the version/package-line correction (the stable `@modelcontextprotocol/sdk` v1.x line versus
   the differently-named, newer v2 `@modelcontextprotocol/server`/`@modelcontextprotocol/client` split),
   the MCP-protocol-version implication (`LATEST_PROTOCOL_VERSION = "2025-11-25"` in the pinned tarball),
   and the verified SDK API shapes `PHASE_8_SPEC.md` §3/§4/§6 build from, are in §8.7 above.
   [VERIFIED-REGISTRY] + [VERIFIED-LOCAL], all citations inline there.
4. **Transitive-dependency finding logged honestly, assessed as non-disqualifying.** `@modelcontextprotocol/
   sdk@1.30.0` carries sixteen of its own direct runtime dependencies (full list, §8.7), which falsifies
   `.claude/loopr-mcp-server/context.md`'s own hopeful framing ("genuinely has no runtime dependency of its
   own") as a literal fact. **Not escalated**, for the three reasons given in full in §8.7: B2's mechanical
   scanner has only ever inspected multi-loopr's own `package.json` top level, never `node_modules`; the
   bulk of the transitive footprint supports SDK capabilities (`server/streamableHttp.js`, OAuth flows)
   `PHASE_8_SPEC.md` never imports; and nothing about the finding is disqualifying in the sense §4 reserves
   for an escalation (license incompatibility, an abandoned package, a security advisory). Written into
   `PHASE_8_SPEC.md` §7 as an explicit failure-mode guard (a `src/mcp/**` file importing the SDK's own
   HTTP-transport subpath, or `express`/`hono`/`cors` directly, is a scope regression this phase forbids)
   rather than left as an unstated assumption.
5. **`zod`'s own version unaffected and compatible.** `package.json` read directly this pass:
   `dependencies: { "zod": "4.4.3" }` only, prior to this pass's own addition -- byte-identical to every
   pass since 2026-08-16. [VERIFIED-LOCAL]. `@modelcontextprotocol/sdk@1.30.0`'s own `peerDependencies`
   names `"zod": "^3.25 || ^4.0"` (non-optional), satisfied cleanly by the existing pin -- no zod version
   bump is required or made by this phase. [VERIFIED-REGISTRY].

### Q. Approach validated against literature -- null finding, and against this codebase's own conventions

6. **Null literature finding, searched for and reported rather than assumed.** No paper addressing this
   phase's actual design question (a thin, logic-free protocol-translation wrapper over an already
   -verified orchestration system) was found. Full search record -- queries run, categories used, result
   counts, and what was found instead (MCP tool-use benchmarking, MCP security, protocol surveys, none
   on-point) -- is in §8.7 above. Consistent with §8.5's own prediction ("MCP server implementation is an
   engineering/API question, not a research question") being confirmed empirically by this pass's own
   required query-first discipline, not skipped to.
7. **Design grounded in this codebase's own existing, unmodified conventions instead.** No literature
   search was needed, or used, to ground `PHASE_8_SPEC.md`'s core design choices, the same reasoning §8.6
   item 5 already applied to Phase 7's startup-validation timing: the `{report, exitCode}`-returning,
   `process.exit`-free shape every `run*Command`/`runDoctor`/`runEvidenceCommand` function already has
   (`src/cli/run.ts`, `src/cli/drive.ts`, `src/cli/doctor.ts`, `src/cli/evidence.ts`, all read directly, §8.7)
   is the exact seam an MCP tool handler calls into; the `mkdtemp`/`rm` temp-directory idiom
   `src/cli/doctor.ts`'s own `lockSmokeTest()` already established is reused, not reinvented, for the two
   tools (`run`, `drive`) whose underlying command function only accepts a config **file path**.

### R. Open architecture questions (Phase 8)

**None.** Nothing in this pass's research or codebase reading falsified or cast serious doubt on the
operator's own confirmed B2 amendment, on any other locked architectural decision (§4), or on any prior
phase's own shipped mechanism (`runDispatch`/`runTurnLoop`, the driver's decision function, role pinning).
The transitive-dependency finding (§8.7, item P above) is a genuine, disclosed complication -- logged
honestly per this project's own established discipline (§8.6's "complication, logged honestly" precedent)
-- but is assessed as a cost of a choice the operator already made deliberately, not a fact that reopens
it. No `## OPEN ARCHITECTURE QUESTIONS` block is raised and no human decision is pending; this pass is
ready to advance to `PHASE_8_SPEC.md`'s own execution.

## MODERNIZATION CHANGELOG -- 2026-08-18 pass (Phase 9, installer bundling)

**Scope of this pass.** PRD modernization + Phase 9 technical blueprinting for the installer-bundling
feature confirmed via `.claude/loopr-installer-bundling/baby_prd.md`/`context.md`/
`conformance-ledger.md`. This is a **fifth, separate** modernization pass layered on top of the
2026-08-16 pass (Section A-F), the Phase 6 pass (Section G-J), the Phase 7 pass (Section K-N), and the
Phase 8 pass (Section O-R) -- none of which is reopened or re-litigated here. Unlike Phase 8, this pass
amends **no** boundary rule and adds **no** runtime dependency. Its substantive PRD changes are: a new
§8.8 research-grounding section, four new failure modes (FM10-FM13), a §5.1 restatement of which
existing rules bind this feature, a §7 I1 note that the dependency list is unchanged, a §10 phase row,
and the explicit supersession of `PHASE_8_SPEC.md` §0's "there is no Phase 9 planned" line.

**Capabilities used and skipped:** see §8.8 above for the full account (native web search and three
primary-source `WebFetch` reads; PyPI registry JSON; extensive direct local execution of the installed
`claude` CLI's real `mcp` surface including a reversible add/duplicate/get/remove probe cycle; direct
reads of the installed Python distributions' own packaging metadata; a structural read of the
operator's own `~/.claude.json` project-key set; `mcp__arxiv-mcp__search_papers` ×3,
`mcp__paper-search-mcp__search_arxiv` ×3, `mcp__paper-search-mcp__search_google_scholar` ×1, and
`mcp__arxiv-mcp__download_paper` + section-level reads of the two on-point hits; full local codebase
reading of the confirmed touched surface). **GitHub MCP remains skipped** -- absent from this
environment's tool registry, the identical finding all five passes have now recorded, with the added
observation that a `github` MCP server *is* registered and connected in this operator's own config yet
still exposes no tools to this session (§8.8.2). Not repeated verbatim here; this section states only
the PRD-level changes that detail supports.

### S. Provider-CLI and third-party environment facts pinned (Phase 9)

1. **The `claude mcp` command surface pinned in full**, dual-verified against the installed binary and
   the vendor's own current docs: `add` (`-s local|user|project`, default `local`;
   `-t stdio|sse|http`, default `stdio`; `--` separator for the launch command), `get`, `list`,
   `remove`, plus the three scopes' exact on-disk storage locations, the 30-second `MCP_TIMEOUT`
   startup default, and the exit-code contracts (`add` -> `0`/`1`-on-duplicate; `get` -> `0`
   configured / `1` absent). Full table with per-fact citations: §8.8.1. [VERIFIED-LOCAL] Claude Code
   `2.1.211` + [VERIFIED-DOC] https://code.claude.com/docs/en/mcp-quickstart . Mirrored into
   `docs/modernization_log.md` §7.
2. **`claude mcp add` does not validate that the recorded command can run** -- a registration naming a
   nonexistent binary succeeds with exit `0`. Confirmed locally *and* stated by the vendor's own docs
   ("The `Added` confirmation means the entry was saved, not that the command runs"). This is now
   modelled as **FM10** (§9) and is the reason `PHASE_9_SPEC.md` requires an independent
   post-registration `claude mcp get` assertion and two distinct success outcomes rather than one.
   [VERIFIED-LOCAL] + [VERIFIED-DOC].
3. **The status glyph is not a machine-readable signal.** `✔`/`✘` degrade to `√`/`×` on legacy Windows
   consoles per the vendor's own note, so every Phase 9 predicate keys on exit code only -- the same
   discipline `parseCodexAuthResult` already applies for exactly this reason. [VERIFIED-DOC].
4. **Provider CLI version drift recorded, correcting a stale PRD fact.** `codex --version` on this
   machine now reports **`codex-cli 0.147.0`**, not the `0.128.0` §7 I1 / §9 FM9 /
   `docs/modernization_log.md` §3 recorded on 2026-08-16 -- the operator's Codex CLI was updated in the
   interim. It remains inside `PROVIDER_VERSION_RANGES`'s `[0.128.0, 1.0.0)` window
   (`src/verify/preflight.ts`, unchanged), so no code change follows; the drift is logged rather than
   silently left stale, which is FM9's own stated purpose. `claude --version` is unchanged at
   `2.1.211`. [VERIFIED-LOCAL], 2026-08-18.
5. **`codex mcp add` exists on the installed Codex CLI** (`codex mcp {list,get,add,remove,login,
   logout}`, [VERIFIED-LOCAL] `codex mcp --help` on `0.147.0`), and the upstream `arxiv-mcp-server`
   README documents `codex mcp add arxiv -- uvx arxiv-mcp-server`. Recorded as a *fact*, deliberately
   **not acted on**: confirmed scope edge 5 defers any vendor mechanism other than Claude Code's to a
   future feature. Logged here so a later phase does not have to rediscover that the surface exists.

### T. Hallucinated / non-portable reference commands corrected (the one real correction of this pass)

6. **The confirmed soft context's own "real, working reference commands" are corrected, not copied.**
   `.claude/loopr-installer-bundling/context.md` offers `py -m arxiv_mcp_server` and
   `py -m paper_search_mcp.server` as the commands the installer should reproduce. Verified against
   primary sources (§8.8.3), reproducing them verbatim would ship a defect: `py` is the **Windows-only**
   Python launcher [VERIFIED-LOCAL `where py` -> `C:\Windows\py.exe`]; `python -m arxiv_mcp_server` is
   **undocumented upstream** (that project documents `uvx arxiv-mcp-server` and no module form)
   [VERIFIED-DOC, its own README]; and `uv`/`uvx` is **not installed on this machine** [VERIFIED-LOCAL],
   which is why the operator's config ended up on the module form at all. Per FM10, a non-portable
   command would still register successfully and fail only later, invisibly. **Resolved inside the
   confirmed scope edges** by a deterministic launcher resolution over probed machine facts
   (`uvx` -> resolved Python interpreter + module -> skip-by-name-with-remediation), whose
   interpretation half is a pure, unit-testable function -- `PHASE_9_SPEC.md` §6.4. Assessed as a
   correction to a supplied implementation detail, **not** an overruling of a locked decision, so it is
   logged here rather than escalated.
7. **Package identities and versions pinned as environment facts, not as multi-loopr pins.** PyPI
   `arxiv-mcp-server` latest `0.6.3` (Apache-2.0, `>=3.11`; `0.4.11` installed here) and
   `paper-search-mcp` latest `0.1.4` (MIT, `>=3.10`; `0.1.3` installed here). `paper-search-mcp`
   declares **no** console script, so its module form is its only non-`uv` invocation
   [VERIFIED-LOCAL, `importlib.metadata`]. [VERIFIED-REGISTRY] `pypi.org/pypi/<pkg>/json`, 2026-08-18.
   Recorded in `docs/modernization_log.md` §7 and deliberately kept **out** of §7 I1's dependency table
   (§7 I1 Phase 9 note) so an observed third-party version is never mistaken for a multi-loopr pin.
8. **The three server names are fixed by this document's own prior text, not chosen freely.** §8.5,
   §8.6, and §8.7 above each cite `mcp__arxiv-mcp__*` / `mcp__paper-search-mcp__*` tool identifiers,
   which derive from the registered server names; registering under upstream's own suggested `arxiv`
   would silently invalidate this project's documented Step 10 procedure. Fixed as `multi-loopr`,
   `arxiv-mcp`, `paper-search-mcp` (§8.8.3), matching the operator's existing working registrations
   [VERIFIED-LOCAL].

### U. New failure modes added (Phase 9)

9. **FM10-FM13 added to §9.** FM10 (registration reported successful while the configured server
   cannot run -- the "gray failure" class, guarded by an independent `claude mcp get` assertion and two
   distinct success outcomes); FM11 (a registration written under a project key the operator's own
   session never reads -- prevented *structurally* by unconditional `-s user`, not defensively); FM12
   (an optional enhancement silently becoming load-bearing -- four enumerated, individually checkable
   prohibitions derived from the operator's own confirmed soft context); FM13 (the availability probe
   becoming a new failure/latency surface -- bounded through the existing `runProcess` wrapper, at most
   once per invocation, never retried, three-state result). FM11's underlying landmine was **verified
   mechanically this pass, not inherited as folklore**: this operator's `~/.claude.json` carries seven
   case-colliding project-key pairs including both casings of `multi-loopr` (§8.8.2, [VERIFIED-LOCAL]).
10. **`-s user` is now a PRD-level requirement with a stated rationale, not an implementation
    preference.** It is prescribed by Claude Code's own troubleshooting docs for this exact symptom, by
    the upstream `arxiv-mcp-server` project's own documented registration command, and by where the
    operator's own already-working registrations actually live -- three independent sources agreeing
    (§8.8.2). A Phase 9 implementation that emits `-s local`, or omits `-s` (whose default *is*
    `local`), is rejected by FM11's own check.

### V. Structural finding that bounds this feature's scope

11. **`--strict-mcp-config` means the two optional servers can never reach multi-loopr's own dispatch
    path -- and must not be given a way to.** `src/adapters/claude-code.ts`'s `buildInvocation` emits
    `--strict-mcp-config` unconditionally in every branch (part of the FM8 no-`--bare` determinism
    decision), so a dispatched executor/reviewer turn loads none of the operator's MCP servers. The
    genuine consumer of `arxiv-mcp`/`paper-search-mcp` is the operator's own architect session --
    exactly where §6.3 already places the RESEARCHER/PLANNER role ("not instantiated in V1; Step 10 is
    run by the operator's architect session"). This is a consistency finding, not a contradiction, and
    §8.8.4 records it so the executing agent does not "helpfully" wire the optional servers into
    `buildInvocation`/`runDispatch` and regress FM8 while believing it is implementing this feature.
    `PHASE_9_SPEC.md` §9 makes that an explicit non-goal.

### W. Approach validated against literature -- two on-point citations and one honest null

12. **The verify-behaviourally-not-by-success-code design is validated by published MCP fault
    research.** Owotogbe et al., "A Taxonomy of Runtime Faults in Model Context Protocol Servers,"
    arXiv:2606.05339 (2026-06-03), https://arxiv.org/abs/2606.05339 -- §V-D, §V-K, §V-L and §VI read at
    section level, not abstract-only. Its `Configuration Handling` subcategory is exactly the class this
    pass verified locally ("configuration parameters that are accepted but not enforced at runtime,
    leading to unintended default behavior"; a worked example of a flag "silently ignored"; confirmed by
    33% of 55 surveyed MCP developers), and §VI generalises it: success responses "despite incorrect
    behavior... mirrors the gray failure phenomenon," so "detection strategies based solely on crashes
    or explicit errors [are] insufficient" and "correctness must therefore be asserted at the behavioral
    level." **Enhancement applied within the locked architecture:** FM10's guard is specified as an
    independent post-registration behavioural assertion with `registered-and-verified` and
    `registration-command-succeeded-but-unverified` as *distinct* reported outcomes, rather than a
    single boolean derived from `claude mcp add`'s exit code. Full detail: §8.8.5.
13. **Two confirmed scope edges are corroborated as ecosystem convention, not house style.** Majeed,
    Mahmoud, Nadi, "An Empirical Study of Model Context Protocol Applications," arXiv:2607.25635
    (2026-07-28), https://arxiv.org/abs/2607.25635 -- §I and §V-D/Table IV read at section level.
    (a) "unlike traditional dependencies resolved through package managers, developers integrating MCP
    servers face no conventions for configuration... MCP has no equivalent layer" -- i.e. scope edge 4's
    "use the provider CLI's own registration surface, not a new library" is the ecosystem's only real
    mechanism, not a workaround around a better one. (b) 77.2% of the 1,723 studied MCPApps use
    configured-in-advance enable/disable control checked silently at use time, versus 37.2% using a
    blocking approval gate -- the field's dominant pattern is exactly scope edge 6's non-interactive
    configure-once command plus a silent-unless-absent runtime check. Surfaced independently by both the
    arXiv MCP and the paper-search MCP with no disagreement.
14. **Null literature finding, genuinely searched rather than assumed.** No paper was found on
    install-by-default-but-never-required optional components, or on per-component failure isolation in
    a multi-component setup command. Two constrained arXiv-MCP queries (12 and 10 results) and two
    paper-search-MCP queries (both empty) returned LLM-agent environment-setup benchmarks, install-time
    supply-chain security, and developer-experience surveys -- none on-point, none read past the
    abstract, none cited. One thematically adjacent paper (arXiv:2404.14637, novice developers
    installing OSS tools) was explicitly **assessed and set aside rather than stretched**, per §2's own
    anti-padding discipline. Full search record: §8.8.5.
15. **Design otherwise grounded in this codebase's own existing conventions, as in Phases 7 and 8.**
    No literature was needed for: the `{report, exitCode}`-returning, `process.exit`-free command shape
    every `run*Command` already has; `runProcess` as the single sanctioned child-process wrapper with a
    mandatory `timeoutMs` and closed stdin; the three-state probe result mirroring `AuthProbeState`; the
    pure-`parse*`-function test seam from `src/verify/preflight.ts`; and `z.strictObject` throughout.
    Each is a direct, verifiable continuation of code already in this repository, confirmed by direct
    reading this pass.

### X. Open architecture questions (Phase 9)

**None.** Nothing in this pass's research or codebase reading falsified or cast serious doubt on §4's
locked orchestration decision, §5's hard boundary, the B2 allowlist Phase 8 left in place, or any prior
phase's shipped mechanism. The two genuine complications this pass surfaced are both resolved inside the
confirmed scope edges and logged rather than escalated: the confirmed soft context's own reference
commands being non-portable and partly undocumented (§8.8.3, item T6 -- an implementation detail
supplied as context, not a locked decision, corrected per §4's "correct hallucinated or outdated syntax"
instruction), and `--strict-mcp-config` meaning the bundled servers cannot reach multi-loopr's own
dispatch path (§8.8.4, item V11 -- which turns out to *agree* with §6.3's existing statement of where the
research role lives, and so bounds the feature rather than contradicting it). No `## OPEN ARCHITECTURE
QUESTIONS` block is raised and no human decision is pending; this pass is ready to advance to
`PHASE_9_SPEC.md`'s own execution.

---

## MODERNIZATION CHANGELOG -- 2026-09-06 pass (Phase 10, persistent chat log)

**Scope of this pass.** PRD modernization + Phase 10 technical blueprinting for the persistent
chat-log feature confirmed via `.claude/loopr-chat-log/baby_prd.md`/`context.md`/
`conformance-ledger.md`. This is a **sixth, separate** modernization pass layered on top of the
2026-08-16 pass (Sections A-F), the Phase 6 pass (G-J), the Phase 7 pass (K-N), the Phase 8 pass
(O-R), and the Phase 9 pass (S-X) -- none of which is reopened or re-litigated here. Like Phases 6, 7
and 9, and unlike Phase 8, this pass amends **no** boundary rule and adds **no** runtime dependency.
Its substantive PRD changes are: a new §6.5 isolation-rule clarification, two new universal
invariants (I6, I7), a new §8.9 research-grounding section, five new failure modes (FM14-FM18), a
§5.1 restatement of which existing rules bind this feature, a §7 I1 note that the dependency list is
unchanged, and a §10 phase row plus its sixth-series paragraph.

**Capabilities used and skipped:** see §8.9.1 above for the full account, which is not repeated
verbatim here. In one line: native web search plus four primary-source `WebFetch` reads, extensive
direct local execution (real `git` ignore probes and two real Node `SIGKILL`-during-append crash
probes), and full local reading of the confirmed touched surface -- **with both literature MCPs
BROKEN this pass** (arXiv MCP: TLS `CERTIFICATE_VERIFY_FAILED`, twice; paper-search MCP
`search_arxiv`: proxy `RemoteDisconnected`, twice; `search_google_scholar`: empty, as in every prior
pass) and **GitHub MCP unusable for the sixth consecutive pass** (this time reporting
`CONNECTION_CLOSED` rather than being absent). The literature arm therefore ran on web search plus
direct arXiv `WebFetch`, which is weaker in recall than the MCPs and is stated as such at every null
claim below.

### Y. Current reality pinned (Phase 10)

1. **`fsPromises.appendFile` pinned against the current Node v24 API docs**, not from memory:
   signature `fsPromises.appendFile(path, data[, options])`, `options.encoding` default `'utf8'`,
   `options.flag` default `'a'`, "creating the file if it does not yet exist". [VERIFIED-DOC]
   https://nodejs.org/docs/latest-v24.x/api/fs.html#fspromisesappendfilepath-data-options . Mirrored
   into `docs/modernization_log.md` §8. No new dependency pin, because this feature adds none.
2. **The real precedent named as this project's own, per the §2 brief's explicit instruction.** The
   most relevant reference implementation for durable appended logging here is not an external
   library but `appendDriverLog()` (`src/dispatch/driver-loop.ts`, Phase 6, shipped):
   `mkdir(dirname, {recursive:true})` then `appendFile(path, JSON.stringify(entry) + "\n", "utf8")`,
   one JSON object per line, sole-writer by construction. `PHASE_10_SPEC.md` reuses that shape
   deliberately rather than establishing a second logging convention in the same codebase.
   [VERIFIED-LOCAL] direct read, 2026-09-06.
3. **Crash-consistency of that mechanism measured, not assumed.** Two real Node v24
   `SIGKILL`-during-append probes on this machine: 11/11 lines intact and individually valid JSON in
   the small-entry case; 2 complete 5 MB lines, 0 torn, in the large-entry case. [VERIFIED-LOCAL],
   §8.9.4 item 3. The honest bound is recorded with the result: this is durability against **process**
   death, not against OS crash or power loss (no `fsync`), and the format's contract is stated
   accordingly as "every line except possibly a final partial line is a complete JSON object".
4. **The ignore mechanism verified end to end against real `git` 2.54.0.windows.1**, including the
   non-obvious part -- that a directory-local `.gitignore` containing `*` ignores **itself** as well
   as everything beside it, so no root-`.gitignore` edit and no `!.gitignore` negation is needed:
   `git status --porcelain -uall` clean, `git check-ignore -v` exit `0` for both the log and the
   ignore file, `git add -A` staging nothing, and deleting that one file immediately making the log
   appear as untracked. [VERIFIED-LOCAL], §8.9.4 item 4. This is the whole override mechanism,
   measured rather than designed on paper.
5. **Provider-CLI facts: NOT re-probed this pass, and therefore NOT re-pinned.** This feature
   persists data the existing, unmodified shell-out mechanism already produces and introduces no new
   call path to any provider (boundary B3 unchanged), so no `claude`/`codex` flag, version, or
   auth-probe fact is load-bearing for it. §7 I1's and `docs/modernization_log.md` §3-§4's existing
   pins are carried forward untouched. Stated explicitly so a reader does not mistake silence for
   re-verification -- `docs/modernization_log.md` §3's existing `[UNVERIFIED]`-for-`0.147.0` caveat on
   the `codex exec` facts still stands, unchanged and unaddressed by this pass.

### Z. Hallucinated or outdated syntax/config corrected

**None found for this feature's own surface, and this is a genuine null rather than an unexamined
one.** The confirmed interrogation supplied no reference commands, no library suggestions, and no API
shapes for this pass to check (unlike Phase 9's `py -m ...` commands, item T6). The one API this
feature depends on -- `fsPromises.appendFile` -- was verified against current vendor docs rather than
assumed (item Y1), and matched. The single correction-shaped finding this pass made is a
*documentation* correction, not a syntax one: this PRD, five phase specs, and `src/domain/relay.ts`'s
own error text all cite "PRD §6.4" for the isolation rule, and **no numbered subsection §6.4 exists**
-- the citation points at §6's archetype-4 ISOLATION RULE bullet. The new clarification is therefore
numbered **§6.5**, deliberately, so that not one existing "§6.4" citation changes meaning. Logged
rather than silently renumbered, the same treatment §3 item 9's provenance note already received.

### AA. The isolation-rule clarification (the one substantive semantic change this pass makes)

6. **New §6.5: the isolation rule constrains what CROSSES between turns, not what multi-loopr may
   persist for its operator.** This is the change most likely to be misread as a weakening, so it is
   stated as sharply as possible: `assertNoTranscriptFields`, `FORBIDDEN_RELAY_KEY_PATTERN`, FM2, I5,
   and the reviewer's payload-assembly rule are **not modified, relaxed, extended, or bypassed** by
   this feature, and no chat-log entry is ever passed to `parseHandoffRecord()`. What §6.5 adds is
   the explicit statement that a *write-only, human-facing sink* is a different object from the
   *relay*, plus three mechanical guarantees a reviewer can check by grep rather than by reasoning
   (no reader export; no importer in the four relay-adjacent modules; the `transcript`-key tripwire).
7. **The `transcript` key is an applied enhancement, not incidental naming.** Nesting the entry's
   free-text payload under a top-level key that *matches* the existing relay denylist converts I5
   from a rule a future author must remember into a guard that fires by itself: any future merge of a
   chat-log entry into a relay payload throws `IsolationLeakError` (exit `5`) before schema parsing.
   Cost: zero. This is the pass's clearest instance of §4's "improves on the method WITHIN the locked
   architecture".

### AB. New invariants and failure modes (Phase 10)

8. **I6 and I7 added to §7.** I6 (observability is never a new failure surface -- a logging failure
   must never abort, retry, reorder, corrupt, or change the exit code of the run it logs, and is
   surfaced through the already-non-fatal `warnings` channel, never `problems`, never an exit code --
   the same channel discipline FM12(b) established). I7 (verbatim means verbatim, **with its scope
   stated exactly**: this feature writes precisely the bytes multi-loopr already holds, and does
   **not** license widening the two pre-existing, self-marking caps in `src/util/exec.ts` and
   `src/dispatch/prompt.ts`).
9. **FM14-FM18 added to §9.** FM14 (a logging failure aborting or corrupting the run it logs);
   FM15 (the turns most worth studying being exactly the ones an obvious implementation silently
   drops -- grounded in three *named, real* code paths in `src/dispatch/`, including
   `runTurnLoop`'s `resetHard` of a rejected attempt, after which that attempt's exchange exists
   nowhere else at all); FM16 (the log becoming a path back into a turn's own input, prevented by
   three independent mechanisms); FM17 (the disclosed verbatim-vs-credential-exposure tension and its
   resolution -- see AC below); FM18 (the log silently becoming non-verbatim, in **both** directions:
   trimming, and over-reaching by widening upstream caps in the name of verbatim-ness).
10. **I7 and FM18(b) exist because of a finding this pass made by reading the code rather than the
    brief.** "Verbatim, never truncated" is not literally achievable as an absolute: `runProcess`
    already caps captured stdout/stderr at 10,000,000 bytes and `truncateDiff` already caps the
    reviewer's diff at 20,000 characters, both shipped since Phases 1 and 3 and both inserting their
    own in-band marker. Left unstated, an executing agent could plausibly "comply" with the
    no-truncation invariant by raising those caps -- changing what providers are actually sent, and
    how much memory a run holds, while believing it was implementing this feature. Bounding the
    invariant explicitly is what prevents that. [VERIFIED-LOCAL] direct read of `src/util/exec.ts`
    and `src/dispatch/prompt.ts`, 2026-09-06.

### AC. The verbatim-capture-vs-credential-exposure tension, resolved explicitly and disclosed

11. **Resolved as: never alter the content; control its publication.** Recorded in full as §9 FM17,
    and summarised here because the §3 brief required this pass to resolve it rather than silently
    pick a side. Layer 1 (primary, load-bearing): the log is **ignored by default** by a
    directory-local `.gitignore`, making a chat log non-committable until the operator deliberately
    overrides it -- a publication control that costs **zero bytes of fidelity**, which is why it, and
    not redaction, is the control relied upon. Layer 2 (secondary, advisory): each entry's payload is
    scanned with this project's own existing `CREDENTIAL_LOOKING_PATTERN`
    (`/(sk-|ghp_|xoxb-)[A-Za-z0-9_-]+/`, already in `src/cli/doctor.ts` and
    `src/adapters/conformance.ts` -- reused, not reinvented); a hit sets a boolean flag on the entry
    and raises a run-level `warnings` line, and **changes not one byte of the payload**. Layer 3: the
    override's doc comment, the README, and the warning text all state plainly that multi-loopr does
    not claim the log is safe to commit.
12. **Both horns are honoured, and the residual risk is stated rather than buried.** Confirmed scope
    edge 1 ("no summarization or truncation... ever") is honoured absolutely -- there is no
    redaction, masking, or elision anywhere in this design. The risk is not ignored either: it is
    detected, flagged, warned about, and structurally kept out of git by default.
    `CREDENTIAL_LOOKING_PATTERN` recognises three token shapes and **will miss others**, so layer 2
    is explicitly advisory and explicitly not a safety guarantee. Four alternatives are recorded as
    considered-and-rejected so they are not silently retried later: redaction, relocating the log
    outside the target repo, encryption, and refusing to run on detection.
13. **The risk is grounded in a primary source, and its harm model is read precisely rather than
    borrowed wholesale.** arXiv:2604.03070v2 (§8.9.3, read at abstract and findings level) measures
    stdout as the dominant credential-leakage channel (75.8% of studied skills) -- which makes this
    risk empirical rather than speculative, since the chat log's payload *is*
    `RawInvocationResult.stdout`. But that paper's measured harm is credentials being "captured **and
    injected into the LLM context**", and its own prescribed mitigation targets the moment content
    "enters the LLM's conversational memory". **That harm is structurally impossible here** -- the
    relay carries no raw text, and §6.5 makes the chat log write-only with no reader in `src/**` --
    so the paper's own mitigation target is already satisfied by architecture, and what remains is
    the narrower on-disk publication risk that layer 1 addresses. Distinguishing the two is what
    stopped this pass from importing a redaction mitigation that would have violated confirmed scope
    while solving a problem multi-loopr does not have.

### AD. Approach validated against literature -- two on-point citations, and honest nulls

14. **Verbatim agent-log capture is a studied practice with a documented failure mode -- a real
    finding, not the null result this feature's "it's just logging infrastructure" framing predicted.**
    arXiv:2602.23701 (2026-02-27, abstract + Introduction + Method §4.1.2 + Appendix E read via HTML
    full text): flat-sequence treatment of execution logs "fails to disentangle the intricate causal
    links inherent to MAS", and without structural parsing "the implicit dependencies and causal
    links are submerged in this verbose text." **Enhancement applied within the locked architecture:**
    the log is specified as structured JSONL with agent identity, step index and chronological order
    as first-class fields carrying the verbatim payload, rather than as a prose transcript -- exactly
    the structure that paper's own reconstruction depends on. Cited **only** for that capture-format
    finding; its actual contribution is a failure-attribution technique, which is confirmed scope
    edge 3 and is explicitly not adopted.
15. **A second on-point citation produced a concrete, cheap field addition.** arXiv:2606.06324
    (2026-06-04, abstract read): HarnessFix "aligns runtime steps with the harness artifacts that
    shape their behavior" -- and independently corroborates that diagnosing flaws in *the harness*
    from its own traces is a real research activity, which is verbatim the operator's stated purpose
    ("that history as the real input to improving the tool itself"). **Enhancement applied:** every
    entry carries the turn's own `spec_ref` path **and** SHA-256 plus the `baby_prd`/`context` paths
    -- data multi-loopr already holds in `TurnRequest` and would otherwise have discarded -- so a
    later reader can align any recorded exchange with the exact spec bytes that produced it.
16. **Honest nulls, searched and reported as null.** Nothing was found on gitignore-by-default-with-
    override for locally-persisted development artifacts, on log-publication controls in agent
    harnesses, or on any result falsifying append-only JSONL for this use case. Because both
    literature MCPs were down (§8.9.1), these nulls rest on native web search, which has weaker
    recall than an arXiv API query -- they are therefore stated as "not found by these searches",
    never as "does not exist". No paper was stretched to fill either gap.

### AE. Open architecture questions (Phase 10)

**None.** Nothing in this pass's research or codebase reading falsified or cast serious doubt on §4's
locked orchestration decision, §5's hard boundary, the B2 allowlist, §6.4's isolation rule, or any
prior phase's shipped mechanism. The one genuine design tension -- verbatim capture versus credential
exposure -- was **resolved inside the confirmed scope edges and disclosed in full** (§9 FM17, item
AC11-13) rather than escalated, because both horns were already settled by confirmed scope and what
remained was choosing a control that respects both; and the one genuine documentation defect found
(the dangling "§6.4" citation) was corrected by *addition* rather than renumbering (item Z). Two
capability outages are logged as facts about this pass, not as escalations: both literature MCPs and
GitHub MCP were unusable, and the affected verifications were carried out by stronger local means
(running the real `git` and the real Node runtime) or, for the literature arm, by an explicitly
weaker-recall substitute that is named as such. No `## OPEN ARCHITECTURE QUESTIONS` block is raised
and no human decision is pending; this pass is ready to advance to `PHASE_10_SPEC.md`'s own
execution.

---

## MODERNIZATION CHANGELOG -- 2026-09-07 pass (Phase 11, Antigravity CLI as a third provider)

**Pass date:** 2026-09-07. **Capabilities used:** native web search (`WebSearch`/`WebFetch`) against
Google's own Antigravity documentation and the CLI's public GitHub repository; **direct local
execution of the real `agy` binary on this machine** (`agy --version`, `agy --help`, `agy models`,
`agy changelog`) plus the other two provider CLIs and the toolchain; direct local reading of the
operator's own `~/.gemini/antigravity-cli/settings.json` and environment. **Capabilities skipped, with
reasons:** the arXiv MCP and the paper-search MCP were both unusable (environment-wide TLS
interception -- `[SSL: CERTIFICATE_VERIFY_FAILED] ... self-signed certificate in certificate chain` --
plus a dead local proxy on `127.0.0.1:18765`; `search_google_scholar` failed *silently*, returning an
empty set even for a broad control query), and GitHub MCP reported `CONNECTION_CLOSED` for this
session. The literature arm therefore ran on native web search with direct reading of the papers' own
HTML, and the two GitHub-sourced facts below are marked as fetched from the public web rather than
read through the API. **One verification was attempted and blocked:** a live `agy -p` smoke test under
a piped, non-TTY stdout was refused by this session's own permission classifier; it is carried forward
as a blocking Phase 11 acceptance criterion (Â§8.10.3, Â§9 FM20) rather than assumed. Full capability
table: Â§8.10.1.

**Scope of this pass.** It modernises the PRD for one new feature -- recognising Google's Antigravity
CLI as a third provider identity -- and produces `PHASE_11_SPEC.md`. It re-verified every
Antigravity-specific fact from scratch against the current binary and docs rather than relying on
internal weights, as the customized Step 10 prompt for this project explicitly requires for a
brand-new product.

### AF. Current reality pinned (Phase 11)

1. **Antigravity CLI is real, is installed on this machine, and its binary is `agy`.**
   [VERIFIED-LOCAL] `agy --version` -> `1.1.20`; resolves at
   `C:\Users\hp\AppData\Local\agy\bin\agy.exe`. Distribution is a Go-compiled standalone binary via
   Google's own installer script, **not npm** -- so there is no package to pin and no
   `dependencies` entry to add [VERIFIED-DOC] https://antigravity.google/docs/cli/install/ .
2. **Latest released version is `1.1.27` (2026-09-05).** [VERIFIED-DOC, fetched from the public web
   because GitHub MCP was down] https://github.com/google-antigravity/antigravity-cli/releases .
   The installed `1.1.20` is behind latest but inside the range this pass pins, which is the same
   posture Â§9 FM9 already established for the other two CLIs.
3. **Full flag and subcommand surface pinned from the installed binary's own `--help`**, not from
   docs -- 24 flags and 13 subcommands, reproduced in Â§8.10.2. Per
   `docs/modernization_log.md` Â§1's standing rule, any value absent from the installed binary's own
   help is treated as unavailable.
4. **Version range for the new provider: `[1.1.20, 2.0.0)`.** The floor is not arbitrary and is not
   merely "what is installed here": `1.1.13` introduced the `GEMINI_API_KEY` headless mode this
   project's acceptance criterion 3 requires, `1.1.15` introduced the `--input-format stream-json`
   stdin path the adapter drives, `1.1.18` fixed print mode reporting a dropped agent-state stream as
   a clean success, and `1.1.20` fixed print mode treating benign tool errors and permission denials
   as fatal. Every one of those is load-bearing for this adapter, so the floor is the highest of them.
   [VERIFIED-LOCAL] `agy changelog` for 1.1.13/1.1.15/1.1.18; [VERIFIED-DOC, public web] the releases
   page for 1.1.20.
5. **The headless, no-sign-in auth mode exists and is first-class** -- `"modelProvider": "gemini"` in
   `~/.gemini/antigravity-cli/settings.json` **plus** `GEMINI_API_KEY` in the environment, both
   required together; `GOOGLE_GEMINI_BASE_URL` optionally overrides the endpoint.
   [VERIFIED-LOCAL] `agy changelog` -> 1.1.13 entry, quoted verbatim in Â§8.10.2;
   [VERIFIED-DOC] https://antigravity.google/docs/cli/install/ .
   **This settles acceptance criterion 3 affirmatively:** Antigravity is not an OAuth-only provider
   and does not fail boundary rule B6 the way one would.
6. **On this machine, that mode is not configured** -- no `modelProvider` key in the local
   `settings.json`, `GEMINI_API_KEY` unset. [VERIFIED-LOCAL], 2026-09-07. Configuring it is the
   operator's action; multi-loopr observes and reports, never establishes (B6).
7. **Real model slugs pinned** for the sole purpose of extending boundary rule B7's pattern:
   `gemini-3.8-flash-{high,medium,low}`, `gemini-3.7-flash-*`, `gemini-3.6-flash-*`,
   `gemini-3.1-pro-{high,low}`, `claude-sonnet-4-6`, `claude-opus-4-6-thinking`, `gpt-oss-120b-medium`
   [VERIFIED-LOCAL] `agy models`. Noted without alarm: two of those slugs are Anthropic models served
   through Antigravity, and B7's existing `claude-(opus|sonnet|haiku|fable)` clause already catches
   them. An operator naming one in `model_overrides` is legal -- that field is operator-supplied
   *data*, "the only place a concrete model name may appear at runtime, and it is operator-supplied
   data, never source" (`src/domain/run.ts`).
8. **Toolchain and runtime dependencies re-checked and UNCHANGED.** `zod@4.4.3` and
   `@modelcontextprotocol/sdk@1.30.0` remain the only two runtime dependencies; boundary rule B2's
   allowlist is untouched and Phase 11 is not authorized to add a third. [VERIFIED-LOCAL]
   `package.json` read 2026-09-07. Node `v24.15.0`, TypeScript `7.0.2`, `@types/node` `26.2.0`
   [VERIFIED-LOCAL]. `claude` `2.1.211` and `codex-cli` `0.147.0` re-confirmed [VERIFIED-LOCAL];
   both remain inside their pinned ranges, so FM9 reports no drift this pass.

### AG. Hallucinated or outdated syntax/config corrected

1. **Third-party guides contradict the vendor's own docs about `--output-format json`, and the
   binary settles it.** At least one widely-linked guide asserts that "`agy -p` returns plain text --
   there is no `--output-format json` and no result envelope." That is **wrong**: the installed
   binary's own help lists `--output-format  Output format for print mode (text, json, stream-json)
   (default text)` [VERIFIED-LOCAL]. Recorded because the wrong claim is prominent in search results
   and an implementer who reads it will build the wrong adapter.
2. **`agy models --output-format json` does not work on the pinned version, despite a changelog entry
   saying it should.** `1.1.12`'s notes state that machine-readable output was added to the `models`
   and `agents` subcommands via an `--output-format` flag; on the installed `1.1.20`,
   `agy models --output-format json` fails with `Error: flags provided but not defined:
   -output-format`, and `agy models --help` lists only `-h`/`--help` [VERIFIED-LOCAL]. Phase 11
   therefore **does not** use that subcommand for anything, and this is logged as fresh evidence for
   `docs/modernization_log.md` Â§1's rule that the installed binary's own help outranks any document,
   including the vendor's own changelog.
3. **The embedded changelog lags the binary.** `agy --version` reports `1.1.20` while `agy changelog`
   on the same binary begins its listing at `1.1.19` [VERIFIED-LOCAL]. An FM9-class drift
   observation; the 1.1.20 entry was therefore sourced from the public releases page and is marked as
   such rather than presented as local evidence.
4. **No PRD text was corrected for a wrong API shape**, because no prior PRD text described
   Antigravity at all -- this is the first pass to mention it. The corrections above are to
   *third-party and vendor-secondary* sources this pass consulted, recorded so the next reader does
   not re-derive them.

### AH. The arity-2 assumptions widening the enum would have silently broken

This is the substantive structural finding of the pass, and it is the honest answer to the watch-out
the confirmed soft context raised about this project's public "adapter count, not an architectural
ceiling" framing. Found by reading the shipped code, not by reasoning about it. **Each of these is a
real, current defect the moment `PROVIDER_IDS` gains a third member; none is hypothetical.**

1. **`planTurnSequence`'s executor pool collapses to a single provider.** `src/dispatch/plan.ts`
   computes `executorPool = PROVIDER_IDS.filter(p => !isPinned(config, p, "reviewer"))` and then
   branches `executorPool.length === 2 ? [firstExecutor, secondExecutor] : [executorPool[0],
   executorPool[0]]`. With three providers and **no role pins at all** -- the ordinary default
   configuration -- the pool has length 3, the equality fails, and both executor slots collapse onto
   `PROVIDER_IDS[0]` (`"claude-code"`). **Every existing two-provider run would silently stop being a
   cross-provider handoff**, which is acceptance criterion 1 of the entire project, and would still
   report success. This is the single worst defect this pass found.
2. **`otherProviderId` stops meaning "the other one".** Same file: `PROVIDER_IDS.find(p => p !== id)`
   returns the *first* non-matching member of a three-member enum, which is an arbitrary provider
   rather than the run's other one. Its own doc comment already says "Total over `PROVIDER_IDS`
   (**exactly two members**)" -- the assumption was documented, just not enforced.
3. **RP1/RP2/RP4 stop protecting the run.** `src/domain/run.ts` and `src/domain/driver.ts` both
   express these as `PROVIDER_IDS.some(...)`/`PROVIDER_IDS.every(...)`. With three members, "not
   every provider is pinned to reviewer" becomes satisfiable by a provider that is not in
   `executor_providers` at all, so a config that genuinely leaves the run with no eligible executor
   now **passes** validation.
4. **`assertAdapterConformance` silently checks the wrong effort-value set.**
   `src/adapters/conformance.ts` has `adapter.id === "claude-code" ? CLAUDE_EFFORT_VALUES :
   CODEX_EFFORT_VALUES`. A third adapter falls into the `else`, and because `"low"` and `"high"` are
   members of *both* Codex's and Antigravity's value sets, **the conformance test would pass while
   checking the wrong contract** -- the worst kind of green test.
5. **`runPreflight`'s `ok` regresses every existing operator.** `src/verify/preflight.ts` loops over
   `PROVIDER_IDS` and requires every provider to have zero problems. Adding a third makes
   `multi-loopr doctor` report NOT OK, and `runDispatch` fail with `ExitCode.PREFLIGHT_FAILED`, for
   every operator who has only two provider CLIs installed. See Â§9 FM21.
6. **Three binary provider ternaries in `src/verify/preflight.ts`** (`notFoundRemediation`,
   `authRemediation`, `indeterminateAuthRemediation`, plus `checkProviderAuth`'s `if`/`else`) would
   route Antigravity into the Codex branch and tell the operator to check the wrong CLI.

**What is NOT broken, verified rather than assumed** -- and it is the larger part: `ProviderAdapter`,
`Invocation`, `PreflightReport`, `TurnRequest`, `RawInvocationResult`, `TurnOutcome`,
`HandoffRecord`, `ChatLogEntry`, `DriverLogEntry`, the relay, the continuity verifier, the chat log,
the MCP tool schemas, and `src/dispatch/prompt.ts`'s rendering of legal `provider` values all read
`ProviderIdSchema`/`PROVIDER_IDS` dynamically and widen correctly with no change. `ADAPTER_REGISTRY`,
`PROVIDER_COMMAND` and `PROVIDER_VERSION_RANGES` are total `Record<ProviderId, ...>` types, so `tsc
--noEmit` -- not a human -- catches a missing third entry. `src/dispatch/acceptance.ts`'s AC1
re-derivation compares `first.provider === second.provider` structurally and is already
arity-independent.

**The resolution is a correction, not a generalization.** Every fix above makes the code read *this
run's own two providers* instead of the global enum; none of them adds N-provider support, which the
confirmed boundary places out of scope. Two new refinements (RP5: `reviewer_provider`, when non-null,
must be a member of `executor_providers`; RP6: every `role_pins` key must be a member of
`executor_providers`) make the two-active-provider cap explicit at parse time. Both are vacuously true
for every config that is valid today, so no shipped configuration changes meaning. Recorded as PRD
Â§6.6 and invariant Â§7 I8; specified in `PHASE_11_SPEC.md` Â§3 and Â§6.

### AI. New invariant and new failure modes (Phase 11)

1. **Â§7 I8 -- "Run arity is read from the run, never from the enum."** New. Generalises the finding
   above into a rule about *the next* provider, not just this one, with three mechanically checkable
   bullets: adding an enum member must not change the behaviour of any run that does not name it;
   every provider-keyed table must be a total `Record<ProviderId, ...>` so the type checker is the
   guard; and a provider being unusable on this machine is not by itself a build failure.
2. **Â§6.6 added** -- "a provider *identity* is not a provider *slot*", including the honesty note
   about the public "adapter count, not an architectural ceiling" framing, written to under-report
   nothing.
3. **FM19-FM24 added to Â§9.** FM19 (the Gemini API key turning multi-loopr into an LLM client --
   prevented structurally by B3/B4 plus a presence-test-only rule for the env var); FM20 (a headless
   turn producing nothing and reporting success -- the `agy` non-TTY empty-stdout class, converted
   into a blocking acceptance gate because this pass could not execute the confirming smoke test);
   FM21 (a provider the operator does not use breaking their `doctor`); FM22 (silent conversation
   continuation smuggling transcript state past the isolation rule -- with the specific trap that
   `agy`'s `-c` means `--continue` while `codex`'s `-c` means a config override, so a copy-paste from
   the existing adapter is the likely route in); FM23 (the provider's own 5-minute
   `--print-timeout` default silently truncating a 30-minute turn, and misattributing the failure
   because `timedOut` stays `false`); FM24 (multi-loopr's own prompt being eaten as a slash command,
   or refused by argv -- the two reasons the adapter drives the NDJSON-stdin path and emits
   `--disable-slash-commands` unconditionally).
4. **Boundary rule B7 extended, never weakened.** `gemini-<digit>*` and `gpt-oss*` added to the
   forbidden-model-literal pattern outside `src/adapters/**`. The digit anchor is deliberate: it
   matches `gemini-3.8-flash-high` while **not** matching `GEMINI_API_KEY`, which must remain legal in
   `src/verify/preflight.ts` as a presence test (FM19). Boundary rules B1-B6 and B8 are **unchanged**,
   and B2's two-dependency allowlist is **unchanged** -- Phase 11 adds no runtime dependency and is
   not authorized to.

### AJ. Approach validated against literature -- one strong on-point citation, one supporting, one precedent-only, and honest nulls

Full treatment in Â§8.10.4-Â§8.10.5. In brief:

1. **arXiv:2606.02875 (*Handoff Debt*) is the strongest external support this project has found for
   its central claim, and it is directly on point for this feature.** Cross-vendor handoff costs
   12.1pp of solve rate and ~2.4x the prompt tokens **when the successor gets no handoff artifact**;
   supplying a context-bearing artifact collapses that spread to 3.3pp and benefits the *cross-vendor*
   successor most (+14.9pp). Read at Methods/Table-2 level. That is precisely the condition
   multi-loopr satisfies unconditionally on every turn, and it is why adding a *differently-vendored*
   third provider is a reasonable thing to do rather than a risk.
2. **The same paper's fourth result cuts against this project's structured relay**, and is reported
   rather than omitted: a raw predecessor trace beat structured notes for every successor (49.2% vs
   44.8% cross-vendor). Assessed at length in Â§8.10.4 and deliberately **not escalated** -- it does
   not test Â§6.4's isolation rule (which governs the *reviewer* and is justified by self-preference
   bias, not solve rate), it prices rather than falsifies the executor-to-executor relay (~4.4pp
   against the ceiling, paid for determinism and verifiability), and it is identical for the two
   providers already shipped, so it is neither created nor worsened by this phase. Recorded as a
   named, quantified, unresolved tension and a candidate for a future dedicated pass. **No
   enhancement was applied on the strength of it, because applying one would mean reopening a locked
   decision.**
3. **arXiv:2607.21674** supports the per-adapter output-contract design (a significant format x model
   interaction; "There is no universally optimal format"), and is cited for that and nothing else --
   it measures single-round API calls, not CLI transport, and does not quantify parse-failure rates.
4. **arXiv:2606.23752** is cited **only** as design precedent for the adapter-per-vendor shape. Its
   body has no evaluation section; citing it as evidence that adding a provider is safe would be
   padding, and it is explicitly not so cited.
5. **Honest nulls:** nothing was found on whether adding an Nth adapter to a closed enum degrades
   handoff fidelity, and nothing was found on headless CLI invocation contracts as a studied
   phenomenon. Two leads are named as leads and no claim is attributed to either. Because both
   literature MCPs were down, these nulls rest on weaker-recall native web search and are stated as
   "not found by these searches", never as "does not exist".

### AK. Categories with no change

- **No model string is pinned anywhere outside `src/adapters/`**, and none is added by this pass.
  Tier still maps to each provider's own effort enum (Â§6.2); Antigravity's is `low|medium|high`.
- **No runtime dependency added.** B2's allowlist is byte-identical.
- **No change to the relay schema, the continuity verifier, the isolation rule, the chat-log schema,
  the driver state machine, the MCP tool schemas, or any exit code.**
- **No change to Â§4's locked orchestration decision or Â§5's hard boundary.** Both are reinforced: this
  feature's provider is driven exclusively by shelling out to its own official CLI under the
  operator's own BYOA credentials, with an explicitly headless auth mode and no browser flow anywhere
  in the run path.
- **No prior `PHASE_N_SPEC.md` modified.** `PHASE_1_SPEC.md` through `PHASE_10_SPEC.md` are historical
  records of shipped phases; this pass's blueprint is the new `PHASE_11_SPEC.md`.

### AL. Open architecture questions (Phase 11)

**None.** Nothing in this pass's research or code reading falsified Â§4's locked orchestration
decision, Â§5's hard boundary, the B2 allowlist, Â§6.4's isolation rule, or any prior phase's shipped
mechanism. Three items that could have become escalations were each resolved inside the confirmed
scope, and are named here so a reader can check that judgement rather than take it on trust:

1. **The arity-2 structural finding (Â§AH)** is a *correction determined by the already-confirmed
   boundary* -- which places three-or-more concurrently active providers out of scope -- not a
   reopening of a locked decision. It widens nothing; it makes an existing constraint explicit.
2. **The raw-trace-versus-structured-relay result (Â§AJ item 2)** is genuine contradicting evidence
   against an implicit assumption, and is logged, quantified, and deferred with its reasoning stated
   in full (Â§8.10.4), rather than escalated -- because it is orthogonal to this phase and its subject
   is a locked decision this phase has no cause to reopen. This is the one judgement call in the pass
   that a human might reasonably make differently, which is why it is stated three times: in Â§8.10.4,
   here, and in the HANDOFF report.
3. **The unverifiable non-TTY output contract (Â§8.10.3)** is converted into a **blocking Phase 11
   acceptance criterion** (`PHASE_11_SPEC.md` Â§8 AC-A5) and a modelled failure mode (Â§9 FM20), with a
   specified HALT-and-escalate path if the real binary rejects the specified invocation shape --
   because the only fallback, passing the prompt on argv, is closed by the Windows command-line
   length wall (FM24b). An implementation that cannot make the specified shape work must stop and
   escalate, never silently switch to argv.

Two capability outages are logged as facts about this pass, not as escalations: both literature MCPs
and GitHub MCP were unusable, and the affected verifications were either carried out by a **stronger**
local means (executing the real `agy` binary, which is better evidence than any document) or by an
explicitly weaker substitute that is named as such. No `## OPEN ARCHITECTURE QUESTIONS` block is
raised and no human decision is pending; this pass is ready to advance to `PHASE_11_SPEC.md`'s own
execution.
