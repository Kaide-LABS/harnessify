// The look at a pack as text for a person. Short by default. No word on whether a part is good or harmless. Every name and command was made harmless before it gets here (`showDeep`).

import { HOSTS, KINDS, type Kind } from "./kinds.ts";
import type { FullLook } from "./index.ts";
import type { Part, Starter } from "./look.ts";
import type { NeedKind } from "./needs.ts";

const s = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const cut = (t: string, n: number): string => (t.length <= n ? t : `${t.slice(0, n - 1).replace(/[\uD800-\uDBFF]$/, "")}…`);
/** Of a command the end is shown too: what matters could stand behind a long harmless beginning. */
const cutCommand = (t: string, n: number): string => {
  const c = t.replace(/\p{Zs}{9,}/gu, (m) => ` [${m.length} blanks] `);
  return c.length <= n ? c : `${c.slice(0, n * 0.6)} … [${c.length - Math.floor(n * 0.6) - Math.floor(n * 0.4)} characters left out] … ${c.slice(-Math.floor(n * 0.4))}`;
};
const KNOWN = Object.values(HOSTS).map((h) => h.name);
const KNOWS = `  I know the usual starters of ${KNOWN.slice(0, -1).join(", ")} and ${KNOWN.at(-1)}. No such list is complete, so finding nothing is no proof.`;
const EITHER: readonly [string, string] = ["is picked by the assistant or used as a helper role", "are picked by the assistant or used as a helper role"];
/** Only when most parts of a pack are so is it said of them; one such text alone is taken for what its form says. */
const eitherWay = (l: FullLook): boolean => l.parts.filter((p) => p.mayBeRole === true).length * 2 > l.parts.length;
/** Says "I found nothing" only when there is nothing that may start something. */
const nothing = (l: FullLook): string[] => (l.starters.length > 0 || l.doubts.length > 0 || l.connectors.some((c) => c.sample !== true) ? [] : [l.unfinished.length > 0 ? "  I found nothing in what I looked at, and the look is not whole." : "  I found nothing."]);
const some = (all: readonly string[], most: number): string => `${all.slice(0, most).map((x) => cut(x, 60)).join(", ")}${all.length > most ? ` and ${(all.length - most).toLocaleString("en-US")} more` : ""}`;
/** A name from the pack can not close its quotes and go on in our words. */
const q = (t: string, n = 120): string => `"${cut(t, n).replaceAll('"', "'")}"`;

const HOW: Record<Starter["how"], string> = { open: "when you open the pack's own folder in your AI tool, or use git in it", install: "once the pack is installed", placed: "once somebody, or an installer, puts this file in its place", use: "when you use the part" };
const LISTED: readonly Kind[] = [2, 1, 3, 5, 4];
const SAYS: Partial<Record<Kind, readonly [one: string, many: string]>> = {
  1: ["is called by its name", "are called by their name"], 2: ["is picked by the assistant itself, by its description", "are picked by the assistant itself, by their description"], 3: ["is a role for a helper assistant", "are roles for helper assistants"],
  4: ["comes in with certain files", "come in with certain files"], 5: ["is always there", "are always there"],
};

export const isKnot = (p: Part): boolean => p.pulls.length > 3;
export interface Verdict {
  readonly placed: number;
  /** The sentences that stand first. */
  readonly first: readonly string[];
}
export function verdict(l: FullLook): Verdict {
  const share = l.text.all === 0 ? 0 : l.text.loose / l.text.all;
  const placed = share > 0 && share < 0.005 ? 99 : Math.round((1 - share) * 100);
  const first: string[] = [];
  const read = l.parts.reduce((n, p) => n + p.used * 2.5, 0);
  const more = l.unfinished.length > 0 ? " The look is not whole, see the end." : "";
  if (l.parts.length === 0) first.push("I can not take this apart: I found no part in it that an assistant could use.");
  if (share > 0.5) first.push("I understood less than half of this.");
  if (l.text.all > 0) first.push(share === 0 ? `I could place all of its text${l.loose.length > 0 ? `, but not ${s(l.loose.length, "settings or data file")} full of instructions` : ""}.${more}` : `I could place ${placed}% of its text. ${100 - placed}% (${s(l.loose.length, "file")}) is loose: I do not know what it is for.${more}`);
  else if (more !== "") first.push(more.trim());
  if (l.parts.length < 5 && l.programs.characters > read) first.push("The method of this pack lies in its program. That can not be taken out.");
  if (l.parts.length > 0 && l.parts.filter(isKnot).length * 2 > l.parts.length) first.push("This works as one thing. Take it whole, in its own way, or not at all.");
  return { placed, first };
}

