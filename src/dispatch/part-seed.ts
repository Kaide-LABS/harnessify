// The seed of an early review of one part (`build.parallel.overlapReview`): the part's last finished builder record, checked against its worktree.
//
// An early review is an ordinary reviewer-only run (`RunConfig.reviewer_only`) in the part's own worktree, under its own phase run id. Like a combined
// review it starts from a record the run loop treats as the reviewer's `prev` record, so the continuity checks, the hand-over record, the hash
// attestation and the build-turn ledger apply to it exactly as they do to any reviewer turn. Only `sealPartSeed` makes the branded value, and it
// proves from git and from the part's own record files that the record is the part's last one and that nothing was changed after it.

import { readdir } from "node:fs/promises";
import { dirname } from "node:path";
import { RelaySchemaError } from "../domain/errors.ts";
import type { HandoffRecord } from "../domain/relay.ts";
import { readHandoffRecord } from "../domain/relay.ts";
import { handoffPath } from "../util/paths.ts";
import { isAncestor, revParse, workingTreeChanges } from "../verify/git.ts";

declare const verifiedPartBrand: unique symbol;
/** A part's last builder record that passed `sealPartSeed`. */
export type VerifiedPartRecord = HandoffRecord & { readonly [verifiedPartBrand]: true };

export interface SealPartSeedInput {
  /** The part's worktree. */
  readonly worktreeDir: string;
  /** The part's own phase run id (the one its builder records were written under). */
  readonly phaseRunId: string;
  readonly phase: number;
  /** The commit the part started from. */
  readonly baseSha: string;
}

export type SealPartSeedResult = { readonly ok: true; readonly record: VerifiedPartRecord; readonly tip: string } | { readonly ok: false; readonly reason: string };

function errorLine(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).split("\n")[0] ?? "unknown error";
}

/** The part's last builder record, when it is a finished one that the worktree's HEAD carries and nothing was changed after it. Reads only. */
export async function sealPartSeed(input: SealPartSeedInput): Promise<SealPartSeedResult> {
  const { worktreeDir, phaseRunId, phase, baseSha } = input;
  let tip: string;
  try {
    tip = await revParse(worktreeDir, "HEAD");
  } catch (err) {
    return { ok: false, reason: `the part's HEAD could not be read (${errorLine(err)})` };
  }
  if (tip === baseSha) return { ok: false, reason: "the part changed nothing" };
  try {
    if (!(await isAncestor(worktreeDir, baseSha, tip))) return { ok: false, reason: "the part's branch does not descend from the phase base" };
    if ((await workingTreeChanges(worktreeDir, [".osa"])).hasAny) return { ok: false, reason: "the part's worktree has uncommitted changes" };
  } catch (err) {
    return { ok: false, reason: `the part's worktree could not be checked (${errorLine(err)})` };
  }
  const dir = dirname(handoffPath(worktreeDir, phaseRunId, phase, 0, "executor", "x"));
  let names: string[];
  try {
    names = (await readdir(dir)).filter((n) => n.endsWith(".json")).sort();
  } catch (err) {
    return { ok: false, reason: `the part's hand-over records could not be listed (${errorLine(err)})` };
  }
  let last: HandoffRecord | null = null;
  for (const name of names) {
    let record: HandoffRecord;
    try {
      record = await readHandoffRecord(`${dir}/${name}`);
    } catch (err) {
      // A record that failed validation and was asked again is left behind; only a readable one can be the part's last.
      if (err instanceof RelaySchemaError) continue;
      return { ok: false, reason: `the part's record ${name} could not be read (${errorLine(err)})` };
    }
    if (record.run_id !== phaseRunId || record.phase !== phase || record.role !== "executor") continue;
    if (last === null || record.turn_index > last.turn_index) last = record;
  }
  if (last === null) return { ok: false, reason: "the part has no readable builder record" };
  if (last.status !== "completed") return { ok: false, reason: `the part's last record is ${last.status}, not completed` };
  if (last.repo.head_after !== tip) return { ok: false, reason: "the part's HEAD is not where its last record ended" };
  try {
    if (!(await isAncestor(worktreeDir, baseSha, last.repo.head_before))) return { ok: false, reason: "the part's last record does not start from the phase base" };
  } catch (err) {
    return { ok: false, reason: `the part's last record could not be checked (${errorLine(err)})` };
  }
  return { ok: true, record: last as VerifiedPartRecord, tip };
}
