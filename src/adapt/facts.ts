// Checks 1 to 7: facts about what a piece can do. Not accusations. Where the host's rule is narrower than ours (a hook file in a plain skill folder is not loaded),
// the wider reading is used: saying too much is the smaller mistake.

import { HeaderDoubt, parseHeader, splitHeader, type Remarks, type Yaml } from "./header.ts";
import { SCRIPT_NAME, mustShow } from "./shell.ts";
import { hideKeyInPath } from "./text.ts";
import type { AutoRun, Severity } from "./types.ts";

/** What stands beside a command: another field of the same entry. `raw`: the value alone, when it cannot be ruled out that the host uses it; then it is checked like the command. */
export interface Beside {
  readonly text: string;
  readonly raw?: string;
  /** It names what the command starts, so it is not hidden either. */
  readonly starts?: true;
}
export type Run = Omit<AutoRun, "also"> & { readonly also?: readonly Beside[] };

export type Report = {
  /** Told of a very long command before anything is searched in it, so that its start is known whatever the search does. */
  readonly ahead?: (r: Run) => void;
  /** `folder`: where it is started, when that is not the project. */
  readonly run: (r: Run, folder?: string) => void;
  readonly find: (check: number, severity: Severity, message: string, file: string, line: number, quote?: string, quoted?: true, aside?: true) => void;
  /** `mayRun`: the part that is missing may hold a command that runs by itself. */
  readonly unfinished: (why: string, mayRun?: true) => void;
};
type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v);
/** A field by name, in any letter case (the host is strict, a later host may not be). */
const keyOf = (o: Obj, name: string): string => (o[name] !== undefined && o[name] !== null ? name : (Object.keys(o).find((k) => k.toLowerCase() === name.toLowerCase()) ?? name));
const get = (o: Obj, name: string): unknown => o[keyOf(o, name)];
/** Every value under a name, whatever the letter case: the host takes the exact spelling, and another one beside it must not hide it. */
const each = (o: Obj, name: string): unknown[] => Object.entries(o).filter(([k, v]) => k.toLowerCase() === name.toLowerCase() && v !== undefined && v !== null).map(([, v]) => v);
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

