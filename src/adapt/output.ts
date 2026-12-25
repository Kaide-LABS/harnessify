// The look as text for a person. Short by default. No colours and no ticks: a colour is read as a verdict. Every name, path and command was made harmless before it gets here.

import { mustShow } from "./shell.ts";
import { NOT_PROOF, OWN_CHECKS, SCANNER_VERSION, aboveLow, day, rank } from "./states.ts";
import type { Look, SeenPiece } from "./look.ts";
import type { Scope } from "./types.ts";

const WHERE: Record<Scope, string> = { personal: "yours, in every project", project: "from this project", nested: "from a sub-folder of this project", managed: "from your organisation", account: "from your claude.ai account", given: "the place you named", extra: "from a further folder that your project settings name", main: "from the main checkout of this Git worktree" };
const KIND: Record<SeenPiece["kind"], string> = { skill: "skill", command: "command", agent: "sub-agent", plugin: "plug-in", settings: "settings file", connector: "connector", folder: "folder" };
const SEVERITY = { LOW: "note", MEDIUM: "medium", HIGH: "high", CRITICAL: "critical" } as const;

/** A name comes from the file system or from a file: it must not close its own quotes and go on in our words. */
const named = (p: SeenPiece): string => `${KIND[p.kind]} "${p.name.replaceAll('"', '\\"')}"`;
const title = (p: SeenPiece): string => `${named(p)} (${WHERE[p.scope]}${p.on ? "" : ", switched off"})`;
const s = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** Long rows of blanks are counted, and the end is shown too: what runs could stand behind a long harmless beginning. */
const cut = (t: string, n: number): string => {
  const s = t.replace(/\p{Zs}{9,}/gu, (m) => ` [${m.length} blanks] `);
  if (s.length <= n) return s;
  const [head, tail] = [Math.floor(n * 0.6), Math.floor(n * 0.4)];
  return `${s.slice(0, head)} … [${s.length - head - tail} characters left out; all of it with --details] … ${s.slice(-tail)}`;
};

/** How many notes there are: they themselves stand only in the details. */
const notes = (p: SeenPiece): string => {
  const n = p.findings.filter((f) => !aboveLow(f.severity)).length;
  return n === 0 ? "" : ` (${s(n, "note", "notes")})`;
};

type Shown = SeenPiece["runsByItself"][number];
/** Where a command stands, so that the person can read what a label hides. */
const placeOf = (p: SeenPiece, r: Shown): string => `${p.kind === "settings" || p.kind === "connector" || p.path.endsWith(r.file) ? p.path : `${p.path}/${r.file}`}${r.line > 0 ? `, line ${r.line}` : ""}`;

/** The address of a connector that is only a service: it runs nothing here, and still it is where the assistant's questions go. Some services put a key into the path, so that stands only in the details. */
const address = (p: SeenPiece): string => {
  const url = p.kind === "connector" && p.runsByItself.length === 0 ? p.findings.find((f) => f.check === 4 && /talks to a service/.test(f.message))?.quote : undefined;
  return url === undefined ? "" : `, which talks to ${cut(url.replace(/((?:https?|wss?):\/\/[^\s/"'{}]+)\/[^\s"';{}]+/gi, "$1/… (the rest: --details)"), 200)}`;
};

/** Fields that start nothing: which usual shell is meant, and texts for the assistant. They stand in the details. */
const QUIET_FIELD = /^shell: (?:bash|sh|zsh|cmd|pwsh|powershell)$|^rewake(?:Message|Summary): /;
/** What a package runner or docker fetches: one sentence at the end of the list says it for all of them. */
const byName = (command: string, x: string): boolean => /^what docker starts, /.test(x) || (/^(?:npx|pnpx|bunx|uvx|pipx)\s/.test(command) && /^@[\w.-]+\/[\w.-]+(?:@[\w.^~-]+)?$/.test(x));

