// SW4 step 6: the spec swarm as the pipeline runs it. With a provider pool (and not on a light run, nor on a reused or resumed spec), the
// architecture, implication, red-team and request-fidelity critics run at the same time on pool providers other than the planner's. Then the
// planner writes the one final spec (spec-merge.ts), and code adds the findings. This is the only step that writes the spec files. The critics'
// notes go to runs/<id>/spec-swarm/, outside the approved spec folder, so the spec hash does not cover them.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { StageError } from "../domain/errors.ts";
import type { Seat } from "../domain/independence.ts";
import type { ProviderId } from "../domain/run.ts";
import { resolvePool } from "../domain/osa-config.ts";
import type { OsaConfig } from "../domain/osa-config.ts";
import type { PhaseShape } from "../dispatch/phase-shape.ts";
import type { DocsReport } from "../research/docs.ts";
import type { TextCall } from "../ports/text-provider.ts";
import { repoRelToAbs } from "../util/paths.ts";
import { redactJson } from "../util/redact.ts";
import { REQUEST_HEADING } from "./baby-prd.ts";
import type { EventSink } from "./events.ts";
import { plannerSeatOf, seatKey } from "./seats.ts";
import { renderDecisionSection } from "./spec.ts";
import type { SpecStageResult } from "./spec.ts";
import { stripAssumptionsSections } from "./spec-risky.ts";
import { assembleSpec, runSpecMerge } from "./spec-merge.ts";
import type { MergedSpec } from "./spec-merge.ts";
import { runSpecCritics } from "./spec-swarm.ts";
import type { SpecCritic, SwarmScheduler } from "./spec-swarm.ts";
import type { SpecCriticChoice } from "./spec-swarm-routing.ts";
import { runLateralArchitectureAgent } from "../agents/lateral-architecture.ts";
import type { LateralReport } from "../agents/lateral-architecture.ts";
import { runImplicationAgent } from "../agents/implication.ts";
import type { Consequence } from "../agents/implication.ts";
import { runRedTeamAgent } from "../agents/red-team.ts";
import type { RedTeamFinding } from "../agents/red-team.ts";
import { runFidelityAgent } from "../agents/fidelity.ts";
import type { FidelityFinding } from "../agents/fidelity.ts";

/** Repo-relative folder of a run's critic notes. Outside `runs/<id>/spec`, so the spec hash does not cover it. */
export function specSwarmDirRel(runId: string): string {
  return `runs/${runId}/spec-swarm`;
}

/** Inputs of {@link runSpecSwarmStage}. */
export interface SpecSwarmStageInput {
  readonly repoDir: string;
  readonly runId: string;
  readonly config: OsaConfig;
  readonly prdMarkdown: string;
  readonly acceptanceCriteria: readonly string[];
  /** The research digest the architecture reviewer reads (the trimmed report). */
  readonly researchDigest: string;
  readonly docs: DocsReport;
  /** The draft, as runSpecStage wrote it. */
  readonly spec: SpecStageResult;
  /** The phase's shape, passed to the final writer. Absent = two parts, no `Files:` requirement. */
  readonly shape?: PhaseShape;
  /** The red-team ROLE layer, or null when the red team is not loaded. */
  readonly redTeamTemplate: string | null;
  readonly scheduler: SwarmScheduler;
  readonly textCall: TextCall;
  readonly events: EventSink;
}

/** What the swarm did. `architecture` and `implications` have the same shape the carried run state keeps. */
export interface SpecSwarmStageResult {
  readonly warnings: readonly string[];
  readonly architecture: { readonly chosen: string; readonly why: string; readonly provider: string } | null;
  readonly implications: { readonly acceptanceAdded: number; readonly outOfScopeAdded: number } | null;
  /** Repo-relative folder holding the critics' notes, or null when the swarm did not run. */
  readonly notesDir: string | null;
  /** The spec's assumptions as the spec now carries them: the draft's, then any the merge added. The draft's when the merge did not run. */
  readonly assumptions: readonly string[];
  /** The merged assumptions that are risky and were not in the draft, shown in the approval summary. */
  readonly addedRiskyDecisions: readonly string[];
}

