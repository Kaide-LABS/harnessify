// Our own 11 checks (A5) on one piece. Pure reading. Runs inside a separate process that may neither write nor start programs (see pool.ts).

import { isUtf8 } from "node:buffer";
import { sha256 } from "../hash.ts";
import { jsonFacts, jsonRole, manifestFacts, settingsFacts, textFileFacts, type JsonRole, type Named, type Report } from "./facts.ts";
import { commandHits, textHits } from "./screens.ts";
import { findSecrets, show } from "./text.ts";
import { readTree } from "./tree.ts";
import type { AutoRun, Finding, OwnResult, Piece } from "./types.ts";

const MAX_FINDINGS = 200;
const MAX_RUNS = 500;

const PICTURE = /\.(?:png|jpe?g|gif|webp|ico|bmp|woff2?|ttf|otf|eot|mp[34]|wav|ogg|webm|pdf)$/i;
const SCRIPT = /\.(?:sh|bash|zsh|fish|ps1|psm1|bat|cmd|vbs|js|mjs|cjs|ts|mts|cts|jsx|tsx|py|rb|pl|php|lua|awk|applescript|scpt)$/i;
const kindOf = (path: string, isJson: boolean): "prose" | "page" | "data" | "code" => (isJson ? "data" : /\.(?:html?|svg|xml)$/i.test(path) ? "page" : /\.(?:md|mdx|markdown|txt)$/i.test(path) || !/\.\w+$/.test(path) ? "prose" : "code");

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