/** What stands beside a command: the rest of its entry, what is hidden, and the files it starts. `all`: for the details. */
function behind(p: SeenPiece, r: Shown, all: boolean): string[] {
  // a field that only says the moment once more says nothing
  const beside = (r.also ?? []).filter((x) => all || !(QUIET_FIELD.test(x) || (/^event: [\w-]+ \(/.test(x) && r.when.includes(JSON.stringify(x.split(" ")[1])))));
  const unchecked = (r.unchecked ?? []).filter((x) => all || !byName(r.command, x));
  const most = all ? Infinity : 4;
  const near = beside.slice(0, most).map((x) => `beside it: ${all ? x : cut(x, 300)}`);
  // on the short screen in one line, each one cut by itself, so that a long one cannot push another out
  const out: string[] = all || near.length === 0 ? near : [near.join("; ")];
  if (beside.length > most) out.push(`beside it: ${beside.length - most} more fields (--details)`);
  if (r.hidden === true) out.push(`a part of it looks like a secret and is hidden here; to read it: ${placeOf(p, r)}`);
  // the script stands in the command already
  if (r.starts !== undefined && (all || r.starts.some((x) => !r.command.includes(x.split(/[\\/]/).at(-1) as string)))) out.push(all ? `it starts or reads ${r.starts.map((x) => `"${x}"`).join(", ")}: a change there will be noticed, but the content was not checked` : `it starts "${r.starts[0]}"${r.starts.length > 1 ? ` and ${r.starts.length - 1} more (--details)` : ""}`);
  if (unchecked.length > 0) out.push(`NOT CHECKED, and a change there will not be noticed: ${unchecked.slice(0, all ? 5 : 3).join("; ")}${unchecked.length > (all ? 5 : 3) ? ` and ${unchecked.length - (all ? 5 : 3)} more` : ""}`);
  return out;
}

const grave = (r: Shown): number => (r.worst === undefined ? 0 : rank(r.worst));
/** The name of the piece, where it stands in its own command and is no part of what runs: 50 skills that each hand over their own name run the same command. */
const OWN = "\u0001";
function without(p: SeenPiece, text: string, isCommand = false): string {
  if (!/^\w[\w.-]{1,99}$/.test(p.name)) return text;
  const keep = isCommand ? mustShow(text) : [];
  return text.replace(new RegExp(`(?<![\\w.-])${p.name.replace(/[.-]/g, "\\$&")}(?![\\w-]|\\.\\w)`, "g"), (m, i: number) => (keep.some(([a, b]) => a < i + m.length && i < b) ? m : OWN));
}
/** One command, for all the pieces that run it. */
interface Entry {
  readonly p: SeenPiece;
  readonly r: Shown;
  readonly pieces: SeenPiece[];
  readonly runs: { readonly p: SeenPiece; readonly r: Shown }[];
  readonly named: boolean;
}
/** The same command of several pieces is one entry. They count as the same only when all that is known of them is the same, also what stands only in the details. */
function commands(running: readonly SeenPiece[]): Entry[] {
  const out = new Map<string, Entry>();
  for (const p of running)
    for (const r of p.runsByItself) {
      const command = without(p, r.command, true);
      const rest = [r.when, ...(r.also ?? []), "|", ...(r.starts ?? []), "|", ...(r.unchecked ?? [])].map((x) => without(p, x));
      // behind a label, or behind a cut, two different commands can look the same
      const key = JSON.stringify([p.kind, p.scope, p.on, r.isNew, r.worst ?? "", command, rest, r.hidden === true || /… \(cut: \d+ characters/.test(r.command) ? r.key : ""]);
      const e = out.get(key);
      if (e === undefined) out.set(key, { p, r, pieces: [p], runs: [{ p, r }], named: command !== r.command });
      else {
        if (!e.pieces.includes(p)) e.pieces.push(p);
        e.runs.push({ p, r });
      }
    }
  return [...out.values()];
}

const KINDS: Record<SeenPiece["kind"], string> = { skill: "skills", command: "commands", agent: "sub-agents", plugin: "plug-ins", settings: "settings files", connector: "connectors", folder: "folders" };
/** Up to `most` of them, and how many more there are. */
const some = (all: readonly string[], most: number, sign = ", "): string => `${all.slice(0, most).join(sign)}${all.length > most ? ` and ${all.length - most} more (--details)` : ""}`;
const MAX_BLOCKS = 25;
const MAX_COMMANDS = 6;
const MAX_MEDIUM = 5;
/** After so many signs no further command of this piece is shown. */
const MAX_SIGNS = 1500;

function runningText(running: readonly SeenPiece[], given: boolean): string[] {
  const out: string[] = [];
  // commands that the same pieces run stand together
  const blocks = new Map<string, Entry[]>();
  for (const e of commands(running)) {
    const key = e.pieces.map((p) => p.id).join();
    blocks.set(key, [...(blocks.get(key) ?? []), e]);
  }
  const top = (es: readonly Entry[]): number => Math.max(...es.map((e) => grave(e.r) * 2 + Number(e.r.isNew)));
  // what is not shown is the last of them, so the gravest come first
  const sorted = [...blocks.values()].sort((a, b) => top(b) - top(a));
  for (const es of sorted.slice(0, MAX_BLOCKS)) {
    const { p, pieces } = es[0] as Entry;
    const ownName = pieces.length > 1 && es.every((e) => e.named);
    if (pieces.length > 1) out.push(`- ${pieces.length} ${KINDS[p.kind]} (${WHERE[p.scope]}${p.on ? "" : ", switched off"}): ${some(pieces.map((x) => `"${x.name.replaceAll('"', '\\"')}"`), 8)}${ownName ? `, each with its own name where ${JSON.stringify(p.name)} stands` : ""}`);
    else if (!given) out.push(`- ${title(p)}`);
    // one command at several moments is shown once, and so is one moment with several commands
    const cells = new Map<string, { readonly lines: string[]; readonly whens: string[]; n: number; readonly entries: Entry[] }>();
    for (const e of [...es].sort((a, b) => grave(b.r) - grave(a.r) || Number(b.r.isNew) - Number(a.r.isNew))) {
      const lines = [`      ${cut(e.r.command, 300)}`, ...behind(e.p, e.r, false).map((t) => `      (${t.startsWith("beside it: ") ? t : cut(t, 400)})`), ...(e.named && !ownName && pieces.length > 1 ? [`      (each with its own name where ${JSON.stringify(e.p.name)} stands)`] : [])];
      const key = JSON.stringify([lines, e.r.isNew, /… (?:\(cut: |\[\d+ characters left out)/.test(lines[0] as string) ? e.r.command : ""]);
      const c = cells.get(key) ?? { lines, whens: [], n: 0, entries: [] };
      if (!c.whens.includes(e.r.when)) c.whens.push(e.r.when);
      c.n += e.runs.length;
      c.entries.push(e);
      cells.set(key, c);
    }
    let when = "";
    let signs = 0;
    let shown = 0;
    const all = [...cells.values()];
    for (const c of all) {
      const now = `    ${c.entries[0]?.r.isNew === true ? "NEW: " : ""}${some(c.whens, 4, "; and ")}:`;
      const length = c.lines.join("").length;
      if (shown >= MAX_COMMANDS || (shown > 0 && signs + length > MAX_SIGNS)) break;
      if (now !== when) out.push(now);
      out.push(...c.lines);
      [when, signs] = [now, signs + length];
      shown++;
    }
    const left = all.slice(shown).flatMap((c) => c.entries.flatMap((e) => e.runs));
    if (left.length > 0) {
      const places = new Map<string, Set<number>>();
      for (const { r } of left) places.set(r.file, (places.get(r.file) ?? new Set()).add(r.line));
      out.push(`    and ${s(left.length, "more command", "more commands")}, all shown with --details: ${some([...places].map(([f, ls]) => `${f}${[...ls].some((l) => l > 0) ? `, ${[...ls].filter((l) => l > 0).length === 1 ? "line" : "lines"} ${some([...ls].filter((l) => l > 0).map(String), 6)}` : ""}`), 3, "; ").replaceAll(" (--details)", "")}`);
    }
  }
  const rest = sorted.slice(MAX_BLOCKS).flat();
  if (rest.length > 0) out.push(`- and ${s(rest.reduce((n, e) => n + e.runs.length, 0), "more command", "more commands")} of ${some([...new Set(rest.flatMap((e) => e.pieces.map(named)))], 30)}: all shown with --details`);
  return out;
}

type FindingOf = { readonly p: SeenPiece; readonly f: SeenPiece["findings"][number] };
/** Every kind of finding once, with the places where it stands. */
function findingsText(found: readonly SeenPiece[], given: boolean): string[] {
  const kinds = new Map<string, FindingOf[]>();
  for (const p of found) for (const f of p.findings) if (aboveLow(f.severity)) {
    const key = `${f.severity}|${f.accepted === undefined ? "" : "accepted"}|${f.message}`;
    kinds.set(key, [...(kinds.get(key) ?? []), { p, f }]);
  }
  const out: string[] = given || found.length > 1 ? [] : [`  All in the ${named(found[0] as SeenPiece)}:`];
  const all = [...kinds.values()].sort((a, b) => rank((b[0] as FindingOf).f.severity) - rank((a[0] as FindingOf).f.severity));
  let medium = 0;
  let left = 0;
  for (const fs of all) {
    const { f } = fs[0] as FindingOf;
    if (rank(f.severity) < 2 && ++medium > MAX_MEDIUM) {
      left++;
      continue;
    }
    // one place of each piece before a second one of any
    const pieces = [...new Set(fs.map((x) => x.p))];
    const first = pieces.map((p) => fs.find((x) => x.p === p) as FindingOf);
    const more = fs.length - pieces.length;
    const where = given || found.length === 1 ? "" : ` ${some(first.map((x) => `${named(x.p)}${at(x.f)}`), 3, "; ")}`;
    const line = `${SEVERITY[f.severity]}: ${f.message}`;
    const said = f.accepted === undefined ? "" : " (read and accepted)";
    if (where === "") out.push(`- ${line}${some(fs.map((x) => at(x.f)).filter((x, i, a) => x !== "" && a.indexOf(x) === i), 3, "")}${said}`);
    else if (first.length === 1 && more === 0) out.push(`- ${line}${said}:${where}`);
    else out.push(`- ${line}${said}`, `   ${where}${more > 0 ? `; ${s(more, "further place", "further places")} in ${pieces.length === 1 ? "it" : "these"} (--details)` : ""}`);
  }
  if (left > 0) out.push(`- and ${s(left, "more kind", "more kinds")} of the grade medium (--details)`);
  return out;
}

/** Why a piece was not checked to the end, without the names in it, so that pieces with the same reason can be counted. */
const sort = (reason: string): string => reason.replace(/^it says to run (?:a program that is|programs that are) not in its folder.*$/s, "it says to run a program that is not in its folder, and nobody has looked at that program").replace(/"(?:[^"\\]|\\.)*"/g, "...").replace(/`[^`]*`/g, "...");

/** The state of all pieces in a few lines. The text for each one stands in the details. */
function statesText(l: Look): string[] {
  const out: string[] = [];
  const names = (ps: readonly SeenPiece[], most = 12): string => some(ps.map((p) => `${named(p)}${address(p)}${notes(p)}`), most);
  const reasons = (p: SeenPiece): string[] => p.notFullyChecked.filter((r) => r !== l.skillSpector.reason);
  const opened = l.pieces.filter((p) => p.opened);
  const passed = opened.filter((p) => p.state === "passed");
  const partly = opened.filter((p) => p.state !== "passed" && reasons(p).length > 0);
  const others = opened.filter((p) => p.state !== "passed" && reasons(p).length === 0);
  if (passed.length > 0) out.push(`- Passed the checks that ran: ${s(passed.length, "piece", "pieces")}: ${names(passed)}. ${NOT_PROOF}`);
  if (others.length > 0) out.push(l.skillSpector.ready ? `- Checked to the end, with something to read above: ${s(others.length, "piece", "pieces")}: ${names(others)}` : `- Looked at by our own ${OWN_CHECKS} checks only, because SkillSpector did not run, and nothing else is missing: ${s(others.length, "piece", "pieces")}: ${names(others)}`);
  if (partly.length > 0) {
    out.push(`- Could not be fully checked: ${s(partly.length, "piece", "pieces")}${partly.length > 3 ? `: ${names(partly)}` : ""}. The part that was not checked may hold anything.`);
    if (partly.length <= 3) for (const p of partly) out.push(`    ${named(p)}${address(p)}${notes(p)}: ${some([...new Set(reasons(p).map((r) => cut(r, 300)))], 3, "; ")}`);
    else {
      const kinds = new Map<string, number>();
      for (const p of partly) for (const k of new Set(reasons(p).map(sort))) kinds.set(k, (kinds.get(k) ?? 0) + 1);
      for (const [k, n] of [...kinds].sort(([, a], [, b]) => b - a).slice(0, 5)) out.push(`    ${n}: ${cut(k, 200)}`);
      if (kinds.size > 5) out.push(`    and ${s(kinds.size - 5, "more reason", "more reasons")} (--details)`);
    }
  }
  const absent = opened.filter((p) => p.unseen.length > 0);
  if (absent.length > 0) out.push(`- ${s(absent.length, "piece names", "pieces name")} files that are not in ${absent.length === 1 ? "its" : "their"} folder (${s(new Set(absent.flatMap((p) => p.unseen)).size, "name", "names")}; which ones: --details). Nobody has looked at those files.`);
  const noted = opened.filter((p) => p.findings.some((f) => !aboveLow(f.severity)));
  const quoted = noted.flatMap((p) => p.findings.filter((f) => f.quoted === true).map((f) => ({ p, f })));
  const said = quoted.length === 0 ? "" : ` ${quoted.length === 1 ? "One of them would be a finding if it did not stand" : `${quoted.length} of them would be findings if they did not stand`} in quotes in a text about attacks: ${some(quoted.map((x) => `${named(x.p)}: ${x.f.message}${at(x.f)}`), 3, "; ")}.`;
  const aside = noted.flatMap((p) => p.findings.filter((f) => f.aside === true).map((f) => ({ p, f })));
  const elsewhere = aside.length === 0 ? "" : ` ${aside.length === 1 ? "One would be a finding if it did not stand" : `${aside.length} would be findings if they did not stand`} in a README or a test that no other text of the piece names: ${some(aside.map((x) => `${named(x.p)}: ${x.f.message}${at(x.f)}`), 3, "; ")}.`;
  if (noted.length > 0) out.push(`- There are notes on ${s(noted.length, "piece", "pieces")}: weaker signs, which stand only in the output with --details.${said}${elsewhere}`);
  return out;
}

/** `cmd`: how the person starts this command, for the hints that name it. */
export function renderShort(l: Look, cmd = "adapt check-skills"): string {
  const out: string[] = [];
  const u = l.summary;
  const given = l.pieces[0]?.scope === "given";
  const closed = l.pieces.filter((p) => !p.opened);
  // one that nobody could ever open is named under that heading already
  const unread = l.pieces.filter((p) => p.change === "not-comparable" && (p.opened || p.comparedWith !== undefined));
  if (given) out.push(title(l.pieces[0] as SeenPiece), "");
  else {
    out.push(`These checks found ${s(u.pieces, "piece", "pieces")} that ${l.tool} loads on this computer and in this project (${l.project}).${u.switchedOff > 0 ? ` ${s(u.switchedOff, "is", "are")} switched off.` : ""}`, "");
    // a plain 0 is only said when everything that was found was also opened
    const whole = u.cut === 0 && l.notices.length === 0;
    if (u.runByItself === 0 && !whole) out.push(`  Run a command by themselves: 0 that these checks could find.${closed.length > 0 ? ` ${s(closed.length, "piece", "pieces")} could not be looked at.` : ""}`);
    else out.push(`  ${s(u.runByItself, "runs", "run")} a command by ${u.runByItself === 1 ? "itself" : "themselves"}.${closed.length > 0 ? ` ${s(closed.length, "piece", "pieces")} could not be looked at and may run one too.` : ""}`);
    if (u.cut > closed.length) out.push(`  ${s(u.cut - closed.length, "piece", "pieces")} could NOT be checked to the end and may run one too.`);
    if (l.notices.length > 0) out.push(`  Not everything could be looked at: ${s(l.notices.length, "note", "notes")} below, under NOT LOOKED AT IN FULL.`);
    out.push(l.previousLook === null ? "  This is the first look, so there is nothing to compare with." : `  ${s(u.changed, "has", "have")} changed and ${s(u.isNew, "is", "are")} new since the last look on ${day(l.previousLook)}.${l.gone.length > 0 ? ` ${s(l.gone.length, "is", "are")} gone.` : ""}`);
    if (unread.length > 0) out.push(`  ${s(unread.length, "piece", "pieces")} could NOT be compared with the last look (see below).`);
    out.push(`  ${s(u.withFindings, "has", "have")} findings to read.`, "");
  }
  const running = l.pieces.filter((p) => p.runsByItself.length > 0);
  if (running.length > 0) out.push("RUNS A COMMAND BY ITSELF", "", ...runningText(running, given), "  A later change in a script named here is noticed, but what is in it was not judged. Programs called by their name only (npx, uvx, docker, node, git), and what a script or a package starts in turn, are not checked.", "");
  if (closed.length > 0 && !given) {
    out.push("COULD NOT BE LOOKED AT, AND MAY RUN A COMMAND", "");
    for (const p of closed.slice(0, MAX_BLOCKS)) out.push(`- ${title(p)}: ${cut(p.notFullyChecked[0] ?? "nobody opened it", 700)}.`);
    if (closed.length > MAX_BLOCKS) out.push(`- and ${closed.length - MAX_BLOCKS} more (--details)`);
    out.push("");
  }
  if (unread.length > 0) {
    out.push("COULD NOT BE COMPARED WITH THE LAST LOOK", "");
    for (const p of unread.slice(0, MAX_BLOCKS)) {
      const seen = p.changedFiles.length > 0 ? ` What could be read differs: ${fileList(p, 4)}.` : "";
      out.push(`- ${title(p)}: ${p.hash === null ? `it could not be read in full, so a change may be hidden.${p.comparedWith === undefined ? "" : ` The fingerprint of ${day(p.comparedWith)} is kept, and the next look compares with that one.`}` : "it could be read this time, but not at the last look, so nobody can say whether it changed."}${seen}`);
    }
    if (unread.length > MAX_BLOCKS) out.push(`- and ${unread.length - MAX_BLOCKS} more (--details)`);
    out.push("");
  }
  const changed = l.pieces.filter((p) => p.change === "changed");
  const fresh = l.previousLook === null || given ? [] : l.pieces.filter((p) => p.change === "new");
  if (changed.length + fresh.length > 0 || (l.gone.length > 0 && !given)) {
    out.push("CHANGED SINCE THE LAST LOOK", "");
    for (const p of changed.slice(0, MAX_BLOCKS)) out.push(`- ${title(p)}: ${fileList(p, 4)}`);
    if (changed.length > MAX_BLOCKS) out.push(`- and ${changed.length - MAX_BLOCKS} more (--details)`);
    if (fresh.length > 0) out.push(`- new: ${some(fresh.map(title), 20)}`);
    if (!given && l.gone.length > 0) out.push(`- no longer there: ${some(l.gone.map((g) => `"${g.name.replaceAll('"', '\\"')}"`), 20)}`);
    out.push("");
  }
  const found = l.pieces.filter((p) => p.findings.some((f) => aboveLow(f.severity)));
  if (found.length > 0) {
    out.push("FINDINGS TO READ", "");
    if (found.some((p) => p.findings.some((f) => f.check === 0 && aboveLow(f.severity)))) out.push("  Lines that begin with SkillSpector are that program's own words, not ours.");
    out.push(...findingsText(found, given), "");
  }
  if (given) out.push("STATE", "", `- ${(l.pieces[0] as SeenPiece).stateBrief}`);
  else if (l.pieces.length === 0) out.push("- Nothing was found: these checks know of nothing here that Claude Code would load.");
  else out.push("STATE", "", ...statesText(l));
  out.push("");
  if (!l.skillSpector.ready) out.push(`SkillSpector, the second checker, did not run: ${l.skillSpector.reason ?? "unknown reason"}. To set it up: ${cmd} --setup`, "");
  else if (l.skillSpector.program !== undefined) out.push(`SkillSpector, the second checker, was started from: ${l.skillSpector.program}`, "");
  if (l.notices.length > 0) out.push("NOT LOOKED AT IN FULL", "", ...l.notices.map((n) => `- ${n}`), "");
  out.push(given ? "Everything that was found: --details" : `More about each piece: --details. These are the pieces that the checks know how to find; ${l.tool} may load more. What is given on the command line when it is started is not seen here, and --details lists what else is not.`, `It only read, and wrote nothing but its own record. Nothing was switched on or off, installed or removed, and nothing it found was started.`);
  return `${out.join("\n")}\n`;
}

const at = (f: { readonly file: string; readonly line: number }): string => (f.file === "" ? "" : ` [${f.file}${f.line > 0 ? `, line ${f.line}` : ""}]`);
function fileList(p: SeenPiece, max: number): string {
  const c = p.changedFiles.slice(0, max).map((f) => `${f.what} ${f.path}`);
  return c.length === 0 ? "changed" : `${c.join(", ")}${p.changedFiles.length > max ? ` and ${p.changedFiles.length - max} more` : ""}`;
}

export function renderDetails(l: Look, cmd = "adapt check-skills"): string {
  const out = [renderShort(l, cmd), "DETAILS", ""];
  for (const p of l.pieces) {
    out.push(title(p), `  place: ${p.path}`);
    if (p.linkTarget !== undefined) out.push(`  a link to: ${p.linkTarget}`);
    out.push(`  state: ${p.stateText}`, `  fingerprint: ${p.hash ?? "none"}`);
    out.push(`  checked with: ${p.checks.own === 0 ? "nothing" : `${p.checks.own} own checks (rules ${p.checks.rules})`}${p.checks.skillSpector === null ? "" : `, SkillSpector ${p.checks.skillSpector} without AI, package lookup ${p.checks.packageLookup ? "on" : "off"}`}`);
    if (p.change === "changed") out.push(`  since the last look: ${fileList(p, 50)}`);
    if (p.change === "not-comparable") out.push(`  since the last look: it cannot be said whether it changed, because no fingerprint could be made${p.comparedWith === undefined ? "" : `; the one of ${day(p.comparedWith)} is kept`}`);
    for (const r of p.runsByItself) out.push(`  ${r.isNew ? "NEW: " : ""}runs ${r.when}${at(r)}:`, `    ${r.command}`, ...behind(p, r, true).map((t) => `    (${t})`));
    if (p.unseen.length > 0) out.push(`  names files that are not in its folder: ${p.unseen.join(", ")}`);
    for (const f of p.findings) {
      out.push(`  ${SEVERITY[f.severity]}: ${f.message}${at(f)}  mark: ${f.fingerprint}`);
      if (f.quote !== undefined) out.push(`    quoted: ${f.quote}`);
      if (f.accepted !== undefined) out.push(`    read and accepted on ${day(f.accepted.date)}: ${f.accepted.reason}`);
    }
    out.push("");
  }
  if (l.passedOver.length > 0) out.push("FOLDERS THAT ARE NOT LOADED (no SKILL.md in them)", "", ...l.passedOver.map((x) => `- ${x}`), "");
  if (l.pieces[0]?.scope !== "given") out.push("WHAT THIS COMMAND DOES NOT LOOK AT", "", ...l.notCovered.map((x) => `- ${x}`), "");
  return `${out.join("\n")}\n`;
}

export const setup = (cmd = "adapt check-skills"): string => `SkillSpector is a free checker by NVIDIA. It is an optional second layer; without it, no piece can reach the state "Passed the checks that ran".
This command does not install it. To install it yourself (about 250 MB, in its own folder, apart from everything else):

  1. Install the helper program "uv", if you do not have it.
       Windows:          winget install --id=astral-sh.uv -e
       macOS or Linux:   see https://docs.astral.sh/uv/
  2. Open a new terminal window and run:
       uv tool install --python 3.13 skillspector==${SCANNER_VERSION}
  3. Run the check again:
       ${cmd}

Only version ${SCANNER_VERSION} is used. Another version counts as not installed.
It is always run without AI and without your keys. Package names are looked up on the network only for pieces from a source known to be public.
`;
