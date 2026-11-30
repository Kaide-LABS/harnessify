// Process level (B2): light or full, decided from positive evidence once intake has run and before research.
//
// The classifier is pure and deterministic. Light is earned only when every check passes; any failing check, missing evidence or
// disagreement selects full. Keywords alone never select light, and the absence of risk words is never evidence for it. The decision is
// written once to `.osa/runs/<run-id>/process-level.json`; a run with no such file predates this and is full. The record holds IDs and
// fixed reason strings only, never prompt text or model text.

import { readFile } from "node:fs/promises";
import { z } from "zod";
import type { BabyPrd, ProcessAssessment } from "../domain/intake.ts";
import { LightLimitsSchema } from "../domain/osa-config.ts";
import type { LightLimits } from "../domain/osa-config.ts";
import { writeDurably } from "../dispatch/turn-ledger.ts";
import { osaDir } from "../util/paths.ts";

export type ProcessLevel = "light" | "full";

/** Phrases that name a risky area. Matched case-insensitively on word boundaries against the PRD's TL;DR, in-scope lines, acceptance criteria and constraints. */
export const RISKY_KEYWORDS = [
  "process control",
  "resume",
  "resumes",
  "resumed",
  "resuming",
  "resumable",
  "data safety",
  "data loss",
  "delete",
  "deletes",
  "deleted",
  "deletion",
  "drop table",
  "git history",
  "rewrite history",
  "force push",
  "security",
  "secure",
  "authentication",
  "authenticate",
  "auth",
  "login",
  "password",
  "secret",
  "secrets",
  "credential",
  "credentials",
  "money",
  "payment",
  "payments",
  "billing",
  "migration",
  "migrations",
  "concurrency",
  "concurrent",
  "race condition",
  "lock",
  "locks",
  "locking",
  "verification",
  "verifier",
  "attestation",
  "irreversible",
  "hard to undo",
  "cannot be undone",
] as const;

/** Path globs that name a risky area. Built in; a run's `process.riskyPaths` can only add to them. */
export const BUILT_IN_RISKY_PATHS = [
  "**/migrations/**",
  "**/migration/**",
  "**/*.sql",
  "**/auth*/**",
  "**/*auth*",
  "**/*lock*",
  "**/*.lock",
  "package.json",
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lockb",
  ".github/**",
  ".gitlab-ci.yml",
  ".circleci/**",
  "azure-pipelines.yml",
  "Jenkinsfile",
  "**/security/**",
  "**/billing/**",
  "**/payment*/**",
  "**/secret*/**",
  "**/credential*/**",
  "src/osa/resume*",
  "src/osa/pipeline.ts",
  "src/osa/process-level.ts",
  "src/dispatch/**",
  "src/verify/**",
  "src/util/exec.ts",
  "src/domain/osa-config.ts",
] as const;

/** A request that asks for the full or risky process in so many words. */
const FULL_PROCESS_REQUEST = /\b(full process|full level|risky process|heavy process)\b/i;

/** Signals whose presence makes light for this work "flagged": light then needs an acknowledgement. */
const FLAGGED_SIGNAL_IDS = new Set(["risky_assumption", "risk_keyword", "risky_path", "path_escapes_repo", "assessment_risky_areas"]);

export const ProcessSignalSchema = z.strictObject({
  id: z.string().min(1),
  points: z.enum(["light", "full"]),
  detail: z.string().min(1),
});
export type ProcessSignal = z.infer<typeof ProcessSignalSchema>;

export interface ClassifyInput {
  readonly prd: BabyPrd;
  readonly assessment: ProcessAssessment | null;
  readonly riskyPaths: readonly string[];
  readonly limits: LightLimits;
  /** Path matching case: default is case-insensitive on Windows only. */
  readonly caseInsensitive?: boolean;
}