/** `early` receives the result of the facts before the slower word checks start, so a file made to be slow cannot hide them. */
export function checkPiece(piece: Piece, early: (r: OwnResult) => void = () => {}): OwnResult {
  const tree = readTree(piece);
  const unfinished = new Set(tree.unfinished);
  const runs: AutoRun[] = [];
  const findings: Finding[] = [];
  const seen = new Map<string, number>();
  const rawCommands: { command: string; file: string; line: number }[] = [];

  const report: Report = {
    unfinished: (why) => void unfinished.add(show(why, 300)),
    run: (r) => {
      if (runs.length >= MAX_RUNS) return void unfinished.add("it holds more commands than are listed");
      if (runs.some((o) => o.command === show(r.command) && o.when === show(r.when, 300) && o.file === r.file && o.line === r.line)) return;
      rawCommands.push({ command: r.command, file: r.file, line: r.line });
      runs.push({ check: r.check, when: show(r.when, 300), command: show(r.command), file: r.file, line: r.line });
    },
    find: (check, severity, message, file, line, quote) => {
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
      findings.push({ check, severity, message: show(message, 300), file, line, ...(quote === undefined ? {} : { quote: show(quote, 300) }), fingerprint: sha256(`${base}|${n}`).slice(0, 12) });
    },
  };
  const result = (): OwnResult => ({ hash: tree.hash, files: tree.files, autoRuns: [...runs], findings: [...findings], unfinished: [...unfinished] });

  // ---- what each file is to the host
  const named: Named[] = [];
  const json = new Map<string, { value: unknown; src: string }>();
  const texts = new Map<string, string>();
  let scripts = 0;
  for (const f of tree.read) {
    if (f.bytes === null) continue;
    const t = asText(f.bytes);
    const special = jsonRole(f.path) !== null || piece.kind === "settings" || /\.(?:md|json)$/i.test(f.path);
    if (t === null) {
      const kind = binaryKind(f.bytes);
      if (special || SCRIPT.test(f.path)) report.unfinished(`the file ${JSON.stringify(f.path)} is not readable text`);
      else if (kind !== null || !PICTURE.test(f.path)) report.find(7, "MEDIUM", `it holds ${kind ?? "a file"} that these checks cannot read`, f.path, 0);
      else report.find(7, "LOW", "it holds a picture, font, sound or document, which was not read", f.path, 0);
      continue;
    }
    texts.set(f.path, t);
    if (SCRIPT.test(f.path) || t.startsWith("#!")) scripts++;
    if (/\.json$/i.test(f.path) || piece.kind === "settings") {
      try {
        json.set(f.path, { value: JSON.parse(t.replace(/^\uFEFF/, "")), src: t });
      } catch {
        if (jsonRole(f.path) !== null || piece.kind === "settings" || piece.kind === "connector") report.unfinished(`the file ${JSON.stringify(f.path)} is not valid JSON`);
      }
    }
  }

  const guarded = (what: string, fn: () => void): void => {
    try {
      fn();
    } catch {
      // the error's own words could quote the file
      report.unfinished(`${JSON.stringify(what)} could not be examined in full`);
    }
  };

  // ---- checks 1 to 7
  const isPlugin = piece.kind === "plugin" || tree.files.some((f) => /^\.claude-plugin\//i.test(f.path));
  const onPath = tree.files.filter((f) => /^bin\//i.test(f.path));
  if (isPlugin && onPath.length > 0) report.find(7, "MEDIUM", "it adds programs that the assistant's commands can call by name, also in place of an ordinary one", (onPath[0] as { path: string }).path, 0, onPath.slice(0, 20).map((f) => f.path).join(", "));
  if (piece.extra !== undefined)
    guarded("the marketplace entry", () => {
      const src = piece.extra as string;
      named.push(...manifestFacts(JSON.parse(src), "(marketplace entry)", src, report));
    });
  for (const [path, j] of json) if (jsonRole(path) === "manifest") guarded(path, () => void named.push(...manifestFacts(j.value, path, j.src, report)));
  const under = (role: string, path: string): boolean => named.some((n) => n.role === role && (n.path === path || n.path === "" || path.startsWith(`${n.path}/`)));
  for (const n of named) {
    if (n.role === "command" || n.role === "agent" || n.role === "skills" || jsonRole(n.path) === n.role) continue;
    const j = json.get(n.path);
    if (j === undefined) report.unfinished(`its description names ${JSON.stringify(n.path)}, which could not be read`);
    else guarded(n.path, () => jsonFacts(n.role as JsonRole, j.value, n.path, j.src, report));
  }
  for (const [path, j] of json)
    guarded(path, () => {
      const role = jsonRole(path);
      if (piece.kind === "settings" && piece.shape === "file") settingsFacts(j.value, path, j.src, report);
      else if (path === "settings.json" && isPlugin) settingsFacts(j.value, path, j.src, report);
      else if (role !== null && role !== "manifest") jsonFacts(role, j.value, path, j.src, report);
      if (/(?:^|\/)package\.json$/i.test(path)) installScripts(j.value, path, report);
    });
  for (const [path, t] of texts) {
    if (!/\.md$/i.test(path)) continue;
    const single = piece.shape === "file";
    const command = piece.kind === "command" || /(?:^|\/)commands\//i.test(path) || under("command", path);
    const rendered = /(?:^|\/)skill\.md$/i.test(path) || command;
    const agent = single ? piece.kind === "agent" : /(?:^|\/)agents\//i.test(path) || under("agent", path);
    guarded(path, () => textFileFacts(t, path, { rendered: rendered && !(single && agent), agent: agent && !rendered }, report));
  }
  if (piece.kind === "skill" && ![...texts.keys()].some((p) => /^skill\.md$/i.test(p))) report.unfinished("its SKILL.md could not be read");
  if (scripts > 0 && piece.shape === "folder") report.find(7, "LOW", `it holds ${scripts} ${scripts === 1 ? "script" : "scripts"} the assistant may run`, "", 0);

  // ---- check 11, the part about links
  for (const l of tree.links) {
    const inside = !/^(?:[\\/]|[A-Za-z]:)/.test(l.target) && stays(l.path, l.target);
    const harmless = inside && tree.files.some((f) => f.kind === "file" && f.path === resolveIn(l.path, l.target)) && !/\.(?:md|json)$/i.test(l.path);
    if (harmless) report.find(11, "LOW", "it holds a link to another file of its own", l.path, 0);
    else report.unfinished(inside ? `${JSON.stringify(l.path)} is a link, and links are not followed` : `${JSON.stringify(l.path)} is a link that points outside its own folder`);
  }
  // ---- check 10 on every command that runs by itself
  for (const c of rawCommands) for (const h of commandHits(c.command)) report.find(10, h.severity, h.message, c.file, c.line, h.quote);
  early({ ...result(), unfinished: [...unfinished, "the word checks took too long or broke off"] });

  // ---- checks 8, 9 and 10 on every text
  for (const [path, t] of texts) {
    const j = json.get(path);
    const decoded = j !== undefined && /\\u/i.test(t) ? strings(j.value, []).join("\n") : "";
    for (const h of textHits(t, kindOf(path, j !== undefined))) report.find(8, h.severity, h.message, path, h.line, h.quote);
    for (const h of decoded === "" ? [] : textHits(decoded, "data")) report.find(8, h.severity, h.message, path, 0, h.quote);
    for (const s of findSecrets(t)) report.find(9, "MEDIUM", `it holds what looks like a ${s.kind}`, path, s.line);
    if (/(?:^|\/)(?:\.npmrc|\.yarnrc(?:\.yml)?|pip\.conf|pip\.ini|requirements[^/]*\.txt|pyproject\.toml|uv\.toml|\.gemrc|bunfig\.toml)$/i.test(path)) sources(t, path, report);
  }
  for (const f of tree.files) for (const h of textHits(f.path, "prose")) report.find(8, h.severity === "LOW" ? "LOW" : "MEDIUM", "a file name holds hidden or misleading characters or words", f.path, 0);
  return result();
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

