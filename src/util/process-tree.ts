// A dependency-free snapshot of the machine's process table and a pure descendant walk over it, so the build-turn watchdog can tell a
// silent provider that is waiting on a long child command (a test suite) from one that has genuinely stalled. The table is read through
// `runProcess` like every other external program (boundary rule B10): `ps` on POSIX, PowerShell's `Get-CimInstance Win32_Process` on
// Windows (WMIC is removed from current Windows).

import { runProcess } from "./exec.ts";

/** One row of the process table. */
export interface ProcessRow {
  readonly pid: number;
  readonly ppid: number;
}

const LIST_TIMEOUT_MS = 15_000;

// `conhost.exe` is left out: Windows attaches a console host to every console process it starts, as that process's child, so counting
// it would make every provider look permanently busy and nothing would ever stall.
const WINDOWS_PROCESS_SCRIPT =
  "Get-CimInstance -ClassName Win32_Process -Property ProcessId,ParentProcessId,Name | Where-Object { $_.Name -ne 'conhost.exe' } | " +
  "ForEach-Object { '{0} {1}' -f $_.ProcessId, $_.ParentProcessId }";

/** Parses `<pid> <ppid>` lines, skipping any line that is not exactly two non-negative integers. */
function parseRows(text: string): ProcessRow[] {
  const rows: ProcessRow[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\d+)\s*$/.exec(line);
    if (m === null) continue;
    rows.push({ pid: Number(m[1]), ppid: Number(m[2]) });
  }
  return rows;
}

/** One whole-table snapshot via runProcess (timeout 15000 ms, noShellFallback: true). Never throws. */
export async function listProcessTable(): Promise<{ readonly rows: readonly ProcessRow[] } | { readonly error: string }> {
  const win = process.platform === "win32";
  const command = win ? "powershell.exe" : "ps";
  const args = win ? ["-NoProfile", "-NonInteractive", "-Command", WINDOWS_PROCESS_SCRIPT] : ["-A", "-o", "pid=", "-o", "ppid="];
  try {
    const raw = await runProcess({ command, args, cwd: process.cwd(), timeoutMs: LIST_TIMEOUT_MS, noShellFallback: true });
    if (raw.timedOut) return { error: `${command}: timed out after ${String(LIST_TIMEOUT_MS)} ms` };
    if (raw.exitCode !== 0) {
      const reason = raw.exitCode === null ? raw.stderr.trim() || "could not be started" : `exited ${String(raw.exitCode)}`;
      return { error: `${command}: ${reason}` };
    }
    const rows = parseRows(raw.stdout);
    if (rows.length === 0) return { error: `${command}: no process rows parsed` };
    return { rows };
  } catch (err) {
    return { error: `${command}: ${err instanceof Error ? err.message : String(err)}` };
  }
}

/** Pure BFS from rootPid over a ppid->children map with a visited set; returns descendants with depth >= minDepth (root is depth 0), each with its depth. */
export function descendantsOf(rootPid: number, rows: readonly ProcessRow[], minDepth: number): readonly { readonly pid: number; readonly depth: number }[] {
  const children = new Map<number, number[]>();
  for (const r of rows) {
    if (r.pid === r.ppid) continue;
    const list = children.get(r.ppid);
    if (list === undefined) children.set(r.ppid, [r.pid]);
    else list.push(r.pid);
  }
  const out: { pid: number; depth: number }[] = [];
  const visited = new Set<number>([rootPid]);
  let frontier: number[] = [rootPid];
  let depth = 0;
  while (frontier.length > 0) {
    depth += 1;
    const next: number[] = [];
    for (const p of frontier) {
      for (const c of children.get(p) ?? []) {
        if (visited.has(c)) continue;
        visited.add(c);
        next.push(c);
        if (depth >= minDepth) out.push({ pid: c, depth });
      }
    }
    frontier = next;
  }
  return out;
}

/** process.kill(pid, 0): true if it does not throw, or throws EPERM; false on ESRCH. */
export function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}
