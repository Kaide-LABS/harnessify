// The only file of the reader that knows how Claude Code is found, asked who is signed in, and called (SPEC 4.2).

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";

export interface Host { readonly file: string; readonly pre: readonly string[] }

/** Claude Code on the PATH. On Windows the starter that npm writes (claude.cmd) would mangle an empty argument, so the program behind it is taken. `skip`: folders that a project can fill. */
export function find(skip: (folder: string) => boolean, env: NodeJS.ProcessEnv): Host | null {
  const win = process.platform === "win32";
  const isFile = (f: string): boolean => statSync(f, { throwIfNoEntry: false })?.isFile() === true;
  for (const folder of (env.PATH ?? env.Path ?? "").replaceAll('"', "").split(delimiter)) {
    if (!isAbsolute(folder) || /[\\/]node_modules([\\/]|$)/.test(folder) || skip(folder)) continue;
    if (!win) {
      if (isFile(join(folder, "claude"))) return { file: join(folder, "claude"), pre: [] };
      continue;
    }
    if (isFile(join(folder, "claude.exe"))) return { file: join(folder, "claude.exe"), pre: [] };
    if (!isFile(join(folder, "claude.cmd"))) continue;
    const behind = join(folder, "node_modules", "@anthropic-ai", "claude-code");
    if (isFile(join(behind, "bin", "claude.exe"))) return { file: join(behind, "bin", "claude.exe"), pre: [] };
    if (isFile(join(behind, "cli.js"))) return { file: process.execPath, pre: [join(behind, "cli.js")] };
  }
  return null;
}

function childEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const e: NodeJS.ProcessEnv = { ...env, ADAPT_READER: "1", CLAUDE_CODE_MAX_OUTPUT_TOKENS: "8000" };
  delete e.CLAUDECODE;
  return e;
}
function inEmptyFolder<T>(work: (folder: string) => T): T {
  const folder = mkdtempSync(join(tmpdir(), "adapt-read-"));
  try {
    return work(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

export type Route = { readonly known: true; readonly account: string } | { readonly known: false; readonly why: string };
/** Where a call would go now. Only the name of the organisation is kept of the answer, for the screen; the address and the rest are dropped. */
export function route(host: Host, claudeHome: string, env: NodeJS.ProcessEnv): Route {
  const no = (why: string): Route => ({ known: false, why });
  let settings = "";
  try {
    settings = JSON.stringify((JSON.parse(readFileSync(join(claudeHome, "settings.json"), "utf8")) as { env?: unknown }).env ?? {});
  } catch {
    if (existsSync(join(claudeHome, "settings.json"))) return no("your settings of Claude Code can not be read");
  }
  if (env.ANTHROPIC_BASE_URL !== undefined || settings.includes('"ANTHROPIC_BASE_URL"')) return no("ANTHROPIC_BASE_URL is set, so calls may go elsewhere");
  return inEmptyFolder((cwd) => {
    const r = spawnSync(host.file, [...host.pre, "auth", "status", "--json"], { cwd, env: childEnv(env), encoding: "utf8", timeout: 30_000, windowsHide: true });
    try {
      const a = JSON.parse(r.stdout) as { apiProvider?: unknown; orgId?: unknown; orgName?: unknown };
      if (r.status !== 0 || typeof a.apiProvider !== "string") return no("Claude Code did not say who is signed in");
      if (a.apiProvider !== "firstParty") return no("Claude Code is not set to Anthropic itself, and your history can only be shown to have gone there");
      return { known: true, account: typeof a.orgName === "string" ? a.orgName.replace(/\p{C}/gu, "") : typeof a.orgId === "string" ? "(an organisation without a name)" : "(account not known)" };
    } catch {
      return no("Claude Code did not say who is signed in");
    }
  });
}

export interface Reply { /** Did the program start at all? If not, nothing was spent. */ readonly started: boolean; readonly ok: boolean; readonly text: string; readonly usd: number | null; /** Our own words, never the program's. */ readonly why: string }
/** One call: no tools, no settings of a project, no MCP servers, nothing saved, in a new empty folder, the request on standard input. */
export function call(host: Host, o: { model: string; system: string; input: string; rest: number }, env: NodeJS.ProcessEnv): Reply {
  return inEmptyFolder((folder) =>
    inEmptyFolder((beside) => {
      const system = join(beside, "system.txt");
      writeFileSync(system, o.system, { mode: 0o600 });
      const args = ["-p", "--model", o.model, "--safe-mode", "--tools", "", "--strict-mcp-config", "--no-session-persistence", "--system-prompt-file", system, "--output-format", "json", "--max-budget-usd", o.rest.toFixed(4)];
      const r = spawnSync(host.file, [...host.pre, ...args], { cwd: folder, env: childEnv(env), input: o.input, encoding: "utf8", timeout: 300_000, maxBuffer: 20_000_000, windowsHide: true });
      const started = (r.error as NodeJS.ErrnoException | undefined)?.code !== "ENOENT" && r.pid !== 0;
      let out: { result?: unknown; total_cost_usd?: unknown; is_error?: unknown; subtype?: unknown } = {};
      try {
        out = JSON.parse(r.stdout) as typeof out;
      } catch {
        // then there is no answer
      }
      const usd = typeof out.total_cost_usd === "number" && out.total_cost_usd >= 0 ? out.total_cost_usd : null;
      const ok = r.status === 0 && out.is_error !== true && typeof out.result === "string";
      const why = ok ? "" : /unknown option/i.test(r.stderr ?? "") ? "this Claude Code does not know one of the options; update it" : /budget/.test(String(out.subtype)) ? "it reached the budget" : r.status === null ? "it did not finish in time" : `it ended with code ${r.status} and no answer`;
      return { started, ok, text: ok ? (out.result as string) : "", usd, why };
    }),
  );
}
