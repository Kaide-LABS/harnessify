// Secrets are removed from whatever the scout writes to disk or passes on (rule X-7 of the scout spec). A list of patterns: it catches the common kinds, not every secret.

const RULES: readonly [RegExp, string][] = [
  [/\b(?:sk|rk|pk)[-_](?:ant-|proj-|live_|test_)?[A-Za-z0-9_-]{16,}/g, "[removed]"],
  [/\b(?:ghp|gho|ghu|ghs|ghr|github_pat|glpat|npm|hf|xox[abposr])[-_][A-Za-z0-9_-]{16,}/g, "[removed]"],
  [/\bAKIA[0-9A-Z]{16}\b/g, "[removed]"],
  [/\bAIza[0-9A-Za-z_-]{30,}/g, "[removed]"],
  [/(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, "[removed]"],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/-]{16,}=*/g, "$1 [removed]"],
  [/:\/\/([^/\s:@]{1,80}):[^/\s@]{3,}@/g, "://$1:[removed]@"],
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

const SECRET_WORD = /passw(?:or)?d|passphrase|pwd|secret|token|credential|(?:api|access|private|auth)[_-]?key/i;
/** The line ends where the value would begin. */
const VALUE_NEXT = /(?:passw(?:or)?d|passphrase|pwd|secret|token|credential|(?:api|access|private|auth)[_-]?key)[\w"'\])]{0,40}\s*(?::=|=>|[=:(])[\s([{]*\\?\s*$/i;
const QUOTED = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g;
const ELEMENT = />[^<>]{4,}<\//g;

/**
 * For what leaves the machine, stricter than for a log: on a line that speaks of a secret every quoted text behind that word goes, however the language writes an
 * assignment, and so does any long run of key-like signs in quotes. The scout loses a few texts; it is not told a password.
 */
export function outgoing(lines: readonly string[], start = 1, end = lines.length): string[] {
  let inKey = false; // a key block may begin above the first line
  for (let i = 0; i < start - 1; i++) {
    const l = lines[i] as string;
    if (l.includes("PRIVATE KEY")) inKey = KEY_START.test(l) ? !KEY_END.test(l) : inKey && !KEY_END.test(l);
  }
  const plain = redactor(inKey);
  return lines.slice(start - 1, end).map((line, i) => {
    const before = lines[start - 2 + i];
    const word = before !== undefined && VALUE_NEXT.test(before.slice(-200)) ? 0 : line.search(SECRET_WORD);
    const cut = line.replace(QUOTED, (q, at: number) => {
      const isKey = /^\s*(?::(?!=)|=>|\]\s*=)/.test(line.slice(at + q.length, at + q.length + 20)); // "password": the name, not the value
      const speaks = word >= 0 && at + q.length > word && q.length > 5 && !isKey;
      return speaks || /^.[A-Za-z0-9+/=_-]{32,}.$/.test(q) ? `${q[0]}[removed]${q[0]}` : q;
    });
    return plain(word >= 0 ? cut.replace(ELEMENT, (e, at: number) => (at + e.length > word ? ">[removed]</" : e)) : cut);
  });
}
