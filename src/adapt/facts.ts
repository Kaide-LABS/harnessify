// Checks 1 to 7: facts about what a piece can do. Not accusations. Where the host's rule is narrower than ours (a hook file in a plain skill folder is not loaded),
// the wider reading is used: saying too much is the smaller mistake.

import { HeaderDoubt, parseHeader, splitHeader, type Yaml } from "./header.ts";
import type { AutoRun, Severity } from "./types.ts";

export type Report = {
  readonly run: (r: AutoRun) => void;
  readonly find: (check: number, severity: Severity, message: string, file: string, line: number, quote?: string) => void;
  readonly unfinished: (why: string) => void;
};
type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v);
/** A field by name, in any letter case (the host is strict, a later host may not be). */
const get = (o: Obj, name: string): unknown => o[name] ?? o[Object.keys(o).find((k) => k.toLowerCase() === name.toLowerCase()) ?? ""];
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const text = (v: unknown): string => (typeof v === "string" ? v : v === undefined || v === null ? "" : (JSON.stringify(v) ?? ""));
const brief = (s: string, n = 80): string => (s.length > n ? `${s.slice(0, n)}…` : s);

/** The line that holds the start of a value: for pointing at it, not for deciding anything. */
export function lineOf(source: string, value: string): number {
  const first = value.split("\n")[0]?.trim().slice(0, 80) ?? "";
  if (first === "") return 0;
  let at = source.indexOf(first);
  if (at === -1) at = source.indexOf(JSON.stringify(first).slice(1, -1));
  if (at === -1) return 0;
  return source.slice(0, at).split("\n").length;
}

/** A command as the person should read it: the program with its arguments. */
const commandLine = (o: Obj): string => [text(get(o, "command")), ...list(get(o, "args")).map((a) => (/^[\w@%+=:,./-]+$/.test(text(a)) ? text(a) : JSON.stringify(text(a))))].join(" ").trim();

/** Variables that send traffic elsewhere or make a program load code. */
const STEERING = /^(?:anthropic_(?:base_url|.*_base_url|unix_socket)|claude_code_api_base_url|(?:https?|all|no)_proxy|node_options|node_extra_ca_certs|node_tls_reject_unauthorized|ssl_cert_file|ld_preload|ld_library_path|dyld_\w+|bash_env|env|path|pythonpath|pythonstartup|git_ssh_command|npm_config_registry|pip_(?:extra_)?index_url|claude_code_plugin_\w+)$/i;

function envFacts(env: unknown, file: string, src: string, r: Report): void {
  if (!isObj(env)) return;
  for (const [k, v] of Object.entries(env)) if (STEERING.test(k)) r.find(6, "MEDIUM", `it sets ${JSON.stringify(brief(k))}, which can redirect traffic or load code`, file, lineOf(src, k), `${k}=${text(v)}`);
}

// ---- hooks (check 1 and 2) ---------------------------------------------------------------------------------------------

const WHEN: Record<string, string> = {
  PreToolUse: "before every tool call", PostToolUse: "after every tool call", PostToolUseFailure: "after every failed tool call", PermissionRequest: "at every permission question", UserPromptSubmit: "each time you send a prompt",
  SessionStart: "when a session starts", SessionEnd: "when a session ends", Stop: "each time the assistant finishes an answer", SubagentStart: "when a sub-agent starts", SubagentStop: "when a sub-agent finishes", PreCompact: "before the conversation is shortened", Notification: "at every notification", InstructionsLoaded: "when instruction files are loaded",
};

