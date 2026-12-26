// Secrets are removed from whatever the scout writes to disk or passes on (rule X-7 of the scout spec). A list of patterns: it catches the common kinds, not every secret.

import { isCodeFile } from "../chunker.ts";

const RULES: readonly [RegExp, string][] = [
  [/\b(?:sk|rk|pk)[-_](?:ant-|proj-|live_|test_)?[A-Za-z0-9_-]{16,}/g, "[removed]"],
  [/\b(?:ghp|gho|ghu|ghs|ghr|github_pat|glpat|npm|hf|xox[abposr])[-_][A-Za-z0-9_-]{16,}/g, "[removed]"],
  [/\bAKIA[0-9A-Z]{16}\b/g, "[removed]"],
  [/\bAIza[0-9A-Za-z_-]{30,}/g, "[removed]"],
  [/(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, "[removed]"],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/-]{16,}=*/g, "$1 [removed]"],
  // the password of an address; it may hold "/" and "@", and there may be no name before it. A number and "/" behind the colon are a port
  [/:\/\/([^/\s:@]{0,80}):(?!\d{1,5}[/?#])[^\s"'`<>]{1,300}@/g, "://$1:[removed]@"],
  [/\bSG\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}/g, "[removed]"],
  [/\b(hooks\.slack\.com\/)[^\s"'`<>]+/g, "$1[removed]"],
  // Elixir: password: ~s(...), and ~c, ~S, ~w with any of the brackets: up to the sign that ends it. Before the rule below, which stops at a space
  [/((?:password|passwd|passphrase|[_-](?:pass|pwd)|secret|credential|token|api[_-]?key|access[_-]?key|private[_-]?key)[\w"'\]]{0,40}\s{0,9}(?:=>|[:=,])\s{0,9}~[sScCwW][([{<|/"'])(?:(?<=\()[^)\n]+|(?<=\[)[^\]\n]+|(?<=\{)[^}\n]+|(?<=<)[^>\n]+|(?<=([|/"']))(?:(?!\2)[^\n])+)/gi, "$1[removed]"],
  [/((?:password|passwd|[_-](?:pass|pwd)|secret|token|api[_-]?key|access[_-]?key|private[_-]?key)["']?\s*[=:]\s*)(?:"[^"\n]{8,}"|'[^'\n]{8,}'|[^\s"',;]{12,})/gi, "$1[removed]"],
  // an assignment whose name says it holds a password: any length
  [/\b((?:[A-Za-z][A-Za-z0-9_]*_(?:pass|pwd|password|passwd|secret|token|api_?key))|PGPASSWORD|password|passwd)=(?!\[removed)(?:"[^"\n]*"|'[^'\n]*'|[^\s"',;&|`]+)/gi, "$1=[removed]"],
];
const KEY_START = /-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----/;
const KEY_END = /-----END [A-Z ]*PRIVATE KEY(?: BLOCK)?-----/;

/** Line by line, for a stream: a private key block spans lines. */
export function redactor(inKey = false): (line: string) => string {
  return (line) => {
    if (inKey || KEY_START.test(line)) {
      inKey = !KEY_END.test(line);
      return "[removed: private key]";
    }
    return RULES.reduce((text, [pattern, to]) => text.replace(pattern, to), line);
  };
}
export const redact = (text: string): string => text.split("\n").map(redactor()).join("\n");

// ---- what leaves the machine ----------------------------------------------------------------------------------------------------------

const WORDS = String.raw`passw(?:or)?d|passphrase|pwd|(?<![a-z0-9])pass(?=["'\])]{0,3}\s{0,9}[:=,])|secret|token|credential|(?:api|access|private|auth|account|encryption|signing|master)[_-]?key`;
const SECRET_WORD = new RegExp(WORDS, "i");
/** The line ends where the value would begin. */
const VALUE_NEXT = new RegExp(String.raw`(?:${WORDS})[\w"'\])]{0,40}\s*(?::=|=>|[=:(])[\s([{]*\\?\s*$`, "i");
/**
 * Replaces every quoted text of a line, in one pass however long the line is. No limit on the length: behind a text that is passed over, its closing sign would be read as
 * an opening one, and a password behind it would stay. A sign that has no end on this line has none further on either, so it is looked for only once.
 */
function quoted(line: string, to: (q: string, at: number) => string): string {
  const endless = new Set<string>();
  let out = "";
  let from = 0;
  for (let i = 0; i < line.length; i++) {
    const sign = line[i] as string;
    if ((sign !== '"' && sign !== "'" && sign !== "`") || endless.has(sign)) continue;
    let end = i + 1;
    while (end < line.length && line[end] !== sign) end += line[end] === "\\" ? 2 : 1;
    if (end >= line.length) {
      endless.add(sign);
      continue;
    }
    out += line.slice(from, i) + to(line.slice(i, end + 1), i);
    from = end + 1;
    i = end;
  }
  return out + line.slice(from);
}
const ELEMENT = />[^<>]{4,}<\//g;

/** One argument of a call, with its comma. */
const ARGUMENT = String.raw`\s{0,9}(?:"[^"]{0,300}"|'[^']{0,300}'|[^"',()]{1,200}(?:\(\))?)\s{0,9},`;
/** Secrets that no name with ":" or "=" stands before: arguments of well-known programs, headers, a line of a .netrc or a Dockerfile, and names in capitals that end in _KEY. */
const FORMS: readonly [RegExp, string][] = [
  [/(\s(?:-u|--user|--proxy-user)[\s=]["']?[^\s:"'$/]{1,80}:)[^\s"'$]+/g, "$1[removed]"],
  [/(\b(?:mysql\w{0,12}|mariadb(?:-\w{1,12})?|sshpass)\b[^|;&]{0,200}?\s-p\s?["']?)(?![\s$"'-])[^\s"']+/g, "$1[removed]"],
  [/(--(?:[a-z]+-){0,3}(?:require)?(?:password|passwd|pass|pwd|token|secret|api-key)\s+["']?)(?![-$<{["'\s]|[A-Z_]+\b)[^\s"'`]+/g, "$1[removed]"],
  [/\b(login\s+\S{1,200}\s+password\s+)\S+/g, "$1[removed]"],
  [/^(\s*(?:requirepass|masterauth|password|passwd)\s+)(?=\S*[^A-Za-z.\s])[^\s=:({]\S*\s*$/g, "$1[removed]"],
  [/^(\s*(?:ENV|ARG|setx)\s+\w{0,60}(?:PASS|PASSWORD|PASSWD|PWD|SECRET|TOKEN|KEY)\s+)[^\s=].*$/g, "$1[removed]"],
  [/\b(authorization["']?\s{0,9}[:=]\s{0,9}["']?(?:token|bearer|basic|apikey)\s+)(?![$%{<[])[^\s"'`]+/gi, "$1[removed]"],
  [/((?:\b[A-Z][A-Z0-9_]{0,60}_KEY|_auth)=)(?![$\s[({<]|(?:None|null|true|false)\b|[a-z_]+\.)[^\s"'`,;)]+/g, "$1[removed]"],
  [/(\b[A-Z][A-Z0-9_]{0,60}_KEY["'\]]{0,2}\s{0,9}[:=]\s{0,9}["'])(?=[^\s"']{0,99}\d)[^\s"']{8,}/g, "$1[removed]"],
  [/(\b(?:docker|podman|nerdctl|buildah|skopeo|oras|helm\s+registry)\s+login\b[^|;&]{0,200}?\s-p[\s=]?["']?)(?![\s$"'-])[^\s"'`]+/g, "$1[removed]"],
  [/(\bidentified\s+(?:with\s+\S{1,60}\s+)?by\s+(?:password\s+)?(["']))(?:(?!\2).)+/gi, "$1[removed]"],
  // the third argument of a connection, the second of a sign-in; only in quotes, a variable stays
  [new RegExp(String.raw`(\b(?:getConnection|mysqli(?:_connect)?|PDO)\s{0,9}\(${ARGUMENT}${ARGUMENT}\s{0,9})(?:"[^"]+"|'[^']+')`, "g"), '$1"[removed]"'],
  [new RegExp(String.raw`((?:\bauth["']?\s{0,9}[:=]\s{0,9}[(\[]|(?<![a-z])(?:http|set|new)?(?:basic|digest)_?auth\s{0,9}\()${ARGUMENT}\s{0,9})(?:"[^"]+"|'[^']+')`, "gi"), '$1"[removed]"'],
  [/(\bbasic[_-]?auth["']?\s{0,9}(?:=>|[:=])\s{0,9}(["'`]))([^\s:"'`]{1,80}:)(?!\/\/)(?:(?!\2).)+/gi, "$1$3[removed]"],
  [/(\bbasic[_-]?auth\s{0,9}[:=]\s{0,9}[^\s:"'`]{1,80}:)(?![:\s]|\/\/)[^\s"'`,;]+/gi, "$1[removed]"],
];
/** `"Key": "..."` in settings, if it looks like a made-up word: 8 signs, a digit and a letter. Not a label such as app.k8s.io/name, and not `<add key="...">`, where it is a name. */
const PLAIN_KEY = /((?:^\s*["']?key["']?\s{0,9}[:=]|(?<=[\s{,])["']?key["']?\s{0,9}:)\s{0,9}["']?)(?![$%{<[]|(?:[a-z0-9-]{1,60}\.){1,6}[a-z]{1,20}\/)(?=[^\s"',;}]{0,99}\d)(?=[^\s"',;}]{0,99}[a-z])[^\s"',;}]{8,}/gi;
/** `"--db-password",` as an argument by itself: its value may follow as `default="..."` on one of the next lines. */
const FLAG = new RegExp(String.raw`["']--?(?=[\w-]{0,60}(?:${WORDS}))[\w-]{1,80}["']`, "i");
const DEFAULT = /^(\s*["']?default["']?\s{0,9}[:=]\s{0,9})(?:"(?:[^"\\]|\\.)+"|'(?:[^'\\]|\\.)+')/;
function ofFlag(lines: readonly string[], at: number): boolean {
  for (let i = at - 1; i >= Math.max(0, at - 6); i--) {
    const l = (lines[i] as string).slice(0, 300);
    if (FLAG.test(l)) return true;
    if (/^\s*[)}\]]|\)[;,]?\s*$/.test(l)) return false; // another call
  }
  return false;
}

export type Kind = "settings" | "code" | "text";
/** Code files name their variables; in settings a name stands before a value. Everything else (Markdown, shell scripts, a question) is text: it may hold either. */
export const kindOf = (path: string): Kind =>
  /\.(?:ya?ml|toml|json[c5]?|ini|cfg|conf|cnf|config|properties|xml|plist|env)$|(?:^|\/)\.?env(?:\.[\w.-]+)?$/i.test(path) ? "settings" : isCodeFile(path) || /\.(?:sql|s?css|html|proto|graphql|gradle|pyi)$/i.test(path) ? "code" : "text";

const NAMED = new RegExp(String.raw`(?:${WORDS}|(?<![a-z0-9])pass)[\w.-]{0,40}["']?\s{0,20}[:=]\s{0,20}$`, "i");
const NAMED_IN = new RegExp(String.raw`(?:${WORDS}|(?<![a-z0-9])pass)[\w.-]{0,40}[:=]`, "i");
/** What stands unquoted behind a name in source code: a variable, a member, a type, a small number. */
const CODE_WORD = /^[&*:@$]{0,2}[A-Za-z_][A-Za-z_]*\d?(?:(?:\.|::|->)[A-Za-z_$][\w$]*)*\??$|^\d{1,3}$/;
/**
 * An unquoted value that ends the line, behind a name that speaks of a secret: `password: Winter2024!`. Read from the end of the line and not with one long pattern, which
 * takes minutes on a hostile line. In code a plain word stays, except in a comment.
 */
function unquoted(line: string, kind: Kind): string {
  const from = line.search(SECRET_WORD);
  if (from < 0) return line;
  const note = line.slice(from).search(/\s(?:#|\/\/)/);
  const text = (note < 0 ? line : line.slice(0, from + note)).trimEnd();
  let at = text.length;
  while (at > from && !/[\s"'`(){}[\],;<>]/.test(text[at - 1] as string)) at--;
  const inside = NAMED_IN.exec(text.slice(at));
  if (inside !== null) at += inside.index + inside[0].length;
  else if (!NAMED.test(text.slice(Math.max(0, at - 160), at))) return line;
  const value = text.slice(at);
  if (value === "" || /^[:=]/.test(value) || (kind === "code" && CODE_WORD.test(value) && !/^\s*(?:#|\/\/|\/?\*|--|<!--)/.test(line))) return line;
  return `${line.slice(0, at)}[removed]${line.slice(text.length)}`;
}

/** Names in settings: more of them, since here a word too many costs little. */
const SETTING = /passw(?:or)?d|passphrase|passcode|pwd|pass(?![a-z])|secret|token|credential|(?<![a-z])auth(?![a-z])|[a-z][_-]?key(?![a-z])/i;
const HARMLESS = /^(?:(?:true|false|null|none|yes|no|on|off|~)|\$\{\{?\s?[\w.]{1,80}\s?\}?\}|\[removed\]|["']{2})?[\s,\]}]*$/i;
/**
 * Settings, line by line: all that stands behind the name of a secret goes, and what belongs to it on the lines below: a deeper block, a list, `value:` under
 * `name: DB_PASSWORD`, a section [credentials], the data of a Secret of Kubernetes. The names stay.
 */
function settings(): (line: string) => string {
  let block = -1; // how far the name of a secret is indented whose value stands below it
  let list = false; // its list may stand no deeper than the name
  let section = false;
  let named = 0; // lines on which the `value` of a name may follow
  /** Takes out what is behind a separator, and says whether nothing was there. */
  const cut = (line: string, at: number): [string, boolean] => {
    const value = line.slice(at).trimStart();
    const start = line.length - value.length;
    if (value === "" || /^(?:[|>][-+\d]{0,3}|[{[(\\]|["']{3})\s*(?:#.*)?$/.test(value)) return [line, true];
    if (/^[&!][^\s"']*$/.test(value)) return [line, true]; // an anchor or a tag, the value is below
    if (HARMLESS.test(value)) return [line, false];
    if (/^["'`]/.test(value)) {
      const out = quoted(value, (q, i) => (/^\s*[:=]/.test(value.slice(i + q.length, i + q.length + 9)) ? q : `${q[0]}[removed]${q[0]}`));
      if (out !== value) return [line.slice(0, start) + out, false];
      return [`${line.slice(0, start)}[removed]`, true]; // a quote that ends on a later line
    }
    return [`${line.slice(0, start)}[removed]${/^[{[]/.test(value) ? "" : (/[}\],]*$/.exec(value.slice(-20))?.[0] ?? "")}`, false];
  };
  return (line) => {
    if (line.trim() === "") return line;
    const indent = line.length - line.trimStart().length;
    const item = /^\s*-(?:\s|$)/.test(line);
    if (/^(?:\[|---)/.test(line)) section = line[0] === "[" && SETTING.test(line);
    else if (/^\s*kind:\s*["']?(?:Sealed)?Secret\b/.test(line)) section = true;
    if (block >= 0 && indent <= block && !(list && item && indent === block)) block = -1;
    const follows = named > 0 && /^[\s{-]*["']?value(?:From)?["']?\s*[:=]|^\s*<(?:value|string)>/i.test(line);
    named = follows ? 0 : named - 1;
    const below = block >= 0;
    if (below || follows || (section && line[0] !== "[")) {
      const sep = /^[\s{-]*(?:"[^"]*"|'[^']*'|[\w./-]+)\s*(?:=>|:(?=\s|$|["'])|=)/.exec(line);
      if (sep !== null) return cut(line, sep[0].length)[0];
      if (follows) return line.replace(/>[^<>]+</g, ">[removed]<");
      if (below) return /[\p{L}\p{N}]/u.test(line) ? `${/^[\s"'-]*/.exec(line)?.[0] ?? ""}[removed]` : line;
    }
    const word = SETTING.exec(line);
    if (word === null) return line;
    const sep = line.slice(word.index).search(/[:=]/);
    // <name>db.password</name>, name: DB_PASSWORD, "name": "DB_PASSWORD", <key>password</key>: the value is on one of the next lines
    if (sep < 0 && /(?:\b(?:name|key)["']?\s*[:=]\s*["']?|<(?:name|key)>)[\w./-]*["']?(?:<\/\w+>|,)?\s*$/i.test(line.slice(-300))) named = 2;
    if (sep < 0) {
      if (/>\s*$/.test(line) && !line.includes("</") && !/\/>\s*$/.test(line)) [block, list] = [indent, false];
      return line.replace(/>[^<>]+<\//g, (e, at: number) => (at + e.length > word.index ? ">[removed]</" : e));
    }
    const [out, open] = cut(line, word.index + sep + 1);
    if (open) [block, list] = [indent, !item];
    return out.replace(/>[^<>]+<\//g, (e, at: number) => (at > word.index ? ">[removed]</" : e));
  };
}

/**
 * For what leaves the machine, stricter than for a log: on a line that speaks of a secret every quoted text behind that word goes, however the language writes an
 * assignment, and so does any long run of key-like signs in quotes. The scout loses a few texts; it is not told a password. Not every secret is recognised.
 */
export function outgoing(lines: readonly string[], start = 1, end = lines.length, kind: Kind = "text"): string[] {
  let inKey = false; // a key block may begin above the first line
  const inSettings = kind === "settings" ? settings() : null; // and so may a value
  for (let i = 0; i < start - 1; i++) {
    const l = lines[i] as string;
    if (l.includes("PRIVATE KEY")) inKey = KEY_START.test(l) ? !KEY_END.test(l) : inKey && !KEY_END.test(l);
    inSettings?.(l);
  }
  const plain = redactor(inKey);
  return lines.slice(start - 1, end).map((raw, i) => {
    let line = inSettings?.(raw)?.replace(PLAIN_KEY, "$1[removed]") ?? raw;
    if (DEFAULT.test(line) && ofFlag(lines, start - 1 + i)) line = line.replace(DEFAULT, '$1"[removed]"');
    const before = lines[start - 2 + i];
    const word = before !== undefined && VALUE_NEXT.test(before.slice(-200)) ? 0 : line.search(SECRET_WORD);
    const cut = quoted(line, (q, at) => {
      const isKey = /^\s*(?::(?!=)|=>|\]\s*=)/.test(line.slice(at + q.length, at + q.length + 20)); // "password": the name, not the value
      const speaks = word >= 0 && at + q.length > word && q.length > 5 && !isKey;
      return speaks || /^.[A-Za-z0-9+/=_-]{32,}.$/.test(q) ? `${q[0]}[removed]${q[0]}` : q;
    });
    const known = plain(word >= 0 ? cut.replace(ELEMENT, (e, at: number) => (at + e.length > word ? ">[removed]</" : e)) : cut);
    return unquoted(FORMS.reduce((text, [pattern, to]) => text.replace(pattern, to), known), kind);
  });
}

/** A value behind the name of a secret in a sentence: the text in quotes, or one word. */
const TYPED = new RegExp(String.raw`((?:${SETTING.source})[\w.-]{0,40}["'\`)\]]{0,3}\s{0,9}(?::=|=>|={1,3}|:(?!:))\s{0,9})("[^"]+"|'[^']+'|\`[^\`]+\`|[^\s"'\`]\S*)`, "gi");
/** Plainly code and no password: a type, a member of the object itself, a call without arguments. */
const TYPE = /^(?:string|str|number|int|bool(?:ean)?|bytes?|any|undefined|nil|null|none|true|false)[?,;.)]*$|^(?:self|this|\$this)(?:\.|->)[a-z_]|^[a-z_.]+\(\)/i;
/**
 * The question that a person typed, as it is searched for, kept and sent. A password in it need not end the line and may be short: `why does password: Winter2024! fail`.
 * One word goes and not all the rest, as it would in settings: the rest is the question.
 */
export const typed = (question: string): string =>
  redact(question.replace(TYPED, (all, name: string, value: string) => (TYPE.test(value) || value.startsWith("[removed") || (/==\s*$/.test(name) && /^[a-z_.]+\??$/i.test(value)) ? all : `${name}[removed]`)));
