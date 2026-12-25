// The look as text for a person. Short by default. No colours and no ticks: a colour is read as a verdict. Every name, path and command was made harmless before it gets here.

import { SCANNER_VERSION, aboveLow, day, rank } from "./states.ts";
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

/** The address of a connector that is only a service: it runs nothing here, and still it is where the assistant's questions go. */
const address = (p: SeenPiece): string => {
  const url = p.kind === "connector" && p.runsByItself.length === 0 ? p.findings.find((f) => f.check === 4 && /talks to a service/.test(f.message))?.quote : undefined;
  return url === undefined ? "" : `, which talks to ${cut(url, 200)}`;
};

/** What stands beside a command: the rest of its entry, what is hidden, and the files it starts. */
function behind(p: SeenPiece, r: Shown, most: number): string[] {
  const out: string[] = (r.also ?? []).slice(0, most).map((x) => `beside it: ${x}`);
  if ((r.also ?? []).length > most) out.push(`beside it: ${(r.also ?? []).length - most} more fields (--details)`);
  if (r.hidden === true) out.push(`a part of it looks like a secret and is hidden here; to read it: ${placeOf(p, r)}`);
  if (r.starts !== undefined) out.push(`it starts or reads ${r.starts.map((x) => `"${x}"`).join(", ")}: a change there will be noticed, but the content was not checked`);
  if (r.unchecked !== undefined) out.push(`NOT CHECKED, and a change there will not be noticed: ${r.unchecked.slice(0, 5).join("; ")}${r.unchecked.length > 5 ? ` and ${r.unchecked.length - 5} more` : ""}`);
  return out;
}

