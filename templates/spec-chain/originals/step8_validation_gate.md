STEP 8  Gemini

Act as a forensic claims auditor. I have an Ultimate PRD
specifying a sidecar architecture for [TARGET COMPANY]. Your
job is to surface every load-bearing claim — explicit and
implicit — that the architecture rests on, test each against
primary sources, and report contradictions before assets are
produced.

ATTACHED FILES:

- ULTIMATE_PRD.md — the architecture to audit
- intel_cleaned.md — verified ground-truth substrate
- target_brief.md — Step 1A output (for cross-reference)
- master_prd.md — Step 1B output (for cross-reference)
- dossier_*.md — Step 0.5 output(s)

YOUR TASK — execute four passes in order. Do not skip
ahead.

PASS 1F.0 — IMPLICIT ASSUMPTION EXTRACTION:

For each architectural component in the Ultimate PRD, ask:
"What would have to be true about [TARGET COMPANY]'s existing
stack, workflow, or product for this component to be
necessary?" The answer is the implicit claim. Document each.

Output as a numbered list of falsifiable propositions. Format:
"Implicit Claim N: [TARGET] currently [does not do / does
not have / does not accept] X."

Example (AS sprint, retrospectively):
"Implicit Claim 1: AS does not currently accept first-party
research bundles (segmentation decks, focus group
transcripts, SPSS exports, brand trackers) as direct inputs
to its calibration pipeline."

PASS 1F.1 — EXPLICIT CLAIM EXTRACTION:

Scan the Ultimate PRD for explicit assertions about the
target's stack/workflow. Examples:
- "Their FDE team manually completes IT security
  questionnaires"
- "Their customers use SAP PM and Maximo CMMS systems"
- "Their Gemini routing currently uses model X"

Add each to the audit list as numbered Explicit Claim N.

PASS 1F.2 — SOURCE-RANKED VERIFICATION:

For each claim (implicit and explicit, in order of stated
importance to the architecture):

Test against priority-1 sources first:
1. Target's own marketing copy (homepage, product pages,
   FAQ, "How it works" pages, security/trust pages)
2. Target's own engineering or technical blog
3. Founder's own verified statements (LinkedIn posts,
   interview transcripts, podcast appearances)
4. Press coverage where target is quoted directly
5. Investor commentary about target

If priority-1 returns a positive match: mark ✅ verified,
cite the URL, quote the verbatim supporting text.

If priority-1 returns a contradiction: mark ❌ contradicted,
cite the URL, quote the verbatim contradicting text.

If priority-1 returns null: continue to priority-2. Document
that priority-1 was searched and returned null.

If priority-1 through priority-5 all return null: mark ⚠️
unverifiable, document what was searched.

DO NOT cite as primary evidence:
- Vendor blogs in the same category as the proposed sidecar
  (these are tainted by commercial interest)
- Aggregators (Highperformr, RocketReach, Tracxn, HN
  aggregation pages) — verify at the article level only
- Any source already flagged in the dossier's fabrication-
  pattern list

PASS 1F.3 — FIVE-MINUTE CONTRADICTION SIMULATION:

After the full audit completes, run a focused simulation.
Take the lead architecture's central one-sentence premise
(the sentence that justifies the sidecar's existence).
Simulate a domain-fluent reader (CPO, CTO, or technical
co-founder) with 5 minutes and access only to the target's
marketing page, product page, and any public technical blog
post.

Can they find a fact that contradicts the premise? Document
the simulation: what page they'd open first, what they'd
search for, what they'd find, how long it would take.

If the simulation surfaces a contradiction within 5
simulated minutes: this is a Patrick-class misframe. Route
to 1F-red with red-flag priority.

OUTPUT FORMAT — validation_gate.md:

# 1F Validation Gate — [TARGET COMPANY]

## 1F.0 Implicit Assumption Extraction
[Numbered list of implicit claims]

## 1F.1 Explicit Claim Extraction
[Numbered list of explicit claims]

## 1F.2 Source-Ranked Verification
[For each claim: ✅/⚠️/❌, primary source URL, verbatim
supporting/contradicting text, search trail if priority-1
was null]

## 1F.3 Five-Minute Contradiction Simulation
[Premise sentence, simulated reader path, contradiction
found / not found, time to surface]

## Latent Bottleneck Inventory
[Bottlenecks visible in priority-1/2/3 sources that the
current PRD does not address. These are pivot targets if
the audit surfaces an unrecoverable contradiction.]

## Positioning Delta
[If any ❌ exists, sentence-level edits to the demo script,
video script, and outreach email. If 1F-sim surfaced a
contradiction, rebuild the central premise here.]

## Verdict
[CLEAR-TO-SHIP / REPOSITION-REQUIRED / KILL-AND-RESTART,
with one-line justification]

Output to validation_gate.md in the repo root. Do not
proceed to Step 2 (Phase 1 spec) until 1F-red has reviewed
this file.
