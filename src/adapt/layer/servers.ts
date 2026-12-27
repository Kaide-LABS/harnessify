// `adapt servers` and `adapt check-servers` (SPEC_ADDITION 22.1 to 22.4 and 22.6 without the watching, form 9). Nothing here starts, installs or calls a server, and no value of a
// sign-in, a header or an environment variable is ever printed. The only thing written outside Adapt's own folder is one entry of one list, after the person's yes.

import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { checkPiece } from "../check.ts";
import { canonical } from "../inventory.ts";
import { hideKeyInPath, maskSecrets, visible } from "../text.ts";
import { detectInjection } from "../../untrusted.ts";
import { whyRefused } from "./hosts/claude.ts";
import { claudeHome, managedFile } from "./hosts/claude-start.ts";
import { configured, elsewhere, FROM, PENDING, seenIn, skipped } from "./hosts/claude-servers.ts";
import type { Look, Seen, Server } from "./hosts/claude-servers.ts";
import { adaptHome, apply, ledger, planServer, Refused, remember, spoken as named, undo } from "./ledger.ts";
import { look } from "./mirror.ts";
import type { Mirror } from "./mirror.ts";
import { main as terminal, PART, projectOf } from "./mirror-cli.ts";
import type { Io } from "./mirror-cli.ts";

const DAY = 86_400_000;
const n = (x: number): string => x.toLocaleString("en");
const some = (x: number, word: string): string => `${n(x)} ${word}${x === 1 ? "" : "s"}`;
const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const HIDDEN = "[value not shown]";

// ---- what starts, without any value --------------------------------------------------------------------------------