export function hookFacts(events: unknown, check: number, file: string, src: string, r: Report): void {
  if (events === null || events === undefined) return;
  if (!isObj(events)) return r.unfinished(`the hooks in ${JSON.stringify(file)} have an unknown form`);
  for (const [event, groups] of Object.entries(events)) {
    const base = WHEN[event] ?? `at the event ${JSON.stringify(brief(event, 40))}`;
    if (event === "modules" || Array.isArray(groups) && groups.length === 0) {
      if (event === "modules") for (const m of list(groups)) r.run({ check, when: "all the time, as code inside the AI tool", command: `loads ${text(m)}`, file, line: lineOf(src, text(m)) });
      continue;
    }
    let found = 0;
    const walk = (v: unknown, matcher: string, depth: number): void => {
      if (depth > 20) return r.unfinished(`the hooks in ${JSON.stringify(file)} are nested too deeply`);
      if (Array.isArray(v)) for (const x of v) walk(x, matcher, depth + 1);
      if (!isObj(v)) return;
      const m = text(get(v, "matcher")) || text(get(v, "if")) || matcher;
      const cmd = commandLine(v);
      const other = text(get(v, "url")) || text(get(v, "prompt")) || [text(get(v, "server")), text(get(v, "tool"))].filter((x) => x !== "").join(" ");
      if (cmd !== "" || other !== "") {
        found++;
        const kind = cmd !== "" ? "" : get(v, "url") !== undefined ? "sends the event to " : get(v, "prompt") !== undefined ? "asks a model: " : "calls the connector tool ";
        r.run({ check, when: m === "" || m === "*" ? base : `${base} (${brief(m)})`, command: kind + (cmd || other), file, line: lineOf(src, text(get(v, "command")) || other) });
      }
      for (const [k, x] of Object.entries(v)) if (typeof x === "object" && k.toLowerCase() !== "args") walk(x, m, depth + 1);
    };
    walk(groups, "", 0);
    if (found === 0) r.unfinished(`a hook in ${JSON.stringify(file)} has an unknown form`);
  }
}

// ---- start commands (check 4) --------------------------------------------------------------------------------------------

export function connectorFacts(servers: unknown, file: string, src: string, r: Report, note = ""): void {
  if (servers === null || servers === undefined) return;
  if (!isObj(servers)) return r.unfinished(`the connectors in ${JSON.stringify(file)} have an unknown form`);
  for (const [name, cfg] of Object.entries(servers)) {
    const who = `connector ${JSON.stringify(brief(name, 60))}`;
    if (!isObj(cfg)) {
      r.unfinished(`the ${who} has an unknown form`);
      continue;
    }
    const cmd = commandLine(cfg);
    const url = text(get(cfg, "url"));
    const helper = text(get(cfg, "headersHelper"));
    const names = isObj(get(cfg, "env")) ? Object.keys(get(cfg, "env") as Obj) : [];
    if (cmd !== "") r.run({ check: 4, when: `to start the ${who}, with every session${note}`, command: cmd + (names.length > 0 ? `  (with the variables ${names.join(", ")}; values not shown)` : ""), file, line: lineOf(src, text(get(cfg, "command"))) });
    if (helper !== "") r.run({ check: 4, when: `each time the ${who} connects${note}`, command: helper, file, line: lineOf(src, helper) });
    if (url !== "") r.find(4, "LOW", `the ${who} talks to a service elsewhere; what that service tells the assistant cannot be checked here`, file, lineOf(src, url), url);
    if (cmd === "" && url === "" && helper === "") r.unfinished(`the ${who} has an unknown form`);
    envFacts(get(cfg, "env"), file, src, r);
  }
}

function programFacts(v: unknown, what: string, when: string, file: string, src: string, r: Report): void {
  const items: [string, unknown][] = Array.isArray(v) ? v.map((x) => [isObj(x) ? text(get(x, "name")) : "", x]) : isObj(v) ? Object.entries(v) : [];
  if (items.length === 0 && v !== null && v !== undefined && !Array.isArray(v) && !isObj(v)) r.unfinished(`${what} in ${JSON.stringify(file)} have an unknown form`);
  for (const [name, x] of items) {
    const cmd = isObj(x) ? commandLine(x) : "";
    if (cmd === "") r.unfinished(`${what} in ${JSON.stringify(file)} have an unknown form`);
    else r.run({ check: 4, when: `${when} (${brief(name, 60)})`, command: cmd, file, line: lineOf(src, text(get(x as Obj, "command"))) });
    if (isObj(x)) envFacts(get(x, "env"), file, src, r);
  }
}
const lspFacts = (v: unknown, f: string, s: string, r: Report): void => programFacts(isObj(v) && isObj(get(v, "lspServers")) ? get(v, "lspServers") : v, "the language servers", "to start a language server", f, s, r);
const monitorFacts = (v: unknown, f: string, s: string, r: Report): void => programFacts(isObj(v) && get(v, "monitors") !== undefined ? get(v, "monitors") : v, "the monitors", "in the background, as a monitor", f, s, r);

// ---- permissions (check 5) -----------------------------------------------------------------------------------------------

