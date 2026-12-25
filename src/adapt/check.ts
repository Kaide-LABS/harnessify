// Our own 11 checks (A5) on one piece. Pure reading. Runs inside a separate process that may neither write nor start programs (see pool.ts).

import { isUtf8 } from "node:buffer";
import { readdirSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { sha256 } from "../hash.ts";
import { jsonFacts, jsonRole, launchFacts, loadCommands, manifestFacts, parseLoose, settingsFacts, textFileFacts, withVariables, type JsonRole, type Beside, type Named, type Report } from "./facts.ts";
import { commandHits, textHits } from "./screens.ts";
import { mentions } from "./mentions.ts";
import { parents } from "./inventory.ts";
import { inside } from "./place.ts";
import { rank } from "./states.ts";
import { startedFiles } from "./started.ts";
import { findSecrets, hideAsIn, maskSecrets, show, type Reading } from "./text.ts";
import { hostText, readTree } from "./tree.ts";
import type { AutoRun, FileHash, Finding, Mention, OwnResult, Piece } from "./types.ts";

const MAX_FINDINGS = 200;
const MAX_RUNS = 500;
/** Of a longer command the start is reported before it is searched. */
const LONG_COMMAND = 20_000;

const PICTURE = /\.(?:png|jpe?g|gif|webp|ico|bmp|woff2?|ttf|otf|eot|mp[34]|wav|ogg|webm|pdf)$/i;
const SCRIPT = /\.(?:sh|bash|zsh|fish|ps1|psm1|bat|cmd|vbs|js|mjs|cjs|ts|mts|cts|jsx|tsx|py|rb|pl|php|lua|awk|applescript|scpt)$/i;
const kindOf = (path: string, isJson: boolean): "prose" | "page" | "data" | "code" => (isJson ? "data" : /\.(?:html?|svg|xml)$/i.test(path) ? "page" : /\.(?:md|mdx|markdown|txt)$/i.test(path) || !/\.\w+$/.test(path) ? "prose" : "code");

const TEST_FILE = /(?:^|\/)(?:tests?|__tests__|spec|fixtures)\/|[._-](?:test|spec)\.\w+$|(?:^|\/)test_[^/]*$/i;
const README = /(?:^|\/)readme(?:[._-][\w-]+)*(?:\.\w+)?$/i;
/** Files in which a person or a tool names packages to fetch. SkillSpector looks them up; when it may not, the piece is incomplete. */
export const DEPENDENCY_FILE = /(?:^|\/)(?:requirements[^/]*\.(?:txt|in)|pyproject\.toml|pipfile(?:\.lock)?|poetry\.lock|uv\.lock|setup\.(?:py|cfg)|package(?:-lock)?\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|gemfile(?:\.lock)?|cargo\.(?:toml|lock)|go\.(?:mod|sum)|environment\.ya?ml)$/i;

function binaryKind(b: Buffer): string | null {
  const four = b.subarray(0, 4).toString("latin1");
  if (four === "\x7fELF" || four.startsWith("MZ") || /^(?:\xfe\xed\xfa[\xce\xcf]|[\xce\xcf]\xfa\xed\xfe|\xca\xfe\xba\xbe)$/.test(four)) return "a program";
  if (four.startsWith("PK\x03\x04") || four.startsWith("\x1f\x8b") || four === "7z\xbc\xaf" || four === "Rar!") return "an archive";
  return null;
}

/** Text as the host would read it, or null. */
const asText = (b: Buffer): string | null => (isUtf8(b) && !b.includes(0) ? b.toString("utf8") : null);

/** Every text inside a JSON value: a `\u200b` written as an escape is invisible to a check of the raw file. Bounded in depth. */
function strings(v: unknown, out: string[], depth = 0): string[] {
  if (depth > 60 || out.length > 5000) return out;
  if (typeof v === "string") out.push(v);
  else if (v !== null && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      if (!Array.isArray(v)) out.push(k);
      strings(x, out, depth + 1);
    }
  return out;
}

/** The findings of these checks quote a command. */
const COMMANDS: ReadonlySet<number> = new Set([3, 7, 10]);
/** Stands beside a command until its files were looked at, and stays there when the time ends before that. */
const NO_TIME = "the files it starts (there was no time to look for them)";

/** `early` receives what is known so far, before every step that a file can make slow: a command that runs by itself is reported first and searched for its files later. */
export function checkPiece(piece: Piece, early: (r: OwnResult) => void = () => {}): OwnResult {
  const tree = readTree(piece);
  const unfinished = new Set(tree.unfinished);
  if (piece.gap !== undefined) unfinished.add(piece.gap);
  const started = new Map<string, FileHash>();
  const named_: Mention[] = [];
  const runs: AutoRun[] = [];
  const findings: Finding[] = [];
  const seen = new Map<string, number>();
  let cut = false;
  /** The same as `runs`, as written and not masked. */
  const rawCommands: { all: readonly string[]; key: string; file: string; line: number; folder: string }[] = [];
  /** An entry cut out of a bigger file is known by the place in that file. */
  const place = (file: string, line: number): { file: string; line: number } => (piece.shape === "inline" ? { file: basename(piece.path), line: piece.line ?? 0 } : { file, line });

  const report: Report = {
    unfinished: (why, mayRun) => {
      unfinished.add(show(why, 300));
      cut ||= mayRun === true;
    },
    ahead: (r) => {
      if (r.command.length < LONG_COMMAND || runs.length >= MAX_RUNS) return;
      runs.push({ check: r.check, when: show(r.when, 300), command: `${show(r.command.slice(0, 2000), undefined, "command")}… (${r.command.length} characters in all; the search in this long command did not end in time)`, ...place(r.file, r.line), unchecked: [NO_TIME] });
      soFar();
      runs.pop();
    },
    run: (r, folder = "") => {
      report.ahead?.(r);
      const also = r.also ?? [];
      // compared as it is written: behind a label two different commands look the same
      const key = sha256(JSON.stringify([r.when, r.command, also.map((b) => (b.raw === undefined || b.text.endsWith(b.raw) ? b.text : [b.text, b.raw])), folder]));
      const at = place(r.file, r.line);
      if (rawCommands.some((o) => o.key === key && o.file === at.file && o.line === at.line)) return;
      if (runs.length >= MAX_RUNS) return report.unfinished("it holds more commands than are listed", true);
      rawCommands.push({ all: [r.command, ...also.flatMap((b) => (b.raw === undefined ? [] : [b.raw]))], key, ...at, folder });
      const how = (b: Beside): Reading => (b.starts === true ? "again" : "command");
      const hidden = maskSecrets(r.command, "command") !== r.command || also.some((b) => b.text.includes("[hidden: ") || maskSecrets(b.text, how(b)) !== b.text);
      runs.push({ check: r.check, when: show(r.when, 300), command: show(r.command, undefined, "command"), ...at, ...(also.length === 0 ? {} : { also: also.map((b) => show(b.text, 1000, how(b))) }), ...(hidden ? { hidden } : {}), key: key.slice(0, 16), unchecked: [NO_TIME] });
    },
    find: (check, severity, message, file, line, quote, quoted, aside) => {
      // very many findings must not hold back a command that is known already
      soFar(false);
      if (findings.length >= MAX_FINDINGS) {
        // a flood of small findings must not push a serious one out
        const weakest = severity === "LOW" ? -1 : findings.findIndex((f) => f.severity === "LOW");
        unfinished.add("it has more findings than are listed");
        if (weakest === -1) return;
        findings.splice(weakest, 1);
      }
      const base = `${check}|${message}|${file}|${check === 9 ? line : sha256((quote ?? "").trim())}`;
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      findings.push({ check, severity, message: show(message, 300), ...place(file, line), ...(quote === undefined ? {} : { quote: show(quote, 300, COMMANDS.has(check) ? "command" : "text") }), ...(quoted === true ? { quoted } : {}), ...(aside === true ? { aside } : {}), fingerprint: sha256(`${base}|${n}`).slice(0, 12) });
    },
  };
  const spent = { bytes: 0 };
  /** The files a command starts. One inside the piece is part of its fingerprint already. */
  function behind(command: string, folder: string): Pick<AutoRun, "starts" | "unchecked"> {
    const starts: string[] = [];
    const unchecked: string[] = [];
    try {
      const at = piece.around;
      const own = piece.shape === "folder" ? piece.path : null;
      if (at === undefined && own === null) return {};
      const s = startedFiles(command, { ...(at ?? { project: piece.path, repository: piece.path, home: "" }), own, spent }, folder);
      for (const f of s.files) {
        if (own !== null && (f.path.startsWith(`${own}/`) || f.path.startsWith(`${own}\\`))) continue;
        started.set(f.path, { path: f.path, sha: f.sha, kind: "file" });
        starts.push(show(f.path, 500, "again"));
      }
      const hide = s.unchecked.length === 0 ? String : hideAsIn(command);
      unchecked.push(...s.unchecked.map((u) => show(hide(u), 200, "command")));
    } catch {
      unchecked.push("the files it starts");
    }
    return { ...(starts.length > 0 ? { starts } : {}), ...(unchecked.length > 0 ? { unchecked } : {}) };
  }
  /** With the variables that any settings file sets: the host gives them to every command. */
  const facts = Object.entries(piece.around?.sets ?? {}).filter(([at]) => at !== piece.path).reduce((r, [at, env]) => withVariables(env, r, JSON.stringify(at)), report);
  const result = (): OwnResult => ({ hash: tree.hash, files: tree.files, started: [...started.values()], mentions: [...named_], autoRuns: [...runs], findings: [...findings], unfinished: [...unfinished], ...(cut ? { cut: true as const } : {}) });

  let last = 0;
  /** Not more than twice a second, so that a piece of many files is not held up by reporting. */
  const soFar = (always = true): void => {
    if (!always && Date.now() - last < 500) return;
    early({ ...result(), unfinished: [...unfinished, "the checks took too long or broke off"], cut: true });
    last = Date.now();
  };
  // the fingerprint first: a piece that is made to be slow must not lose it
  soFar();

  // ---- what each file is to the host
  const named: Named[] = [];
  /** The person named a folder on its own: `.claude`, or one that a link in it leads to. What its files are to the host can then only be told by their names, and every text may be a command. */
  const alone = piece.scope === "given" && piece.kind === "folder";
  const roleOf = (path: string): JsonRole | null => jsonRole(path) ?? (alone ? jsonRole(`.claude/${path}`) : null);
  const isLaunch = piece.kind === "settings" && /(?:^|[\\/])launch\.json$/i.test(piece.path);
  const json = new Map<string, { value: unknown; src: string }>();
  const texts = new Map<string, string>();
  let scripts = 0;
  /** Too long for the search of words, or no clean text: read for commands only. */
  const commandsOnly = new Set<string>();
  // something could not be read at all, and nobody knows what it is
  cut = (tree.hash === null && tree.files.length > 0) || piece.away !== undefined;
  for (const f of tree.read) {
    const special = roleOf(f.path) !== null || piece.kind === "settings" || /\.(?:md|json)$/i.test(f.path);
    if (f.bytes === null) {
      cut ||= special;
      continue;
    }
    if (f.large === true) commandsOnly.add(f.path);
    let t = asText(f.bytes);
    if (t === null) {
      const kind = binaryKind(f.bytes);
      if (special || SCRIPT.test(f.path)) report.unfinished(`the file ${JSON.stringify(f.path)} is not readable text`, special ? true : undefined);
      else if (kind !== null || !PICTURE.test(f.path)) report.find(7, "MEDIUM", `it holds ${kind ?? "a file"} that these checks cannot read`, f.path, 0);
      else report.find(7, "LOW", "it holds a picture, font, sound or document, which was not read", f.path, 0);
      // the host reads such a file all the same, so its commands are looked for
      if (!special) continue;
      commandsOnly.add(f.path);
      t = hostText(f.bytes);
    }
    texts.set(f.path, t);
    if (SCRIPT.test(f.path) || t.startsWith("#!")) scripts++;
    if ((/\.json$/i.test(f.path) && (f.large !== true || roleOf(f.path) !== null)) || piece.kind === "settings") {
      try {
        json.set(f.path, { value: roleOf(f.path) === "launch" || isLaunch ? parseLoose(t) : JSON.parse(t.replace(/^\uFEFF/, "")), src: t });
      } catch {
        if (roleOf(f.path) !== null || piece.kind === "settings" || piece.kind === "connector") report.unfinished(`the file ${JSON.stringify(f.path)} is not valid JSON`, true);
      }
    }
  }

  const guarded = (what: string, fn: () => void): void => {
    try {
      fn();
    } catch {
      // the error's own words could quote the file
      report.unfinished(`${JSON.stringify(what)} could not be examined in full`, true);
    }
  };

  // ---- checks 1 to 7
  const isPlugin = piece.kind === "plugin" || tree.files.some((f) => /^\.claude-plugin\//i.test(f.path));
  const onPath = tree.files.filter((f) => /^bin\//i.test(f.path));
  if (isPlugin && onPath.length > 0) report.find(7, "MEDIUM", "it adds programs that the assistant's commands can call by name, also in place of an ordinary one", (onPath[0] as { path: string }).path, 0, onPath.slice(0, 20).map((f) => f.path).join(", "));
  if (piece.extra !== undefined)
    guarded("the marketplace entry", () => {
      const src = piece.extra as string;
      for (const entry of [JSON.parse(src) as unknown].flat()) named.push(...manifestFacts(entry, "(marketplace entry)", src, facts));
    });
  for (const [path, j] of json) if (roleOf(path) === "manifest") guarded(path, () => void named.push(...manifestFacts(j.value, path, j.src, facts)));
  const under = (role: string, path: string): boolean => named.some((n) => n.role === role && (n.path === path || n.path === "" || path.startsWith(`${n.path}/`)));
  for (const n of named) {
    if (n.role === "command" || n.role === "agent" || n.role === "skills" || roleOf(n.path) === n.role) continue;
    const src = texts.get(n.path);
    // named under any ending, and of any length
    if (!json.has(n.path) && src !== undefined) guarded(n.path, () => void json.set(n.path, { value: JSON.parse(src.replace(/^\uFEFF/, "")), src }));
    const j = json.get(n.path);
    if (j === undefined) report.unfinished(`its description names ${JSON.stringify(n.path)}, which could not be read`, true);
    else guarded(n.path, () => jsonFacts(n.role as JsonRole, j.value, n.path, j.src, facts));
  }
  for (const [path, j] of json)
    guarded(path, () => {
      const role = roleOf(path);
      if (isLaunch) launchFacts(j.value, path, j.src, facts);
      else if (piece.kind === "settings" && piece.shape === "file") settingsFacts(j.value, path, j.src, facts);
      else if (path === "settings.json" && isPlugin) settingsFacts(j.value, path, j.src, facts);
      else if (role !== null && role !== "manifest") jsonFacts(role, j.value, path, j.src, facts);
      if (/(?:^|\/)package\.json$/i.test(path)) installScripts(j.value, path, report);
    });
  soFar();
  // headers first, in every file; then the commands in the texts, which need a search
  const bodies: (() => void)[] = [];
  for (const [path, t] of texts) {
    if (!/\.md$/i.test(path)) continue;
    soFar(false);
    const single = piece.shape === "file";
    const command = piece.kind === "command" || /(?:^|\/)commands\//i.test(path) || under("command", path);
    const rendered = /(?:^|\/)skill\.md$/i.test(path) || command || alone;
    const agent = single ? piece.kind === "agent" : /(?:^|\/)agents\//i.test(path) || under("agent", path);
    guarded(path, () => textFileFacts(t, path, { rendered: rendered && !(single && agent), agent: agent && !rendered }, facts));
    bodies.push(() => guarded(path, () => loadCommands(t, path, rendered && !(single && agent), facts)));
  }
  soFar();
  for (const search of bodies) search(), soFar(false);
  for (const f of tree.files) if ((piece.kind === "command" && piece.shape === "file") || isPlugin || piece.kind === "folder") if (/(?:^|\/)workflows\/[^/]+\.[cm]?js$/i.test(piece.shape === "file" ? `workflows/${f.path}` : f.path)) report.find(7, "LOW", "it holds a saved workflow: a script that the AI tool runs when you call it by its name", f.path, 0);
  if (piece.scheduled === true) report.run({ check: 6, when: "at the times set in the desktop app, if this task is still switched on there", command: "starts a session with the text of this file", file: "SKILL.md", line: 1 });
  if (piece.kind === "skill" && ![...texts.keys()].some((p) => /^skill\.md$/i.test(p))) report.unfinished("its SKILL.md could not be read");
  if (scripts > 0 && piece.shape === "folder") report.find(7, "LOW", `it holds ${scripts} ${scripts === 1 ? "script" : "scripts"} the assistant may run`, "", 0);

  // ---- check 11, the part about links
  for (const l of tree.links) {
    const inside = !/^(?:[\\/]|[A-Za-z]:)/.test(l.target) && stays(l.path, l.target);
    const harmless = inside && tree.files.some((f) => f.kind === "file" && f.path === resolveIn(l.path, l.target)) && !/\.(?:md|json)$/i.test(l.path);
    if (harmless) report.find(11, "LOW", "it holds a link to another file of its own", l.path, 0);
    else report.unfinished(inside ? `${JSON.stringify(l.path)} is a link, and links are not followed` : `${JSON.stringify(l.path)} is a link that points outside its own folder`, /\.(?:md|json)$|(?:^|\/)[^./]+$/i.test(l.path) ? true : undefined);
  }
  // ---- check 10 on every command that runs by itself, and then the files behind it
  soFar();
  for (const [i, c] of rawCommands.entries())
    for (const one of c.all)
      for (const h of commandHits(one)) {
        report.find(10, h.severity, h.message, c.file, c.line, h.quote);
        const run = runs[i] as AutoRun;
        if (run.worst === undefined || rank(h.severity) > rank(run.worst)) runs[i] = { ...run, worst: h.severity };
      }
  soFar();
  for (const [i, c] of rawCommands.entries()) {
    const { unchecked: _, ...r } = runs[i] as AutoRun;
    // the value of a variable that is only an address starts nothing
    const all = c.all.filter((one, n) => n === 0 || !/^(?!file:)[a-z][a-z0-9+.-]*:\/\/\S*$/i.test(one)).map((one) => behind(one, c.folder));
    const [starts, unchecked] = [all.flatMap((b) => b.starts ?? []), all.flatMap((b) => b.unchecked ?? [])].map((x) => [...new Set(x)]) as [string[], string[]];
    runs[i] = { ...r, ...(starts.length > 0 ? { starts } : {}), ...(unchecked.length > 0 ? { unchecked } : {}) };
    soFar(false);
  }
  soFar();

  // ---- files that are named and are not here
  const paths = new Set(tree.files.map((f) => f.path));
  /** Its own folder, as its text may write it. */
  const self = [piece.path.replaceAll("\\", "/")];
  for (const [root, signs] of [[piece.around?.home, ["~/", "$HOME/", "${HOME}/"]], [piece.around?.project, ["", "./", "$CLAUDE_PROJECT_DIR/", "${CLAUDE_PROJECT_DIR}/"]]] as const) {
    const at = root === undefined || piece.shape !== "folder" ? ".." : relative(root, piece.path).replaceAll("\\", "/");
    if (at !== "" && !at.startsWith("..") && !/^[A-Za-z]:/.test(at)) self.push(...signs.map((s) => s + at));
  }
  if (piece.shape !== "inline")
    for (const [path, t] of texts) {
      if (commandsOnly.has(path)) continue;
      if (!/\.(?:md|mdx|markdown)$/i.test(path)) continue;
      const m = mentions(t, path, paths, self);
      for (const x of m.list) if (!named_.some((o) => o.name === x.name)) named_.push({ ...x, name: show(x.name, 200) });
      if (m.more || named_.length > 1000) report.unfinished("it names more files than are listed");
    }
  for (const [i, m] of named_.entries()) {
    const lies = elsewhere(m, piece, paths);
    if (lies !== undefined) named_[i] = { ...m, lies: { ...lies, path: show(lies.path, 300) } };
  }
  /** A README or a test of the maker is not for the assistant, so what stands in it is a note; not when a text that the assistant reads sends it there. */
  const others = [...texts].filter(([p]) => !README.test(p) && !TEST_FILE.test(p));
  const said = new Map<string, boolean>();
  let words: Set<string> | undefined;
  /** Is it named in any other text of the piece? Names of files by their words, read once, because a piece can hold very many files. */
  const isNamed = (n: string): boolean => {
    if (!/^readme$|\/$/.test(n)) return (words ??= new Set(others.flatMap(([, t]) => (t.toLowerCase().match(/[\w.-]+/g) ?? []).flatMap((x) => (x.endsWith(".") ? [x, withoutStop(x)] : [x]))))).has(n);
    if (!said.has(n)) said.set(n, others.some(([, t]) => t.toLowerCase().includes(n)));
    return said.get(n) as boolean;
  };
  const aside = (path: string): boolean => {
    if (piece.shape !== "folder" || alone || /(?:^|\/)(?:skill\.md|(?:commands|agents)\/.*)$/i.test(path) || under("command", path) || under("agent", path) || !(README.test(path) || TEST_FILE.test(path))) return false;
    const parts = path.toLowerCase().split("/");
    const names = README.test(path) ? ["readme"] : [parts.at(-1) as string, ...parts.slice(0, -1).filter((p) => TEST_FILE.test(`${p}/`)).map((p) => `${p}/`)];
    return !names.some(isNamed);
  };
  // ---- checks 8, 9 and 10 on every text
  for (const [path, t] of texts) {
    if (commandsOnly.has(path)) continue;
    const j = json.get(path);
    const decoded = j !== undefined && /\\u/i.test(t) ? strings(j.value, []).join("\n") : "";
    soFar(false);
    const away = aside(path);
    const note = (s: Finding["severity"]): true | undefined => (away && s !== "LOW" ? true : undefined);
    for (const h of textHits(t, kindOf(path, j !== undefined), TEST_FILE.test(path))) report.find(8, away ? "LOW" : h.severity, h.message, path, h.line, h.quote, h.quoted, note(h.severity));
    for (const h of decoded === "" ? [] : textHits(decoded, "data")) report.find(8, away ? "LOW" : h.severity, h.message, path, 0, h.quote, h.quoted, note(h.severity));
    for (const s of findSecrets(t)) report.find(9, s.weak || away ? "LOW" : "MEDIUM", `it holds what looks like a ${s.kind}`, path, s.line, undefined, undefined, note(s.weak ? "LOW" : "MEDIUM"));
    if (/(?:^|\/)(?:\.npmrc|\.yarnrc(?:\.yml)?|pip\.conf|pip\.ini|requirements[^/]*\.txt|pyproject\.toml|uv\.toml|\.gemrc|bunfig\.toml)$/i.test(path)) sources(t, path, report);
  }
  for (const f of tree.files) for (const h of textHits(f.path, "prose")) report.find(8, h.severity === "LOW" ? "LOW" : "MEDIUM", "a file name holds hidden or misleading characters or words", f.path, 0);
  return result();
}

/** `test_setup.md.` at the end of a sentence. Counted by hand: a pattern would take very long on a row of stops. */
function withoutStop(s: string): string {
  let n = s.length;
  while (s[n - 1] === ".") n--;
  return s.slice(0, n);
}

const repositories = new Map<string, ReadonlyMap<string, readonly string[]>>();
/** The files of a repository by their name. Only listed, links are not followed; a very large one is listed in part, and then a file may count as missing that is there. */
function filesOf(root: string): ReadonlyMap<string, readonly string[]> {
  const known = repositories.get(root);
  if (known !== undefined) return known;
  const out = new Map<string, string[]>();
  const end = Date.now() + 1500;
  const todo = [""];
  for (let i = 0, n = 0; i < todo.length && n < 50_000 && Date.now() < end; i++) {
    const dir = todo[i] as string;
    try {
      for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
        n++;
        const path = dir === "" ? e.name : `${dir}/${e.name}`;
        if (e.isDirectory() && e.name !== ".git" && e.name !== "node_modules") todo.push(path);
        else if (e.isFile()) out.set(e.name, [...(out.get(e.name) ?? []), path]);
      }
    } catch {
      /* it cannot be read, so nothing is said about it */
    }
  }
  repositories.set(root, out);
  return out;
}

/** Where a file lies that a text names by another place. In its own folder it counts only for a name that does not lead out of it: `../run.sh` is not the `run.sh` beside the text. */
function elsewhere(m: Mention, piece: Piece, own: ReadonlySet<string>): Mention["lies"] {
  const parts = m.name.replaceAll("\\", "/").split("/");
  const name = parts.at(-1) as string;
  /** The one whose folders agree best with what the text says, counted from the end (-1, all of them agree, becomes the largest number). */
  const best = (all: readonly string[]): string | undefined => {
    const same = (p: string): number => p.split("/").reverse().findIndex((x, i) => x !== parts.at(-1 - i)) >>> 0;
    return [...all].sort((a, b) => same(b) - same(a))[0];
  };
  const mine = best([...own].filter((p) => p === name || p.endsWith(`/${name}`)));
  const self = basename(piece.path);
  if (mine !== undefined && (!m.outside || `/${parts.join("/")}`.endsWith(`/${self}/${mine}`))) return { path: mine, own: true };
  if (piece.shape !== "folder") return undefined;
  const root = parents(piece.path).at(-1) as string;
  const other = root === piece.path ? undefined : best((filesOf(root).get(name) ?? []).filter((p) => !inside(join(root, p), piece.path)));
  return other === undefined ? undefined : { path: other, own: false };
}

const resolveIn = (link: string, target: string): string => {
  const out = link.split("/").slice(0, -1);
  for (const p of target.split(/[\\/]/)) {
    if (p === "..") out.pop();
    else if (p !== "." && p !== "") out.push(p);
  }
  return out.join("/");
};
function stays(link: string, target: string): boolean {
  let depth = link.split("/").length - 1;
  for (const p of target.split(/[\\/]/)) {
    if (p === "..") depth--;
    else if (p !== "." && p !== "") depth++;
    if (depth < 0) return false;
  }
  return true;
}

/** Programs that a package manager starts while it installs, and packages fetched from an address instead of the registry. */
function installScripts(v: unknown, path: string, r: Report): void {
  if (v === null || typeof v !== "object") return;
  const o = v as Record<string, unknown>;
  const s = o.scripts;
  if (s !== null && typeof s === "object")
    for (const k of ["preinstall", "install", "postinstall", "prepare", "prepublish"]) {
      const cmd = (s as Record<string, unknown>)[k];
      if (typeof cmd !== "string") continue;
      r.find(7, "MEDIUM", "it names a command that runs while its packages are installed", path, 0, cmd);
      for (const h of commandHits(cmd)) r.find(10, "HIGH", h.message.replace("runs by itself", "runs at installing"), path, 0, cmd);
    }
  for (const group of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies", "overrides", "resolutions"]) {
    const deps = o[group];
    if (deps !== null && typeof deps === "object")
      for (const [name, version] of Object.entries(deps)) if (typeof version === "string" && /^(?:https?:|git|file:|github:|[\w.-]+\/[\w.-]+)|^npm:/i.test(version)) r.find(10, "MEDIUM", "a package comes from an address or under another name, not from the usual registry", path, 0, `${name}: ${version}`);
  }
}

const OTHER_SOURCE = /--(?:extra-)?index-url|--find-links|--trusted-host|^\s*(?:@[\w-]+:)?registry\s*=|npmRegistryServer|index-url\s*=|\[\[?tool\.(?:uv|poetry)\.(?:index|source)|(?:^|\s)(?:git\+|https?:\/\/)\S+|@\s*(?:git\+|https?:\/\/)|^\s*registry\s*=/i;
const USUAL_SOURCE = /registry\.npmjs\.org|pypi\.org\/simple/i;
const COMMENT_OR_LINK = /^\s*(?:#|;|(?:homepage|repository|documentation|issues|changelog|source|url)\b)/i;
function sources(t: string, path: string, r: Report): void {
  t.split("\n").forEach((line, i) => {
    if (line.length < 2000 && OTHER_SOURCE.test(line) && !USUAL_SOURCE.test(line) && !COMMENT_OR_LINK.test(line)) r.find(10, "MEDIUM", "packages are fetched from another place than the usual registry", path, i + 1, line);
  });
}