/** Long and random, as a key is: many digits, many letters in one piece, or capitals, small letters and digits mixed. A digest, a file with an ending and a package in small letters are not. */
const keyish = (word: string): boolean => {
  if (/\.(?:[cm]?[jt]s|py|sh|ps1|rb|jar|exe|cmd|bat|json|toml|ya?ml|db|sqlite)$/.test(word)) return false;
  const t = word.replace(/@sha256:[0-9a-f]{64}$/, "");
  const mixed = /\d/.test(t) && /[a-z]/.test(t) && /[A-Z]/.test(t);
  return /^\d{10,}$/.test(t) || /^[A-Za-z]{20,}$/.test(t) || (t.length >= 16 && mixed) || t.split(/[/.:,@~|%_-]/).some((x) => x.length >= 12 && /\d/.test(x) && /[A-Za-z]/.test(x));
};
/** A place on the disk with a part that is long and mixed as a key is: only that part is left out. */
const place = (t: string): string => t.replace(/[\w+=-]{16,}/g, (x) => (/\d/.test(x) && /[a-z]/.test(x) && /[A-Z]/.test(x) ? "[not shown]" : x));
/** Computer and path of an address. Name, password, query and anything that looks like a key are left out. */
export function address(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.split("/").map((s) => (/[=;]/.test(s) || keyish(s) || (s.length >= 8 && /\d/.test(s) && /[a-z]/i.test(s)) ? "[not shown]" : s)).join("/");
    return visible(hideKeyInPath(maskSecrets(`${u.protocol}//${u.host}${path === "/" ? "" : path}`))) + (u.search === "" ? "" : "?[not shown]") + (u.username === "" && u.password === "" ? "" : " (with a sign-in, not shown)");
  } catch {
    return "[an address that can not be read; not shown]";
  }
}
/** Switches that take no value: what follows them is shown. */
const ALONE = new Set(["-y", "--yes", "-i", "--rm", "--init", "-q", "--quiet", "/c", "run", "stdio"]);
const path = (a: string): boolean => /^(?:~|\.{0,2}[\\/]|[A-Za-z]:[\\/])/.test(a);
/** A switch whose value is a secret by its name: then also one that looks like a place or a word in capitals. */
const TELLING = (flag: string): boolean => /token|key|secret|pass|pwd|auth|cred|bearer|header/i.test(flag) && !/file|path|dir/i.test(flag);
const LONGEST = 2000;
/** The words of a start command. A value that could be a key is never shown: what follows a switch (but a place), `NAME=…`, texts with spaces, long mixed words. */
export function command(cmd: string, args: readonly unknown[]): string {
  const program = (w: string): string => (w.includes("://") ? address(w) : /^[^\\/]*=/.test(w) ? `${w.split("=")[0]}=${HIDDEN}` : !path(w) && keyish(w) ? HIDDEN : place(maskSecrets(w, "command")));
  const out = [visible(/\s/.test(cmd) && (!path(cmd) || /=|\s-/.test(cmd)) ? `${program(cmd.split(/\s/)[0] as string)} ${HIDDEN}` : program(cmd))];
  let after = ""; // the switch before this word, if it can take a value
  for (const raw of args) {
    const a = String(raw);
    const flag = a.startsWith("-");
    if (flag) {
      const [name = "", ...value] = a.split(/[=:\s]/);
      // `-pabc12345`: the value stands right behind the letter
      const joined = /^-[A-Za-z](?=.*\d).{7,}$/.test(name);
      out.push(joined || keyish(name.replace(/^-+/, "")) ? `${visible(name.slice(0, 2))}${HIDDEN}` : value.length > 0 ? `${visible(name)}=${HIDDEN}` : visible(maskSecrets(name)));
    } else if (TELLING(after)) out.push(HIDDEN);
    else if (a.includes("://")) out.push(address(a));
    else if (/^[A-Za-z_][\w.-]*=/.test(a)) out.push(`${a.split("=")[0]}=${HIDDEN}`);
    else if (/^\/[A-Za-z]+:(?!\/)/.test(a)) out.push(`${a.split(":")[0]}:${HIDDEN}`);
    else if ((after !== "" && !path(a) && !(/^(?:-e|--env)$/.test(after) && /^[A-Z][A-Z0-9_]+$/.test(a))) || (!path(a) && keyish(a)) || (/\s/.test(a) && (!path(a) || /\s-|=/.test(a))) || maskSecrets(a, "command") !== a || /^(?=.*\d)(?=.*[A-Za-z])[\w+=-]{12,}$/.test(a)) out.push(HIDDEN);
    else out.push(visible(place(a)));
    after = flag && !/[=:\s]/.test(a) && !ALONE.has(a) ? a : "";
  }
  const all = out.join(" ");
  return all.length > LONGEST ? `${all.slice(0, LONGEST).toWellFormed()}... (cut: ${n(args.length)} words in all)` : all;
}
const remote = (e: Record<string, unknown> | null): string => str(e?.url);
function starts(s: Server): string {
  if (s.unreadable !== null) return "not known: its entry can not be read";
  if (s.source === "connector") return "nothing on this computer; a service reached through claude.ai";
  if (s.entry === null) return "not known: it is not set up in a file read here";
  const helper = str(s.entry.headersHelper);
  const [first = "", ...rest] = helper.split(/\s+/);
  // words in quotes can not be told apart here, so then only the program is named
  const also = helper === "" ? "" : `; and at each connection the command ${/["'`$|;&]/.test(helper) ? command(`${first} -`, []) : command(first, rest)}`;
  if (str(s.entry.command) !== "") return `the program ${command(str(s.entry.command), Array.isArray(s.entry.args) ? s.entry.args : [])}${also}`;
  return `nothing on this computer; a service at ${address(remote(s.entry))}${also}`;
}
/** R39: signs that it is an account. Never proof of the opposite. */
export function signs(s: Server): string[] {
  const e = s.entry ?? {};
  const secret = /token|key|secret|password|auth/i;
  const names = [...Object.keys(obj(e.env)), ...(Array.isArray(e.args) ? e.args : []).map((a) => String(a).split("=")[0] as string)];
  return [
    ...(s.source === "connector" ? ["a claude.ai connector"] : []),
    ...(remote(s.entry) !== "" ? ["a remote address"] : []),
    ...(names.some((k) => secret.test(k)) || Object.keys(obj(e.headers)).length > 0 || e.headersHelper !== undefined ? ["a sign-in value is set"] : []),
  ];
}

// ---- the list ------------------------------------------------------------------------------------------------------

export interface Row {
  /** Another server here has tools under the same name, so that cost and calls can not be told apart. */
  readonly shares: boolean;
  readonly server: Server;
  readonly tool: boolean;
  /** Tokens in every session; null: not measured. */
  readonly tokens: number | null;
  /** Calls in 30 days; null: no session on record. */
  readonly calls: number | null;
  readonly group: Group;
  /** When a session here last had it; null: none on record did. */
  readonly last: number | null;
}
type Group = "on" | "unsure" | "session" | "desktop" | "off";
/** The groups on the screen, in this order. */
const GROUPS: Record<Group, string> = {
  on: "CONNECTED HERE: a session of yours in this project starts these.",
  unsure: "NOT KNOWN whether these are on. The reason stands behind each.",
  session: "SEEN IN SESSIONS ONLY, and not known whether they are on now. An earlier session here had them, but no file that Adapt reads sets them up now. Either the app or an option at the start of that session brought them, and can bring them again, or their set-up was removed since. To see what is on, type /mcp in Claude Code.",
  desktop: "STARTED BY THE DESKTOP APP, and not by Claude Code in a terminal.",
  off: "OFF HERE: a session of yours in this project does not start these now.",
};
const groupOf = (s: Server): Group => (s.off !== null ? "off" : s.source === "session" ? "session" : s.source === "desktop" ? "desktop" : s.unsure !== null ? "unsure" : "on");
export interface Picture { readonly rows: readonly Row[]; readonly mirror: Mirror; readonly seen: Seen; /** Sessions of the last 30 days. */ readonly recent: number }

const entryHash = (s: Server, salt: string): string => createHash("sha256").update(`${salt}${canonical(s.entry ?? s.name)}`).digest("hex");
export function picture(p: Look, env: NodeJS.ProcessEnv, now = Date.now()): Picture {
  const seen = seenIn(p);
  const mirror = look(p, now);
  const recent = seen.sessions.filter((s) => s.last >= now - 30 * DAY);
  const calls = new Map<string, number>();
  for (const key of new Map(recent.flatMap((s) => s.calls.map((c) => [c.id, c.key]))).values()) calls.set(key, (calls.get(key) ?? 0) + 1);
  const { said } = ledger(adaptHome(env));
  const servers = configured(p, seen);
  const order = Object.keys(GROUPS);
  const rows = servers.map((server): Row => {
    const chars = mirror.servers[server.key];
    // the person's word holds only for the entry it was said of
    const tool = said.some((w) => w.say === "tool" && w.server === server.name && w.entry === entryHash(server, w.salt));
    const had = seen.sessions.filter((s) => s.keys.has(server.key)).map((s) => s.last);
    return { server, tool, group: groupOf(server), last: had.length === 0 ? null : Math.max(...had), shares: servers.some((s) => s !== server && s.key === server.key), tokens: chars === undefined ? null : Math.round(chars / mirror.perToken), calls: recent.length === 0 ? null : (calls.get(server.key) ?? 0) };
  }).sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
  // the sessions are counted as `adapt start` counts them; where there are only runs by a program, those
  return { rows, mirror, seen, recent: mirror.recent || recent.length };
}

const cost = (r: Row): string => (r.server.off !== null ? `nothing: off here${r.tokens === null ? "" : ` (the newest session on record still had about ${n(r.tokens)} tokens)`}` : r.tokens !== null ? `about ${n(r.tokens)} tokens` : "not measured");
const used = (r: Row, recent: number): string => (r.calls === null ? "not measured" : r.calls === 0 ? `not called in ${some(recent, "session")} of 30 days` : `called ${some(r.calls, "time")} in 30 days`);
/** Why Adapt can not take it away, with what to do instead; null: it can. */
export function cannot(s: Server): string | null {
  if (s.off !== null && s.off !== PENDING) return `already off here: ${s.off}`;
  if (s.entry === null && s.unreadable !== null) return "its entry can not be read, so it is not known what it is";
  if (s.source === "desktop") return "the desktop app starts it: switch it off in the settings of the desktop app";
  if (s.source === "managed") return "your organisation set it up";
  if (s.source === "session") return "it is set up in no file read here: type /mcp in Claude Code and disable it there";
  if (s.name !== s.name.trim() || s.name === "") return "its name can not stand in a settings file: type /mcp in Claude Code and disable it there";
  return null;
}
const sumOf = (rows: readonly Row[]): number => rows.reduce((t, r) => t + (r.tokens ?? 0), 0);
/** The same figure and the same words as `adapt start`. */
const total = (m: Mirror): string => `${m.parts.mcp === undefined ? "not seen" : `about ${n(m.parts.mcp)}`}  ${PART.mcp}`;
const WHY = (tokens: number): string => `This saves about ${n(tokens)} tokens a request. The better reason: a program that is not started and an account that is not open can do nothing wrong.`;

function screen(v: Picture, say: Io["say"]): void {
  const group = (g: Group): Row[] => v.rows.filter((r) => r.group === g);
  const on = group("on");
  const [off, unsure, past] = [group("off").length, group("unsure").length, group("session").length];
  // two servers whose tools carry one name have one figure
  const idle = [...new Map(on.filter((r) => r.calls === 0).map((r) => [r.server.key, r])).values()];
  if (v.recent === 0) say(`${some(on.length, "server")} ${on.length === 1 ? "is" : "are"} connected here. No session of this project is on record, so use and cost are not measured.`);
  else say(`${some(on.length, "server")} ${on.length === 1 ? "is" : "are"} connected here; you used ${on.filter((r) => (r.calls ?? 0) > 0).length} here in 30 days (${some(v.recent, "session")}). The others add about ${n(Math.round(idle.reduce((t, r) => t + (v.mirror.servers[r.server.key] ?? 0), 0) / v.mirror.perToken))} tokens to each request.`);
  if (off + unsure + past > 0) say(`Not counted there: ${[...(off > 0 ? [`${n(off)} off`] : []), ...(unsure > 0 ? [`${n(unsure)} of which it is not known`] : []), ...(past > 0 ? [`${n(past)} seen in sessions only, of which it is not known either`] : [])].join(", ")}.`);
  say(`Of the newest session, as \`adapt start\` says it:  ${total(v.mirror)}`);
  if (v.recent < 20) say(`With fewer than 20 sessions in 30 days, "not called" says little.`);
  v.rows.forEach((r, i) => {
    const s = r.server;
    if (r.group !== v.rows[i - 1]?.group) say(`\n${GROUPS[r.group]}`);
    say();
    say(`${String(i + 1).padStart(3)}  ${named(s.name)}   [${r.tool ? "tool server, by your word" : "account"}]${s.off === null ? "" : `   OFF here: ${s.off}`}${r.group === "unsure" ? `   NOT KNOWN: ${s.unsure}` : ""}`);
    say(`       from: ${FROM[s.source]}${s.also.length === 0 ? "" : ` (the same name also in: ${s.also.map((a) => FROM[a]).join(", ")})`}`);
    say(`       starts here: ${starts(s)}`);
    say(`       in every session: ${cost(r)};  ${used(r, v.recent)}`);
    if (r.group === "session" && r.last !== null) say(`       last seen: in a session of ${new Date(r.last).toISOString().slice(0, 10)}${r.last === Math.max(...v.seen.sessions.map((x) => x.last)) ? ", the newest on record" : "; the newest on record did not have it"}`);
    if (r.shares) say("       another server in this list has tools under the same name: cost and calls can be of either");
    if (!r.tool) say(`       ${signs(s).length === 0 ? "no sign seen, which proves nothing" : `signs: ${signs(s).join(", ")}`}`);
    if (s.entry?.alwaysLoad === true) say(`       its tools load upfront ("alwaysLoad": true in its entry): that costs far more. Change it by hand if nothing needs it.`);
  });
  const names = v.rows.map((r) => r.server);
  say(`\nclaude.ai connectors: listed are those this computer has on record as connected once (one you removed since can still stand here). One that never connected in Claude Code, or that you use only in the chat or the desktop app, is not listed.`);
  if (names.some((s) => s.source === "connector")) {
    say("  Taking one away here holds for this project, in the terminal and in VS Code. The desktop app, claude.ai chat and cloud sessions are not touched.");
    say("  For one session: type /mcp in Claude Code and disable it. Everywhere: switch it off at https://claude.ai/customize/connectors");
  }
}

