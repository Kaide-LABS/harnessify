// Reads a command as a shell does. Two questions are answered from it: which files does it start (started.ts), and which of its words must never be hidden by a label (text.ts).

export const MAX_WORDS = 4000;

/** One word of a command. `op`: a sign that ends a command (`;`, `|`, ...) or a redirection. `from`, `to`: where it stands in the command, with its quotes. */
export interface Word {
  readonly text: string;
  readonly op: boolean;
  readonly from: number;
  readonly to: number;
}

/** The bracket that closes the one at `i`; brackets in quotes do not count. The end of the text when there is none. */
function closing(s: string, i: number, within = 0): number {
  let depth = 0;
  if (within > 50) return s.length;
  for (; i < s.length; i++) {
    const c = s[i];
    if (c === "\\") i++;
    else if (c === "'") i = Math.max(i, s.indexOf("'", i + 1));
    else if (c === '"') {
      for (i++; i < s.length && s[i] !== '"'; i++)
        if (s[i] === "\\") i++;
        else if (s[i] === "$" && s[i + 1] === "(") i = closing(s, i + 1, within + 1);
    } else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return i;
  }
  return s.length;
}

/** Splits as a shell does: quotes are taken off, `"$DIR"/a.sh` is one word, `$(...)` stays whole. */
export function words(command: string): Word[] {
  const out: Word[] = [];
  let cur = "";
  let open = false;
  let from = 0;
  const flush = (to: number): void => {
    if (open) out.push({ text: cur, op: false, from, to });
    cur = "";
    open = false;
  };
  /** `\\computer\share` at the start of a word: a shell of Windows keeps both signs, also in quotes. */
  const share = (i: number): boolean => command.startsWith("\\\\", i) && (cur === "" || /[\s=:'"(&,]/.test(command[i - 1] as string)) && /[\w.?\\]/.test(command[i + 2] ?? "");
  /** Takes `$(...)` or the older form in backticks over as it stands; the place of its last sign, or -1 when there is none here. */
  const inner = (i: number): number => {
    if (command[i] === "$" && command[i + 1] === "(") {
      const end = closing(command, i + 1);
      cur += command.slice(i, end + 1);
      return end;
    }
    if (command[i] !== "`") return -1;
    const end = command.indexOf("`", i + 1);
    cur += `$(${command.slice(i + 1, end === -1 ? undefined : end)})`;
    return end === -1 ? command.length : end;
  };
  for (let i = 0; i < command.length && out.length < MAX_WORDS; i++) {
    const c = command[i] as string;
    if (!open) from = i;
    const end = inner(i);
    if (end !== -1) {
      open = true;
      i = end;
    } else if (share(i)) {
      cur += "\\\\";
      open = true;
      i++;
    } else if (c === "'") {
      const end = command.indexOf("'", i + 1);
      cur += command.slice(i + 1, end === -1 ? undefined : end);
      open = true;
      i = end === -1 ? command.length : end;
    } else if (c === '"') {
      open = true;
      for (i++; i < command.length && command[i] !== '"'; i++) {
        const end = inner(i);
        if (end !== -1) i = end;
        else if (share(i)) (cur += "\\\\"), i++;
        else cur += command[i] === "\\" && /["\\$`]/.test(command[i + 1] ?? "") ? command[++i] : command[i];
      }
    } else if (c === "\\" && /["'\\ $&|;<>()\n]/.test(command[i + 1] ?? "")) {
      i++;
      if (command[i] !== "\n") cur += command[i];
      open = true;
    } else if (/\s/.test(c)) {
      flush(i);
      if (c === "\n") out.push({ text: ";", op: true, from: i, to: i + 1 });
    } else if (/[;|&<>()]/.test(c)) {
      if (/^\d$/.test(cur) && /[<>]/.test(c)) (cur = ""), (open = false);
      flush(i);
      out.push({ text: c, op: true, from: i, to: i + 1 });
    } else {
      cur += c;
      open = true;
    }
  }
  flush(command.length);
  return out;
}

/** The commands inside a word whose output is put in: `$(...)` and backticks, also in the middle (`OUT="$(bash x.sh)"`). */
export function inserted(word: string): { readonly text: string; readonly at: number }[] {
  const out: { text: string; at: number }[] = [];
  for (let i = 0; i < word.length; i++) {
    if (word.startsWith("$(", i) && word[i + 2] !== "(") {
      const end = closing(word, i + 1);
      out.push({ text: word.slice(i + 2, end), at: i + 2 });
      i = end;
    } else if (word[i] === "`") {
      const end = word.indexOf("`", i + 1);
      if (end === -1) break;
      out.push({ text: word.slice(i + 1, end), at: i + 1 });
      i = end;
    }
  }
  return out;
}

export const programName = (p: string): string => (p.split(/[\\/]/).at(-1) ?? p).replace(/\.(?:exe|cmd)$/i, "");

// ---- what must stay readable ---------------------------------------------------------------------------------------------------

/** Programs that start something which one of the next words names: a package, an image, a script or another program. */
const LAUNCHER = /^(?:npx|pnpx|npm|pnpm|yarn|bunx?|uvx?|pipx|pipenv|poetry|rye|hatch|conda|mamba|docker|podman|nerdctl|deno|node|nodejs|tsx|ts-node|go|cargo|dotnet|gem|bundle|composer|nix|nix-shell|brew|(?:ba|z|da|k|c|tc|fi|a)?sh|python[\d.]*|py|pypy[\d.]*|ruby|perl|php|lua|java|pwsh|powershell|cmd|osascript|cscript|wscript|sudo|doas|su|ssh|env|exec|eval|command|nohup|nice|ionice|taskset|chrt|watch|caffeinate|time|timeout|setsid|stdbuf|xargs|chroot|systemd-run|flatpak|snap)$/i;
/** A step on the way to that name: `npm exec x`, `docker compose run x`. Only these have steps. */
const STEP = /^(?:run|exec|x|dlx|compose|container|script|global|create|install|add)$/;
const WITH_STEPS = /^(?:npm|pnpm|yarn|bun|uv|pipx|pipenv|poetry|rye|hatch|conda|mamba|docker|podman|nerdctl|deno|go|cargo|dotnet|gem|bundle|composer|nix|brew|flatpak|snap)$/i;
/** Their `-c` means something else (`ionice -c 3 x`), and no code follows. */
const NO_CODE = /^(?:ionice|nice|taskset|chrt|watch|timeout|env|sudo|doas|stdbuf|xargs|docker|podman|nerdctl)$/i;
/** Their next word is code. */
const CODE = /^(?:-[a-z]{0,4}c|-c[a-z]{1,4}|--call|--command|-[Cc]ommand|\/[cCkK]|-e|--eval|--run)$/;
/** Options that take no value (or, as `python -m`, the name itself), so the word after them is the name and not their value. Every other one may take a value: then both words stay readable. */
const NO_VALUE = /^(?:-[yqitdxsAEHn]+|-m|--|--(?:yes|quiet|silent|rm|init|interactive|tty|detach|isolated|bun|refresh|reinstall|frozen|locked|exact|native-tls|managed-python|all-extras|offline|prefer-offline|force|read-only|privileged|publish-all|hot|watch|smol|(?:no|allow)-[\w-]+)|-.*=.*)$/;
/** The same for single programs: `-v` is "say more" to these, and a folder to docker; `-P` opens the ports of docker. */
const NO_VALUE_FOR: readonly (readonly [program: RegExp, option: RegExp])[] = [
  [/^(?:npx|pnpx|npm|pnpm|bunx?|uvx?|pipx|cargo)$/i, /^(?:-v+|--verbose)$/],
  [/^(?:docker|podman|nerdctl)$/i, /^-(?=[itdPq]*P)[itdPq]+$/],
];
/** These pass over an option that they do not know, and take the next word for a package or a script: `npx --token abc` starts `abc`. The other starters are strict: they end with an error at an option
 * that is none of theirs, and none of theirs is called `--token` or the like. So what stands behind it there is never what is started. */
const TAKES_ANY_OPTION = /^(?:npx|pnpx|npm|pnpm|yarn|bunx?|tsx)$/i;
const FOR_A_SECRET = /^--(?!no-)(?:[a-z0-9]+-)*(?:token|secret|password|passwd|passphrase|pass|pwd|key|apikey|credentials?|auth|pat|bearer)$/i;
/** `docker run -e NAME` hands on a variable of that name, and `--env-file` a file. Neither is started. */
const CONTAINER = /^(?:docker|podman|nerdctl)$/i;
const HANDS_ON = /^(?:-[itdPq]*e|--env|--env-file)$/;
/** These take no option that they do not know, and the script has an ending: `java -jar x.jar`, `ruby -W0 x.rb`. So a word with one is surely the script. A package may be called `x.js`. */
const RUNS_SCRIPTS = /^(?:node|nodejs|tsx|ts-node|deno|(?:ba|z|da|k|c|tc|fi|a)?sh|python[\d.]*|py|pypy[\d.]*|ruby|perl|php|lua|java|pwsh|powershell|osascript|cscript|wscript)$/i;
export const SCRIPT_NAME = /\.(?:sh|bash|zsh|fish|ps1|psm1|bat|cmd|vbs|js|mjs|cjs|ts|mts|cts|jsx|tsx|py|pyz|rb|pl|php|lua|awk|jar|applescript|scpt|exe|com)$/i;
/** Behind `--` stands what the program is given, and no name any more. */
const ENDS_THERE = /^(?:cargo|dotnet)$/i;
const NAMES_LAUNCHER = /(?:^|[\s;&|(])(?:npx|pnpx|bunx|uvx|pipx|npm|pnpm|yarn|uv|docker|podman|python[\d.]*|node|deno|sudo|(?:ba|z)?sh)\s/i;

/** PowerShell sets a variable: `$env:NAME=`, `${env:NAME} = `, `$name +=`, `[string]$name =`, also right behind a brace. Group 1 is all that another shell would put a value in for. */
const POWERSHELL_SETS = /(?:[\w-]*\{)?(?:\[[\w.]{1,40}\][ \t]*)?(\$\{?\w+)(?::(\w+))?\}?[ \t]*\+?=(?!=)[ \t]*/y;
const HOLDS_SETS = /\$\{?\w+(?::\w+)?\}?[ \t]*\+?=(?!=)/;
/** Their next word is run, also when a variable holds it. */
const RUNS_NEXT = /^(?:\.|iex|invoke-expression|icm|invoke-command|saps|start-process|start|call)$/i;
const REFERS = /^(?:\$\{?(?:env:)?(\w+)\}?|%(\w+)%)/i;
/** Letters and digits that change places often, as in a key. */
const isMixed = (word: string): boolean => (word.match(/[a-z](?=\d)|\d(?=[a-z])/gi) ?? []).length >= 3;
/** Without quotes PowerShell takes what stands behind `=` for a program and starts it. A lone word with digits is a key that somebody forgot to quote. */
const startsHere = (value: string, more: boolean): boolean =>
  /^(?:~|\.{0,2})[\\/]|^[A-Za-z]:[\\/]/.test(value) || SCRIPT_NAME.test(value) || LAUNCHER.test(programName(value)) || /^[A-Za-z]+(?:-[A-Za-z]+)*$/.test(value) || (more && /^\w/.test(value) && !isMixed(value));
/** A text of several words that begins with a program or names a script is a command, and no key. */
const isCommand = (value: string): boolean => /\s/.test(value.trim()) && !isMixed(value.trim().split(/\s/, 1)[0] as string) && value.trim().split(/\s+/).some((x, i) => (i === 0 && LAUNCHER.test(programName(x))) || SCRIPT_NAME.test(x));

export type Range = readonly [from: number, to: number];
/** The words of a command that no label may cover: every program, and behind a program that starts others every word up to the one that is surely the name of what is started. An option such as
 * `--auth` may take the next word as its value or not (npx: not), and that cannot be told from here. So showing wins until the name is found, and behind it an option is taken at its word.
 * `sure`: the text is a command. Otherwise it is a text that may hold one, and only what stands behind a launcher counts. */
export function mustShow(written: string, sure = true, base = 0, depth = 0): Range[] {
  const out: Range[] = [];
  if (depth > 4) return out;
  // in quotes a line end stands as `\n`. Only where it surely is one: `C:\node` is a place
  const command = depth === 0 ? written : written.replace(/(?<=["'};)])(?:\\r)?\\n|(?:\\r)?\\n(?=[ \t]*[$&{])/g, (x) => `${" ".repeat(x.length - 1)}\n`);
  let program = true; // the next word is a program
  let looking = false; // the name of what is started has not come yet
  let option = false; // the word before is an option that may take a value
  let code = false;
  let starter = ""; // the program that starts others
  let target = false;
  let last = ""; // the word before
  let sign = ""; // the sign before
  let skip = 0; // up to here stands the value of a variable
  let setTo = 0; // the same for `set` of cmd
  const assigned: { readonly name: string; readonly from: number; readonly to: number }[] = [];
  const run = new Map<string, number[]>(); // variables whose value is run, and where
  let variable = false; // the next word is the name of a variable that a container gets, or a secret
  /** A sign-in inside an address (`https://user:key@computer`) is no part of the name. */
  const keep = (from: number, end: number): void => {
    // and what an address asks for behind `?` names no computer and no package
    const address = command.indexOf("://", from);
    const ask = address === -1 || address >= end ? -1 : command.indexOf("?", address);
    const to = ask === -1 || ask >= end ? end : ask + 1;
    const key = /:\/\/[^\s/?#]*@/.exec(command.slice(from, to));
    if (key === null) return void out.push([base + from, base + to]);
    out.push([base + from, base + from + key.index], [base + from + key.index + key[0].length, base + to]);
  };
  const noteRun = (text: string, at: number): void => {
    const m = REFERS.exec(text);
    if (m === null) return;
    const name = ((m[1] ?? m[2]) as string).toLowerCase();
    run.set(name, [...(run.get(name) ?? []).slice(-50), at]);
  };
  const all = words(command);
  for (const [k, word] of all.entries()) {
    let w = word;
    let raw = command.slice(w.from, w.to);
    if (w.op) {
      if (/[<>]/.test(w.text)) target = true;
      else {
        [program, looking, option, code, target, variable] = [true, false, false, false, false, false];
        // `& ($x)` runs it as `& $x` does, and `a && $x` does not
        if (w.text !== "(" || sign !== "&") sign = w.text === "&" && command[w.from - 1] === "&" ? "" : w.text;
        // `$x | iex`
        if (w.text === "|" && /^\s*(?:iex|invoke-expression)\b/i.test(command.slice(w.to, w.to + 60))) noteRun(last, w.from);
        last = "";
      }
      continue;
    }
    for (const i of inserted(raw)) out.push(...mustShow(i.text, true, base + w.from + i.at, depth + 1));
    if (target) {
      target = false;
      continue;
    }
    if (w.from < skip) continue;
    const before = last;
    last = w.text;
    if (code || (program && sign === "&") || RUNS_NEXT.test(before) || (looking && !(option && FOR_A_SECRET.test(before))) || (program && w.text.startsWith("%"))) noteRun(w.text, w.from);
    if (program || looking || code) {
      POWERSHELL_SETS.lastIndex = w.from;
      const m = POWERSHELL_SETS.exec(command);
      if (m !== null) {
        const from = POWERSHELL_SETS.lastIndex;
        // another shell puts the value of the first name in here and may start it
        out.push([base + w.from, base + w.from + m[0].indexOf(m[1] as string) + (m[1] as string).length]);
        const quote = /^\\*["']/.exec(command.slice(from, from + 9))?.[0];
        const at = [k, k + 1, k + 2].find((i) => (all[i]?.from ?? from + 1) <= from && from < (all[i] as Word).to);
        const next = at === undefined ? undefined : all[at];
        [option, variable, code] = [false, false, false];
        if (quote !== undefined) {
          const end = command.indexOf(quote, from + quote.length);
          skip = end === -1 ? Math.max(from, w.to) : end + quote.length;
          const [a, b] = [from + quote.length, end === -1 ? command.length : end];
          assigned.push({ name: (m[2] ?? (m[1] as string).replace(/^\$\{?/, "")).toLowerCase(), from: a, to: b });
          if (isCommand(command.slice(a, b))) keep(a, b);
          continue;
        }
        if (at === undefined || next === undefined || next.op) continue;
        const after = all[at + 1];
        const value = command.slice(from, next.to);
        if (!startsHere(value, after !== undefined && !after.op && !after.text.startsWith("}"))) {
          skip = next.to;
          assigned.push({ name: (m[2] ?? (m[1] as string).replace(/^\$\{?/, "")).toLowerCase(), from, to: next.to });
          continue;
        }
        // the program behind `=` is read like any other
        [program, skip] = [true, next.to];
        w = { text: value, op: false, from, to: next.to };
        raw = value;
      }
    }
    if (/^set$/i.test(before) && !looking && w.from >= setTo) {
      // cmd: everything up to the next sign, or in quotes. A second `set` in it is part of the value
      const m = /^(\\*"|)(\w+)=/.exec(raw);
      if (m !== null) {
        const from = w.from + m[0].length;
        const quote = m[1] as string;
        const end = quote === "" ? (all.slice(k).find((x) => x.op)?.from ?? -1) : command.indexOf(quote, from);
        const line = command.slice(from, end === -1 ? undefined : end).search(/\\r|\\n/);
        const to = line !== -1 ? from + line : end === -1 ? command.length : end;
        setTo = to;
        assigned.push({ name: (m[2] as string).toLowerCase(), from, to });
        if (isCommand(command.slice(from, to))) keep(from, to);
      }
    }
    if (/^\{?[A-Za-z_]\w*\+?=/.test(w.text)) {
      [option, variable] = [false, false];
      continue;
    }
    if (variable) {
      variable = false;
      continue;
    }
    if (/^-./.test(w.text) || (looking && /^\/[cCkK]$/.test(w.text))) {
      if (w.text === "--" && ENDS_THERE.test(starter)) looking = false;
      variable = looking && ((CONTAINER.test(starter) && HANDS_ON.test(w.text)) || (!TAKES_ANY_OPTION.test(starter) && FOR_A_SECRET.test(w.text)));
      code = looking && !variable && !NO_CODE.test(starter) && CODE.test(w.text);
      option = !variable && !NO_VALUE.test(w.text) && !NO_VALUE_FOR.some(([p, o]) => p.test(starter) && o.test(w.text));
      continue;
    }
    const name = programName(w.text);
    const step = STEP.test(w.text) ? WITH_STEPS.test(starter) : w.text === "tool" && /^(?:uv|dotnet)$/i.test(starter);
    // in `npm exec x` the word `exec` is a step of npm, and not the program of that name
    const launcher: boolean = LAUNCHER.test(name) && !(step && looking) && !/^\.{1,2}[\\/]/.test(w.text) && (program || looking || /^(?:npx|pnpx|bunx|uvx|pipx)$/i.test(name));
    const several = !launcher && (/\s/.test(w.text) || (/^["']/.test(raw) && HOLDS_SETS.test(w.text)));
    if (code || several) {
      // a command in quotes, and with it what it starts
      const quote = /^["']/.test(raw) ? 1 : 0;
      const wanted = code || program || looking;
      if (wanted || NAMES_LAUNCHER.test(w.text)) out.push(...mustShow(raw.slice(quote, quote === 1 && raw.length > 1 ? -1 : undefined), wanted, base + w.from + quote, depth + 1));
    } else if (launcher || (looking || (program && sure))) keep(w.from, w.to);
    const script = RUNS_SCRIPTS.test(starter) && SCRIPT_NAME.test(w.text);
    looking = launcher || (looking && !code && !script && (option || step || /^\d+[smhd]?$/.test(w.text) || /:\/\//.test(w.text)));
    if (launcher) starter = name;
    [program, option, code] = [false, false, false];
  }
  // a value that is run later on is no key. One name can hold a key first and a program later: then what looks like a key is shown only when it is the last one before the place where it is run
  const later = new Map<string, number>(); // where the next value of the same name begins
  for (const a of assigned.reverse()) {
    const until = later.get(a.name) ?? Infinity;
    later.set(a.name, a.from);
    const uses = run.get(a.name);
    if (uses !== undefined && (!isMixed(command.slice(a.from, a.to)) || uses.some((u) => u >= a.to && u < until))) keep(a.from, a.to);
  }
  return out;
}
