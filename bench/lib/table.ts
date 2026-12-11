import type { RunRow } from "./types.ts";

export interface TableRow extends RunRow {
  readonly checks_pass: number;
  readonly checks_total: number;
  /** Swarm rows only: checks failing here that pass in the sequential row of the same task and repeat. null on sequential rows. */
  readonly extra_defects: number | null;
}

/** Checks that fail in `swarm` and pass, by name, in `sequential`. A check the sequential run does not list does not count. */
export function extraDefects(sequential: RunRow, swarm: RunRow): number {
  const seqPass = new Set(sequential.checks.filter((c) => c.pass).map((c) => c.name));
  return swarm.checks.filter((c) => !c.pass && seqPass.has(c.name)).length;
}

export function toTableRows(rows: readonly RunRow[]): TableRow[] {
  return rows.map((r) => {
    const seq = rows.find((o) => o.variant === "sequential" && o.task === r.task && o.repeat === r.repeat);
    return {
      ...r,
      checks_pass: r.checks.filter((c) => c.pass).length,
      checks_total: r.checks.length,
      extra_defects: r.variant === "swarm" && seq !== undefined ? extraDefects(seq, r) : null,
    };
  });
}

const sec = (ms: number | null): string => (ms === null ? "n/a" : (ms / 1000).toFixed(1));
const int = (n: number | null): string => (n === null ? "n/a" : String(Math.round(n)));
/** A number from a run that ended in an error is not an ordinary timing or count: say so next to it. */
const flag = (text: string, errored: boolean): string => (errored && text !== "n/a" ? `${text} (error)` : text);

export function renderTable(rows: readonly RunRow[]): string {
  const head = ["task", "variant", "run", "build wall s", "total wall s", "tokens", "token source", "turns", "parts overlapped", "tests pass/fail", "acceptance", "extra defects", "error"];
  const lines = [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`];
  for (const r of toTableRows(rows)) {
    lines.push(
      `| ${[
        r.task,
        r.variant,
        String(r.repeat + 1),
        flag(sec(r.build_wall_ms), r.error !== null),
        flag(sec(r.total_wall_ms), r.error !== null),
        flag(int(r.tokens), r.error !== null),
        r.token_source,
        String(r.turns),
        r.variant === "swarm" ? (r.parallel_engaged ? "yes" : "no") : "-",
        `${String(r.tests_pass)}/${String(r.tests_fail)}`,
        `${String(r.checks_pass)}/${String(r.checks_total)}`,
        r.extra_defects === null ? "-" : String(r.extra_defects),
        r.error ?? "",
      ].join(" | ")} |`,
    );
  }
  return lines.join("\n");
}
