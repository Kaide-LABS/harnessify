// Keeps an OSA-launched provider process from inheriting the OPERATOR's personal tool plugins (Suite 2 / Suite 5, live-verified) -- and, for
// Claude Code, the operator's personal memory files (see `isolateClaude`).
//
// Codex CLI loads, for every `exec` call: the `apps` feature (a built-in `codex_apps` connector that carries its own web-search tool,
// independent of the `web_search` setting) and every MCP server in the operator's ~/.codex/config.toml (here, `node_repl`, a JavaScript/
// browser runtime that runs OUTSIDE the read-only sandbox). A call OSA made with web search "disabled" therefore still browsed. The
// adapters stay pure (they build argument arrays); this helper -- the one place that reads the operator's config -- adds the switches that
// turn those off, as an argument array (never a shell string; boundary rules B10-B12).

import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { InternalError } from "../domain/errors.ts";
import type { ProviderId } from "../domain/run.ts";
import type { Invocation } from "../ports/provider-adapter.ts";

const SERVER_HEADER = /^\s*\[mcp_servers\.([A-Za-z0-9_-]+)\]\s*$/;

/** Names of the MCP servers declared in a Codex `config.toml` (bare-key top-level tables only). Pure. */
export function parseMcpServerNames(toml: string): string[] {
  const names: string[] = [];
  for (const line of toml.split(/\r?\n/)) {
    const m = SERVER_HEADER.exec(line);
    if (m?.[1] !== undefined && !names.includes(m[1])) names.push(m[1]);
  }
  return names;
}

/** `codex exec` switches that remove the apps connector and each named MCP server. Pure. */
export function codexIsolationArgs(serverNames: readonly string[]): string[] {
  return ["--disable", "apps", ...serverNames.flatMap((n) => ["-c", `mcp_servers.${n}.enabled=false`])];
}

/** Reads the operator's Codex MCP server names; a missing or unreadable config means none. */
export async function readCodexMcpServerNames(env: Readonly<Record<string, string | undefined>> = process.env): Promise<string[]> {
  const home = env["CODEX_HOME"] !== undefined && env["CODEX_HOME"] !== "" ? env["CODEX_HOME"] : `${homedir()}/.codex`;
  try {
    return parseMcpServerNames(await readFile(`${home}/config.toml`, "utf8"));
  } catch {
    return [];
  }
}

// Claude Code: `--setting-sources project` does not keep the operator's personal memory out of a headless turn (live-verified, 2.1.211, with
// `/context`, which lists the memory files a turn loads). Claude Code also reads `<dir>/.claude/CLAUDE.md` and `<dir>/.claude/rules/*.md` for
// EVERY ancestor directory of the working directory, so whenever the project sits under the home directory, `<home>/.claude/CLAUDE.md` loads as
// if it were a project file -- even when CLAUDE_CONFIG_DIR points somewhere else. An operator rule such as "when I paste a handoff, give your
// diagnosis" then turned a build turn into a question nobody could answer. `claudeMdExcludes` drops named files by absolute path (forward
// slashes; `~` is not expanded) and leaves the project's own CLAUDE.md files loaded. CLAUDE_CODE_DISABLE_CLAUDE_MDS is not used: it would
// drop the project's files too. CLAUDE_CODE_DISABLE_AUTO_MEMORY keeps the operator's saved auto-memory notes out as well.

/** An absolute path with forward slashes and no trailing slash. Pure. */
function forwardSlashes(path: string): string {
  const p = path.replace(/\\/g, "/");
  return p.length > 1 ? p.replace(/\/+$/, "") : p;
}

/**
 * `claudeMdExcludes` entries for the operator's personal memory: `<config dir>/CLAUDE.md` (CLAUDE_CONFIG_DIR when set and non-empty), plus
 * `<home>/.claude/CLAUDE.md` and `<home>/.claude/rules/**` (loaded through the ancestor walk described above). Pure.
 */