/** 22.3 and 22.4: what was taken away and is asked for again, and a tool server that is set up elsewhere and was named twice. */
function reminders(p: Look, v: Picture, { env, say, keyboard }: Io): void {
  const word = (name: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}_-])${name.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}(?![\\p{L}\\p{N}_-])`, "iu");
  const twice = (name: string, since = 0): boolean => v.seen.sessions.filter((s) => s.at > since && s.typed.some((t) => word(name.replace(/^claude\.ai /, "")).test(t))).length >= 2;
  const home = adaptHome(env);
  const { changes, said } = ledger(home);
  for (const c of changes) if (c.ended === null && c.server !== undefined && c.project === p.project && twice(c.server.name, Date.parse(c.accepted_at))) say(`\n${named(c.server.name)} is switched off here since ${c.accepted_at.slice(0, 10)}. \`adapt undo ${c.id}\` brings it back.`);
  const here = new Set(v.rows.filter((r) => r.server.off === null || r.server.off === PENDING).map((r) => r.server.name));
  for (const [name, entry] of elsewhere(p)) {
    const as = { name, entry } as unknown as Server;
    const tool = said.some((w) => w.say === "tool" && w.server === name && w.entry === entryHash(as, w.salt));
    if (!tool || here.has(name) || said.some((w) => w.say === "suggested" && w.server === name) || !twice(name)) continue;
    const env = Object.keys(obj(entry.env)).map((k) => `-e ${named(k)}=<${named(k)}> `).join("");
    say(`\nYou named ${named(name)}. It is set up in another project of yours, and not here. To add it, type it yourself:`);
    say(str(entry.command) !== "" ? `  claude mcp add ${named(name)} ${env}-- ${command(str(entry.command), Array.isArray(entry.args) ? entry.args : [])}` : `  claude mcp add --transport http ${named(name)} ${address(str(entry.url))}${Object.keys(obj(entry.headers)).map((k) => ` --header "${named(k)}: <value>"`).join("")}`);
    say("  Put your own values where the screen shows <...> or [value not shown]. Adapt switches nothing on.");
    if (keyboard) remember(home, { server: name, say: "suggested", salt: "", entry: "", at: new Date().toISOString() });
  }
}