/** `cmd`: how the person starts this command, for the hints that name it. */
export function renderShort(l: Look, cmd = "adapt check-skills"): string {
  const out: string[] = [];
  const u = l.summary;
  const given = l.pieces[0]?.scope === "given";
  if (given) out.push(title(l.pieces[0] as SeenPiece), "");
  else {
    out.push(`${l.tool} loads ${s(u.pieces, "piece", "pieces")} on this computer and in this project (${l.project}).${u.switchedOff > 0 ? ` ${s(u.switchedOff, "is", "are")} switched off.` : ""}`, "");
    out.push(`  ${s(u.runByItself, "runs", "run")} a command by ${u.runByItself === 1 ? "itself" : "themselves"}.`);
    if (u.cut > 0) out.push(`  ${s(u.cut, "piece", "pieces")} could NOT be checked to the end and may run one too.${l.pieces.some((p) => p.linkTarget !== undefined) ? " That includes links, which are not followed here." : ""}`);
    if (l.notices.length > 0) out.push(`  Not everything could be looked at: ${s(l.notices.length, "note", "notes")} below, under NOT LOOKED AT IN FULL.`);
    out.push(l.previousLook === null ? "  This is the first look, so there is nothing to compare with." : `  ${s(u.changed, "has", "have")} changed and ${s(u.isNew, "is", "are")} new since the last look on ${day(l.previousLook)}.${l.gone.length > 0 ? ` ${s(l.gone.length, "is", "are")} gone.` : ""}`);
    if (u.notComparable > 0) out.push(`  ${s(u.notComparable, "piece", "pieces")} could NOT be compared with the last look (see below).`);
    out.push(`  ${s(u.withFindings, "has", "have")} findings to read.`, "");
  }
  const running = l.pieces.filter((p) => p.runsByItself.length > 0);
  if (running.length > 0) {
    out.push("RUNS A COMMAND BY ITSELF", "");
    for (const p of running) {
      if (!given) out.push(`- ${title(p)}`);
      // the first five are shown, so the ones with the gravest findings come first
      const grave = (r: Shown): number => (r.worst === undefined ? 0 : rank(r.worst));
      const runs = [...p.runsByItself].sort((a, b) => grave(b) - grave(a) || Number(b.isNew) - Number(a.isNew));
      for (const r of runs.slice(0, 5)) out.push(`    ${r.isNew ? "NEW: " : ""}${r.when}:`, `      ${cut(r.command, 300)}`, ...behind(p, r, 5).map((t) => `      (${cut(t, 400)})`));
      if (runs.length > 5) out.push(`    and ${s(runs.length - 5, "more command", "more commands")} (--details)`);
    }
    out.push(given ? "" : "  Programs called by their name only (npx, node, git), and what a script starts in turn, are not checked.", ...(given ? [] : [""]));
  }
  const unread = l.pieces.filter((p) => p.change === "not-comparable");
  if (unread.length > 0) {
    out.push("COULD NOT BE COMPARED WITH THE LAST LOOK", "");
    for (const p of unread) {
      const seen = p.changedFiles.length > 0 ? ` What could be read differs: ${fileList(p, 4)}.` : "";
      out.push(`- ${title(p)}: ${p.hash === null ? `it could not be read in full, so a change may be hidden.${p.comparedWith === undefined ? "" : ` The fingerprint of ${day(p.comparedWith)} is kept, and the next look compares with that one.`}` : "it could be read this time, but not at the last look, so nobody can say whether it changed."}${seen}`);
    }
    out.push("");
  }
  const changed = l.pieces.filter((p) => p.change === "changed" || (p.change === "new" && l.previousLook !== null));
  if (changed.length + l.gone.length > 0 && !given || changed.some((p) => p.change === "changed")) {
    out.push("CHANGED SINCE THE LAST LOOK", "");
    for (const p of changed) out.push(`- ${title(p)}: ${p.change === "new" ? "new" : fileList(p, 4)}`);
    if (!given) for (const g of l.gone) out.push(`- "${g.name}": no longer there`);
    out.push("");
  }
  const found = l.pieces.filter((p) => p.findings.some((f) => aboveLow(f.severity)));
  if (found.length > 0) {
    out.push("FINDINGS TO READ", "");
    if (found.some((p) => p.findings.some((f) => f.check === 0 && aboveLow(f.severity)))) out.push("  Lines that begin with SkillSpector are that program's own words, not ours.");
    for (const p of found) {
      if (!given) out.push(`- ${title(p)}`);
      const fs = p.findings.filter((f) => aboveLow(f.severity));
      for (const f of fs.slice(0, 3)) out.push(`    ${SEVERITY[f.severity]}: ${f.message}${at(f)}${f.accepted === undefined ? "" : " (read and accepted)"}`);
      if (fs.length > 3) out.push(`    and ${s(fs.length - 3, "more", "more")} (--details)`);
    }
    out.push("");
  }
  // one text per state and reason, then the names it holds for
  out.push(given ? "STATE" : "STATE OF EACH PIECE", "");
  const groups = new Map<string, SeenPiece[]>();
  for (const p of l.pieces) {
    const key = p.state === "findings" && !given ? `${p.findings.some((f) => aboveLow(f.severity)) ? "Findings" : "Runs a command by itself"}.${p.notFullyChecked.length > 0 ? ` Also not fully checked: ${p.notFullyChecked.join("; ")}.` : ""} Read above before deciding.` : p.stateText;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  for (const [text, ps] of groups) {
    out.push(`- ${text}`);
    if (given) continue;
    const names = ps.map((p) => `${named(p)}${address(p)}${notes(p)}`);
    out.push(`    ${s(ps.length, "piece", "pieces")}: ${names.slice(0, 12).join(", ")}${names.length > 12 ? ` and ${names.length - 12} more (--details)` : ""}`);
  }
  if (l.pieces.length === 0) out.push("- Nothing was found that Claude Code would load.");
  out.push("");
  if (!l.skillSpector.ready) out.push(`SkillSpector, the second checker, did not run: ${l.skillSpector.reason ?? "unknown reason"}. To set it up: ${cmd} --setup`, "");
  else if (l.skillSpector.program !== undefined) out.push(`SkillSpector, the second checker, was started from: ${l.skillSpector.program}`, "");
  if (l.notices.length > 0) out.push("NOT LOOKED AT IN FULL", "", ...l.notices.map((n) => `- ${n}`), "");
  out.push(given ? "Everything that was found: --details" : "More about each piece: --details. What this command does not look at is listed there too.", `It only read, and wrote nothing but its own record. Nothing was switched on or off, installed or removed, and nothing it found was started.`);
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
    for (const r of p.runsByItself) out.push(`  ${r.isNew ? "NEW: " : ""}runs ${r.when}${at(r)}:`, `    ${r.command}`, ...behind(p, r, Infinity).map((t) => `    (${t})`));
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