/** The same command of many parts is one entry. */
function starting(l: FullLook, most: number, wide: number): string[] {
  const groups = new Map<string, Starter[]>();
  for (const x of l.starters) {
    const key = `${x.how}\n${x.when}\n${x.command}`;
    groups.set(key, [...(groups.get(key) ?? []), x]);
  }
  const out: string[] = [];
  let how = "";
  const order = ["open", "install", "use", "placed"];
  const all = [...groups.values()].sort(([a], [b]) => order.indexOf((a as Starter).how) - order.indexOf((b as Starter).how) || (b as Starter).grave - (a as Starter).grave);
  // a few of each way, so that many of one kind can not push another off the screen
  const shown = new Map<string, number>();
  for (const g of all) {
    const x = g[0] as Starter;
    const n = (shown.get(x.how) ?? 0) + 1;
    shown.set(x.how, n);
    if (x.how !== how) out.push(`  ${(how = x.how) && HOW[x.how][0]?.toUpperCase()}${HOW[x.how].slice(1)}:`);
    if (n <= most) out.push(`  - ${x.when}: ${cutCommand(x.command, wide)}`, `      (${cut(x.file, 100)}${x.line > 0 ? `, line ${x.line}` : ""}${g.length > 1 ? `, and in ${s(g.length - 1, "more place")}` : ""})`);
    else if (n === most + 1) out.push(`  - and ${all.filter((y) => (y[0] as Starter).how === x.how).length - most} more (--details)`);
  }
  return out;
}

const NEEDS: Record<NeedKind, string> = { part: "other parts", program: "programs of the pack", file: "files of the pack", project: "files that are not in the pack", tool: "tools", service: "sign-ins, services and models", host: "tools of another AI tool" };
const head = (l: FullLook): string => `The pack ${q(l.name)}${l.address === undefined ? "" : ` from ${cut(l.address, 150)}`}${l.commit === undefined ? "" : `, commit ${l.commit.slice(0, 7)}`}. I only read it: nothing was started, installed or changed.`;