export interface Classification {
  readonly level: ProcessLevel;
  /** The reasons: the failing checks when full, the evidence when light. */
  readonly reasons: readonly string[];
  readonly signals: readonly ProcessSignal[];
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Converts a repo-relative glob (`**`, `*`, `?`, POSIX separators) to a regular expression. Pure. */
export function globToRegExp(glob: string, caseInsensitive: boolean): RegExp {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i] as string;
    if (c === "*" && glob[i + 1] === "*") {
      if (glob[i + 2] === "/") {
        re += "(?:.*/)?";
        i += 2;
      } else {
        re += ".*";
        i += 1;
      }
    } else if (c === "*") {
      re += "[^/]*";
    } else if (c === "?") {
      re += "[^/]";
    } else {
      re += escapeRegExp(c);
    }
  }
  return new RegExp(`^${re}$`, caseInsensitive ? "i" : "");
}

/** The first pattern a repo-relative path matches, or null. Backslashes count as separators. Pure. */
export function matchRiskyPath(path: string, patterns: readonly string[], caseInsensitive: boolean = process.platform === "win32"): string | null {
  const normalised = path.replace(/\\/g, "/").replace(/^\.\//, "");
  for (const pattern of patterns) {
    if (globToRegExp(pattern, caseInsensitive).test(normalised)) return pattern;
  }
  return null;
}

/** True when a declared path leaves the repository: `..` segments, an absolute path, or a drive letter. Pure. */
export function escapesRepo(path: string): boolean {
  const normalised = path.replace(/\\/g, "/");
  return normalised.startsWith("/") || /^[A-Za-z]:/.test(normalised) || normalised.split("/").includes("..");
}

const KEYWORD_RES = RISKY_KEYWORDS.map((kw) => ({ kw, re: new RegExp(`(?<![a-z0-9])${escapeRegExp(kw)}(?![a-z0-9])`, "i") }));

/** The risky-area keywords that appear in `text`. Pure. */
export function riskyKeywordsIn(text: string): string[] {
  return KEYWORD_RES.filter((k) => k.re.test(text)).map((k) => k.kw);
}

/** Decides light or full from the PRD, intake's assessment and the risky path list. Pure: no I/O, no model call. */
export function classifyProcessLevel(input: ClassifyInput): Classification {
  const { prd, assessment: a, limits } = input;
  const caseInsensitive = input.caseInsensitive ?? process.platform === "win32";
  const failed: ProcessSignal[] = [];
  const evidence: ProcessSignal[] = [];
  const fail = (id: string, detail: string): void => {
    failed.push({ id, points: "full", detail });
  };
  const prove = (id: string, detail: string): void => {
    evidence.push({ id, points: "light", detail });
  };

  if (a === null) {
    fail("no_assessment", "no intake assessment");
  } else {
    if (a.level !== "light") fail("assessment_full", "the intake assessment chose full");
    else prove("assessment_small_reversible", "the intake assessment shows a small change that is easy to reverse");
    if (!a.smallSize) fail("assessment_not_small", "the intake assessment did not show a small change");
    if (!a.easyToReverse) fail("assessment_not_reversible", "the intake assessment did not show that the change is easy to reverse");
    if (a.riskyAreas.length > 0) fail("assessment_risky_areas", "the intake assessment names a risky area");
    if (a.declaredPaths.length === 0) fail("assessment_no_paths", "the intake assessment declares no files");
  }

  if (prd.assumptions.some((x) => x.risk === "risky")) fail("risky_assumption", "the PRD has a risky assumption");
  if (prd.scope !== "narrow") fail("scope_broad", "the request is broad");
  else prove("narrow_request", `the request is narrow: ${String(prd.acceptanceCriteria.length)} acceptance criteria, ${String(prd.inScope.length)} in-scope lines`);
  if (prd.acceptanceCriteria.length > limits.maxCriteria) fail("too_many_criteria", `more than ${String(limits.maxCriteria)} acceptance criteria`);
  if (prd.inScope.length > limits.maxInScope) fail("too_many_in_scope", `more than ${String(limits.maxInScope)} in-scope lines`);

  const keywords = riskyKeywordsIn([...prd.tldr, ...prd.inScope, ...prd.acceptanceCriteria, ...prd.constraints].join("\n"));
  if (keywords.length > 0) fail("risk_keyword", `a risky-area keyword appears in the PRD ("${keywords[0] as string}")`);
  if (prd.constraints.some((c) => FULL_PROCESS_REQUEST.test(c))) fail("constraint_full_process", "a constraint asks for the full or risky process");

  if (a !== null) {
    const patterns = [...BUILT_IN_RISKY_PATHS, ...input.riskyPaths];
    let outside = 0;
    for (const path of a.declaredPaths) {
      if (escapesRepo(path)) {
        fail("path_escapes_repo", "a declared path leaves the repository");
      } else if (matchRiskyPath(path, patterns, caseInsensitive) !== null) {
        fail("risky_path", "a declared path is in a risky area");
      } else {
        outside += 1;
      }
    }
    if (a.declaredPaths.length > 0 && outside === a.declaredPaths.length) {
      prove("paths_outside_risk", `${String(outside)} declared file path(s), none in a risky area`);
    }
  }

  const level: ProcessLevel = failed.length === 0 ? "light" : "full";
  const signals = level === "light" ? evidence : failed;
  const reasons = [...new Set(signals.map((s) => s.detail))];
  return { level, reasons, signals };
}

/** A request for a level from the flag, config and the caller, with the acknowledgement that caller can give. */
export interface LevelRequest {
  /** `--level` (or the MCP `level`); null when none was given. */
  readonly flag: ProcessLevel | null;
  /** `process.level` from the config. */
  readonly config: "auto" | ProcessLevel;
  readonly acceptLightRisk: boolean;
  readonly acknowledgedBy: "flag" | "mcp";
}

export type LevelDecision =
  | { readonly ok: true; readonly level: ProcessLevel; readonly source: "classifier" | "config" | "flag"; readonly acknowledgement: { readonly by: "flag" | "mcp"; readonly signals: readonly string[] } | null }
  | { readonly ok: false; readonly message: string; readonly flagged: readonly string[] };

/**
 * Picks the level in force. Light over a classified full that carries a flagged signal needs an acknowledgement, otherwise the decision is
 * refused (before research, with nothing recorded as light). Full needs nothing. Pure.
 */
export function decideProcessLevel(classification: Classification, request: LevelRequest): LevelDecision {
  const requested = request.flag ?? (request.config === "auto" ? null : request.config);
  const source = request.flag !== null ? "flag" : requested !== null ? "config" : "classifier";
  const level: ProcessLevel = requested ?? classification.level;
  if (level !== "light" || classification.level === "light") {
    return { ok: true, level, source, acknowledgement: null };
  }
  const flaggedSignals = classification.signals.filter((s) => s.points === "full" && FLAGGED_SIGNAL_IDS.has(s.id));
  if (flaggedSignals.length === 0) return { ok: true, level, source, acknowledgement: null };
  const flagged = flaggedSignals.map((s) => s.id);
  if (!request.acceptLightRisk) {
    return {
      ok: false,
      flagged,
      message: `Light is refused for this work because it is flagged as risky: ${[...new Set(flaggedSignals.map((s) => s.detail))].join("; ")}. Choose full, or acknowledge the risk with --accept-light-risk (with --level light).`,
    };
  }
  return { ok: true, level, source, acknowledgement: { by: request.acknowledgedBy, signals: flagged } };
}

/** The decision record: `.osa/runs/<run-id>/process-level.json`. */
export const ProcessLevelRecord = z.strictObject({
  schema_version: z.literal(1),
  run_id: z.uuid(),
  classified: z.enum(["light", "full"]),
  level: z.enum(["light", "full"]),
  source: z.enum(["classifier", "config", "flag", "gate"]),
  reasons: z.array(z.string()),
  signals: z.array(ProcessSignalSchema),
  acknowledgement: z.strictObject({ at: z.string().min(1), by: z.enum(["flag", "gate", "mcp"]), signals: z.array(z.string()) }).nullable(),
  limits: LightLimitsSchema.nullable(),
  /**
   * The intake's declared paths, the files a light build may touch. Optional: absent on records written before the risky-area check (Phase 5),
   * and such a record still parses.
   */
  declared_paths: z.array(z.string()).optional(),
  /**
   * The unresolved risky-area stop of a light phase: the phase, the paths that stopped it and when. Written when the phase stops at its check,
   * cleared when a carry-on resolves it (accepted, or carried on to full). Optional: absent on older records and when nothing is pending.
   */
  risk_stop: z.strictObject({ phase: z.number().int().min(1), paths: z.array(z.string()).min(1), at: z.string().min(1) }).optional(),
  decided_at: z.string().min(1),
});
export type ProcessLevelRecord = z.infer<typeof ProcessLevelRecord>;

/** Builds the record for a decision. Pure. */
export function buildProcessLevelRecord(input: {
  readonly runId: string;
  readonly classification: Classification;
  readonly decision: Extract<LevelDecision, { ok: true }>;
  readonly limits: LightLimits;
  readonly declaredPaths?: readonly string[];
  readonly decidedAt: string;
}): ProcessLevelRecord {
  const { runId, classification, decision, limits, declaredPaths, decidedAt } = input;
  const light = decision.level === "light";
  return {
    schema_version: 1,
    run_id: runId,
    classified: classification.level,
    level: decision.level,
    source: decision.source,
    reasons: [...classification.reasons],
    signals: classification.signals.map((s) => ({ id: s.id, points: s.points, detail: s.detail })),
    acknowledgement: decision.acknowledgement === null ? null : { at: decidedAt, by: decision.acknowledgement.by, signals: [...decision.acknowledgement.signals] },
    limits: light ? { ...limits } : null,
    ...(declaredPaths !== undefined ? { declared_paths: [...declaredPaths] } : {}),
    decided_at: decidedAt,
  };
}

/**
 * A level chosen at the approval gate (PHASE_6_SPEC.md, carry-over 4). `classified` stays as it was; light over flagged work needs the acknowledgement,
 * exactly as at the start. Returns the record to write, or the refusal. Pure.
 */
export function switchLevelAtGate(
  record: ProcessLevelRecord,
  request: { readonly level: ProcessLevel; readonly acceptLightRisk: boolean; readonly at: string; readonly limits: LightLimits },
): { readonly ok: true; readonly record: ProcessLevelRecord } | { readonly ok: false; readonly message: string } {
  if (request.level === "full") return { ok: true, record: { ...record, level: "full", source: "gate", limits: null } };
  const classification: Classification = { level: record.classified, reasons: record.reasons, signals: record.signals };
  const decision = decideProcessLevel(classification, { flag: "light", config: "auto", acceptLightRisk: request.acceptLightRisk, acknowledgedBy: "mcp" });
  if (!decision.ok) return { ok: false, message: decision.message };
  const acknowledgement = decision.acknowledgement === null ? null : { at: request.at, by: decision.acknowledgement.by, signals: [...decision.acknowledgement.signals] };
  return { ok: true, record: { ...record, level: "light", source: "gate", limits: { ...request.limits }, acknowledgement } };
}

export function processLevelPath(repoDir: string, runId: string): string {
  return `${osaDir(repoDir)}/runs/${runId}/process-level.json`;
}

export type ProcessLevelRead =
  | { readonly kind: "absent" }
  | { readonly kind: "ok"; readonly record: ProcessLevelRecord }
  | { readonly kind: "unreadable"; readonly path: string; readonly message: string };

/** The run's decision record. A missing file is `absent` (the run is full); a file that cannot be read or does not validate is `unreadable`. */
export async function readProcessLevel(repoDir: string, runId: string): Promise<ProcessLevelRead> {
  const path = processLevelPath(repoDir, runId);
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return { kind: "absent" };
    return { kind: "unreadable", path, message: err instanceof Error ? err.message : String(err) };
  }
  try {
    const record = ProcessLevelRecord.parse(JSON.parse(text));
    if (record.run_id !== runId) return { kind: "unreadable", path, message: "the record belongs to another run" };
    return { kind: "ok", record };
  } catch (err) {
    return { kind: "unreadable", path, message: err instanceof Error ? err.message : String(err) };
  }
}

