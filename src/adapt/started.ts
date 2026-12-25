// Which files does a command start? A hook usually reads `bash "$CLAUDE_PROJECT_DIR"/.claude/hooks/check.sh`: the line stays the same while the script behind it can be
// swapped. So the script gets a fingerprint of its own, and where that is not possible the person is told beside the command. Nothing is started, only read and hashed.

import { createHash } from "node:crypto";
import { lstatSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { readRegular } from "./tree.ts";

export interface Surroundings {
  /** Where the AI tool starts its commands. */
  readonly project: string;
  /** The folder that holds `.git`. */
  readonly repository: string;
  readonly home: string;
  /** The folder of the piece itself (a skill or a plug-in), or null. */
  readonly own: string | null;
}
export interface Started {
  /** Real files with their fingerprint. */
  readonly files: readonly { readonly path: string; readonly sha: string }[];
  /** What was not checked, as the person should read it: a name or a short reason. */
  readonly unchecked: readonly string[];
}

const MAX_SCRIPT = 64 * 1024 * 1024;
const MAX_WORDS = 4000;

/** One word of a command. `op`: a sign that ends a command (`;`, `|`, ...) or a redirection. */
interface Word {
  readonly text: string;
  readonly op: boolean;
}

/** Splits as a shell does: quotes are taken off, `"$DIR"/a.sh` is one word, `$(...)` stays whole. */
export function words(command: string): Word[] {
  const out: Word[] = [];
  let cur = "";
  let open = false;
  const flush = (): void => {
    if (open) out.push({ text: cur, op: false });
    cur = "";
    open = false;
  };
  for (let i = 0; i < command.length && out.length < MAX_WORDS; i++) {
    const c = command[i] as string;
    if (c === "'") {
      const end = command.indexOf("'", i + 1);
      cur += command.slice(i + 1, end === -1 ? undefined : end);
      open = true;
      i = end === -1 ? command.length : end;
    } else if (c === '"') {
      open = true;
      for (i++; i < command.length && command[i] !== '"'; i++) cur += command[i] === "\\" && /["\\$`]/.test(command[i + 1] ?? "") ? command[++i] : command[i];
    } else if (c === "\\" && /["'\\ $&|;<>()\n]/.test(command[i + 1] ?? "")) {
      i++;
      if (command[i] !== "\n") cur += command[i];
      open = true;
    } else if (c === "`") {
      // the older way to write `$(...)`
      const end = command.indexOf("`", i + 1);
      cur += `$(${command.slice(i + 1, end === -1 ? undefined : end)})`;
      open = true;
      i = end === -1 ? command.length : end;
    } else if (c === "$" && command[i + 1] === "(") {
      let depth = 0;
      const from = i;
      for (; i < command.length; i++) {
        if (command[i] === "(") depth++;
        if (command[i] === ")" && --depth === 0) break;
      }
      cur += command.slice(from, i + 1);
      open = true;
    } else if (/\s/.test(c)) {
      flush();
      if (c === "\n") out.push({ text: ";", op: true });
    } else if (/[;|&<>()]/.test(c)) {
      if (/^\d$/.test(cur) && /[<>]/.test(c)) (cur = ""), (open = false);
      flush();
      out.push({ text: c, op: true });
    } else {
      cur += c;
      open = true;
    }
  }
  flush();
  return out;
}

/** Programs that run the file named after them. */
const INTERPRETER = /^(?:(?:ba|z|da|k|c|tc|fi|a)?sh|node|nodejs|deno|bun|tsx|ts-node|python[\d.]*|py|pypy[\d.]*|ruby|perl|php|lua|awk|pwsh|powershell|cmd|osascript|cscript|wscript|java|Rscript|source|\.)$/i;
/** Programs that start what comes after them. */
const CARRIER = /^(?:sudo|env|exec|eval|command|nohup|nice|time|timeout|setsid|stdbuf|xargs|run|call|start|uv|poetry|pipenv|npx|pnpx|bunx|pnpm|yarn|dlx|then|do|else|if|while|until|!|\{)$/i;
/** These read what they start from a file of their own, which is not followed. */
const BY_FILE: readonly { readonly re: RegExp; readonly file: string }[] = [
  { re: /^(?:npm|pnpm|yarn|bun)$/i, file: "package.json" }, { re: /^g?make$/i, file: "Makefile" }, { re: /^just$/i, file: "justfile" }, { re: /^docker(?:-compose)?$/i, file: "the Docker files" },
];
const SCRIPT_NAME = /\.(?:sh|bash|zsh|fish|ps1|psm1|bat|cmd|vbs|js|mjs|cjs|ts|mts|cts|jsx|tsx|py|pyz|rb|pl|php|lua|awk|jar|applescript|scpt|exe|com)$/i;
/** Programs of the system: whoever can change these owns the computer already. */
const SYSTEM = /^(?:\/(?:usr\/)?s?bin\/|\/System\/|[A-Z]:[\\/]Windows[\\/])/i;
const base = (p: string): string => (p.split(/[\\/]/).at(-1) ?? p).replace(/\.exe$/i, "");
/** Options whose next word is code or a module, not a file. */
const CODE_OPTION = /^(?:-[a-z]{0,4}c|-[a-z]{0,2}e|-m|-p|--eval|--print|--command|-[Cc]ommand|\/[cCkK]|-[Ee]ncoded[Cc]ommand|-[Ee]nc)$/;
const SHELL = /^(?:ba|z|da|k|c|tc|fi|a)?sh$/i;
/** A shell knows one option with code after it; `-e` there only means "stop at the first error". */
const SHELL_CODE = /^(?:-[a-zA-Z]{0,6}c[a-zA-Z]{0,6}|--command)$/;
/** Its value is a file that runs. */
const FILE_OPTION = /^-(?:r|-require|-import|-loader|-rcfile|-init-file|file|f)$/i;

/** Puts in what the host or the shell would put in. null = not known here. */
function expand(word: string, s: Surroundings): string | null {
  const own = s.own ?? "\0";
  let w = word
    .replace(/\$\(\s*git\s+rev-parse\s+--show-toplevel(?:\s+2>\s*\/dev\/null)?\s*\)/g, () => s.repository)
    .replace(/\$\{?CLAUDE_PROJECT_DIR(?::-[^}]*)?\}?|%CLAUDE_PROJECT_DIR%|\$env:CLAUDE_PROJECT_DIR/gi, () => s.project)
    .replace(/\$\{?(?:CLAUDE_PLUGIN_ROOT|CLAUDE_SKILL_DIR)\}?|%CLAUDE_PLUGIN_ROOT%|\$env:CLAUDE_PLUGIN_ROOT/gi, () => own)
    .replace(/\$(?:HOME\b|\{HOME\})|%USERPROFILE%|%HOME%|\$env:(?:USERPROFILE|HOME)/gi, () => s.home)
    .replace(/\$(?:PWD\b|\{PWD\})|\$\(pwd\)/g, () => s.project);
  if (/^~(?=[\\/]|$)/.test(w)) w = s.home + w.slice(1);
  return /[$`*?\0]|%[A-Za-z_]\w*%|\$\(/.test(w) ? null : w;
}

function fingerprint(path: string): { readonly path: string; readonly sha: string } | string {
  try {
    const real = realpathSync(path);
    if (!statSync(real).isFile()) return "is not a file";
    const h = createHash("sha256");
    let size = 0;
    readRegular(real, (b) => {
      if ((size += b.length) > MAX_SCRIPT) throw new Error("too large");
      h.update(b);
    });
    // a link that is turned to another file counts as a change
    return { path, sha: h.update(`\0${lstatSync(path).isSymbolicLink() ? real : ""}`).digest("hex") };
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "ENOENT" ? "was not found" : "could not be read";
  }
}

const cache = new Map<string, ReturnType<typeof fingerprint>>();
/** One look reads a script once. The checking process lives for one look. */
const once = (path: string): ReturnType<typeof fingerprint> => {
  const c = cache.get(path) ?? fingerprint(path);
  if (cache.size < 5000) cache.set(path, c);
  return c;
};
export const forget = (): void => cache.clear();

export function startedFiles(command: string, s: Surroundings, depth = 0): Started {
  const files = new Map<string, { path: string; sha: string }>();
  const unchecked = new Set<string>();
  let here: string | null = s.project;

  const take = (raw: string, sure: boolean): void => {
    const word = expand(raw, s);
    if (word === null) return void unchecked.add(raw);
    if (word === "" || SYSTEM.test(word)) return;
    const places = isAbsolute(word) || /^[A-Za-z]:[\\/]/.test(word) ? [word] : here === null ? [] : [resolve(here, word), ...(s.own === null ? [] : [resolve(s.own, word)])];
    let found = false;
    let why = "was not found";
    for (const p of places)
      for (const end of SCRIPT_NAME.test(p) ? [""] : ["", ".js", ".mjs", ".cjs", ".ts", ".cmd", ".exe", ".ps1", "/index.js", "/index.ts", "/__main__.py"]) {
        const f = once(p + end);
        if (typeof f === "string" && process.platform !== "win32" && p.includes("\\") && end === "") {
          const g = once(p.replaceAll("\\", "/"));
          if (typeof g !== "string") {
            files.set(g.path, g);
            found = true;
            break;
          }
        }
        if (typeof f !== "string") {
          files.set(f.path, f);
          found = true;
          break;
        }
        if (f !== "was not found") why = f;
      }
    if (!found && sure) unchecked.add(why === "was not found" ? raw : `${raw} (${why})`);
  };

  const list = words(command);
  if (list.length >= MAX_WORDS) unchecked.add("the end of this long command");
  // state inside one simple command
  let expecting = true; // the next word is a program
  let interpreter = false; // the next plain word is the script
  let shell = false;
  let skip = false; // the next word is code, a module or the target of a redirection
  let cd = false;
  for (const w of list) {
    if (w.op) {
      if (/[<>]/.test(w.text)) skip = true;
      else {
        // the target of a redirection may be missing, and `(` begins a new command too
        [expecting, interpreter, skip, cd] = [true, false, false, false];
      }
      continue;
    }
    const inner = w.text.slice(2, -1);
    if (depth < 4 && /^\$\(/.test(w.text) && !/^\s*(?:git\s+rev-parse|pwd|dirname|cat|echo)\b/.test(inner)) merge(startedFiles(inner, s, depth + 1));
    if (skip) {
      // a script given as text: `sh -c "..."`. The word is a command itself.
      if (interpreter && !shell) for (const m of w.text.slice(0, 20_000).matchAll(/[\w@~$\{}./\\:-]{1,300}/g)) if (SCRIPT_NAME.test(m[0])) take(m[0], false);
      if (depth < 4 && interpreter) merge(startedFiles(w.text, s, depth + 1));
      skip = false;
      interpreter = false;
      continue;
    }
    if (cd) {
      const to = expand(w.text, s);
      here = to === null || here === null ? null : resolve(here, to);
      cd = false;
      continue;
    }
    if (expecting) {
      if (/^[A-Za-z_]\w*=/.test(w.text) || /^-/.test(w.text) || /^\d+[smh]?$/.test(w.text)) continue;
      const name = base(w.text);
      if (/^(?:cd|pushd|chdir)$/i.test(name)) {
        cd = true;
        expecting = false;
        continue;
      }
      if (/[\\/]/.test(w.text) || SCRIPT_NAME.test(w.text)) take(w.text, true);
      else if (/^\$/.test(w.text)) unchecked.add(w.text);
      const by = BY_FILE.find((b) => b.re.test(name));
      if (by !== undefined) unchecked.add(`what ${name} starts, which is written in ${by.file}`);
      if (CARRIER.test(name)) continue;
      expecting = false;
      interpreter = INTERPRETER.test(name);
      shell = SHELL.test(name);
      continue;
    }
    if (interpreter) {
      if (FILE_OPTION.test(w.text) && !shell) continue; // the next plain word
      if ((shell ? SHELL_CODE : CODE_OPTION).test(w.text)) {
        if (/^-m$/.test(w.text)) unchecked.add("the Python module it starts");
        skip = true;
        continue;
      }
      if (/^[-+]/.test(w.text) || /^\/[a-z]$/i.test(w.text)) {
        const v = /^--(?:require|import|loader|rcfile|init-file)=(.+)$/.exec(w.text)?.[1];
        if (v !== undefined) take(v, true);
        continue;
      }
      if (/^(?:run|x|exec)$/.test(w.text)) continue;
      take(w.text, true);
      interpreter = false;
      continue;
    }
    // a script named further on: `watch ./x.sh`, `node a.js b.js`, `--hook=./x.sh`
    const value = w.text.replace(/^--?[\w-]+=/, "");
    if (/^[a-z][a-z0-9+.-]+:\/\//i.test(value)) continue;
    if (SCRIPT_NAME.test(value) && /^[^\s]+$/.test(value)) take(value, false);
    else if (depth < 4 && /\s/.test(value) && /[\\/]|\.\w+\b/.test(value)) {
      const sub = startedFiles(value, s, depth + 1);
      for (const f of sub.files) files.set(f.path, { ...f });
    }
  }
  return { files: [...files.values()], unchecked: [...unchecked] };

  function merge(x: Started): void {
    for (const f of x.files) files.set(f.path, { ...f });
    for (const u of x.unchecked) unchecked.add(u);
  }
}

export const defaultSurroundings = (project: string, own: string | null): Surroundings => ({ project, repository: project, home: homedir(), own: own === null ? null : join(own) });