export function claudePersonalMemoryExcludes(env: Readonly<Record<string, string | undefined>>, home: string): string[] {
  const configured = env["CLAUDE_CONFIG_DIR"];
  const dotClaude = `${forwardSlashes(home)}/.claude`;
  const configDir = configured !== undefined && configured !== "" ? forwardSlashes(configured) : dotClaude;
  return [...new Set([`${configDir}/CLAUDE.md`, `${dotClaude}/CLAUDE.md`, `${dotClaude}/rules/**`])];
}

// The setting is handed over as a FILE, not as inline JSON. On Windows OSA relaunches the `.cmd` shim through cmd.exe (util/exec.ts), which
// quotes an embedded `"` as `""`; Node-built programs read that back correctly, but claude.exe does not (live-verified: inline JSON that way
// fails with "Invalid JSON provided to --settings", while `\"` works but is the dialect exec.ts must not emit for cmd.exe). A file path
// contains no quote, so it arrives intact through every launch route. The file is content-addressed (same exclusions, same file), written once.

/** Where the settings files live unless a caller says otherwise. */
const DEFAULT_SETTINGS_DIR = join(tmpdir(), "osa-claude-isolation");

/** Where {@link isolateInvocation} reads the operator's home and writes its settings file; tests override both. */
export interface IsolationLocations {
  readonly home: string;
  readonly settingsDir: string;
}

/** Writes `json` to a file named after its hash (atomically: temp file, then rename) unless that file already holds it; returns the path. */
async function writeSettingsFile(dir: string, json: string): Promise<string> {
  const file = join(dir, `claude-isolation-${createHash("sha256").update(json).digest("hex").slice(0, 16)}.json`);
  const holdsJson = async (): Promise<boolean> => (await readFile(file, "utf8").catch(() => null)) === json;
  if (await holdsJson()) return file;
  const tmp = `${file}.${String(process.pid)}.${randomUUID()}.tmp`;
  try {
    await mkdir(dir, { recursive: true });
    await writeFile(tmp, json, "utf8");
    await rename(tmp, file);
  } catch (err) {
    await rm(tmp, { force: true }).catch(() => undefined);
    if (!(await holdsJson())) {
      throw new InternalError(`OSA could not write its Claude Code settings file ${file}: ${err instanceof Error ? err.message : String(err)}. Nothing was run.`, { file });
    }
  }
  return file;
}

/** Adds the `claudeMdExcludes` setting and switches auto-memory off. Refuses (rather than replaces) an invocation that already has `--settings`. */
async function isolateClaude(inv: Invocation, env: Readonly<Record<string, string | undefined>>, where: IsolationLocations): Promise<Invocation> {
  if (inv.args.some((a) => a === "--settings" || a.startsWith("--settings="))) {
    throw new InternalError("The claude-code invocation already carries --settings, so OSA cannot add its exclusion of the operator's personal memory files without replacing it. Nothing was run.", { args: inv.args });
  }
  const json = JSON.stringify({ claudeMdExcludes: claudePersonalMemoryExcludes(env, where.home) });
  const file = await writeSettingsFile(where.settingsDir, json);
  return { ...inv, args: [...inv.args, "--settings", file], env: { ...inv.env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" } };
}

/**
 * Adds the isolation switches to a provider invocation: for Codex right after `exec`, for Claude Code the personal-memory exclusion (a
 * `--settings` file) and env var; anything else is returned unchanged.
 */
export async function isolateInvocation(
  provider: ProviderId,
  inv: Invocation,
  env: Readonly<Record<string, string | undefined>> = process.env,
  where: Partial<IsolationLocations> = {},
): Promise<Invocation> {
  if (provider === "claude-code") return isolateClaude(inv, env, { home: where.home ?? homedir(), settingsDir: where.settingsDir ?? DEFAULT_SETTINGS_DIR });
  if (provider !== "codex-cli" || inv.args[0] !== "exec") return inv;
  const names = await readCodexMcpServerNames(env);
  return { ...inv, args: ["exec", ...codexIsolationArgs(names), ...inv.args.slice(1)] };
}