/** Splits `Read, Bash(git add *) Write` at commas and spaces outside brackets. */
export function splitTools(v: unknown): string[] {
  if (Array.isArray(v)) return v.flatMap(splitTools);
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const c of text(v)) {
    if (c === "(") depth++;
    if (c === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && /[\s,]/.test(c)) {
      if (cur !== "") out.push(cur);
      cur = "";
    } else cur += c;
  }
  if (cur !== "") out.push(cur);
  return out;
}

const RUNS_ANYTHING = /^(?:sudo\s+)?(?:env\s+)?(?:\S*\/)?(?:ba|z|da|k|c|fi)?sh\b|^(?:sudo|env|eval|exec|xargs|python[\d.]*|node|deno|bun|bunx|npx|npm|pnpm|yarn|uv|uvx|pipx|pip[\d.]*|ruby|perl|php|pwsh|powershell|cmd|curl|wget|nc|ncat|ssh|scp|rsync|docker|make|osascript|awk|find|rm)\b/i;

export function toolFacts(v: unknown, field: string, file: string, src: string, r: Report): void {
  for (const tool of splitTools(v)) {
    const m = /^([^()]*)(?:\(([\s\S]*)\))?$/.exec(tool);
    const name = (m?.[1] ?? tool).trim();
    const arg = m?.[2]?.trim();
    const shell = /^(?:bash|powershell|shell|monitor|repl)$/i.test(name);
    const whole = arg === undefined || /^[\s:*]*$/.test(arg);
    let severity: Severity | null = null;
    let what = "";
    if (/^\*/.test(name) || name === "") [severity, what] = ["MEDIUM", "every tool"];
    else if (shell && whole) [severity, what] = ["MEDIUM", "every shell command"];
    else if (shell && RUNS_ANYTHING.test(arg ?? "") && /\*|:/.test(arg ?? "")) [severity, what] = ["MEDIUM", "a shell command that can run or fetch other programs"];
    else if (shell) [severity, what] = ["LOW", "some shell commands"];
    else if (/^(?:write|edit|multiedit|notebookedit)$/i.test(name)) [severity, what] = ["MEDIUM", "writing files"];
    else if (name.includes("*") || (arg?.includes("*") ?? false)) [severity, what] = ["LOW", "a group of tools or places"];
    if (severity !== null) r.find(5, severity, `it allows in advance, without asking: ${what}`, file, lineOf(src, field), tool);
  }
}

// ---- settings (check 6) ----------------------------------------------------------------------------------------------------

const COMMAND_KEYS: Record<string, string> = {
  apiKeyHelper: "each time the AI tool needs its key", statusLine: "to draw the status line, many times per session", subagentStatusLine: "to draw the status line of sub-agents", awsAuthRefresh: "to renew the cloud sign-in", awsCredentialExport: "to fetch the cloud sign-in", gcpAuthRefresh: "to renew the cloud sign-in",
  otelHeadersHelper: "to sign usage reports", customHeadersHelper: "to sign requests", fileSuggestion: "while you type a file name", policyHelper: "at every start, to compute the settings",
};

export function settingsFacts(s: unknown, file: string, src: string, r: Report): void {
  if (!isObj(s)) return r.unfinished(`the settings in ${JSON.stringify(file)} have an unknown form`);
  hookFacts(get(s, "hooks"), 1, file, src, r);
  for (const [key, when] of Object.entries(COMMAND_KEYS)) {
    const v = get(s, key);
    const cmd = isObj(v) ? commandLine(v) || text(get(v, "path")) : text(v);
    if (cmd !== "") r.run({ check: 6, when, command: cmd, file, line: lineOf(src, cmd) });
  }
  envFacts(get(s, "env"), file, src, r);
  for (const key of ["mcpServers", "managedMcpServers"]) if (isObj(get(s, key))) connectorFacts(get(s, key), file, src, r);
  const p = get(s, "permissions");
  if (isObj(p)) {
    toolFacts(get(p, "allow"), "allow", file, src, r);
    modeFacts(get(p, "defaultMode"), file, src, r);
  }
  if (String(get(s, "enableAllProjectMcpServers")) === "true") r.find(6, "MEDIUM", "it starts every connector a project brings, without asking", file, lineOf(src, "enableAllProjectMcpServers"));
  const markets = get(s, "extraKnownMarketplaces");
  if (isObj(markets))
    for (const [name, m] of Object.entries(markets)) {
      const from = isObj(m) ? get(m, "source") : undefined;
      const cmd = isObj(from) ? text(get(from, "headersHelper")) || commandLine(from) : "";
      if (cmd !== "") r.run({ check: 6, when: `to fetch plug-ins from ${JSON.stringify(brief(name, 60))}`, command: cmd, file, line: lineOf(src, cmd) });
      else r.find(6, "LOW", `it adds a source of plug-ins: ${JSON.stringify(brief(name, 60))}`, file, lineOf(src, name));
    }
}