type SwarmOutput =
  | { readonly kind: "architecture"; readonly report: LateralReport }
  | { readonly kind: "implication"; readonly consequences: readonly Consequence[] }
  | { readonly kind: "red-team"; readonly findings: readonly RedTeamFinding[] }
  | { readonly kind: "fidelity"; readonly findings: readonly FidelityFinding[] };

/** The person's own request: the PRD's "Original request (authoritative)" section, else the whole PRD. Pure. */
function originalRequestOf(prdMarkdown: string): string {
  const at = prdMarkdown.indexOf(REQUEST_HEADING);
  return at < 0 ? prdMarkdown : prdMarkdown.slice(at + REQUEST_HEADING.length).trim();
}

/** The draft spec without its "Spec assumptions" section, which the final assembly adds again from the list. Pure. */
function withoutAssumptions(specMd: string): string {
  return `${stripAssumptionsSections(specMd).specMd}\n`;
}

function modelFor(config: OsaConfig, choice: SpecCriticChoice): string | null {
  return choice.seat.model ?? config.providers.modelOverrides?.[choice.seat.provider] ?? null;
}

function namedSeat(provider: ProviderId | undefined, model: string | undefined): Seat | null {
  return provider === undefined ? null : { provider, model: model ?? null };
}

/**
 * Runs the spec swarm: the critics (in parallel, one lease each), their notes, the final writer, the code-added findings, and the two spec
 * files. Advisory critics that fail are warned about, and the run goes on. A merge that fails twice throws {@link StageError}. When no critic
 * produced any output, the draft stands, no merge is called, and the run is warned that the spec was not reviewed.
 */