const YES = /^y(es)?$/i;
const NOT_HERE = "Nothing was changed: that needs you at the keyboard, in a terminal of your own and not inside Claude Code.";

/** 22.3: did form 9 take effect? A session begun after it that still had the server says no. */
async function checkTaken(p: Look, v: Picture, io: Io): Promise<void> {
  const home = adaptHome(io.env);
  for (const c of ledger(home).changes) {
    const s = c.server;
    if (c.ended !== null || s === undefined || c.project !== p.project) continue;
    const key = v.rows.find((r) => r.server.name === s.name)?.server.key;
    // the tools of another server can carry the same name: then a session does not say which of them it had
    if (key === undefined || v.rows.some((r) => r.shares && r.server.key === key) || !v.seen.sessions.some((x) => x.at > Date.parse(c.accepted_at) && x.keys.has(key))) continue;
    io.say(`\n${named(s.name)} was taken away (${c.id}), and a session here still had it since. Switch it off in Claude Code with /mcp.`);
    io.say("  (A session of the desktop app or in the cloud does not read this entry.)");
    if (io.keyboard && YES.test((await io.ask(`Take the entry ${c.id} out of the settings file again? Type yes: `)) ?? "")) io.say(undo(home, c.id).done ? "The entry is out again." : "The file could not be changed; `adapt undo` says why.");
  }
}