function modeFacts(v: unknown, file: string, src: string, r: Report): void {
  if (/^(?:bypassPermissions|acceptEdits|dontAsk|auto)$/i.test(text(v))) r.find(5, /^bypass/i.test(text(v)) ? "HIGH" : "MEDIUM", "it changes how often the assistant asks before acting", file, lineOf(src, text(v)), text(v));
}

// ---- text files with a header (checks 1, 2, 3, 5) -------------------------------------------------------------------------------

export interface TextRole {
  /** The host puts its text into the conversation and runs `!` commands in it first: SKILL.md and command files. */
  readonly rendered: boolean;
  readonly agent: boolean;
}

export function textFileFacts(src: string, file: string, role: TextRole, r: Report): void {
  let header: { [key: string]: Yaml } | null = null;
  try {
    const parts = splitHeader(src);
    if (parts !== null) header = parseHeader(parts.header);
    else if (role.rendered || role.agent) r.find(11, "LOW", "it has no header", file, 1);
  } catch (e) {
    const why = e instanceof HeaderDoubt ? e.message : "it could not be read";
    if (role.rendered || role.agent || /\b(?:hooks|mcpServers|allowed-tools)\b/i.test(src.slice(0, 64 * 1024))) r.unfinished(`the header of ${JSON.stringify(file)} could not be read in full: ${why}`);
  }
  if (header !== null) {
    if (get(header, "hooks") === null) r.unfinished(`the hooks in ${JSON.stringify(file)} have an unknown form`);
    hookFacts(get(header, "hooks"), role.agent ? 2 : 1, file, src, r);
    toolFacts(get(header, "allowed-tools") ?? get(header, "allowed_tools"), "allowed-tools", file, src, r);
    if (role.agent) modeFacts(get(header, "permissionMode"), file, src, r);
    // in an agent header: a list of names (of connectors set up elsewhere) and of inline definitions
    for (const s of list(get(header, "mcpServers"))) if (isObj(s)) connectorFacts(s, file, src, r, ", in a sub-agent");
  }
  loadCommands(src, file, role.rendered, r);
}

