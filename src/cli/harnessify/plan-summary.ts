import { PROVIDER_NOTES } from "./provider-notes.ts";

export interface PlanSeatView {
  readonly seat: string;
  readonly provider: string;
  readonly model: string | null;
}

const KIRO_BLOCK: readonly string[] = [
  "Kiro: kiro-cli is an opt-in provider.",
  "Kiro's pricing page says third-party automation harnesses that route requests outside Kiro's native interfaces are not permitted. Confirm Kiro's terms before relying on it.",
];

/** The start-of-run lines: the seats, then opt-in and caveat lines per distinct provider, then the Kiro block when kiro-cli is in the plan. Pure. */
export function summarizePlan(seats: readonly PlanSeatView[], roles: readonly PlanSeatView[] = []): string[] {
  const lines = [`Plan: ${String(seats.length)} seats`];
  for (const s of seats) lines.push(`seat ${s.seat}: provider ${s.provider}, model ${s.model ?? "(none)"}`);
  for (const r of roles) lines.push(`role ${r.seat}: provider ${r.provider}, model ${r.model ?? "(none)"}`);
  const providers = [...new Set([...seats, ...roles].map((s) => s.provider))];
  const notes = (p: string) => (Object.hasOwn(PROVIDER_NOTES, p) ? PROVIDER_NOTES[p as keyof typeof PROVIDER_NOTES] : undefined);
  for (const p of providers) if (notes(p)?.optIn === true) lines.push(`opt-in provider: ${p}`);
  for (const p of providers) {
    const caveat = notes(p)?.caveat;
    if (caveat !== undefined && caveat !== null) lines.push(`note: ${caveat}`);
  }
  if (providers.includes("kiro-cli")) lines.push(...KIRO_BLOCK);
  return lines;
}
