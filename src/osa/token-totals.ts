// The run's token total across sessions. A build that is carried on starts a new process with a new accountant, so a summary written from the accountant alone
// replaces the earlier session's (larger) total with the new session's. Each session's estimate is therefore kept in `.osa/runs/<id>/token-totals.json`, keyed by
// a session id, and the summary reports the sum. Writing the same session twice replaces that session's entry, so a retry never counts twice.

import { readFile } from "node:fs/promises";
import { z } from "zod";
import { writeDurably } from "../dispatch/turn-ledger.ts";
import { osaDir } from "../util/paths.ts";
import { TOKEN_CATEGORIES, emptyTally, type Tally } from "./tokens.ts";

const Categories = z.strictObject(Object.fromEntries(TOKEN_CATEGORIES.map((c) => [c, z.number().nonnegative()])) as Record<(typeof TOKEN_CATEGORIES)[number], z.ZodNumber>);

const TokenTotals = z.strictObject({
  schema_version: z.literal(1),
  run_id: z.string().min(1),
  sessions: z.array(z.strictObject({ session_id: z.string().min(1), recorded_at: z.string().min(1), total: z.number().nonnegative(), categories: Categories })),
});
export type TokenTotals = z.infer<typeof TokenTotals>;

export function tokenTotalsPath(repoDir: string, runId: string): string {
  return `${osaDir(repoDir)}/runs/${runId}/token-totals.json`;
}

export interface RunTokenTotal {
  /** The sum over every session, this one included. */
  readonly total: number;
  readonly sessions: number;
  readonly categories: Tally;
  /** Shares of the summed total, rounded to whole percent in the summary. */
  readonly shares: Tally;
  /** This session's own estimate. */
  readonly thisSession: number;
}

async function readTotals(repoDir: string, runId: string): Promise<TokenTotals> {
  try {
    return TokenTotals.parse(JSON.parse(await readFile(tokenTotalsPath(repoDir, runId), "utf8")));
  } catch {
    return { schema_version: 1, run_id: runId, sessions: [] };
  }
}

/**
 * Records this session's estimate and returns the run's total over all sessions. A file that cannot be read counts as no earlier sessions; a write that
 * fails still returns the total it could compute, so a summary is never lost to this bookkeeping.
 */
export async function recordSessionTokens(repoDir: string, runId: string, sessionId: string, categories: Tally, now: Date = new Date()): Promise<RunTokenTotal> {
  const existing = await readTotals(repoDir, runId);
  const total = TOKEN_CATEGORIES.reduce((n, c) => n + categories[c], 0);
  const sessions = [...existing.sessions.filter((s) => s.session_id !== sessionId), { session_id: sessionId, recorded_at: now.toISOString(), total, categories: { ...categories } }];
  try {
    await writeDurably(tokenTotalsPath(repoDir, runId), `${JSON.stringify({ schema_version: 1, run_id: runId, sessions }, null, 2)}\n`);
  } catch {
    // Bookkeeping only: the total below is still right for this process.
  }
  const summed = emptyTally();
  for (const s of sessions) for (const c of TOKEN_CATEGORIES) summed[c] += s.categories[c];
  const sum = TOKEN_CATEGORIES.reduce((n, c) => n + summed[c], 0);
  const shares = emptyTally();
  for (const c of TOKEN_CATEGORIES) shares[c] = sum === 0 ? 0 : summed[c] / sum;
  return { total: sum, sessions: sessions.length, categories: summed, shares, thisSession: total };
}
