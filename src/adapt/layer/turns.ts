// What may be read and sent (SPEC 4.1): the prompts of the last 30 days from Claude Code's session files and from other sources' records, and which of them code admits. Nothing is stored here.

import { lstatSync, readFileSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";
import { loadSources } from "../collect/core.ts";
import { filter } from "../collect/filter.ts";
import { full, same, Store, tie } from "../collect/store.ts";
import { facts, start, tagged } from "../collect/transcript.ts";
import SHAPES from "./shapes.json" with { type: "json" };

export const DAYS = 30;
export const NEWEST = 1500;

export interface Prompt {
  readonly at: string;
  readonly session: string;
  /** The project of the folder it was typed in, and of the folder its session began in; "": not certain. */
  readonly project: string;
  readonly began: string;
  readonly shape: string;
  readonly person: boolean;
  /** Null: too long to have been typed, or no words. */
  readonly text: string | null;
  /** The words as typed, to hold `text` against (`admit`). */
  readonly raw: string;
  readonly pasted: boolean;
  readonly command: boolean;
  readonly asked: boolean;
  readonly failed: boolean;
  /** Did the answers of its session come straight from Anthropic? Null: there was no answer. Records of other sources have no such mark. */
  readonly direct: boolean | null;
  readonly source?: string;
  /** A record of another source in which the filter replaced something. */
  readonly masked?: boolean;
}

const under = (folder: string, path: string): boolean => same(path + sep).startsWith(same(folder.endsWith(sep) ? folder : folder + sep));
/**
 * Which project a prompt typed in a folder belongs to; null: not certain. It is the recorder's rule (`tie`), where the projects are those the recorder knows and every repository.
 * A folder under no repository is its own project, and so is one in a home folder that is in git as a whole. `known`: the recorder's projects.
 */
export function projects(known: readonly string[]): (folder: string) => string | null {
  const is = new Set(known.map(same));
  const home = full(homedir());
  const found = new Map<string, string | null>();
  const repository = (here: string): boolean => {
    const git = lstatSync(join(here, ".git"), { throwIfNoEntry: false });
    // a worktree is not claimed, so `tie` leaves it out
    return git !== undefined && !(git.isFile() && git.size < 5000 && /^gitdir: .*[\\/]worktrees[\\/][^\\/]+[\\/]?\s*$/m.test(readFileSync(join(here, ".git"), "utf8")));
  };
  return (folder) => {
    let project = found.get(folder);
    if (project === undefined) {
      const top = tie(folder, (here) => is.has(same(here)) || repository(here));
      project = top === null ? null : full(top === "" || (!is.has(same(top)) && under(top, home)) ? resolve(folder) : top);
      found.set(folder, project);
    }
    return project;
  };
}

/** All prompts of the last 30 days in Claude Code's session files, each once. */
export function history(claudeHome: string, projectOf: (folder: string) => string | null, forgot: (key: string, project: string, at: string) => boolean, now = Date.now()): Prompt[] {
  const since = new Date(now - DAYS * 86_400_000).toISOString();
  const top = join(claudeHome, "projects");
  const isDir = (p: string): boolean => statSync(p, { throwIfNoEntry: false })?.isDirectory() === true;
  const files = (isDir(top) ? readdirSync(top) : [])
    .filter((d) => isDir(join(top, d)))
    .flatMap((d) => readdirSync(join(top, d)).filter((f) => f.endsWith(".jsonl")).map((f) => join(top, d, f)))
    .map((file) => ({ file, st: lstatSync(file, { throwIfNoEntry: false }) }))
    .filter((f) => f.st?.isFile() === true && f.st.mtimeMs >= now - DAYS * 86_400_000)
    // the file of a session that was taken up again holds copies: the first one counts
    .sort((a, b) => (a.st?.mtimeMs ?? 0) - (b.st?.mtimeMs ?? 0));
  const seen = new Set<string>();
  const out: Prompt[] = [];
  for (const { file } of files) {
    const found: (Prompt & { key: string })[] = [];
    let began: string | null = null;
    let [asked, failed, answered, foreign] = [false, false, false, false];
    try {
      const c = start();
      for (const f of facts(file, c, { damaged: 0, long: 0 }, { go: () => true, print: () => "" })) {
        if (f.cwd !== "" && began === null) began = projectOf(f.cwd) ?? "";
        if (f.type === "foreign") foreign = true;
        else if (f.type === "replied") answered = true;
        else if (f.type === "turn") asked = f.asked;
        else if (f.type === "tool") failed ||= !f.ok && !f.refused;
        else if (f.type === "prompt" && !seen.has(f.key)) {
          seen.add(f.key);
          const t = f.typed;
          found.push({ key: f.key, at: f.at, session: f.session, project: projectOf(f.cwd) ?? "", began: began ?? "", shape: f.shape, person: f.author === "person", text: t.text, raw: t.raw, pasted: t.pasted > 0, command: t.command !== null, asked, failed, direct: null });
          [asked, failed] = [false, false];
        }
      }
    } catch {
      continue; // a file that can not be read gives nothing
    }
    for (const { key, ...p } of found) if (p.at >= since && !forgot(key, p.project || ".", p.at)) out.push({ ...p, direct: foreign ? false : answered ? true : null });
  }
  return out;
}

export interface Extra { readonly prompts: Prompt[]; /** What each such source says it collects. */ readonly collects: Record<string, string> }
/** Typed words of other sources (SPEC 3.2): what a source that is switched on stored as the person's own and allows to leave. Prompts to Claude Code are read from its session files. */
export async function extra(store: Store, projectOf: (folder: string) => string | null, forgot: (key: string, project: string, at: string) => boolean, now = Date.now()): Promise<Extra> {
  const out: Extra = { prompts: [], collects: {} };
  let projects: Readonly<Record<string, { path: string; on: Readonly<Record<string, unknown>> }>> = {};
  try {
    projects = store.config()?.projects ?? {};
  } catch {
    return out; // without our settings nothing says what is switched on
  }
  for (const [id, p] of Object.entries(projects)) {
    const { sources } = await loadSources(Object.keys(p.on));
    for (const r of store.read(id).records) {
      const s = sources.find((s) => s.manifest.name === r.source.adapter);
      if (s === undefined || r.kind === "prompt.submitted" || r.text === null || r.author !== "person" || r.consent.may_leave !== "same_route" || !(Date.parse(r.at) >= now - DAYS * 86_400_000) || !(Date.parse(r.expires_at) > now) || forgot("", p.path, r.at)) continue;
      out.collects[s.manifest.name] = s.manifest.collects;
      const root = projectOf(p.path) ?? "";
      out.prompts.push({ at: r.at, session: r.subject.session ?? r.id, project: root, began: root, shape: "record", person: true, text: r.text, raw: r.text.trim(), pasted: false, command: false, asked: false, failed: false, direct: true, source: s.manifest.name, masked: r.redactions > 0 });
    }
  }
  return out;
}

export interface Turn { readonly n: number; readonly at: string; readonly session: number; readonly pos: number; readonly asked: boolean; readonly failed: boolean; readonly text: string; readonly project: string; readonly source?: string }
export interface Admitted {
  readonly turns: Turn[];
  /** Typed prompts that can be a repeated prompt: they stay here, plain code looks at them. */
  readonly repeatable: Turn[];
  /** Prompts of the chosen projects, and how many of them are not sent, by reason. */
  readonly all: number;
  readonly left: Record<string, number>;
  /** Prompts that you typed and that belong to no project for certain: none of them is sent, whatever was chosen. */
  readonly untied: number;
}
/** Blank space around a line end is not counted as words. */
const squash = (s: string): string => s.replace(/[ \t]*\n[ \t\n]*/g, "\n");
/** Why words are not as typed. `filtered`: `raw` after the filter, which takes hidden characters away without a mark. */
function lost(raw: string, filtered: string): string {
  if (raw.includes("```")) return "holds a code block";
  if (/^[ \t]*>/m.test(raw)) return "holds quoted lines";
  if (/\[Image #\d+\]|\[image or document\]/.test(raw)) return "holds an image";
  if (/\[Pasted text #\d+/.test(raw)) return "holds pasted text";
  if (/^\/|<command-name>/.test(raw)) return "begins with a path or a slash word";
  if (/<\/?[a-z][\w-]*[^<>]*>/i.test(raw)) return "holds text that looks like a tag";
  if (filtered !== raw.normalize("NFC")) return "holds hidden or control characters";
  return "was cut or changed on the way";
}
/** `since`: only sessions under the account in use, so only prompts from that moment on. */
export function admit(prompts: readonly Prompt[], chosen: ReadonlySet<string>, since: string, names: readonly string[]): Admitted {
  const left: Record<string, number> = {};
  const out = (reason: string): void => void (left[reason] = (left[reason] ?? 0) + 1);
  const sessions = new Map<string, number>();
  const places = new Map<string, number>();
  const turns: Turn[] = [];
  const repeatable: Turn[] = [];
  let all = 0;
  let untied = 0;
  for (const p of [...prompts].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))) {
    if (p.project === "" && p.person) untied++;
    if (!chosen.has(p.project)) continue;
    all++;
    const session = sessions.get(p.session) ?? sessions.size + 1;
    sessions.set(p.session, session);
    const pos = (places.get(p.session) ?? 0) + 1;
    places.set(p.session, pos);
    if (p.source === undefined && (!(SHAPES as string[]).includes(p.shape) || !p.person)) out(`not typed by you (shape ${p.shape})`);
    else if (p.began === "") out("session began in a folder that is not certain (gone or moved, a link, a worktree)");
    else if (p.began !== p.project) out("session began in another project");
    else if (p.at < since) out("before the day you named for this account");
    else if (p.direct === false) out("session answered by another route than Anthropic");
    else if (p.direct === null) out("no answer in the session, so the route is not shown");
    else if (p.pasted) out("holds pasted text");
    else if (p.raw === "" || p.raw.length > 1000 || squash(p.raw).split("\n").length > 6) out("too long, or no words");
    else {
      let clean: string | null = null;
      try {
        const f = filter(p.raw, names);
        if (f.count === 0 && p.masked !== true) clean = f.text;
      } catch {
        // then it is not sent
      }
      if (clean === null) {
        out("may hold a secret or a personal detail");
        continue;
      }
      // The one gate to what is sent and offered: what the steps before made of the message is the message as typed, or it is left out. Every turn is made here, and every offer is a turn's text.
      if (squash(p.text ?? "") !== squash(p.raw) || clean !== p.raw.normalize("NFC") || tagged(p.raw)) {
        out(lost(p.raw, clean));
        continue;
      }
      const t: Turn = { n: 0, at: p.at, session, pos, asked: p.asked, failed: p.failed, text: p.raw, project: p.project, ...(p.source === undefined ? {} : { source: p.source }) };
      if (!p.command && t.text.length >= 40) repeatable.push(t);
      if (t.text.length > 400 || squash(t.text).split("\n").length > 3) out("over 400 characters or 3 lines");
      else turns.push(t);
    }
  }
  if (turns.length > NEWEST) left[`older than the newest ${NEWEST}`] = turns.length - NEWEST;
  return { turns: turns.slice(-NEWEST).map((t, i) => ({ ...t, n: i + 1 })), repeatable: repeatable.slice(-NEWEST), all, left, untied };
}