export function renderShort(l: FullLook, again: string): string {
  const v = verdict(l);
  const out = [head(l), "", ...v.first, "", "WHAT STARTS BY ITSELF"];
  out.push(...nothing(l), ...starting(l, 4, 200));
  if (l.doubts.length > 0) out.push(`  ${s(l.doubts.length, "place")} may start something and could not be read:`, ...l.doubts.slice(0, 3).map((d) => `  - ${cut(d, 200)}`), ...(l.doubts.length > 3 ? [`  - and ${l.doubts.length - 3} more (--details)`] : []));
  const live = l.connectors.filter((c) => c.sample !== true);
  const samples = l.connectors.filter((c) => c.sample === true);
  if (live.length > 0) out.push(`  ${s(live.length, "connector")} ${live.length === 1 ? "starts" : "start"} with the assistant: ${some(live.map((c) => c.name), 6)}`);
  if (samples.length > 0) out.push(`  ${s(samples.length, "connector")} ${samples.length === 1 ? "stands" : "stand"} only in a sample file and ${samples.length === 1 ? "starts" : "start"} nothing as ${samples.length === 1 ? "it lies" : "they lie"}: ${some(samples.map((c) => c.name), 6)}`);
  out.push(KNOWS);
  if (l.files.some((f) => f.kind === 7)) out.push("  What its programs do when they are started, I did not look at. One that installs the pack may set up more.");

  const kinds = (k: Kind): Part[] => l.parts.filter((p) => p.kind === k);
  out.push("", "WHAT IS IN IT");
  if (l.parts.length > 0) {
    const copies = l.parts.reduce((n, p) => n + p.copies.length, 0);
    out.push(`  ${s(l.parts.length, "part")} for an assistant${copies > 0 ? ` (and ${s(copies, "copy", "copies")} of them)` : ""}:`);
    for (const k of LISTED) {
      const either = k === 2 && eitherWay(l);
      for (const [ps, says] of [[kinds(k).filter((p) => !either || p.mayBeRole !== true), SAYS[k]], [either ? kinds(k).filter((p) => p.mayBeRole === true) : [], EITHER]] as const) {
        if (ps.length > 0) out.push(`  - ${ps.length.toLocaleString("en-US")} ${says?.[ps.length === 1 ? 0 : 1]}: ${some(ps.map((p) => (k === 5 ? p.path : p.name)), k === 5 ? 4 : 8)}`);
      }
    }
  }
  const unlisted = l.parts.filter((p) => p.unlisted === true).length;
  if (unlisted > 0) out.push(`  ${s(unlisted, "part")} of these ${unlisted === 1 ? "is" : "are"} not in the pack's own list.`);
  const count = (k: Kind): number => l.files.filter((f) => f.kind === k).length;
  const rest = ([[9, "file", "files that parts read"], [7, "program", "programs"], [10, "file", "files about the pack itself"]] as const).filter(([k]) => count(k) > 0).map(([k, one, many]) => (count(k) === 1 && k === 7 ? `1 ${one}` : `${count(k).toLocaleString("en-US")} ${many}`));
  if (rest.length > 0) out.push(`  Beside them: ${rest.join(", ")}.`);
  if (l.loose.length > 0) out.push(`  Loose: ${some(l.loose, 4)}`);

  const withNeed = (w: NeedKind): Part[] => l.parts.filter((p) => p.needs.some((n) => n.what === w));
  const names = (w: NeedKind): string[] => {
    const n = new Map<string, number>();
    for (const p of l.parts) for (const x of new Set(p.needs.filter((y) => y.what === w).map((y) => y.name))) n.set(x, (n.get(x) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]).map(([x]) => x);
  };
  const needs: string[] = [];
  const own = withNeed("program").length;
  if (own > 0) needs.push(`${s(own, "part")} ${own === 1 ? "calls" : "call"} programs of the pack itself.`);
  const knots = l.parts.filter(isKnot);
  if (knots.length > 0) needs.push(`${s(knots.length, "part")} ${knots.length === 1 ? "pulls" : "pull"} in more than three others: ${some(knots.map((p) => `${p.name} (${p.pulls.length})`), 4)}`);
  if (names("tool").length > 0) needs.push(`Tools: ${some(names("tool"), 8)}.${l.missingTools.length > 0 ? ` Not on this computer: ${some(l.missingTools, 6)}.` : ""}`);
  const keys = names("service").filter((x) => /^[A-Z0-9_]+$/.test(x));
  if (keys.length > 0) needs.push(`Sign-ins: ${some(keys, 5)}`);
  if (withNeed("host").length > 0) needs.push(`${s(withNeed("host").length, "part")} ${withNeed("host").length === 1 ? "names" : "name"} tools that ${HOSTS[l.host].name} does not have by that name: ${some(names("host"), 4)}`);
  if (needs.length > 0) out.push("", "WHAT IT NEEDS", ...needs.map((n) => `  - ${n}`));

  if (l.parts.length > 0) {
    // what another AI tool alone reads costs nothing here
    const mine = l.parts.filter((p) => p.host === undefined || p.host === l.host);
    const idle = mine.filter((p) => p.kind !== 5).reduce((n, p) => n + p.idle, 0);
    const always = mine.filter((p) => p.kind === 5);
    const big = l.parts.reduce((m, p) => (p.used > m.used ? p : m));
    out.push("", "WHAT IT COSTS (estimates, in tokens)", idle === 0 ? "  - Nothing until a part is used: no names and descriptions are listed for the assistant." : `  - With all parts installed, every request begins with about ${idle.toLocaleString("en-US")} more: their names and descriptions.`);
    if (always.length > 0) out.push(`  - The ${s(always.length, "text that is", "texts that are")} always there: ${always.reduce((n, p) => n + p.idle, 0).toLocaleString("en-US")} more, where you put ${always.length === 1 ? "it" : "them"}.`);
    out.push(`  - A part costs its own length when it is used. The longest: ${q(big.name, 60)}, ${big.used.toLocaleString("en-US")}.`);
  }
  out.push(...notOpened(l, 3), "", `Everything about each part: ${again} --details`, "This tells what is there, not whether it is good or harmless.");
  return `${out.join("\n")}\n`;
}