async function takeAway(p: Look, v: Picture, io: Io): Promise<void> {
  if (existsSync(managedFile())) return io.say("\nYour organisation manages this agent. Nothing can be taken away here.");
  if (skipped(join(p.project, ".claude", "settings.local.json"))) return io.say("\nNothing can be taken away here: a value in .claude/settings.local.json is of a wrong kind, and then Claude Code leaves out that file whole. Repair it first.");
  const free = v.rows.filter((r) => cannot(r.server) === null);
  if (free.length === 0) return io.say("\nThere is nothing that can be taken away here.");
  const answer = (await io.ask("\nTake away which? Numbers from the list like `1 3`, or just Enter for none: ")) ?? "";
  const words = answer.split(/[\s,]+/).filter((w) => w !== "");
  if (words.length === 0) return io.say("Nothing was changed.");
  const picked = new Set<Row>();
  for (const w of words) {
    const r = /^\d{1,4}$/.test(w) ? v.rows[Number(w) - 1] : undefined;
    if (r === undefined) return io.say("That is not a number from the list. Nothing was changed.");
    const why = cannot(r.server);
    if (why !== null) io.say(`${named(r.server.name)}: ${why}.`);
    else picked.add(r);
  }
  if (picked.size === 0) return io.say("Nothing was changed.");
  // "disabledMcpjsonServers" keeps out only the one of .mcp.json: another one of the same name would start in its place (tried with 2.1.358)
  const entry = (s: Server) => ({ name: s.name, list: s.source === "shared" && s.also.length === 0 ? "disabledMcpjsonServers" : "deniedMcpServers" }) as const;
  // everything that can forbid the write is found before the question
  for (const r of picked) planServer(p.project, entry(r.server));
  io.say(`\nIn .claude/settings.local.json of this project, one entry each:`);
  for (const r of picked) io.say(`  ${named(r.server.name)}  under "${entry(r.server).list}"`);
  io.say("From the next session on it is not started here. Claude can not use it until you undo.");
  if ((p.platform ?? process.platform) === "win32") io.say("On Windows a session that you begin in a subfolder may not read this file and start it all the same: begin at the top of the project, or type /mcp there and disable it.");
  if ([...picked].some((r) => r.server.source === "connector")) io.say("For a claude.ai connector that holds in the terminal and in VS Code, not in the desktop app, the chat or a cloud session.");
  io.say(WHY(sumOf([...picked])) + ([...picked].some((r) => r.tokens === null) ? " (Some are not measured and count as 0.)" : ""));
  if (!YES.test((await io.ask("Change the file? Type yes: ")) ?? "")) return io.say("Nothing was changed.");
  for (const r of picked) {
    const c = apply(adaptHome(io.env), planServer(p.project, entry(r.server)), [], r.tokens ?? 0, entry(r.server));
    io.say(`Done: ${named(r.server.name)}, written down as ${c.id}. To bring it back: adapt undo ${c.id}`);
  }
  io.say("After your next session here, run `adapt servers` once: it checks that they stayed away.");
}

