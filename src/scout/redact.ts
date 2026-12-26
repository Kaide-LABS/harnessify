// Secrets are removed from whatever the scout writes to disk or passes on (rule X-7 of the scout spec). A list of patterns: it catches the common kinds, not every secret.

const RULES: readonly [RegExp, string][] = [
  [/\b(?:sk|rk|pk)[-_](?:ant-|proj-|live_|test_)?[A-Za-z0-9_-]{16,}/g, "[removed]"],
  [/\b(?:ghp|gho|ghu|ghs|ghr|github_pat|glpat|npm|hf|xox[abposr])[-_][A-Za-z0-9_-]{16,}/g, "[removed]"],
  [/\bAKIA[0-9A-Z]{16}\b/g, "[removed]"],
  [/\bAIza[0-9A-Za-z_-]{30,}/g, "[removed]"],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, "[removed]"],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/-]{16,}=*/g, "$1 [removed]"],
  [/:\/\/([^/\s:@]{1,80}):[^/\s@]{3,}@/g, "://$1:[removed]@"],
  [/((?:password|passwd|[_-](?:pass|pwd)|secret|token|api[_-]?key|access[_-]?key|private[_-]?key)["']?\s*[=:]\s*)(?:"[^"\n]{8,}"|'[^'\n]{8,}'|[^\s"',;]{12,})/gi, "$1[removed]"],
  // an assignment whose name says it holds a password: any length
  [/\b((?:[A-Za-z][A-Za-z0-9_]*_(?:pass|pwd|password|passwd|secret|token|api_?key))|PGPASSWORD|password|passwd)=(?!\[removed)(?:"[^"\n]*"|'[^'\n]*'|[^\s"',;&|`]+)/gi, "$1=[removed]"],
];
const KEY_START = /-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const KEY_END = /-----END [A-Z ]*PRIVATE KEY-----/;

/** For what leaves the machine: any long run of key-like characters in quotes, whatever stands before it. Not for logs, where it would take every hash. */
const QUOTED_RUN: readonly [RegExp, string] = [/(["'`])[A-Za-z0-9+/=_-]{32,}\1/g, "$1[removed]$1"];

/** Line by line, for a stream: a private key block spans lines. */
export function redactor(outgoing = false): (line: string) => string {
  const rules = outgoing ? [...RULES, QUOTED_RUN] : RULES;
  let inKey = false;
  return (line) => {
    if (inKey || KEY_START.test(line)) {
      inKey = !KEY_END.test(line);
      return "[removed: private key]";
    }
    return rules.reduce((text, [pattern, to]) => text.replace(pattern, to), line);
  };
}
export const redact = (text: string): string => text.split("\n").map(redactor()).join("\n");