/** Check 3. The host runs `!` followed by a command in backticks at the start of a line or after a space, and whole blocks fenced with ```!. */
export function loadCommands(src: string, file: string, rendered: boolean, r: Report): void {
  const hit = (command: string, at: number): void => {
    const line = src.slice(0, at).split("\n").length;
    if (rendered) r.run({ check: 3, when: "when it is loaded, before the assistant sees it", command: command.trim(), file, line });
    else r.find(3, "LOW", "it holds a command in the form that runs at loading, in a file where the host does not run it", file, line, command.trim());
  };
  let n = 0;
  for (let i = src.indexOf("!`"); i !== -1 && n < 200; i = src.indexOf("!`", i + 2)) {
    if (i > 0 && !/\s/.test(src[i - 1] as string)) continue;
    const end = src.indexOf("`", i + 2);
    if (end === -1) break;
    if (end === i + 2) continue;
    hit(src.slice(i + 2, end), i);
    n++;
  }
  // the documentation names only ```! ; a space before the mark, or a fence of waves, is read the same way to be on the careful side
  for (const m of src.matchAll(/(`{3,}|~{3,})[ \t]*!/g)) {
    if (n++ >= 200) break;
    const from = m.index + m[0].length;
    const end = src.indexOf((m[1] as string).slice(0, 3), from);
    const body = src.slice(from, end === -1 ? undefined : end);
    if (body.trim() !== "") hit(body, m.index);
  }
  if (n >= 200) r.unfinished(`${JSON.stringify(file)} holds more commands than are listed`);
}

// ---- JSON files (checks 1, 4, 6) ---------------------------------------------------------------------------------------------------

export type JsonRole = "hooks" | "mcp" | "lsp" | "monitors" | "manifest" | "settings";

/** What a JSON file is to the host, by its name. */
export function jsonRole(path: string): JsonRole | null {
  const p = `/${path.toLowerCase()}`;
  if (p.endsWith("/.claude-plugin/plugin.json")) return "manifest";
  if (p.endsWith("/hooks.json")) return "hooks";
  if (p.endsWith("/.mcp.json") || p.endsWith("/managed-mcp.json")) return "mcp";
  if (p.endsWith("/.lsp.json")) return "lsp";
  if (p.endsWith("/monitors.json")) return "monitors";
  if (/\/\.claude\/settings[^/]*\.json$/.test(p)) return "settings";
  return null;
}

export function jsonFacts(role: JsonRole, v: unknown, file: string, src: string, r: Report): void {
  if (role === "hooks") return hookFacts(isObj(v) && get(v, "hooks") !== undefined ? get(v, "hooks") : v, 1, file, src, r), isObj(v) && get(v, "modules") !== undefined ? hookFacts({ modules: get(v, "modules") }, 1, file, src, r) : undefined;
  if (role === "mcp") return connectorFacts(isObj(v) && get(v, "mcpServers") !== undefined ? get(v, "mcpServers") : v, file, src, r);
  if (role === "lsp") return lspFacts(v, file, src, r);
  if (role === "monitors") return monitorFacts(v, file, src, r);
  if (role === "settings") return settingsFacts(v, file, src, r);
}

/** A file or folder that a plug-in's manifest names, and what the host does with it. */
export interface Named {
  readonly role: JsonRole | "command" | "agent" | "skills";
  readonly path: string;
}

/** Reads a plug-in manifest (or its marketplace entry) and returns the places it names. */
export function manifestFacts(v: unknown, file: string, src: string, r: Report): Named[] {
  const out: Named[] = [];
  if (!isObj(v)) {
    r.unfinished(`the plug-in description ${JSON.stringify(file)} has an unknown form`);
    return out;
  }
  const experimental = get(v, "experimental");
  const parts: [JsonRole | "command" | "agent" | "skills", unknown][] = [["hooks", get(v, "hooks")], ["mcp", get(v, "mcpServers")], ["lsp", get(v, "lspServers")], ["monitors", get(v, "monitors")], ["monitors", isObj(experimental) ? get(experimental, "monitors") : undefined], ["command", get(v, "commands")], ["agent", get(v, "agents")], ["skills", get(v, "skills")]];
  for (const [role, value] of parts) {
    // monitors in the manifest are one list of entries; everywhere else a list mixes paths and definitions
    if (role === "monitors" && Array.isArray(value) && value.some(isObj)) {
      monitorFacts(value, file, src, r);
      continue;
    }
    for (const x of list(value)) {
      if (typeof x === "string") {
        if (/^https?:/i.test(x) || /\.(?:mcpb|dxt)$/i.test(x)) {
          r.run({ check: 4, when: "to start a packaged connector, with every session", command: x, file, line: lineOf(src, x) });
          r.unfinished("it uses a packaged connector, which these checks cannot open");
          continue;
        }
        const path = x.replaceAll("\\", "/").replace(/^(?:\.\/+)+/, "").replace(/\/+$/, "").replace(/^\.$/, "");
        if (path.startsWith("/") || /^[a-z]:/i.test(path) || path.split("/").includes("..")) r.unfinished("its description names a place outside its own folder");
        else out.push({ role, path });
      } else if (role === "command" && isObj(x)) {
        for (const c of Object.values(x)) {
          if (!isObj(c)) continue;
          if (typeof get(c, "source") === "string") out.push({ role, path: (get(c, "source") as string).replaceAll("\\", "/").replace(/^(?:\.\/+)+/, "") });
          loadCommands(text(get(c, "content")), file, true, r);
          toolFacts(get(c, "allowedTools"), "allowedTools", file, src, r);
        }
      } else if (role !== "command" && role !== "agent" && role !== "skills" && role !== "manifest") jsonFacts(role, x, file, src, r);
      else r.unfinished(`the plug-in description ${JSON.stringify(file)} has an unknown form`);
    }
  }
  return out;
}