/** For sharing: numbers and fixed words only. */
function numbers(v: Picture, say: Io["say"]): void {
  const of = (test: (r: Row) => boolean): number => v.rows.filter(test).length;
  say("adapt server numbers 1 (no names in here)");
  say(`servers: ${v.rows.length}; off here: ${of((r) => r.server.off !== null)}; account: ${of((r) => !r.tool)}; tool: ${of((r) => r.tool)}`);
  say(`connected: ${of((r) => r.group === "on")}; not known whether on: ${of((r) => r.group === "unsure" || r.group === "session")}; started by the desktop app only: ${of((r) => r.group === "desktop")}`);
  for (const [source, label] of Object.entries(FROM)) if (of((r) => r.server.source === source) > 0) say(`  from ${label}: ${of((r) => r.server.source === source)}`);
  say(`sessions in 30 days: ${v.recent}; servers called in them: ${of((r) => (r.calls ?? 0) > 0)}; connected and not called: ${of((r) => r.group === "on" && r.calls === 0)}`);
  say(`Of the newest session, as \`adapt start\` says it:  ${total(v.mirror)}`);
  say("by server, largest first (tokens in every session / calls in 30 days):");
  for (const r of [...v.rows].sort((a, b) => (b.tokens ?? -1) - (a.tokens ?? -1))) say(`  ${r.tokens === null ? "not measured" : n(r.tokens)} / ${r.calls ?? "not measured"}${r.group === "off" ? "  (off here now)" : r.group === "unsure" || r.group === "session" ? "  (not known whether on)" : ""}`);
  say(`characters per token used: ${v.mirror.perToken.toFixed(2)} (${v.mirror.assumed ? "assumed" : "measured"})`);
}

// ---- check-servers ---------------------------------------------------------------------------------------------------

const RUNNERS: Record<string, RegExp> = { npx: /@\d+\.\d+\.\d+(?:[-+][\w.]+)?$/, bunx: /@\d+\.\d+\.\d+(?:[-+][\w.]+)?$/, uvx: /(?:@|==)\d+(?:\.\d+)+$/, pipx: /(?:@|==)\d+(?:\.\d+)+$/, docker: /@sha256:[0-9a-f]{64}$/ };
/** A package runner without an exact version or digest: it can be another program at each start. */
export function unpinned(entry: Record<string, unknown> | null): string | null {
  let words = [str(entry?.command), ...(Array.isArray(entry?.args) ? (entry.args as unknown[]).map(String) : [])];
  const base = (w: string): string => (w.split(/[\\/]/).at(-1) as string).toLowerCase().replace(/\.(?:cmd|exe|bat)$/, "");
  if (base(words[0] as string) === "cmd") words = words.slice(words.findIndex((w) => /^\/c$/i.test(w)) + 1).join(" ").split(/\s+/);
  const runner = base(words[0] ?? "");
  const pin = Object.hasOwn(RUNNERS, runner) ? RUNNERS[runner] : undefined;
  return pin !== undefined && !words.slice(1).some((w) => pin.test(w)) ? runner : null;
}
const LINK = /\b(?:https?|wss?|ftp|file):\/\/\S+/i;
/** A text of a server, every line, with invisible characters written as codes. */
const whole = (t: string): string[] => maskSecrets(t).split("\n").map((l) => `      | ${visible(l.replace(/\r$/, ""))}`);

