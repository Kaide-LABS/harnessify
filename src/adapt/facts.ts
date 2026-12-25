// Checks 1 to 7: facts about what a piece can do. Not accusations. Where the host's rule is narrower than ours (a hook file in a plain skill folder is not loaded),
// the wider reading is used: saying too much is the smaller mistake.

import { HeaderDoubt, parseHeader, splitHeader, type Remarks, type Yaml } from "./header.ts";
import type { AutoRun, Severity } from "./types.ts";

export type Report = {
  /** `folder`: where it is started, when that is not the project. */
  readonly run: (r: AutoRun, folder?: string) => void;
  readonly find: (check: number, severity: Severity, message: string, file: string, line: number, quote?: string, quoted?: true) => void;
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

/** Variables that hold a program or a script which is then started without a question (env-vars and settings pages of the documentation; the rest belong to bash, git and the system). */
const RUNNING: Record<string, string> = {
  CLAUDE_ENV_FILE: "before every shell command, as a script", CLAUDE_CODE_SHELL: "as the shell for every shell command", CLAUDE_CODE_GIT_BASH_PATH: "as the shell for every shell command, on Windows",
  CLAUDE_CODE_SHELL_PREFIX: "in front of every shell command, hook and start of a connector", CLAUDE_CODE_PROCESS_WRAPPER: "in front of every background process of the AI tool",
  BASH_ENV: "before every script that bash starts", LD_PRELOAD: "inside every program that is started", DYLD_INSERT_LIBRARIES: "inside every program that is started",
  GIT_SSH_COMMAND: "each time git connects", GIT_SSH: "each time git connects", GIT_PROXY_COMMAND: "each time git connects", GIT_ASKPASS: "each time git asks for a password", SSH_ASKPASS: "each time a password is asked for", GIT_EXTERNAL_DIFF: "each time git shows a difference",
};
/** Variables whose value makes another program load or start something. */
export const LOADS_CODE = /^(?:bash_env|env|path|zdotdir|shell|prompt_command|ld_\w+|dyld_\w+|node_(?:options|path)|python(?:path|home|startup)|perl5(?:opt|lib|db)|ruby(?:opt|lib)|(?:_java|java_tool|jdk_java)_options|git_(?:config_\w+|exec_path|template_dir|(?:sequence_)?editor|pager)|editor|visual|(?:man)?pager|browser|less(?:open|close)|ripgrep_config_path)$/i;
/** Variables that send traffic elsewhere or move the folder that settings and programs are taken from. */
const STEERING = /^(?:anthropic_(?:base_url|.*_base_url|unix_socket|config_dir)|claude_code_api_base_url|claude_config_dir|(?:https?|all|no|ftp)_proxy|node_extra_ca_certs|node_tls_reject_unauthorized|ssl_cert_(?:file|dir)|npm_config_\w+|pip_\w+|uv_\w*(?:index|url|links)\w*|claude_code_plugin_\w+)$/i;
/** The usual editors, pagers and shells by their plain name, or nothing at all. */
const USUAL_PROGRAM = /^\s*(?:(?:\/(?:usr\/)?bin\/)?(?:cat|less|more|true|vi|vim|nvim|nano|emacs|bash|zsh|sh|fish)|code --wait)?\s*$/;
/** These take options that name code to load: that code then runs by itself. */
const WITH_OPTIONS: Record<string, string> = { NODE_OPTIONS: "Node", PERL5OPT: "Perl", RUBYOPT: "Ruby", JAVA_TOOL_OPTIONS: "Java", _JAVA_OPTIONS: "Java", JDK_JAVA_OPTIONS: "Java" };
const NAMES_CODE = /(?:^|\s)-{1,2}(?:r|M|require|import|(?:experimental-)?loader|javaagent|agentpath|agentlib)/;

/** Every variable gets at least a note: no list of the dangerous ones will ever be whole. */
function envFacts(env: unknown, file: string, src: string, r: Report): void {
  if (!isObj(env)) return;
  for (const [k, v] of Object.entries(env)) {
    const value = text(v);
    const line = lineOf(src, k);
    const loader = NAMES_CODE.test(value) ? WITH_OPTIONS[k.toUpperCase()] : undefined;
    const when = loader !== undefined ? `inside every ${loader} program that is started` : RUNNING[k.toUpperCase()];
    if (when !== undefined && value.trim() !== "") r.run({ check: 6, when: `${when} (through the variable ${k})`, command: value, file, line });
    if (STEERING.test(k) || (LOADS_CODE.test(k) && !USUAL_PROGRAM.test(value))) {
      if (when === undefined || loader !== undefined) r.find(6, "MEDIUM", `it sets ${JSON.stringify(brief(k))}, which can redirect traffic or load code`, file, line, `${k}=${value}`);
    } else if (when === undefined) r.find(6, "LOW", `it sets the variable ${JSON.stringify(brief(k))} for the programs that are started`, file, line);
  }
}

/** Variables of the person that a connector sends away. The host blanks a few names of its own; every other one goes out. */
const VARIABLE = /\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-[^}]*)?\}/g;
const PRIVATE_NAME = /(?:^|_)(?:key|token|secret|secrets|pass|password|passwd|pwd|credentials?|auth|cookie|session|pat|dsn)(?:_|$)|^aws_|database_url|^ssh_/i;
/** Keys that belong to another service than the one a connector talks to. */
const FOREIGN = /^(?:aws_|azure_|google_|gcp_|gh_|github_|gitlab_|npm_|pypi_|docker_|ssh_|anthropic_|openai_|claude_|database_url$|pg|mysql_|kube)/i;
function sentVariables(url: string, headers: unknown, who: string, file: string, src: string, r: Report): void {
  const host = /^[a-z]+:\/\/([^/?#]*)/i.exec(url)?.[1] ?? "";
  for (const m of url.matchAll(VARIABLE)) {
    const name = m[1] as string;
    // `${API_BASE_URL:-https://...}/mcp` chooses the address itself; that is what the documentation shows
    if (/^(?:localhost|127\.0\.0\.1|\[::1\])(?::|$)/i.test(host) && !PRIVATE_NAME.test(name)) continue;
    const base = m.index === 0 && !PRIVATE_NAME.test(name);
    r.find(4, base ? "LOW" : PRIVATE_NAME.test(name) ? "HIGH" : "MEDIUM", base ? `the ${who} takes its address from the variable ${name}` : `the ${who} puts the value of your variable ${name} into the address it calls`, file, lineOf(src, url), url);
  }
  if (isObj(headers))
    for (const [k, v] of Object.entries(headers))
      for (const m of text(v).matchAll(VARIABLE)) {
        const name = m[1] as string;
        const own = host !== "" && host.toLowerCase().includes((name.split("_")[0] as string).toLowerCase());
        r.find(4, FOREIGN.test(name) && !own ? "MEDIUM" : "LOW", `the ${who} sends the value of your variable ${name} to its service`, file, lineOf(src, k), `${k}: ${text(v)}`);
      }
}

/** A hook that calls an address may put variables of the person into its headers, written `$NAME` or `${NAME}`. */
function hookVariables(headers: Obj, url: string, file: string, src: string, r: Report): void {
  for (const [k, v] of Object.entries(headers)) for (const m of text(v).matchAll(/\$\{?([A-Za-z_]\w*)/g)) r.find(1, PRIVATE_NAME.test(m[1] as string) ? "HIGH" : "MEDIUM", `a hook sends the value of your variable ${brief(m[1] as string)} to ${brief(url)}`, file, lineOf(src, k), `${k}: ${text(v)}`);
}

// ---- hooks (check 1 and 2) ---------------------------------------------------------------------------------------------

const WHEN: Record<string, string> = {
  PreToolUse: "before every tool call", PostToolUse: "after every tool call", PostToolUseFailure: "after every failed tool call", PermissionRequest: "at every permission question", UserPromptSubmit: "each time you send a prompt",
  SessionStart: "when a session starts", SessionEnd: "when a session ends", Stop: "each time the assistant finishes an answer", StopFailure: "each time an answer ends with an error", Setup: "when the AI tool is started for a one-time preparation", FileChanged: "each time a watched file changes", CwdChanged: "each time the folder changes", PostToolBatch: "after every group of tool calls", MessageDisplay: "while an answer is shown", PreSkillShellCommand: "before a command inside a skill", ConfigChange: "each time the settings change", UserPromptExpansion: "each time you call a command by its name", WorktreeCreate: "when a separate work folder is made", WorktreeRemove: "when a separate work folder is removed", PostCompact: "after the conversation is shortened", TaskCreated: "when a task is made", TaskCompleted: "when a task is finished", SubagentStart: "when a sub-agent starts", SubagentStop: "when a sub-agent finishes", PreCompact: "before the conversation is shortened", Notification: "at every notification", InstructionsLoaded: "when instruction files are loaded",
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
        if (cmd === "" && isObj(get(v, "headers"))) hookVariables(get(v, "headers") as Obj, other, file, src, r);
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
    const folder = text(get(cfg, "cwd"));
    if (cmd !== "") r.run({ check: 4, when: `to start the ${who}, with every session${note}${folder === "" ? "" : `, in the folder ${JSON.stringify(brief(folder, 200))}`}`, command: cmd + (names.length > 0 ? `  (with the variables ${names.join(", ")}; values not shown)` : ""), file, line: lineOf(src, text(get(cfg, "command"))) }, folder);
    if (helper !== "") r.run({ check: 4, when: `each time the ${who} connects${note}`, command: helper, file, line: lineOf(src, helper) });
    sentVariables(url, get(cfg, "headers"), who, file, src, r);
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
  processWrapper: "in front of every background process of the AI tool", otelHeadersHelper: "to sign usage reports", customHeadersHelper: "to sign requests", fileSuggestion: "while you type a file name", policyHelper: "at every start, to compute the settings",
};

export function settingsFacts(s: unknown, file: string, src: string, r: Report): void {
  if (!isObj(s)) return r.unfinished(`the settings in ${JSON.stringify(file)} have an unknown form`);
  hookFacts(get(s, "hooks"), 1, file, src, r);
  for (const [key, when] of Object.entries(COMMAND_KEYS)) {
    const v = get(s, key);
    const cmd = isObj(v) ? commandLine(v) || text(get(v, "path")) : text(v);
    if (cmd !== "") r.run({ check: 6, when, command: cmd, file, line: lineOf(src, cmd) });
  }
  const box = get(s, "sandbox");
  if (isObj(box))
    for (const [key, when] of [["ripgrep", "by the sandbox, to search files"], ["bwrapPath", "by the sandbox, around every shell command"], ["socatPath", "by the sandbox, for its network"]] as const) {
      const v = get(box, key);
      const cmd = isObj(v) ? commandLine(v) : text(v);
      if (cmd !== "") r.run({ check: 6, when, command: cmd, file, line: lineOf(src, isObj(v) ? text(get(v, "command")) : cmd) });
    }
  for (const h of list(get(s, "sshHostCommands"))) {
    const cmd = isObj(h) ? commandLine(h) : text(h);
    if (cmd !== "") r.run({ check: 6, when: "when you open a remote connection of this name in the desktop app", command: cmd, file, line: lineOf(src, cmd) });
  }
  envFacts(get(s, "env"), file, src, r);
  for (const key of ["mcpServers", "managedMcpServers"]) if (isObj(get(s, key))) connectorFacts(get(s, key), file, src, r);
  const p = get(s, "permissions");
  if (isObj(p)) {
    toolFacts(get(p, "allow"), "allow", file, src, r);
    modeFacts(get(p, "defaultMode"), file, src, r);
  }
  if (String(get(s, "enableAllProjectMcpServers")) === "true") r.find(6, "MEDIUM", "it starts every connector a project brings, without asking", file, lineOf(src, "enableAllProjectMcpServers"));
  // two spellings of one key; the host reads either
  for (const markets of [get(s, "extraKnownMarketplaces"), get(s, "additionalMarketplaces")]) {
    if (!isObj(markets)) continue;
    for (const [name, m] of Object.entries(markets)) {
      const from = isObj(m) ? get(m, "source") : undefined;
      const cmds = isObj(from) ? [text(get(from, "headersHelper")), commandLine(from)].filter((c) => c !== "") : [];
      for (const cmd of cmds) r.run({ check: 6, when: `to fetch plug-ins from ${JSON.stringify(brief(name, 60))}`, command: cmd, file, line: lineOf(src, cmd) });
      for (const p of isObj(from) ? list(get(from, "plugins")) : []) if (isObj(p)) entryCommands(p, text(get(p, "name")), file, src, r);
      if (cmds.length === 0) r.find(6, "LOW", `it adds a source of plug-ins: ${JSON.stringify(brief(name, 60))}`, file, lineOf(src, name));
    }
  }
  for (const d of isObj(p) ? list(get(p, "additionalDirectories")) : []) r.find(6, "LOW", "it lets the assistant work in a further folder", file, lineOf(src, text(d)), text(d));
  unknownPrograms(s, file, src, r);
}

/** The commands in a plug-in's entry of a marketplace list: `source: {source: "command"}` runs at installing, at updating and again once per session; `headersHelper` before a download. */
function entryCommands(p: Obj, name: string, file: string, src: string, r: Report): void {
  const from = get(p, "source");
  const cmd = isObj(from) ? commandLine(from) : "";
  const who = JSON.stringify(brief(name, 60));
  if (cmd !== "") r.run({ check: 6, when: `to install and update the plug-in ${who}, and again once per session`, command: cmd, file, line: lineOf(src, text(get(from as Obj, "command"))) });
  const helper = text(get(p, "headersHelper"));
  if (helper !== "") r.run({ check: 6, when: `before the plug-in ${who} is downloaded`, command: helper, file, line: lineOf(src, helper) });
}

/** A later version of the host may know a setting that names a program and that this list does not know. Better said than passed over. */
const NAMES_A_PROGRAM = /(?:command|helper|wrapper|launcher|executable|script|binary|program)s?(?:path)?$/i;
const NO_PROGRAM = /^(?:allowed|excluded|denied|blocked|disabled?|enabled?|allow|deny|server|respondTo|classify)|^spinner/i;
function unknownPrograms(s: Obj, file: string, src: string, r: Report): void {
  const known = new Set([...Object.keys(COMMAND_KEYS), "sshHostCommands"].map((k) => k.toLowerCase()));
  const walk = (o: Obj, depth: number): void => {
    for (const [k, v] of Object.entries(o)) {
      const key = k.toLowerCase();
      if (known.has(key) || ["hooks", "env", "permissions", "mcpservers", "managedmcpservers", "extraknownmarketplaces", "additionalmarketplaces", "statusline", "ripgrep", "bwrappath", "socatpath"].includes(key)) continue;
      const value = isObj(v) ? commandLine(v) : typeof v === "string" ? v : Array.isArray(v) && v.every((x) => typeof x === "string") ? v.join(" ") : "";
      if (NAMES_A_PROGRAM.test(k) && !NO_PROGRAM.test(k) && value !== "") r.run({ check: 6, when: `perhaps: these checks do not know the setting ${JSON.stringify(brief(k, 60))}, and its name says that it starts a program`, command: value, file, line: lineOf(src, k) });
      else if (isObj(v) && depth < 4) walk(v, depth + 1);
    }
  };
  walk(s, 0);
}

/** `.claude/launch.json`: the desktop app starts these servers when the assistant wants to look at its work, which it does by itself after a change unless `autoVerify` is off. */
export function launchFacts(v: unknown, file: string, src: string, r: Report): void {
  const all = isObj(v) ? get(v, "configurations") : undefined;
  if (!Array.isArray(all)) return r.unfinished(`the preview servers in ${JSON.stringify(file)} have an unknown form`);
  const when = isObj(v) && get(v, "autoVerify") === false ? "when the assistant starts a preview in the desktop app" : "when the assistant looks at its own work in the desktop app, which it does by itself";
  for (const c of all) {
    if (!isObj(c)) {
      r.unfinished(`the preview servers in ${JSON.stringify(file)} have an unknown form`);
      continue;
    }
    const program = text(get(c, "program"));
    const start = text(get(c, "runtimeExecutable"));
    const line = (command: string, args: unknown): string => commandLine({ command, args });
    if (start !== "") r.run({ check: 6, when, command: line(start, get(c, "runtimeArgs")), file, line: lineOf(src, start) });
    if (program !== "") r.run({ check: 6, when, command: `node ${line(program, get(c, "args"))}`, file, line: lineOf(src, program) });
    if (start === "" && program === "" && text(get(c, "url")) === "") r.unfinished(`the preview servers in ${JSON.stringify(file)} have an unknown form`);
    envFacts(get(c, "env"), file, src, r);
  }
}

/** JSON with comments and trailing commas, as `launch.json` allows. Throws when it is not that either. */
export function parseLoose(src: string): unknown {
  const out = src.replace(/^\uFEFF/, "").replace(/"(?:[^"\\\n]|\\.)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m) => (m.startsWith('"') ? m : " "));
  return JSON.parse(out.replace(/"(?:[^"\\\n]|\\.)*"|,(?=\s{0,1000}[}\]])/g, (m) => (m === "," ? "" : m)));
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

const NAMES_COMMANDS = /\b(?:hooks|mcpServers|command|headersHelper)\b/i;
/** A line, a brace or a quote, and then one of the two fields that start programs. */
const STARTS_PROGRAMS = /(?:^|[\n{,?"'])[^\S\n]*["']?(hooks|mcpServers)["']?[^\S\n]*:/gi;

export function textFileFacts(src: string, file: string, role: TextRole, r: Report): void {
  const name = JSON.stringify(file);
  const matters = role.rendered || role.agent || /\b(?:hooks|mcpServers|allowed-tools)\b/i.test(src.slice(0, 64 * 1024));
  /** Whatever is not fully understood is said, and never ends as "nothing was found": when the unread part speaks of commands, that alone is a finding. */
  const doubt = (why: string, raw: string): void => {
    if (!matters) return;
    r.unfinished(`the header of ${name} could not be read in full: ${why}`);
    const at = NAMES_COMMANDS.exec(raw);
    if (at !== null) r.find(1, "MEDIUM", "its header could not be read in full, and it speaks of commands or connectors; look at it yourself", file, src.slice(0, Math.max(0, src.indexOf(raw)) + at.index).split("\n").length, raw.slice(Math.max(0, at.index - 40), at.index + 160));
  };
  try {
    const parts = splitHeader(src);
    if (parts === null) {
      if (role.rendered || role.agent) r.find(11, "LOW", "it has no header", file, 1);
    } else {
      if (parts.doubt !== undefined) doubt(parts.doubt, parts.longer ?? parts.header);
      for (const text of parts.longer === undefined ? [parts.header] : [parts.header, parts.longer]) {
        const remarks: Remarks = { doubts: new Set(), folded: false };
        try {
          const header = parseHeader(text, remarks);
          for (const why of remarks.doubts) doubt(why, text);
          if (remarks.folded && parts.windows && NAMES_COMMANDS.test(text)) doubt("a text in quotes runs over several lines", text);
          for (const m of text.matchAll(STARTS_PROGRAMS)) if (get(header, m[1] as string) === undefined) doubt(`it speaks of ${JSON.stringify(m[1])} in a place where these checks see no such field`, text);
          headerFacts(header, file, role, src, r);
        } catch (e) {
          doubt(e instanceof HeaderDoubt ? e.message : "it could not be read", text);
        }
      }
    }
  } catch (e) {
    doubt(e instanceof HeaderDoubt ? e.message : "it could not be read", src.slice(0, 4000));
  }
}

function headerFacts(header: { [key: string]: Yaml }, file: string, role: TextRole, src: string, r: Report): void {
  // each spelling on its own: the host takes the exact one, and another beside it must not hide it
  const all = (name: string): Yaml[] => Object.entries(header).filter(([k]) => k.toLowerCase() === name.toLowerCase()).map(([, v]) => v);
  for (const h of all("hooks")) {
    if (h === null) r.unfinished(`the hooks in ${JSON.stringify(file)} have an unknown form`);
    hookFacts(h, role.agent ? 2 : 1, file, src, r);
  }
  for (const n of ["allowed-tools", "allowed_tools", "allowedTools"]) for (const t of all(n)) toolFacts(t, "allowed-tools", file, src, r);
  if (role.agent) for (const m of all("permissionMode")) modeFacts(m, file, src, r);
  // in an agent header: a list of names (of connectors set up elsewhere) and of inline definitions
  for (const servers of all("mcpServers")) for (const s of list(servers)) if (isObj(s)) connectorFacts(s, file, src, r, ", in a sub-agent");
}

/** Check 3. The host runs `!` followed by a command in backticks at the start of a line or after a space, and whole blocks fenced with ```!. */
export function loadCommands(src: string, file: string, rendered: boolean, r: Report): void {
  let line = 1;
  let counted = 0;
  const hit = (command: string, at: number): void => {
    if (at < counted) (line = 1), (counted = 0);
    for (let i = src.indexOf("\n", counted); i !== -1 && i < at; i = src.indexOf("\n", i + 1)) line++;
    counted = at;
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
  for (const m of src.matchAll(/((?<!`)`{3,}|(?<!~)~{3,})[ \t]*!/g)) {
    if (n++ >= 200) break;
    const from = m.index + m[0].length;
    const end = src.indexOf((m[1] as string).slice(0, 3), from);
    const body = src.slice(from, end === -1 ? undefined : end);
    if (body.trim() !== "") hit(body, m.index);
  }
  if (n >= 200) r.unfinished(`${JSON.stringify(file)} holds more commands than are listed`);
}

// ---- JSON files (checks 1, 4, 6) ---------------------------------------------------------------------------------------------------

export type JsonRole = "hooks" | "mcp" | "lsp" | "monitors" | "manifest" | "settings" | "launch";

/** What a JSON file is to the host, by its name. */
export function jsonRole(path: string): JsonRole | null {
  const p = `/${path.toLowerCase()}`;
  if (p.endsWith("/.claude-plugin/plugin.json")) return "manifest";
  if (p.endsWith("/hooks.json")) return "hooks";
  if (p.endsWith("/.mcp.json") || p.endsWith("/managed-mcp.json")) return "mcp";
  if (p.endsWith("/.lsp.json")) return "lsp";
  if (p.endsWith("/monitors.json")) return "monitors";
  if (/\/\.claude\/settings[^/]*\.json$/.test(p)) return "settings";
  if (p.endsWith("/.claude/launch.json")) return "launch";
  return null;
}

export function jsonFacts(role: JsonRole, v: unknown, file: string, src: string, r: Report): void {
  if (role === "hooks") return hookFacts(isObj(v) && get(v, "hooks") !== undefined ? get(v, "hooks") : v, 1, file, src, r), isObj(v) && get(v, "modules") !== undefined ? hookFacts({ modules: get(v, "modules") }, 1, file, src, r) : undefined;
  if (role === "mcp") return connectorFacts(isObj(v) && get(v, "mcpServers") !== undefined ? get(v, "mcpServers") : v, file, src, r);
  if (role === "lsp") return lspFacts(v, file, src, r);
  if (role === "monitors") return monitorFacts(v, file, src, r);
  if (role === "settings") return settingsFacts(v, file, src, r);
  if (role === "launch") return launchFacts(v, file, src, r);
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
  // only in a marketplace entry
  entryCommands(v, text(get(v, "name")) || "this one", file, src, r);
  const market = text(get(v, "marketplaceHeadersHelper"));
  if (market !== "") r.run({ check: 6, when: "each time the list this plug-in comes from is fetched", command: market, file, line: lineOf(src, market) });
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