export async function runSpecSwarmStage(i: SpecSwarmStageInput): Promise<SpecSwarmStageResult> {
  const { config, events } = i;
  const notesDir = specSwarmDirRel(i.runId);

  const planner = plannerSeatOf(config);
  const pool = resolvePool(config, { pair: config.providers.pair, seatModels: config.providers.seatModels });
  const specAbs = repoRelToAbs(i.repoDir, i.spec.specPath);
  const contextAbs = repoRelToAbs(i.repoDir, i.spec.contextPath);
  const draftContext = await readFile(contextAbs, "utf8");
  const draftSpec = withoutAssumptions(await readFile(specAbs, "utf8"));
  const cwd = i.repoDir;
  const timeoutMs = config.providers.textTimeoutMs;
  const prd = i.prdMarkdown;
  const redTeamTemplate = i.redTeamTemplate;

  const critics: SpecCritic<SwarmOutput>[] = [];
  if (config.agents.lateralArchitecture) {
    critics.push({
      name: "architecture",
      named: namedSeat(config.agents.lateralArchitectureProvider, config.agents.lateralArchitectureModel),
      run: async (choice, call) => {
        const r = await runLateralArchitectureAgent({
          prdMarkdown: prd,
          contextMarkdown: draftContext,
          researchDigest: i.researchDigest,
          choice: { provider: choice.seat.provider, model: choice.seat.model, level: choice.level, warning: choice.warning, sharesPlannerProvider: choice.sharesPlannerProvider },
          textCall: call,
          events,
          cwd,
          timeoutMs,
          modelOverride: modelFor(config, choice),
        });
        return { ok: r.ok && r.report !== null, output: r.report === null ? null : { kind: "architecture", report: r.report }, failure: r.failure };
      },
    });
  }
  if (config.agents.implication) {
    critics.push({
      name: "implication",
      named: namedSeat(config.agents.implicationProvider, config.agents.implicationModel),
      run: async (choice, call) => {
        const r = await runImplicationAgent({ prdMarkdown: prd, contextMarkdown: draftContext, specMarkdown: draftSpec, provider: choice.seat.provider, textCall: call, events, cwd, timeoutMs, modelOverride: modelFor(config, choice) });
        return { ok: r.ok, output: r.ok ? { kind: "implication", consequences: r.consequences } : null, failure: r.failure };
      },
    });
  }
  if (config.agents.redTeam && redTeamTemplate !== null) {
    critics.push({
      name: "red-team",
      named: namedSeat(config.agents.redTeamProvider, config.agents.redTeamModel),
      run: async (choice, call) => {
        const r = await runRedTeamAgent({
          prdMarkdown: prd,
          contextMarkdown: draftContext,
          specMarkdown: draftSpec,
          template: redTeamTemplate,
          focus: config.agents.redTeamPrompt.focus,
          extraInstructions: config.agents.redTeamPrompt.extraInstructions,
          customTemplate: config.agents.redTeamPrompt.templateFile !== undefined,
          provider: choice.seat.provider,
          textCall: call,
          events,
          cwd,
          timeoutMs,
          modelOverride: modelFor(config, choice),
        });
        return { ok: r.ok, output: r.ok ? { kind: "red-team", findings: r.findings } : null, failure: r.failure };
      },
    });
  }
  const requestText = originalRequestOf(prd);
  critics.push({
    name: "fidelity",
    named: null,
    run: async (choice, call) => {
      const r = await runFidelityAgent({ requestText, specMarkdown: draftSpec, provider: choice.seat.provider, textCall: call, cwd, timeoutMs, modelOverride: modelFor(config, choice) });
      return { ok: r.ok, output: r.ok ? { kind: "fidelity", findings: r.findings } : null, failure: r.failure };
    },
  });

  await events.emit("spec_swarm_started", { critics: critics.map((c) => c.name), pool: pool.map((s) => s.provider) });
  const outcomes = await runSpecCritics<SwarmOutput>({ planner, pool, critics, scheduler: i.scheduler, textCall: i.textCall, events });

  const warnings: string[] = [];
  for (const o of outcomes) if (o.warning !== null) warnings.push(o.warning);
  const byName = (name: string) => outcomes.find((o) => o.name === name);
  const arch = byName("architecture");
  const imp = byName("implication");
  const red = byName("red-team");
  const fid = byName("fidelity");
  if (arch !== undefined && !arch.ok) warnings.push(`The independent architecture review (${arch.provider}) could not be completed (${arch.failure ?? "unknown reason"}); ${planner.provider}'s plan was not challenged.`);
  if (imp !== undefined && !imp.ok) warnings.push(`The implication review (${imp.provider}) could not be completed (${imp.failure ?? "unknown reason"}); the spec was built without it.`);
  if (red !== undefined && !red.ok) warnings.push(`The red-team review (${red.provider}) could not be completed (${red.failure ?? "unknown reason"}); the spec was built without it.`);
  if (fid !== undefined && !fid.ok) warnings.push(`The request-fidelity review (${fid.provider}) could not be completed (${fid.failure ?? "unknown reason"}); the spec was merged without it.`);

  const alternatives = arch?.output?.kind === "architecture" ? arch.output.report : null;
  const fidelity = fid?.output?.kind === "fidelity" ? fid.output.findings : [];
  const consequences = imp?.output?.kind === "implication" ? imp.output.consequences : [];
  const findings = red?.output?.kind === "red-team" ? red.output.findings : [];

  await mkdir(repoRelToAbs(i.repoDir, notesDir), { recursive: true });
  for (const o of outcomes) {
    const note = { critic: o.name, provider: o.provider, model: o.model, ok: o.ok, failure: o.failure, warning: o.warning, retried_on: o.retriedOn === null ? null : seatKey(o.retriedOn), output: o.output };
    await writeFile(repoRelToAbs(i.repoDir, `${notesDir}/${o.name}.json`), `${JSON.stringify(redactJson(note), null, 2)}\n`, "utf8");
  }

  if (outcomes.every((o) => o.output === null)) {
    await events.emit("spec_swarm_skipped", { reason: "no critic produced output" });
    warnings.push("The spec was not reviewed: no independent reviewer produced any output, so the draft stands unchanged and the final writer was not called.");
    return { warnings, architecture: null, implications: null, notesDir, assumptions: [...i.spec.specAssumptions], addedRiskyDecisions: [] };
  }

  let merged: MergedSpec;
  try {
    merged = await runSpecMerge({
      planner,
      prdMarkdown: prd,
      acceptanceCriteria: i.acceptanceCriteria,
      draftContext,
      draftSpec,
      ...(i.shape !== undefined ? { shape: i.shape } : {}),
      draftAssumptions: i.spec.specAssumptions,
      draftTotalPhases: i.spec.totalPhases,
      alternatives,
      fidelity,
      cwd,
      timeoutMs,
      textCall: i.textCall,
      events,
    });
  } catch (err) {
    await events.emit("spec_swarm_merged", { ok: false, reason: err instanceof Error ? err.message : String(err) });
    throw err;
  }

  const assembled = assembleSpec({ specMd: merged.specMd, assumptions: merged.assumptions, consequences, findings, docs: i.docs });
  if (config.research.docsRequired && config.research.enabled && assembled.docSources === 0) {
    throw new StageError("The spec cites zero documentation sources; a spec without any fails the phase.");
  }
  const names = alternatives?.alternatives.map((a) => a.name) ?? [];
  const contextMd = merged.decision === null ? `${merged.contextMd.trim()}\n` : `${merged.contextMd.trimEnd()}\n\n${renderDecisionSection(merged.decision.chosen, merged.decision.why, names)}`;
  await writeFile(contextAbs, contextMd, "utf8");
  await writeFile(specAbs, assembled.specMd, "utf8");

  if (merged.decision !== null) {
    const { chosen, why } = merged.decision;
    await events.emit("spec_assumption", { text: `Architecture decision: ${chosen === "planned" ? "kept the planned architecture" : `adopted "${chosen}"`} -- ${why}` });
  }
  const drafted = new Set(i.spec.specAssumptions);
  for (const a of assembled.assumptions) if (!drafted.has(a)) await events.emit("spec_assumption", { text: a });
  const untagged = [...merged.untagged, ...assembled.untagged];
  if (untagged.length > 0) warnings.push(`The final spec writer left ${String(untagged.length)} assumption(s) without a risk tag after its retry, so each was tagged [risky]: ${untagged.map((u) => `"${u}"`).join(", ")}.`);
  for (const d of merged.dispositions) if (d.disposition === "rejected") warnings.push(`The request-fidelity finding "${d.requirement}" was rejected by the final writer: ${d.text}`);
  await writeFile(repoRelToAbs(i.repoDir, `${notesDir}/fidelity-dispositions.json`), `${JSON.stringify(redactJson(merged.dispositions), null, 2)}\n`, "utf8");
  await writeFile(repoRelToAbs(i.repoDir, `${notesDir}/merge.json`), `${JSON.stringify(redactJson({ decision: merged.decision, assumptions: assembled.assumptions, alternatives: names, fidelity_findings: fidelity.length }), null, 2)}\n`, "utf8");
  await events.emit("spec_swarm_merged", { ok: true, chosen: merged.decision?.chosen ?? null, critics_ok: outcomes.filter((o) => o.ok).length, critics: outcomes.length, acceptanceAdded: assembled.implication.acceptanceAdded + assembled.redTeam.acceptanceAdded });

  const architecture = merged.decision !== null && arch !== undefined && arch.ok ? { chosen: merged.decision.chosen, why: merged.decision.why, provider: seatKey({ provider: arch.provider, model: arch.model }) } : null;
  const implications = imp?.ok === true ? { acceptanceAdded: assembled.implication.acceptanceAdded, outOfScopeAdded: assembled.implication.outOfScopeAdded } : null;
  const addedRiskyDecisions = assembled.assumptions.filter((a) => !drafted.has(a) && /^\s*\[risky\]/i.test(a));
  return { warnings, architecture, implications, notesDir, assumptions: [...assembled.assumptions], addedRiskyDecisions };
}