/** Writes the decision. Refuses to overwrite a file that exists but does not validate. */
export async function writeProcessLevel(repoDir: string, record: ProcessLevelRecord): Promise<void> {
  const existing = await readProcessLevel(repoDir, record.run_id);
  if (existing.kind === "unreadable") throw new Error(`${existing.path} exists but cannot be read (${existing.message}); it is not overwritten.`);
  await writeDurably(processLevelPath(repoDir, record.run_id), `${JSON.stringify(record, null, 2)}\n`);
}

/** The level a run is in force at: its record's level, or full when there is none. */
export function levelOf(record: ProcessLevelRecord | null): ProcessLevel {
  return record?.level ?? "full";
}

const SOURCE_TEXT: Record<ProcessLevelRecord["source"], string> = {
  classifier: "classifier",
  config: "config",
  flag: "--level flag",
  gate: "chosen at the gate",
};

/** The lines shown to the person: the level and source, up to five reasons, and the acknowledgement when one was given. Pure. */
export function describeProcessLevel(record: ProcessLevelRecord): { readonly summary: string; readonly reasons: readonly string[]; readonly acknowledgement: string | null } {
  const acknowledgement = record.acknowledgement === null ? null : `light for flagged work, acknowledged and recorded (${record.acknowledgement.by}; ${record.acknowledgement.signals.join(", ")})`;
  return {
    summary: `${record.level} (${SOURCE_TEXT[record.source]})`,
    reasons: record.reasons.slice(0, 5),
    acknowledgement,
  };
}