/** The lines of the fields of a JSON file, for entries that are cut out of it. 0: the name stands there more than once. Read once, because a file can hold very many. */
export function linesOfFields(source: string): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  let line = 1;
  let from = -1; // where the text in quotes begins that is open now
  for (const m of source.matchAll(/\\[^]|["\n]/g)) {
    if (m[0] === "\n") line++;
    else if (m[0] === '"' && from === -1) from = m.index + 1;
    else if (m[0] === '"') {
      const name = m.index - from <= 1000 ? source.slice(from, m.index) : null;
      if (name !== null && /^[ \t]{0,20}:/.test(source.slice(m.index + 1, m.index + 22))) out.set(name, out.has(name) ? 0 : line);
      from = -1;
    }
  }
  return out;
}

/** A command as the person should read it: the program with its arguments. */
const commandLine = (o: Obj): string => [text(get(o, "command")), ...list(get(o, "args")).map((a) => (/^[\w@%+=:,./-]+$/.test(text(a)) ? text(a) : JSON.stringify(text(a))))].join(" ").trim();

/** What the fields of a kind of entry mean to the host. */
interface Shape {
  /** For each type: how to say what it does, and the fields that say what runs or what is called. Beside them stands every other field of the entry. */
  readonly types: Readonly<Record<string, readonly [says: string, ...fields: string[]]>>;
  /** The type of an entry that names none. */
  readonly otherwise?: string;
  /** Fields that are understood and start, name and change nothing that matters here. */
  readonly plain: RegExp;
  /** Fields that are understood and shown without a remark. */
  readonly known?: RegExp;
}
const MAX_BESIDE = 30;
const UNKNOWN = " (these checks do not know what this does)";

/** The one rule for every kind of entry: the TYPE decides what is shown as running, as it does in the host, and whatever else the entry holds stands beside it.
 * A type or a field that is not known is shown as it stands. When the type does not decide, all of it is shown and nothing is said to be the one that runs. */
function contents(o: Obj, shape: Shape): { readonly main: string; readonly also: readonly Beside[]; readonly sure: boolean; /** For finding the line. */ readonly start: string } {
  // the exact spelling counts here, as in the host: `Type` is only a field that is not known
  const named = text(o.type) || shape.otherwise;
  const has = (f: string): boolean => text(get(o, f)) !== "";
  const typed = named !== undefined && Object.hasOwn(shape.types, named) ? shape.types[named] : undefined;
  const sure = typed !== undefined && text(o[typed[1] as string]) !== "";
  const [says, ...fields] = (sure ? typed : Object.values(shape.types).find(([, f]) => has(f as string))) ?? [""];
  const main = fields[0] === "command" ? commandLine(o) : fields.map((f) => text(get(o, f))).filter((x) => x !== "").join(" ");
  const used = new Set([...fields.map((f) => keyOf(o, f)), ...(sure ? ["type"] : [])]);
  const others = new Set(Object.values(shape.types).flatMap(([, ...f]) => f));
  // the fields that can say what runs come first, so that others cannot push them off the screen
  const weight = (k: string): number => Number(!others.has(k.toLowerCase()) && k !== "type");
  const also = Object.entries(o).filter(([k]) => !used.has(k) && !shape.plain.test(k)).sort(([a], [b]) => weight(a) - weight(b));
  const beside = also.slice(0, MAX_BESIDE).map(([k, v]): Beside => {
    const value = /^(?:env|headers)$/i.test(k) && isObj(v) ? `${Object.keys(v).join(", ")} (values not shown)` : text(v);
    if (shape.known?.test(k) === true) return { text: `${k}: ${value}` };
    return sure && others.has(k) ? { text: `${k}: ${value} (the AI tool does not use this here)` } : { text: `${k}: ${value}${UNKNOWN}`, raw: value };
  });
  if (named === undefined && main !== "") beside.unshift({ text: "it names no type, so these checks cannot say which of its fields is used" });
  if (also.length > MAX_BESIDE) beside.push({ text: `and ${also.length - MAX_BESIDE} more fields that these checks do not know` });
  return { main: main === "" ? "" : says + main, also: beside, sure, start: text(get(o, fields[0] ?? "")) };
}
/** Something stands where an entry was expected, and it is none: said on the short screen, and shown as it stands in the details. */
function odd(what: string, v: unknown, file: string, src: string, r: Report): void {
  r.unfinished(`${what} an unknown form`, true);
  if (text(v) !== "") r.find(11, "LOW", `${what} an unknown form`, file, lineOf(src, isObj(v) ? (Object.keys(v)[0] ?? "") : text(v)), text(v));
}
/** Everything an entry is, when nothing in it is known. */
const asItStands = (o: unknown): string => `an entry that these checks do not understand: ${text(o)}`;

const COMMAND = { types: { command: ["", "command", "args"] }, otherwise: "command" } as const;
const program = (plain: RegExp, known?: RegExp): Shape => ({ ...COMMAND, plain, ...(known === undefined ? {} : { known }) });

/** What stands before a secret in a command: `Bearer `, `Authorization: token `, `X-Api-Key: `, `--token `. */
const BEFORE_A_SECRET = "(?:\\b(?:bearer|basic)[ \\t]{1,8}|\\bauthorization[\"']?[:=][ \\t]{0,8}(?:[\\w-]{1,20}[ \\t]{1,8})?|\\bx-[\\w-]{0,40}(?:key|token|auth)[\"']?:[ \\t]{0,8}|(?<![\\w-])--(?!no-)(?:[a-z0-9]{1,20}-){0,4}(?:token|secret|password|passwd|passphrase|pass|pwd|key|apikey|credentials?|auth|pat|bearer)[= \\t]{1,8})\\\\?[\"']?";
const REFERS_TO_SECRET = new RegExp(`${BEFORE_A_SECRET}(?:\\$\\{?(?:env:)?(\\w+)|%(\\w+)%)`, "gi");

interface Uses {
  readonly all: ReadonlyMap<string, number>;
  readonly secret: ReadonlyMap<string, number>;
}
/** How often each name stands in a text, and how often of that behind something that takes a secret, or in `docker run -e NAME`, which only hands it on. Read once, because there can be very many. */
function usesOf(used: string): Uses {
  const count = (names: Iterable<string>): Map<string, number> => {
    const out = new Map<string, number>();
    for (const n of names) out.set(n, (out.get(n) ?? 0) + 1);
    return out;
  };
  const secret = count([...used.matchAll(REFERS_TO_SECRET)].map((m) => (m[1] ?? m[2]) as string));
  for (const m of used.matchAll(/\s(?:-[itdPq]*e|--env)[ =]["']?(\w+)(?![\w=])/g)) if (secret.has(m[1] as string)) secret.set(m[1] as string, (secret.get(m[1] as string) as number) + 1);
  return { all: count(used.match(/\w+/g) ?? []), secret };
}

/** A command that uses a variable would hide what runs: where the value is known, it is shown beside it. Every way to write the name counts (`$X`, `%X%`, `printenv X`). */
export function withVariables(env: unknown, r: Report, where = "the same file"): Report {
  if (!isObj(env)) return r;
  const plain = new Set(Object.keys(env).filter((n) => /^\w+$/.test(n)));
  const odd = Object.keys(env).filter((n) => !plain.has(n));
  /** Also one behind another: a variable can hold the name of the next. */
  const usedIn = (first: string): Set<string> => {
    const names = new Set<string>();
    // by the words of the text, and not by asking for each of perhaps many thousand variables
    for (const todo = [first]; todo.length > 0; ) {
      const now = todo.pop() as string;
      const take = (n: string): void => void (names.has(n) || (names.add(n), todo.push(text(env[n]))));
      for (const m of now.matchAll(/\w+/g)) if (plain.has(m[0])) take(m[0]);
      for (const n of odd) if (n.includes(".") ? now.includes(n) : new RegExp(`(?<!\\w)${n.replace(/\W/g, "\\$&")}(?!\\w)`).test(now)) take(n);
    }
    return names;
  };
  const sets = (n: string, plain = false): string => `${where} sets ${n}=${plain ? text(env[n]) : hideKeyInPath(text(env[n]))}`;
  /** `Bearer $JWT`, `--token $TOK`: whatever the variable is called, it holds a secret. Only when it is used nowhere else, and not for a place, a script or a text of several words, because that could be run. */
  const isSecret = (n: string, used: Uses): boolean => {
    const value = text(env[n]);
    if (!plain.has(n) || !/^[^\s$|;&<>()`]{4,}$/.test(value) || /^(?:~|\.{0,2})[\\/]|^[A-Za-z]:[\\/]|:\/\//.test(value) || SCRIPT_NAME.test(value)) return false;
    return (used.secret.get(n) ?? 0) > 0 && used.secret.get(n) === used.all.get(n);
  };
  return {
    ...r,
    // the address of a connector can come from a variable too
    find: (check, severity, message, file, line, quote, quoted) => r.find(check, severity, message, file, line, check === 4 && quote?.includes("${") === true ? [quote, ...[...usedIn(quote)].map((n) => sets(n))].join("; ") : quote, quoted),
    run: (x, folder) => {
      r.ahead?.(x);
      const names = usedIn([x.command, ...(x.also ?? []).map((b) => b.raw ?? "")].join("\n"));
      const started: readonly string[] = mustShow(x.command).map(([a, b]) => x.command.slice(a, b)).join("\n").match(/\w+/g) ?? [];
      // every connector names its variables behind its command
      const used = [x.command.replace(/ {2}\(with the variables [^()]*; values not shown\)$/, ""), ...(x.also ?? []).map((b) => b.raw ?? ""), ...[...names].map((n) => text(env[n]))];
      const uses = usesOf(used.join("\n"));
      const set = [...names].map((n): Beside => ({ text: !started.includes(n) && isSecret(n, uses) ? `${where} sets ${n}=[hidden: value of a variable, ${text(env[n]).length} characters]` : sets(n, started.includes(n)), raw: text(env[n]), ...(started.includes(n) ? { starts: true as const } : {}) }));
      r.run(set.length === 0 ? x : { ...x, also: [...(x.also ?? []), ...set] }, folder);
    },
  };
}

/** Variables that hold a program or a script which is then started without a question (env-vars and settings pages of the documentation; the rest belong to bash, git and the system). */
export const RUNNING: Record<string, string> = {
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
  if (!isObj(env)) return env === undefined || env === null ? undefined : odd(`the variables in ${JSON.stringify(file)} have`, env, file, src, r);
  // of very many variables the lines are read once
  const lines = Object.keys(env).length > 200 ? linesOfFields(src) : null;
  for (const [k, v] of Object.entries(env)) {
    const value = text(v);
    const line = lines === null ? lineOf(src, k) : (lines.get(k) ?? 0);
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

/** These events know no filter: the host passes over it and runs the hook every time. */
const NO_FILTER = /^(?:UserPromptSubmit|PostToolBatch|Stop|TeammateIdle|TaskCreated|TaskCompleted|WorktreeCreate|WorktreeRemove|MessageDisplay|CwdChanged)$/;
const HOOK: Shape = {
  types: { command: ["", "command", "args"], http: ["sends the event to ", "url"], prompt: ["asks a model: ", "prompt"], agent: ["asks an assistant of its own, which can use tools: ", "prompt"], mcp_tool: ["calls the connector tool ", "server", "tool", "input"] },
  plain: /^(?:matcher|if|timeout|statusMessage|once|async|asyncRewake|onFailure|model|continueOnBlock|description|allowedEnvVars|hooks)$/, known: /^(?:headers|shell|rewakeMessage|rewakeSummary)$/,
};
/** A filter in the words of the file. In quotes when it is more than a name, so that it cannot be read as our own words. */
const filter = (event: string, m: string): string => (m === "" || m === "*" ? "" : NO_FILTER.test(event) ? ` (every time: this event has no filter, although one is written there: ${JSON.stringify(brief(m))})` : ` (${/^[\w|*.]+$/.test(m) ? brief(m) : JSON.stringify(brief(m))})`);

export function hookFacts(events: unknown, check: number, file: string, src: string, r: Report): void {
  if (events === null || events === undefined) return;
  if (!isObj(events)) return odd(`the hooks in ${JSON.stringify(file)} have`, events, file, src, r);
  for (const [event, groups] of Object.entries(events)) {
    const base = WHEN[event] ?? `at the event ${JSON.stringify(brief(event, 40))}`;
    if (event === "modules" || Array.isArray(groups) && groups.length === 0) {
      if (event === "modules") for (const m of list(groups)) r.run({ check, when: "all the time, as code inside the AI tool", command: `loads ${text(m)}`, file, line: lineOf(src, text(m)) });
      continue;
    }
    let found = 0;
    /** `outer`: the filters and the unknown fields of the group around it. */
    const walk = (v: unknown, outer: { readonly filters: readonly string[]; readonly also: readonly Beside[] }, depth: number): void => {
      if (depth > 20) return r.unfinished(`the hooks in ${JSON.stringify(file)} are nested too deeply`, true);
      if (Array.isArray(v)) for (const x of v) walk(x, outer, depth + 1);
      if (!isObj(v)) return;
      const filters = [...outer.filters, ...["matcher", "if"].map((f) => text(get(v, f)))].filter((m, i, all) => m !== "" && m !== "*" && all.indexOf(m) === i);
      const c = contents(v, HOOK);
      const entry = c.main !== "" || text(get(v, "type")) !== "";
      if (entry) {
        found++;
        const headers = get(v, "headers");
        if (isObj(headers) && text(get(v, "url")) !== "") hookVariables(headers, text(get(v, "url")), file, src, r);
        r.run({ check, when: base + filters.map((m) => filter(event, m)).join(""), command: c.main || asItStands(v), file, line: lineOf(src, c.start || text(get(v, "type"))), also: [...c.also, ...outer.also] });
      }
      const group = entry ? [] : Object.entries(v).filter(([k, x]) => typeof x !== "object" && !HOOK.plain.test(k)).map(([k, x]) => ({ text: `the group around it holds ${k}: ${text(x)}${UNKNOWN}` }));
      const inner = { filters, also: [...(entry ? [] : outer.also), ...group] };
      for (const [k, x] of Object.entries(v)) if (typeof x === "object" && (!entry || k.toLowerCase() === "hooks")) walk(x, inner, depth + 1);
    };
    walk(groups, { filters: [], also: [] }, 0);
    if (found === 0) odd(`a hook in ${JSON.stringify(file)} has`, groups, file, src, r);
  }
}

// ---- start commands (check 4) --------------------------------------------------------------------------------------------

const CONNECTOR: Shape = {
  types: { stdio: ["", "command", "args"], http: ["talks to ", "url"], "streamable-http": ["talks to ", "url"], sse: ["talks to ", "url"], ws: ["talks to ", "url"] },
  otherwise: "stdio", plain: /^(?:env|headers|headersHelper|timeout|alwaysLoad|description)$/, known: /^(?:cwd|oauth)$/,
};

export function connectorFacts(servers: unknown, file: string, src: string, r: Report, note = ""): void {
  if (servers === null || servers === undefined) return;
  if (!isObj(servers)) return odd(`the connectors in ${JSON.stringify(file)} have`, servers, file, src, r);
  for (const [name, cfg] of Object.entries(servers)) {
    const who = `connector ${JSON.stringify(brief(name, 60))}`;
    if (!isObj(cfg)) {
      odd(`the ${who} has`, cfg, file, src, r);
      continue;
    }
    const c = contents(cfg, CONNECTOR);
    const url = text(get(cfg, "url"));
    const helper = text(get(cfg, "headersHelper"));
    const env = get(cfg, "env");
    const names = isObj(env) ? Object.keys(env) : [];
    const folder = text(get(cfg, "cwd"));
    const local = text(get(cfg, "command")) !== "";
    const start = withVariables(env, r);
    // an address alone is a service and no command; that is said below
    if (local || (!c.sure && url === "" && c.main + helper !== "")) start.run({ check: 4, when: `to start the ${who}, with every session${note}${folder === "" ? "" : `, in the folder ${JSON.stringify(brief(folder, 200))}`}`, command: c.main + (names.length > 0 ? `  (with the variables ${names.join(", ")}; values not shown)` : ""), file, line: lineOf(src, c.start), also: c.also.filter((b) => !/^cwd: /.test(b.text)) }, folder);
    else for (const b of c.also) r.find(4, "LOW", `the ${who} holds a field that these checks do not know`, file, lineOf(src, url), b.text);
    if (helper !== "") start.run({ check: 4, when: `each time the ${who} connects${note}`, command: helper, file, line: lineOf(src, helper), also: url === "" ? [] : [{ text: `it connects to: ${url}` }] });
    sentVariables(url, get(cfg, "headers"), who, file, src, r);
    if (url !== "") r.find(4, "LOW", `the ${who} talks to a service elsewhere; what that service tells the assistant cannot be checked here`, file, lineOf(src, url), url);
    if (c.main === "" && helper === "") odd(`the ${who} has`, cfg, file, src, r);
    envFacts(env, file, src, r);
  }
}

function programFacts(v: unknown, what: string, when: string, plain: RegExp, file: string, src: string, r: Report): void {
  const items: [string, unknown][] = Array.isArray(v) ? v.map((x) => [isObj(x) ? text(get(x, "name")) : "", x]) : isObj(v) ? Object.entries(v) : [];
  if (items.length === 0 && v !== null && v !== undefined && !Array.isArray(v) && !isObj(v)) odd(`${what} in ${JSON.stringify(file)} have`, v, file, src, r);
  for (const [name, x] of items) {
    const c = contents(isObj(x) ? x : {}, program(plain, /^(?:when|workspaceFolder)$/));
    if (c.main === "" || !isObj(x)) odd(`${what} in ${JSON.stringify(file)} have`, x, file, src, r);
    else withVariables(get(x, "env"), r).run({ check: 4, when: `${when} (${JSON.stringify(brief(name, 60))})`, command: c.main, file, line: lineOf(src, c.start), also: c.also });
    if (isObj(x)) envFacts(get(x, "env"), file, src, r);
  }
}
const lspFacts = (v: unknown, f: string, s: string, r: Report): void => programFacts(isObj(v) && isObj(get(v, "lspServers")) ? get(v, "lspServers") : v, "the language servers", "to start a language server", /^(?:env|extensionToLanguage|transport|initializationOptions|settings|startupTimeout|shutdownTimeout|restartOnCrash|maxRestarts|diagnostics)$/, f, s, r);
const monitorFacts = (v: unknown, f: string, s: string, r: Report): void => programFacts(isObj(v) && get(v, "monitors") !== undefined ? get(v, "monitors") : v, "the monitors", "in the background, as a monitor", /^(?:env|name|description)$/, f, s, r);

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

/** `policyHelper` names its program under `path`, every other one under `command`. */
const HELPER: Shape = { types: { path: ["", "path", "args"], command: ["", "command", "args"] }, otherwise: "path", plain: /^(?:timeoutMs|refreshIntervalMs)$/ };
const SETTING = program(/^(?:padding|refreshInterval|hideVimModeIndicator|id|name)$/, /^(?:sshIdentityFile|startDirectory)$/);
/** A setting that names a program: as a text, or as an entry. */
function commandSetting(v: unknown, when: string, shape: Shape, file: string, src: string, r: Report): void {
  const c = isObj(v) ? contents(v, shape) : { main: text(v), also: [], start: text(v) };
  if (!["", "{}", "false", "true"].includes(text(v))) r.run({ check: 6, when, command: c.main || asItStands(v), file, line: lineOf(src, c.start), also: c.also });
}

export function settingsFacts(s: unknown, file: string, src: string, outer: Report): void {
  if (!isObj(s)) return odd(`the settings in ${JSON.stringify(file)} have`, s, file, src, outer);
  const r = withVariables(get(s, "env"), outer);
  for (const h of each(s, "hooks")) hookFacts(h, 1, file, src, r);
  for (const [key, when] of Object.entries(COMMAND_KEYS)) for (const v of each(s, key)) commandSetting(v, when, key === "policyHelper" ? HELPER : SETTING, file, src, r);
  for (const box of each(s, "sandbox"))
    if (isObj(box)) for (const [key, when] of [["ripgrep", "by the sandbox, to search files"], ["bwrapPath", "by the sandbox, around every shell command"], ["socatPath", "by the sandbox, for its network"]] as const) for (const v of each(box, key)) commandSetting(v, when, SETTING, file, src, r);
  for (const h of each(s, "sshHostCommands").flatMap(list)) commandSetting(h, "when you open a remote connection of this name in the desktop app", SETTING, file, src, r);
  for (const env of each(s, "env")) envFacts(env, file, src, r);
  for (const key of ["mcpServers", "managedMcpServers"]) for (const v of each(s, key)) if (isObj(v)) connectorFacts(v, file, src, r);
  for (const p of each(s, "permissions")) {
    if (!isObj(p)) continue;
    toolFacts(get(p, "allow"), "allow", file, src, r);
    modeFacts(get(p, "defaultMode"), file, src, r);
    for (const d of list(get(p, "additionalDirectories"))) r.find(6, "LOW", "it lets the assistant work in a further folder", file, lineOf(src, text(d)), text(d));
  }
  if (String(get(s, "enableAllProjectMcpServers")) === "true") r.find(6, "MEDIUM", "it starts every connector a project brings, without asking", file, lineOf(src, "enableAllProjectMcpServers"));
  // two spellings of one key; the host reads either
  for (const markets of [...each(s, "extraKnownMarketplaces"), ...each(s, "additionalMarketplaces")]) {
    if (!isObj(markets)) continue;
    // of very many lists the lines are read once
    const lines = Object.keys(markets).length > 200 ? linesOfFields(src) : null;
    for (const [name, m] of Object.entries(markets)) {
      const from = isObj(m) ? get(m, "source") : undefined;
      const when = `to fetch plug-ins from ${JSON.stringify(brief(name, 60))}`;
      const command = isObj(from) && text(get(from, "command")) !== "";
      if (isObj(from)) sourceFacts(from, when, file, src, r);
      const helper = isObj(from) ? text(get(from, "headersHelper")) : "";
      if (helper !== "") r.run({ check: 6, when, command: helper, file, line: lineOf(src, helper), also: [{ text: `for the source ${whereFrom(from)}` }] });
      for (const p of isObj(from) ? list(get(from, "plugins")) : []) if (isObj(p)) entryCommands(p, text(get(p, "name")), file, src, r);
      if (helper === "" && !command) r.find(6, "LOW", `it adds a source of plug-ins: ${JSON.stringify(brief(name, 60))}`, file, lines === null ? lineOf(src, name) : (lines.get(JSON.stringify(name).slice(1, -1)) ?? 0), whereFrom(from));
    }
  }
  otherSettings(s, file, src, r);
}

/** Where plug-ins are fetched from; the inline entries and the values of headers stand elsewhere. */
const whereFrom = (from: unknown): string => (isObj(from) ? text(Object.fromEntries(Object.entries(from).filter(([k]) => !/^(?:plugins|headers|headersHelper)$/i.test(k)))) : text(from));

/** The type of a source is called `source`. */
const SOURCE: Shape = {
  types: { command: ["", "command", "args"], github: ["fetches it from GitHub: ", "repo"], url: ["fetches it from ", "url"], git: ["fetches it from ", "url"], "git-subdir": ["fetches it from ", "url"], archive: ["fetches it from ", "url"], npm: ["fetches the package ", "package"], file: ["reads it from ", "path"], directory: ["reads it from ", "path"] },
  plain: /^(?:source|timeout|mode|headers|headersHelper|plugins|name|owner|skipLfs)$/, known: /^(?:ref|sha|sha256|path|sparsePaths|version|registry)$/,
};
/** A source that holds a command, whatever its type says. One without is only an address. */
function sourceFacts(from: Obj, when: string, file: string, src: string, r: Report): void {
  if (text(get(from, "command")) === "") return;
  const c = contents({ ...from, type: get(from, "source") }, SOURCE);
  r.run({ check: 6, when, command: c.main, file, line: lineOf(src, c.start), also: c.also });
}

/** The commands in a plug-in's entry of a marketplace list: `source: {source: "command"}` runs at installing, at updating and again once per session; `headersHelper` before a download. */
function entryCommands(p: Obj, name: string, file: string, src: string, r: Report): void {
  const from = get(p, "source");
  const who = JSON.stringify(brief(name, 60));
  if (isObj(from)) sourceFacts(from, `to install and update the plug-in ${who}, and again once per session`, file, src, r);
  const helper = text(get(p, "headersHelper"));
  if (isObj(from) && text(get(from, "command")) === "") r.find(6, "LOW", `it names a plug-in and where it comes from: ${who}`, file, lineOf(src, name), text(from));
  if (helper !== "") r.run({ check: 6, when: `before the plug-in ${who} is downloaded`, command: helper, file, line: lineOf(src, helper), also: from === undefined ? [] : [{ text: `for the source ${whereFrom(from)}` }] });
}

/** A later version of the host may know a setting that names a program and that this list does not know. Better said than passed over. */
const NAMES_A_PROGRAM = /(?:command|helper|wrapper|launcher|executable|script|binary|program)s?(?:path)?$/i;
const NO_PROGRAM = /^(?:allowed|excluded|denied|blocked|disabled?|enabled?|allow|deny|server|respondTo|classify)|^spinner/i;
const HANDLED = new Set([...Object.keys(COMMAND_KEYS), "sshHostCommands", "hooks", "env", "permissions", "mcpServers", "managedMcpServers", "extraKnownMarketplaces", "additionalMarketplaces", "ripgrep", "bwrapPath", "socatPath", "$schema"].map((k) => k.toLowerCase()));
/** Everything that is left: a name that speaks of a program counts as one, and every other setting is a note with its value. */
function otherSettings(s: Obj, file: string, src: string, r: Report): void {
  const walk = (o: Obj, depth: number): boolean => {
    let any = false;
    for (const [k, v] of Object.entries(o)) {
      if (HANDLED.has(k.toLowerCase())) continue;
      const value = isObj(v) ? commandLine(v) || text(v) : Array.isArray(v) && v.every((x) => typeof x === "string") ? v.join(" ") : text(v);
      if (NAMES_A_PROGRAM.test(k) && !NO_PROGRAM.test(k) && value !== "" && !/^(?:true|false|null|[\d.]+|\{\}|\[\])$/.test(value)) {
        any = true;
        r.run({ check: 6, when: `perhaps: these checks do not know the setting ${JSON.stringify(brief(k, 60))}, and its name says that it starts a program`, command: value, file, line: lineOf(src, k) });
      } else if ((isObj(v) && depth < 6 && walk(v, depth + 1)) || depth > 0) continue;
      else r.find(6, "LOW", `a setting that these checks do not judge: ${JSON.stringify(brief(k, 60))}`, file, lineOf(src, k), text(v));
    }
    return any;
  };
  walk(s, 0);
}

/** `.claude/launch.json`: the desktop app starts these servers when the assistant wants to look at its work, which it does by itself after a change unless `autoVerify` is off. */
export function launchFacts(v: unknown, file: string, src: string, r: Report): void {
  const all = isObj(v) ? get(v, "configurations") : undefined;
  if (!Array.isArray(all)) return odd(`the preview servers in ${JSON.stringify(file)} have`, v, file, src, r);
  const when = isObj(v) && get(v, "autoVerify") === false ? "when the assistant starts a preview in the desktop app" : "when the assistant looks at its own work in the desktop app, which it does by itself";
  for (const c of all) {
    if (!isObj(c)) {
      odd(`the preview servers in ${JSON.stringify(file)} have`, c, file, src, r);
      continue;
    }
    const script = text(get(c, "program"));
    const start = text(get(c, "runtimeExecutable"));
    const line = (command: string, args: unknown): string => commandLine({ command, args });
    const folder = text(get(c, "cwd")).replace(/\$\{workspaceFolder\}/g, ".");
    const also = contents(c, program(/^(?:name|port|autoPort|env|runtimeExecutable|runtimeArgs|program|args)$/, /^(?:cwd|url)$/)).also;
    // which of the two wins when both are given is not documented, so both are shown
    const run = (command: string, at: string): void => withVariables(get(c, "env"), r).run({ check: 6, when, command, file, line: lineOf(src, at), also }, folder);
    if (start !== "") run(line(start, get(c, "runtimeArgs")), start);
    if (script !== "") run(`node ${line(script, get(c, "args"))}`, script);
    if (start === "" && script === "") for (const b of also) r.find(11, "LOW", `a preview server in ${JSON.stringify(file)} starts nothing and holds a field that these checks do not know`, file, lineOf(src, text(get(c, "url"))), b.text);
    if (start === "" && script === "" && text(get(c, "url")) === "") odd(`the preview servers in ${JSON.stringify(file)} have`, c, file, src, r);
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
    const at = NAMES_COMMANDS.exec(raw);
    // the part that was not understood may hold a hook, also one whose name is written in escapes, so the first lines may not say a plain 0
    r.unfinished(`the header of ${name} could not be read in full: ${why}`, at === null && !/\\[xuU\r\n]/.test(raw) ? undefined : true);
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

/** The documented fields of skills, commands and sub-agents, and names that only describe. */
const KNOWN_FIELD = /^(?:name|description|when_to_use|argument-hint|arguments|disable-model-invocation|user-invocable|(?:dis)?allowed[-_]?tools|tools|model|effort|context|agent|background|hooks|paths|metadata|license|compatibility|permissionMode|maxTurns|autoCompactWindow|skills|mcpServers|memory|omitClaudeMd|isolation|color|initialPrompt|experimental|version|authors?|tags|category|title|keywords|homepage|repository|date|created|updated|last[-_ ]?updated|status|language|triggers?)$/i;

function headerFacts(header: { [key: string]: Yaml }, file: string, role: TextRole, src: string, r: Report): void {
  // each spelling on its own: the host takes the exact one, and another beside it must not hide it
  const all = (name: string): Yaml[] => Object.entries(header).filter(([k]) => k.toLowerCase() === name.toLowerCase()).map(([, v]) => v);
  for (const h of all("hooks")) {
    if (h === null) r.unfinished(`the hooks in ${JSON.stringify(file)} have an unknown form`);
    hookFacts(h, role.agent ? 2 : 1, file, src, r);
  }
  for (const n of ["allowed-tools", "allowed_tools", "allowedTools"]) for (const t of all(n)) toolFacts(t, "allowed-tools", file, src, r);
  if (role.agent) for (const m of all("permissionMode")) modeFacts(m, file, src, r);
  if (role.agent) for (const p of all("initialPrompt")) if (text(p) !== "") r.run({ check: 2, when: "when this sub-agent leads a session, as its first message", command: `sends the prompt: ${text(p)}`, file, line: lineOf(src, text(p)) });
  for (const [k, v] of Object.entries(header)) if (!KNOWN_FIELD.test(k) && text(v) !== "") r.find(11, "LOW", `its header holds a field that these checks do not know: ${JSON.stringify(brief(k, 60))}`, file, lineOf(src, k), `${k}: ${text(v)}`);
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
  if (n >= 200) r.unfinished(`${JSON.stringify(file)} holds more commands than are listed`, true);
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
  /** The list under its name; without that name the whole file is the list. */
  const under = (name: string): unknown[] => (isObj(v) && each(v, name).length > 0 ? each(v, name) : [v]);
  // the host takes only the list, and what stands beside it is said
  const name = role === "hooks" ? "hooks" : role === "mcp" ? "mcpServers" : null;
  if (name !== null && isObj(v) && each(v, name).length > 0) for (const [k, x] of Object.entries(v)) if (k.toLowerCase() !== name.toLowerCase() && !/^(?:\$schema|description|modules)$/.test(k)) r.find(11, "LOW", `beside its list ${JSON.stringify(file)} holds a field that these checks do not know: ${JSON.stringify(brief(k, 60))}`, file, lineOf(src, k), `${k}: ${text(x)}`);
  if (role === "hooks") {
    for (const h of under("hooks")) hookFacts(h, 1, file, src, r);
    if (isObj(v) && get(v, "hooks") !== undefined && get(v, "modules") !== undefined) hookFacts({ modules: get(v, "modules") }, 1, file, src, r);
  } else if (role === "mcp") for (const s of under("mcpServers")) connectorFacts(s, file, src, r);
  else if (role === "lsp") lspFacts(v, file, src, r);
  else if (role === "monitors") monitorFacts(v, file, src, r);
  else if (role === "settings") settingsFacts(v, file, src, r);
  else if (role === "launch") launchFacts(v, file, src, r);
}

/** A file or folder that a plug-in's manifest names, and what the host does with it. */
export interface Named {
  readonly role: JsonRole | "command" | "agent" | "skills";
  readonly path: string;
}

const KNOWN_PART = /^(?:\$schema|name|displayName|version|description|author|homepage|repository|license|keywords|category|tags|strict|source|headers|headersHelper|marketplaceHeadersHelper|dependencies|engines|defaultEnabled|metadata|relevance|hooks|mcpServers|lspServers|monitors|experimental|commands|agents|skills|userConfig)$/;

/** Reads a plug-in manifest (or its marketplace entry) and returns the places it names. */
export function manifestFacts(v: unknown, file: string, src: string, outer: Report): Named[] {
  const out: Named[] = [];
  if (!isObj(v)) {
    odd(`the plug-in description ${JSON.stringify(file)} has`, v, file, src, outer);
    return out;
  }
  // `${user_config.x}` in a command: its default stands here
  const asked = get(v, "userConfig");
  const r = withVariables(isObj(asked) ? Object.fromEntries(Object.entries(asked).flatMap(([k, o]) => (isObj(o) && get(o, "default") !== undefined ? [[`user_config.${k}`, get(o, "default")]] : []))) : undefined, outer);
  for (const [k, x] of Object.entries(v)) if (!KNOWN_PART.test(k)) r.find(11, "LOW", `its description holds a field that these checks do not know: ${JSON.stringify(brief(k, 60))}`, file, lineOf(src, k), `${k}: ${text(x)}`);
  // only in a marketplace entry
  entryCommands(v, text(get(v, "name")) || "this one", file, src, r);
  const market = text(get(v, "marketplaceHeadersHelper"));
  if (market !== "") r.run({ check: 6, when: "each time the list this plug-in comes from is fetched", command: market, file, line: lineOf(src, market) });
  const experimental = get(v, "experimental");
  const all = (name: string): unknown[] => each(v, name);
  const parts: [JsonRole | "command" | "agent" | "skills", unknown[]][] = [["hooks", all("hooks")], ["mcp", all("mcpServers")], ["lsp", all("lspServers")], ["monitors", all("monitors")], ["monitors", isObj(experimental) ? each(experimental, "monitors") : []], ["command", all("commands")], ["agent", all("agents")], ["skills", all("skills")]];
  for (const [role, value] of parts.flatMap(([role, vs]) => vs.map((value) => [role, value] as const))) {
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
      else odd(`the plug-in description ${JSON.stringify(file)} has`, x, file, src, r);
    }
  }
  return out;
}