function notOpened(l: FullLook, most: number): string[] {
  const out: string[] = [];
  const closed = l.closed.filter((c) => c.why !== "is not readable text");
  if (closed.length > 0) out.push(`  - ${s(closed.length, "file")} not opened: ${closed.slice(0, most).map((c) => `${cut(c.path, 80)} ${c.why}`).join("; ")}${closed.length > most ? `; and ${closed.length - most} more` : ""}`);
  if (l.links.length > 0) out.push(`  - ${s(l.links.length, "link")} not followed: ${l.links.slice(0, most).map((x) => `${cut(x.path, 60)} -> ${cut(x.target, 80)}`).join("; ")}${l.links.length > most ? `; and ${l.links.length - most} more` : ""}`);
  if (l.inTests > 0) out.push(`  - ${s(l.inTests, "settings file")} in folders for tests: ${l.inTests === 1 ? "it starts" : "they start"} nothing where ${l.inTests === 1 ? "it lies" : "they lie"}, and ${l.inTests === 1 ? "is" : "are"} not listed.`);
  for (const u of l.unfinished.slice(0, most)) out.push(`  - ${cut(u, 200)}`);
  return out.length === 0 ? [] : ["", "WHAT I DID NOT LOOK AT", ...out];
}

export function renderDetails(l: FullLook): string {
  const out = [head(l), "", ...verdict(l).first, "", "WHAT STARTS BY ITSELF", ...nothing(l), ...starting(l, Infinity, 2000)];
  for (const d of l.doubts) out.push(`  - may start something and could not be read: ${d}`);
  for (const c of l.connectors) out.push(`  - connector ${q(c.name)}${c.sample === true ? ", only in a sample file" : ""}: ${c.what} (${c.file})`);
  out.push(KNOWS);
  const names = new Map(l.parts.map((p) => [p.id, p.name]));
  for (const k of LISTED) {
    const ps = l.parts.filter((p) => p.kind === k);
    if (ps.length === 0) continue;
    const either = k === 2 && eitherWay(l) && ps.some((p) => p.mayBeRole === true);
    out.push("", `${KINDS[k].toUpperCase()}: ${ps.length} ${(either ? EITHER : SAYS[k])?.[ps.length === 1 ? 0 : 1]}`);
    for (const p of ps) {
      out.push("", `- ${q(p.name)} (${p.path}${p.line === undefined ? "" : `, line ${p.line}`})${p.host === undefined ? "" : `, only for ${HOSTS[p.host].name}`}${p.unlisted === true ? ", not in the pack's own list" : ""}`);
      if (p.says !== "") out.push(`    in its own words: ${cut(p.says, 300)}`);
      out.push(`    tokens: ${p.idle} in every request, ${p.used} when used. Licence: ${p.licence ?? "none found"}.`);
      for (const w of Object.keys(NEEDS) as NeedKind[]) {
        const ns = p.needs.filter((n) => n.what === w);
        if (ns.length > 0) out.push(`    needs ${NEEDS[w]}: ${ns.map((n) => `${w === "part" ? (names.get(n.to as string) ?? n.name) : n.name} (${n.file === p.path ? "" : `${n.file.split("/").at(-1)}, `}line ${n.line})`).join(", ")}`);
      }
      if (isKnot(p)) out.push(`    works only with ${p.pulls.length} others; if you want it, install the whole pack in its own way.`);
      if (p.copies.length > 0) out.push(`    the same words also in: ${some(p.copies, 5)}`);
      if (p.translations > 0) out.push(`    also in ${s(p.translations, "other language")}`);
      const c = l.checks?.[p.id];
      if (c !== undefined) out.push(`    adapt check-skills, own checks only: ${c.findings.length === 0 ? "no finding" : c.findings.slice(0, 5).map((f) => `${f.severity.toLowerCase()}: ${f.message} (${f.file}, line ${f.line})`).join("; ")}${c.unfinished.length > 0 ? `; not finished: ${cut(c.unfinished.join("; "), 300)}` : ""}`);
    }
  }
  for (const k of [8, 7, 9, 10, 11] as Kind[]) {
    const fs = l.files.filter((f) => f.kind === k);
    if (fs.length > 0) out.push("", `${KINDS[k].toUpperCase()}: ${s(fs.length, "file")}`, ...fs.slice(0, k === 11 ? 1000 : 50).map((f) => `  ${f.path}`), ...(fs.length > (k === 11 ? 1000 : 50) ? [`  and ${fs.length - (k === 11 ? 1000 : 50)} more (all of them: --json)`] : []));
  }
  if (l.programs.prompts > 0) out.push("", `Text for an assistant inside programs: ${s(l.programs.prompts, "text")}, ${l.programs.characters.toLocaleString("en-US")} characters, in ${some(l.programs.files, 10)}. It is not among the parts.`);
  out.push(...notOpened(l, 200), "", "This tells what is there, not whether it is good or harmless.");
  return `${out.join("\n")}\n`;
}