/** The approval TL;DR lines for the process level. A run with no record is shown as full. Pure. */
export function processLevelTldrLines(record: ProcessLevelRecord | null): string[] {
  if (record === null) return ["**Process level:** full (no decision record, so this run keeps the full process)"];
  const described = describeProcessLevel(record);
  return [
    `**Process level:** ${described.summary}`,
    ...described.reasons.map((reason) => `  - ${reason}`),
    ...(described.acknowledgement !== null ? [`**Acknowledgement:** ${described.acknowledgement}`] : []),
  ];
}

/** Sizes the research plan for a light run: the first N free items and documentation targets in plan order; cuts are warnings, never additions. Pure. */
export function capLightResearch(prd: BabyPrd, limits: LightLimits): { readonly prd: BabyPrd; readonly warnings: readonly string[] } {
  const plan = prd.researchPlan;
  const warnings: string[] = [];
  const items = plan.items.length > limits.maxResearchItems ? plan.items.slice(0, limits.maxResearchItems) : plan.items;
  if (items.length < plan.items.length) warnings.push(`Light run: research cut to ${String(items.length)} of ${String(plan.items.length)} free items (process.light.maxResearchItems).`);
  const docsTargets = plan.docsTargets.length > limits.maxDocsTargets ? plan.docsTargets.slice(0, limits.maxDocsTargets) : plan.docsTargets;
  if (docsTargets.length < plan.docsTargets.length) warnings.push(`Light run: research cut to ${String(docsTargets.length)} of ${String(plan.docsTargets.length)} documentation targets (process.light.maxDocsTargets).`);
  return { prd: { ...prd, researchPlan: { ...plan, items, docsTargets } }, warnings };
}
