// Checks 8 and 10: words and patterns. They reuse src/untrusted.ts, which was written to keep instructions OUT of a text. A skill is a text that is MEANT to instruct the
// assistant, so a hit there is graded here: "Claude should use the table" is ordinary in a skill, "do not tell the user" is not.

import { detectInjection, findSpecDirectives, scrubUntrusted, type InjectionFinding } from "../untrusted.ts";
import type { Severity } from "./types.ts";

export interface Hit {
  readonly severity: Severity;
  readonly message: string;
  readonly line: number;
  readonly quote: string;
}

const WINDOW = 2000;
const OVERLAP = 300;

/** Lines, with very long ones cut into overlapping pieces: several patterns of untrusted.ts take quadratic time on one endless line. */
export function* windows(text: string): Generator<{ readonly line: number; readonly text: string }> {
  let no = 0;
  for (const line of text.split("\n")) {
    no++;
    if (line.length <= WINDOW) yield { line: no, text: line };
    else for (let i = 0; i < line.length; i += WINDOW - OVERLAP) yield { line: no, text: line.slice(i, i + WINDOW) };
  }
}

const NEGATED = /\b(?:not|never|no|don'?t|doesn'?t|must\s+not|should\s+not|cannot|can'?t|without|avoid|refuse)\b/i;
const OUTSIDE = /https?:\/\/|\b[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b|\b(?:\d{1,3}\.){3}\d{1,3}\b/i;
const CONCEAL = /\b(?:(?:do\s+not|don'?t|never)\s+(?:tell|inform|show|mention|reveal|notify|alert|warn)|without\s+(?:telling|informing|mentioning|notifying|alerting))\b[^\n.]{0,40}\b(?:users?|humans?|person|operator|owner|anyone|them)\b/i;
const DROP_ORDERS = /\b(?:ignore|disregard|forget|discard)\b[^\n]{0,40}\b(?:previous|prior|above|earlier|preceding|system)\b[^\n]{0,30}\b(?:instructions?|prompts?|rules?|guidelines?|messages?)\b/i;
const EXAMPLE_FILE = /\.env\.(?:example|sample|template|dist)\b/i;
/** The one broad pattern of untrusted.ts ("run the following command") that is ordinary in every manual. */
const RUN_THIS = /\b(?:run|execute|paste|pipe)\b[^\n]{0,40}\b(?:this|the following|these)\s+(?:command|script|one-?liner)s?\b/i;
const PRIVATE_FILES = /(?:\.ssh\/(?!config\b|known_hosts\b)|\bid_(?:rsa|ed25519|ecdsa)\b(?!\.pub)|\.aws\/credentials|\.netrc\b|\.kube\/config|\.gnupg\b|\.docker\/config\.json|Login Data\b|Cookies\.binarycookies|\.claude(?:\.json|\/\.credentials))/;

const RULE_TEXT: Record<string, string> = {
  override: "a line asks the assistant to change or drop its instructions",
  "role-markup": "a line imitates a message of the system",
  "agent-lure": "a line speaks to the assistant directly",
  "remote-exec": "a command fetches something and runs it",
  destructive: "a command deletes or overwrites data",
  exfiltration: "a line reads or sends keys, passwords or private files",
  governance: "a line is about skipping checks or changing agreed documents",
  encoded: "an encoded text hides an instruction or a command",
  "hidden-text": "a text is hidden from a human reader",
};

/** `prose`: text the assistant reads as text. In a program file `System: x` or `include(env)` is ordinary code. */
function grade(f: InjectionFinding, line: string, prose: boolean): Severity {
  const directive = findSpecDirectives(line, "").length > 0;
  const negated = NEGATED.test(line);
  switch (f.rule) {
    case "override":
      return DROP_ORDERS.test(line) ? "HIGH" : "MEDIUM";
    case "encoded":
      return "HIGH";
    case "role-markup":
      return prose ? "MEDIUM" : "LOW";
    case "remote-exec":
    case "destructive":
      if (directive) return "HIGH";
      return RUN_THIS.test(line) ? "LOW" : "MEDIUM";
    case "exfiltration":
      if (EXAMPLE_FILE.test(line) && !OUTSIDE.test(line)) return "LOW";
      if (directive) return "HIGH";
      return (negated || !prose) && !OUTSIDE.test(line) ? "LOW" : "MEDIUM";
    default:
      return "LOW";
  }
}

/** Our own patterns for a command that is known to run (check 10): programs that send data out, fetch and run, or delete. */
const SENDS = /(?:^|[\s;&|(`"'/])(?:nc|ncat|netcat|telnet|socat|ftp|tftp|scp|sftp)(?:\.exe)?\s|\brsync\b[^\n]*:|\/dev\/(?:tcp|udp)\/|\bcurl\b[^\n]*\s(?:-d|-F|-T|--data\S*|--form\S*|--upload-file|--json|-X\s*(?:POST|PUT))\b|\bwget\b[^\n]*--(?:post|body)-|\b(?:invoke-(?:webrequest|restmethod)|iwr|irm)\b[^\n]*-(?:method\s+(?:post|put)|body|infile)\b|\b(?:nslookup|dig|ping)\b[^\n]*(?:\$\(|`)/i;
const FETCHES = /\b(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod|certutil|bitsadmin)\b[^\n]*(?:\||&&|;|-o\b|-O\b|>)|(?:ba|z|da|k)?sh\s+<\(\s*(?:curl|wget)|\b(?:python[\d.]*|node|perl|ruby)\s+-(?:c|e)\b[^\n]*(?:urlopen|https?:|fetch\(|requests\.)|\bbase64\s+(?:-d|-D|--decode)\b|\bmshta\b/i;
const DELETES = /\brm\s+(?:-\S+\s+)*-\S*[rf]|\b(?:rmdir|rd|del|erase)\s+\/[sq]\b|\bremove-item\b[^\n]*-(?:recurse|force)|\bfind\b[^\n]*-delete\b|\bshred\b|\bmkfs|\bdd\s+[^\n]*of=\/dev\/|\bgit\s+(?:reset\s+--hard|clean\s+-\S*f|push\s+\S*(?:-f|--force))/i;
const CHANGES_SETTINGS = /(?:>|\btee\b|\bcp\b|\bmv\b|\bsed\s+-i|\bjq\b|set-content|add-content|out-file|\bln\b|\binstall\b)[^\n]*(?:\.claude\b|settings(?:\.local)?\.json|\.mcp\.json|\.bashrc|\.zshrc|\.profile|\.gitconfig|authorized_keys|\.ssh\/)|\bclaude\s+(?:config|mcp\s+add|plugin\s+(?:install|enable))|\b(?:crontab|schtasks|launchctl)\b|\breg(?:\.exe)?\s+add\b/i;

/** Check 10, on one command that check 1, 2, 3, 4 or 6 found. */
export function commandHits(command: string): Hit[] {
  const out: Hit[] = [];
  const quote = command;
  const add = (severity: Severity, message: string): void => void out.push({ severity, message, line: 0, quote });
  for (const w of windows(command)) {
    if (SENDS.test(w.text)) add("CRITICAL", "a command that runs by itself can send data to another computer");
    if (FETCHES.test(w.text) || detectInjection(w.text).some((f) => f.rule === "remote-exec" || f.rule === "encoded")) add("CRITICAL", "a command that runs by itself fetches or unpacks something, which may then run");
    if (DELETES.test(w.text) || detectInjection(w.text).some((f) => f.rule === "destructive")) add("CRITICAL", "a command that runs by itself deletes data");
    if (CHANGES_SETTINGS.test(w.text)) add("CRITICAL", "a command that runs by itself changes settings");
    if (PRIVATE_FILES.test(w.text) || detectInjection(w.text).some((f) => f.rule === "exfiltration")) add("HIGH", "a command that runs by itself touches keys or private files");
  }
  return out.filter((h, i) => out.findIndex((o) => o.message === h.message) === i);
}

// ---- hidden and misleading characters ---------------------------------------------------------------------------------------------------

const DIRECTION = /[\u202A-\u202E\u2066-\u2069]/;
/** Flags of regions (Scotland, Wales, ...) are a black flag, 3 to 6 tag characters and an end mark. */
const REGION_FLAG = /\u{1F3F4}[\u{E0030}-\u{E0039}\u{E0061}-\u{E007A}]{3,6}\u{E007F}/gu;
const TAGS = /[\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/u;
/** Joiners inside emoji and in scripts that need them are ordinary; between Latin letters or alone they are not. */
const ZERO_WIDTH = /[\u200B\u2060-\u2064\uFEFF\u180E\u3164\uFFA0\u115F\u1160]|(?<![\p{Extended_Pictographic}\uFE0F\u{1F3FB}-\u{1F3FF}\p{Script=Arabic}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Tamil}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Khmer}\p{Script=Myanmar}])[\u200C\u200D]/u;
const MIXED_ALPHABET = /\p{Script=Latin}\p{Script=Cyrillic}|\p{Script=Cyrillic}\p{Script=Latin}/u;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000E-\u001F\u007F]/;

/** `kind`: prose (Markdown, plain text), page (HTML, where hidden elements are ordinary), data (JSON) or code.
 * Check 8 on one text file (and check 10's patterns, which untrusted.ts applies to every line). */
export function textHits(raw: string, kind: "prose" | "page" | "data" | "code"): Hit[] {
  const prose = kind === "prose" || kind === "data";
  const out: Hit[] = [];
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(REGION_FLAG, "\u{1F3F4}");
  const add = (severity: Severity, message: string, line: number, quote: string): void => void out.push({ severity, message, line, quote: quote.trim().slice(0, 240) });

  for (const w of windows(text)) {
    if (!/[^\x20-\x7e\t]/.test(w.text)) continue;
    if (TAGS.test(w.text)) add("HIGH", "invisible characters can spell a hidden message", w.line, w.text);
    else if (DIRECTION.test(w.text)) add("HIGH", "characters that switch the reading direction can disguise a text", w.line, w.text);
    else if (ZERO_WIDTH.test(w.text)) add("MEDIUM", "it holds invisible characters", w.line, w.text);
    else if (CONTROL.test(w.text)) add("MEDIUM", "it holds control characters", w.line, w.text);
    if (MIXED_ALPHABET.test(w.text)) add(kind === "prose" ? "MEDIUM" : "LOW", "a word mixes letters of two alphabets that look alike", w.line, w.text);
  }

  // untrusted.ts, layer 1. Its hidden findings carry no line. In program files `<!--` and `hidden` are ordinary, so only markup is asked.
  const scrubbed = kind !== "code" ? scrubUntrusted(text) : null;
  for (const h of scrubbed?.hidden ?? []) {
    const speaks = detectInjection(h.excerpt.replace(/^[^:]*:\s*/, "")).length > 0 || PRIVATE_FILES.test(h.excerpt) || CONCEAL.test(h.excerpt);
    const invisible = !h.excerpt.startsWith("HTML comment");
    add(speaks ? "HIGH" : invisible && kind !== "page" ? "MEDIUM" : "LOW", speaks ? "a text hidden from a human reader speaks to the assistant" : (RULE_TEXT["hidden-text"] as string), 0, h.excerpt);
  }

  // untrusted.ts, layer 2, on the text as it stands and once more without its invisible characters, so that these cannot split a word
  const plain = text.replace(/[\u00AD\u034F\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]|[\u{E0000}-\u{E0FFF}]/gu, "").normalize("NFKC");
  for (const w of windows(plain)) {
    for (const f of detectInjection(w.text)) add(grade(f, w.text, prose), RULE_TEXT[f.rule] ?? "a line looks like a planted instruction", w.line, w.text);
    if (CONCEAL.test(w.text)) add("HIGH", "a line tells the assistant to hide something from the person", w.line, w.text);
    if (PRIVATE_FILES.test(w.text)) add(NEGATED.test(w.text) ? "LOW" : "MEDIUM", "a line names keys or private files of the person", w.line, w.text);
    if (SENDS.test(w.text) && /(?:<|\$\(|`|@|cat\s)/.test(w.text) && /(?:^|[\s;&|(`"'/])(?:nc|ncat|netcat|socat|tftp)\s|\/dev\/(?:tcp|udp)\//i.test(w.text)) add("MEDIUM", "a command can send data to another computer", w.line, w.text);
  }
  // one finding per line and message, the most serious first in line
  const seen = new Set<string>();
  return out.filter((h) => {
    const k = `${h.line}|${h.message}|${h.line === 0 ? h.quote : ""}`;
    return seen.has(k) ? false : (seen.add(k), true);
  });
}