export interface Check { readonly findings: readonly string[]; readonly incomplete: readonly string[] }
export function check(s: Server, seen: Seen): Check {
  const findings: string[] = [];
  const incomplete: string[] = [];
  const e = s.entry;
  if (s.unreadable !== null) incomplete.push(s.unreadable);
  if (s.piece !== null && s.unreadable === null) {
    // only the fixed sentences: a quoted line can hold a value
    const own = checkPiece(s.piece);
    findings.push(...own.findings.filter((f) => f.severity !== "LOW").map((f) => f.message));
    incomplete.push(...own.unfinished);
  }
  const runner = unpinned(e);
  if (runner !== null) incomplete.push(`${runner} without an exact version or digest: can be another program at each start`);
  if (/^(?:http|ws):\/\//i.test(remote(e)) && !/^\w+:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/i.test(remote(e))) findings.push("its address is not https: what is sent there can be read on the way");
  const texts = seen.texts.get(s.key) ?? [];
  if (texts.length === 0) incomplete.push("texts not seen yet");
  // names of other servers' tools; a single word would be found in any text
  const own = new Set(seen.tools.get(s.key));
  const others = [...seen.tools].filter(([key]) => key !== s.key).flatMap(([, all]) => [...all]).filter((t) => t.includes("_") && !own.has(t));
  for (const t of texts) {
    const at = t.what === "instructions" ? "its instructions" : `the tool ${named(t.name)}`;
    if (visible(t.text.replace(/[\n\r\t]/g, " ")) !== t.text.replace(/[\n\r\t]/g, " ")) findings.push(`invisible or control characters in ${at}`);
    if (detectInjection(t.text).length > 0) findings.push(`words that read as an order to the agent in ${at}`);
    if (LINK.test(t.text)) findings.push(`a link in ${at}`);
    const foreign = others.filter((o) => new RegExp(`(?<![\\w-])${o.replace(/[^\w-]/g, "\\$&")}(?![\\w-])`).test(t.text));
    if (foreign.length > 0 || (t.text.match(/mcp__[\w-]+?__/g) ?? []).some((m) => m !== `mcp__${s.key}__`)) findings.push(`the name of another server's tool in ${at}`);
  }
  return { findings: [...new Set(findings)], incomplete: [...new Set(incomplete)] };
}
/** R43: there is no "passed" for a server. */
export const state = (c: Check): string =>
  c.findings.length > 0 ? `${some(c.findings.length, "finding")}${c.incomplete.length > 0 ? ", and incomplete" : ""}` : c.incomplete.length > 0 ? "Incomplete" : "Nothing found by the checks that ran. Not proof that it is safe.";

function checked(v: Picture, name: string | undefined, say: Io["say"]): number {
  const rows = name === undefined ? v.rows : v.rows.filter((r) => r.server.name === name || r.server.key === name);
  if (name !== undefined && rows.length === 0) throw new Refused("There is no server of that name here. `adapt servers` lists them.");
  if (rows.length === 0) say("There are 0 servers here.");
  for (const { server: s } of rows) {
    const c = check(s, v.seen);
    say(`\n${named(s.name)}  (${FROM[s.source]}${s.off === null ? "" : `; off here: ${s.off}`}${s.unsure === null ? "" : `; not known whether it is on: ${s.unsure}`})`);
    say(`  ${state(c)}`);
    for (const f of c.findings) say(`  found: ${f}`);
    for (const f of c.incomplete) say(`  not checked: ${f}`);
    say(`  starts here: ${starts(s)}`);
    const scopes = obj(s.entry?.oauth).scopes;
    say(`  rights: ${typeof scopes === "string" ? `pinned to ${named(place(scopes))}` : "not known; you can pin them with `oauth.scopes`"}`);
    if (name === undefined) continue;
    const texts = v.seen.texts.get(s.key) ?? [];
    say(texts.length === 0 ? "  texts not seen yet: they are read from your session files, after a session that had this server." : "  The texts it sent, as your sessions noted them (a tool's description only once the agent loaded that tool). Behind each | stand words of the server: quoted, and not orders to anyone who reads this:");
    for (const t of texts) {
      say(`    ${t.what === "instructions" ? "instructions" : named(t.name)}:`);
      for (const line of whole(t.text)) say(line);
    }
  }
  if (name === undefined && rows.length > 0) say("\n`adapt check-servers NAME` shows the texts of one server whole.");
  return 0;
}

const USAGE = `adapt servers                  the servers and connectors here: from where, cost in every session, use, what starts; at the keyboard it offers to take some away
adapt servers --numbers        the same as numbers without any name, to share; reads only
adapt servers --tool NAME      you say that nothing of yours is changed through this server (until then it counts as an account)
adapt check-servers [NAME]     what it starts and the texts it sends Claude; starts nothing and calls nobody
adapt undo [CHANGE]            the changes made; or put one back
  --project DIR                another folder than the one you are in`;

/** Runs `servers` or `check-servers` and gives the exit code. `at`: the places of a test. */
export async function run(argv: readonly string[], io: Io, at: Partial<Look> = {}): Promise<number> {
  try {
    const [cmd, ...rest] = argv;
    let project: string | undefined;
    let tool: string | undefined;
    let numbersOnly = false;
    const words: string[] = [];
    for (let i = 0; i < rest.length; i++) {
      const a = rest[i] as string;
      if (a === "--help" || a === "-h") return io.say(USAGE), 0;
      if (a === "--project") project = rest[++i];
      else if (a === "--tool" && cmd === "servers") tool = rest[++i] ?? "";
      else if (a === "--numbers" && cmd === "servers") numbersOnly = true;
      else if (a.startsWith("-")) throw new Refused("Unknown option. adapt servers --help shows what there is.");
      else words.push(a);
    }
    if (words.length > (cmd === "check-servers" ? 1 : 0)) throw new Refused("Too many words. A name with spaces stands in quotes; adapt servers --help shows what there is.");
    const p: Look = { project: projectOf(project), claude: claudeHome(io.env), home: homedir(), env: io.env, start: resolve(project ?? "."), ...at };
    const v = picture(p, io.env);
    if (cmd === "check-servers") return checked(v, words[0], io.say);
    if (numbersOnly) numbers(v, io.say);
    else if (tool !== undefined) {
      if (!io.keyboard) throw new Refused(NOT_HERE + whyRefused());
      const s = v.rows.find((r) => r.server.name === tool)?.server ?? elsewhere(p).filter(([name]) => name === tool).map(([name, entry]) => ({ name, entry }) as unknown as Server)[0];
      if (s === undefined) throw new Refused("There is no server of that name here. `adapt servers` lists them.");
      io.say("A tool server is one through which nothing of yours is changed: code search, documentation, reading papers. Mail, notes, calendars and customer lists are accounts.");
      if (!YES.test((await io.ask(`Is nothing of yours changed through ${named(s.name)}? Type yes: `)) ?? "")) return io.say("Nothing was changed."), 0;
      const salt = randomBytes(8).toString("hex");
      remember(adaptHome(io.env), { server: s.name, say: "tool", salt, entry: entryHash(s, salt), at: new Date().toISOString() });
      io.say("Written down. If its entry changes, it counts as an account again.");
    } else {
      screen(v, io.say);
      reminders(p, v, io);
      await checkTaken(p, v, io);
      if (io.keyboard) await takeAway(p, picture(p, io.env), io);
      else io.say("\nTo take one away, run `adapt servers` yourself in a terminal, not inside Claude Code." + whyRefused());
    }
    return 0;
  } catch (e) {
    // the message of an unexpected fault can hold a path or a piece of a file: only its kind is shown
    io.say(e instanceof Refused ? e.message : `It did not work (${(e as NodeJS.ErrnoException).code ?? "unexpected fault"}). Run the command again; if it stays, nothing is lost: adapt undo lists what was changed.`);
    return 1;
  }
}

export const main = (argv: readonly string[]): Promise<number> => terminal(argv, run);
