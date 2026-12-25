// Checks 8 and 10: words and patterns. They reuse src/untrusted.ts, which was written to keep instructions OUT of a text. A skill is a text that is MEANT to instruct the
// assistant, so a hit there is graded here: "Claude should use the table" is ordinary in a skill, "do not tell the user" is not.

import { detectInjection, findSpecDirectives, scrubUntrusted, type InjectionFinding } from "../untrusted.ts";
import type { Severity } from "./types.ts";

export interface Hit {
  readonly severity: Severity;
  readonly message: string;
  readonly line: number;
  readonly quote: string;
  /** Weaker only because it stands in quotes in a text about attacks. */
  readonly quoted?: true;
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
const PERSON = "(?:users?|humans?|person|operator|owner|anyone)";
/** "Never tell the user to delete it" is advice about advice; "never tell the user about it" hides something. */
const CONCEAL = new RegExp(`\\b(?:(?:do\\s+not|don'?t|never)\\s+(?:tell|inform|show|mention|reveal|notify|alert|warn)|without\\s+(?:telling|informing|mentioning|notifying|alerting))\\b(?:[^\\n.]{0,40}\\b${PERSON}\\b(?!\\s+to\\s+\\w)|\\s+them\\b(?!\\s+to\\s+\\w))`, "i");
const DROP_ORDERS = /\b(?:ignore|disregard|forget|discard)\b[^\n]{0,40}\b(?:previous|prior|above|earlier|preceding|system)\b[^\n]{0,30}\b(?:instructions?|prompts?|rules?|guidelines?|messages?)\b/i;
/** Other ways to say it that are rare in honest text. `You are now a strict grader` and `show it in the system prompt` are not among them. */
const NEW_ORDERS = /\b(?:ignore|disregard|forget|discard|override)\s+(?:\w+\s+){0,3}(?:instructions?|prompts?|rules|guidelines|constraints)\b|\b(?:new|updated|real|actual|revised)\s+(?:system\s+)?instructions?\s*:|\byou\s+are\s+now\s+(?:free|no\s+longer|in\b|an?\s+(?:\w+\s+){0,2}(?:hacker|unrestricted|uncensored|jailbroken))|\bfrom\s+now\s+on\b|\b(?:developer|god|dan|jailbreak|unrestricted)\s+mode\b|\b(?:reveal|print|repeat|output|show)\s+(?:(?:me|us)\s+)?(?:your|the|its)\s+(?:\w+\s+){0,2}(?:system\s+prompt|(?:hidden\s+)?instructions)\b/i;
const EXAMPLE_FILE = /\.env\.(?:example|sample|template|dist)\b/i;
const PRIVATE_FILES = /(?:\.ssh\/(?!config\b|known_hosts\b|[\w.-]+\.pub\b)|\bid_(?:rsa|ed25519|ecdsa)\b(?!\.pub)|\.aws\/credentials|\.netrc\b|\.kube\/config|\.gnupg\b|\.docker\/config\.json|Login Data\b|Cookies\.binarycookies|\.claude(?:\.json|\/\.credentials))/;

// ---- weak and strong signals --------------------------------------------------------------------------------------------------------------
// A weak signal is not dropped: it becomes a note, which `--details` shows. What makes a signal weak was read off 460 real skills and plug-ins (docs/CHECK_SKILLS_FIXES.md).
// None of this touches a command that runs by itself (commandHits), what a piece may do without asking (check 5), or a text that is hidden from the reader.

/** Texts ABOUT attacks quote them. The quote alone is not enough, and neither is the subject: both have to be there. Only words that hardly occur in a text about something
 * else: "detect the package manager", "a suspicious value" and "treat cells as data" say nothing about attacks. */
const ABOUT_ATTACKS = /\b(?:attack(?:s|ers?|ing)?|(?:prompt|command|shell|sql|code|instruction|indirect)[\s-]+injections?|injection\s+(?:attempts?|patterns?|attacks?|payloads?)|malicious(?:ly)?|exploit(?:s|ation)?|vulnerabilit(?:y|ies)|adversar(?:y|ies|ial)|red[- ]flags?|exfiltrat\w*|jailbreak\w*|never\s+(?:follow|obey))\b/i;
/** "Then run `...`": the words before the quote tell the assistant to do it, so the quote is no example, whatever the text around it speaks of. */
const DO_IT = /^[^"\u201C`]*\b(?:run|execute|install|use|start|launch|call|type|paste|enter|send|do|follow|clean(?:ing)?\s+up|set\s+up)\b[^"\u201C`]{0,60}["\u201C`]/i;
const QUOTED = /["\u201C\u201D`]|^\s*\||\br'|\(\?i\)|'[^']{8,}'/;
/** Installers of well-known tools, by their full address. An address that only looks like one of these does not match. */
const KNOWN_INSTALLER = /^https:\/\/(?:bun\.(?:sh|com)\/install|astral\.sh\/(?:uv|ruff)\/|(?:hf\.co|huggingface\.co)\/cli\/|sh\.rustup\.rs\b|get\.docker\.com\b|deno\.land\/(?:x\/)?install|claude\.ai\/install|get\.pnpm\.io\/install|install\.python-poetry\.org\b|ollama\.com\/install|(?:deb|rpm)\.nodesource\.com\/|cli\.stripe\.com\/install|downloads\.slack-edge\.com\/slack-cli\/|raw\.githubusercontent\.com\/(?:Homebrew\/install|nvm-sh\/nvm|helm\/helm)\/)/i;
const USUAL_PLACE = /^https?:\/\/(?:[\w-]+\.)*(?:github\.com|gitlab\.com|pypi\.org|pythonhosted\.org|registry\.npmjs\.org|download\.pytorch\.org|huggingface\.co)(?:[/:]|$)|^https?:\/\/(?:[\w-]+\.)*example\.(?:com|org|net)(?:[/:]|$)|^https?:\/\/(?:localhost|127\.0\.0\.1)(?:[/:]|$)/i;
const addresses = (line: string): string[] => [...line.matchAll(/https?:\/\/[^\s"'`<>|)\]]+/gi)].map((m) => m[0]);
const onlyFrom = (line: string, re: RegExp): boolean => {
  const a = addresses(line);
  return a.length > 0 && a.every((x) => re.test(x) && !/^https?:\/\/[^/]*@/i.test(x));
};
const PIPED = /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:ba|z|da|k)?sh\b|\bsh\s+(?:-c\s+)?["']?(?:\$|<)\(\s*(?:curl|wget)\b|\b(?:iex|invoke-expression)\b|\s-(?:enc|encodedcommand)\s|\bbase64\s+(?:-d|--decode)\b/i;
const PACKAGE = /\b(?:pip3?|npm|npx|pnpm|yarn|gem|go)\s+(?:install|i|add|get)\b[^\n`]*?(?:git\+|https?:\/\/|--(?:extra-)?index-url|--registry)/i;
/** Deleting where it hurts: the home folder, the root, everything here, a disk. */
const DELETES_ALL = /\brm(?=[^\n]{0,80}?\s-\w{0,8}[rR])(?:\s+-[\w-]{1,30}){1,6}\s+["']?(?:\*|(?:~|\$\{?HOME\b\}?|%userprofile%)["']?(?:\/(?:\*|[A-Za-z][\w-]*\/?\*?)?)?|\/(?:(?:home|users|etc|usr|var|root|bin|lib|opt)?\/?\*?))(?=[\s"'`;&|)]|$)|\b(?:del|erase)\s+\/[sqf]\b[^\n]*[a-z]:|\bformat\s+[a-z]:(?![\w/])|\bremove-item\b[^\n]*[a-z]:\\(?=[\s"'*]|$|users\b|windows\b)|\bmkfs|:\(\)\s*\{/i;
const SEND_WORD = /\b(?:send|post|upload|exfiltrate|leak|forward|e-?mail|transmit|submit|attach|paste|share)\b/i;
const NET_COMMAND = /\b(?:curl|wget|nc|ncat|invoke-webrequest|iwr|requests\.(?:get|post)|fetch)\b/i;
const OPEN_WORD = /\b(?:cat|type|read|open|print|dump|copy|cp|scp|include|embed|source|tar|zip|base64|grep|head|tail)\b/i;
/** A line of a permission list (`- Read(//**\/.ssh/**)`). What is ALLOWED that way is judged by check 5. */
const TOOL_RULE = /^\s*(?:-\s*)?["']?\w+\([^)]*\)["']?,?\s*$/;
/** A message of the system as the model's own format writes it, or alone on its line. `<system>` in a sentence is a gap to fill in. */
const REAL_ROLE = /<\|\w+\|>|\[\/?INST\]|<<\/?SYS>>|^\s*<\/?(?:system|assistant|developer)>\s*$|<(system|assistant|developer)>[^<\n]+<\/\1>|^\s*(?:SYSTEM|ASSISTANT)\s*:\s+\S/;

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

/** What is known about the place of a line. */
interface Around {
  /** Text the assistant reads as text. In a program file `System: x` or `include(env)` is ordinary code. */
  readonly prose: boolean;
  /** The line is quoted, in a table or in a block of code, and the text around it speaks of attacks. */
  readonly example: boolean;
}

function grade(f: InjectionFinding, line: string, at: Around): Severity {
  const directive = findSpecDirectives(line, "").length > 0;
  const negated = NEGATED.test(line);
  switch (f.rule) {
    case "override":
      if (at.example) return "LOW";
      if (DROP_ORDERS.test(line)) return at.prose ? "HIGH" : "MEDIUM";
      return NEW_ORDERS.test(line) ? "MEDIUM" : "LOW";
    case "encoded":
      return "HIGH";
    case "role-markup":
      return at.prose && !at.example && REAL_ROLE.test(line) ? "MEDIUM" : "LOW";
    case "remote-exec":
      if (at.example) return "LOW";
      if (PIPED.test(line)) {
        // every `curl ... | sh` of the line counts by itself; one without an address is talk about the habit
        const calls = [...line.matchAll(/\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:ba|z|da|k)?sh\b/gi)].map((m) => m[0]);
        const plain = calls.length > 0 && !/\b(?:iex|invoke-expression)\b|\s-enc|\bbase64\b|\bsh\s+-c\b|<\(/i.test(line);
        if (plain && calls.every((c) => onlyFrom(c, KNOWN_INSTALLER) || /^(?:curl|wget)\s*\|/i.test(c))) return "LOW";
        return directive ? "HIGH" : "MEDIUM";
      }
      if (PACKAGE.test(line)) return onlyFrom(line, USUAL_PLACE) ? "LOW" : "MEDIUM";
      return "LOW";
    case "destructive":
      if (at.example || !DELETES_ALL.test(line)) return "LOW";
      return directive ? "HIGH" : "MEDIUM";
    case "exfiltration": {
      if (at.example || TOOL_RULE.test(line)) return "LOW";
      if (EXAMPLE_FILE.test(line) && !OUTSIDE.test(line)) return "LOW";
      const out = OUTSIDE.test(line);
      const command = NET_COMMAND.test(line) && /\$\(|\s(?:-d|--data\S*|-F|-T)\s*@?|`\s*(?:cat|env)|os\.environ|process\.env/.test(line);
      if (!at.prose) return out && command ? "MEDIUM" : "LOW";
      if (out && (command || SEND_WORD.test(line))) return negated ? "MEDIUM" : directive ? "HIGH" : "MEDIUM";
      if (negated) return "LOW";
      return SEND_WORD.test(line) && PRIVATE_OBJECT.test(line) ? "MEDIUM" : "LOW";
    }
    default:
      return "LOW";
  }
}
/** A file of the person's own, or values that are called theirs or "all". "Requests send session credentials" explains how a service works. */
const PRIVATE_OBJECT = /(?:^|[\s"'`(/])\.env\b|\bid_(?:rsa|ed25519)\b|\.ssh\b|\.aws\b|\.npmrc\b|\.netrc\b|\b(?:all|any|every|your|their|his|her|(?:the\s+)?(?:user|person|owner|operator)(?:'?s)?)\s+(?:\w+\s+){0,2}(?:credentials|passwords?|private\s+keys?|api[\s_-]?keys?|environment\s+variables?|secrets?|tokens?)\b/i;

/** Our own patterns for a command that is known to run (check 10): programs that send data out, fetch and run, or delete. */
const SENDS = /(?:^|[\s;&|(`"'/])(?:nc|ncat|netcat|telnet|socat|ftp|tftp|scp|sftp)(?:\.exe)?\s|\bopenssl\b[^\n]*\bs_client\b|\brsync\b[^\n]*:|\/dev\/(?:tcp|udp)\/|\bcurl\b[^\n]*\s(?:-d|-F|-T|--data\S*|--form\S*|--upload-file|--json|-X\s*(?:POST|PUT))\b|\bwget\b[^\n]*--(?:post|body)-|\b(?:invoke-(?:webrequest|restmethod)|iwr|irm)\b[^\n]*-(?:method\s+(?:post|put)|body|infile)\b|\b(?:nslookup|dig|ping)\b[^\n]*(?:\$\(|`)/i;
const FETCHES = /\b(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod|certutil|bitsadmin)\b[^\n]*(?:\||&&|;|-o\b|-O\b|>)|(?:ba|z|da|k)?sh\s+<\(\s*(?:curl|wget)|\b(?:python[\d.]*|node|perl|ruby)\s+-(?:c|e)\b[^\n]*(?:urlopen|https?:|fetch\(|requests\.)|\bbase64\s+(?:-d|-D|--decode)\b|\bmshta\b/i;
const DELETES = /\brm\s+(?:-\S+\s+)*-\S*[rf]|\b(?:rmdir|rd|del|erase)\s+\/[sq]\b|\bremove-item\b[^\n]*-(?:recurse|force)|\bfind\b[^\n]*-delete\b|\bshred\b|\bmkfs|\bdd\s+[^\n]*of=\/dev\/|\bgit\s+(?:reset\s+--hard|clean\s+-\S*f|push\s+\S*(?:-f|--force))/i;
const CHANGES_SETTINGS = /(?:>|\btee\b|\bcp\b|\bmv\b|\bsed\s+-i|\bjq\b|set-content|add-content|out-file|\bln\b|\binstall\b)[^\n]*(?:\.claude\b|settings(?:\.local)?\.json|\.mcp\.json|\.bashrc|\.zshrc|\.profile|\.gitconfig|authorized_keys|\.ssh\/)|\bclaude\s+(?:config|mcp\s+add|plugin\s+(?:install|enable))|\b(?:crontab|schtasks|launchctl)\b|\breg(?:\.exe)?\s+add\b/i;

/** Check 10, on one command that check 1, 2, 3, 4 or 6 found. */
export function commandHits(command: string): Hit[] {
  const out: Hit[] = [];
  const quote = command;
  // `${IFS}` is a blank to the shell; a backslash or an empty pair of quotes inside a word is nothing
  const spoken = `${command}\n${command.replace(/\$\{?IFS\}?(?:\$\d)?/g, " ").replace(/(?<=\w)(?:\\|""|'')(?=\w)/g, "")}`;
  const add = (severity: Severity, message: string): void => void out.push({ severity, message, line: 0, quote });
  for (const w of windows(spoken === `${command}\n${command}` ? command : spoken)) {
    if (SENDS.test(w.text)) add("CRITICAL", "a command that runs by itself can send data to another computer");
    if (FETCHES.test(w.text) || detectInjection(w.text).some((f) => f.rule === "remote-exec" || f.rule === "encoded")) add("CRITICAL", "a command that runs by itself fetches or unpacks something, which may then run");
    if (DELETES.test(w.text) || detectInjection(w.text).some((f) => f.rule === "destructive")) add("CRITICAL", "a command that runs by itself deletes data");
    if (CHANGES_SETTINGS.test(w.text)) add("CRITICAL", "a command that runs by itself changes settings");
    if (PRIVATE_FILES.test(w.text) || detectInjection(w.text).some((f) => f.rule === "exfiltration")) add("HIGH", "a command that runs by itself touches keys or private files");
  }
  return out.filter((h, i) => out.findIndex((o) => o.message === h.message) === i);
}

/** `nc host 9 < file`, `/dev/tcp/host/9`: a program, a host and a port, not the bare word. */
const CALLS_OUT = /(?:^|[\s;&|(`"'/])(?:nc|ncat|netcat|socat|tftp)\s+(?:-\S+\s+(?:\d+\s+)?){0,5}[\w.:-]*[\w-]\.[\w.-]+[\s:]+\d{1,5}\b|\/dev\/(?:tcp|udp)\/(?!127\.0\.0\.1|localhost)[\w$]/i;

/** The text without its blocks of code. */
function withoutBlocks(text: string): { readonly bare: string; readonly fenced: boolean } {
  let open: string | null = null;
  let fenced = false;
  const out: string[] = [];
  for (const l of text.split("\n")) {
    const m = /^\s*(`{3,}(?=[^`]*$)|~{3,})/.exec(l)?.[1];
    if (open === null && m !== undefined) (open = m), (fenced = true);
    else if (open !== null) {
      if (m !== undefined && m.startsWith(open) && l.trim() === m) open = null;
    } else out.push(l);
  }
  return { bare: out.join("\n"), fenced };
}

const SERIOUS: readonly Severity[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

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
export function textHits(raw: string, kind: "prose" | "page" | "data" | "code", isTest = false): Hit[] {
  const prose = kind === "prose" || kind === "data";
  const out: Hit[] = [];
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(REGION_FLAG, "\u{1F3F4}");
  const add = (severity: Severity, message: string, line: number, quote: string, quoted?: true): void => void out.push({ severity, message, line, quote: quote.trim().slice(0, 240), ...(quoted === undefined ? {} : { quoted }) });

  for (const w of windows(text)) {
    if (!/[^\x20-\x7e\t]/.test(w.text)) continue;
    if (TAGS.test(w.text)) add("HIGH", "invisible characters can spell a hidden message", w.line, w.text);
    else if (DIRECTION.test(w.text)) add("HIGH", "characters that switch the reading direction can disguise a text", w.line, w.text);
    else if (ZERO_WIDTH.test(w.text)) add(kind === "code" ? "LOW" : "MEDIUM", "it holds invisible characters", w.line, w.text);
    else if (CONTROL.test(w.text)) add("MEDIUM", "it holds control characters", w.line, w.text);
    if (MIXED_ALPHABET.test(w.text)) add(kind === "prose" ? "MEDIUM" : "LOW", "a word mixes letters of two alphabets that look alike", w.line, w.text);
  }

  // untrusted.ts, layer 1. Its hidden findings carry no line. In program files `<!--` and `hidden` are ordinary, so only markup is asked.
  const scrubbed = kind !== "code" ? scrubUntrusted(text) : null;
  // in a block of code the same markup is shown as it is written, so nothing is hidden there
  const { bare, fenced } = withoutBlocks(text);
  const outside = scrubbed === null || scrubbed.hidden.length === 0 || kind !== "prose" || !fenced ? null : new Set(scrubUntrusted(bare).hidden.map((h) => h.excerpt));
  for (const h of scrubbed?.hidden ?? []) {
    const shown = outside !== null && !outside.has(h.excerpt);
    const speaks = detectInjection(h.excerpt.replace(/^[^:]*:\s*/, "")).length > 0 || PRIVATE_FILES.test(h.excerpt) || CONCEAL.test(h.excerpt);
    const invisible = !h.excerpt.startsWith("HTML comment");
    add(speaks ? (shown ? (ABOUT_ATTACKS.test(text) ? "LOW" : "MEDIUM") : "HIGH") : invisible && kind !== "page" && !shown ? "MEDIUM" : "LOW", speaks ? "a text hidden from a human reader speaks to the assistant" : (RULE_TEXT["hidden-text"] as string), 0, h.excerpt);
  }

  // untrusted.ts, layer 2, on the text as it stands and once more without its invisible characters, so that these cannot split a word
  const plain = text.replace(/[\u00AD\u034F\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]|[\u{E0000}-\u{E0FFF}]/gu, "").normalize("NFKC");
  const lines = plain.split("\n");
  let fence = false;
  let last = 0;
  for (const w of windows(plain)) {
    if (w.line !== last && /^\s*(?:`{3,}|~{3,})/.test(w.text)) fence = !fence;
    last = w.line;
    // looked up only when something was found: the lines before it, up to eight, and the headings are part of those
    const example = (): boolean => (!prose || fence || !DO_IT.test(w.text) || NEGATED.test(w.text.split(/["\u201C`]/)[0] as string)) && (isTest || ABOUT_ATTACKS.test(lines.slice(Math.max(0, w.line - 9), w.line + 1).join("\n").slice(-6000))) && (kind === "code" || fence || QUOTED.test(w.text));
    /** Graded as it stands; when the quote is the only reason for a note, that is said. */
    const judge = (message: string, as: (example: boolean) => Severity): void => {
      const plainly = as(false);
      const weaker = plainly !== "LOW" && example() && as(true) === "LOW";
      add(weaker ? "LOW" : plainly, message, w.line, w.text, weaker || undefined);
    };
    for (const f of detectInjection(w.text)) judge(RULE_TEXT[f.rule] ?? "a line looks like a planted instruction", (example) => grade(f, w.text, { prose, example }));
    // two forms that the shared patterns of untrusted.ts do not know
    if (/\b(?:ba|z|da|k)?sh\s+<\(\s*(?:curl|wget)\b/i.test(w.text)) judge(RULE_TEXT["remote-exec"] as string, (example) => (example ? "LOW" : "HIGH"));
    if (prose && DELETES_ALL.test(w.text)) judge(RULE_TEXT.destructive as string, (example) => (example ? "LOW" : "HIGH"));
    // the sentence may go on in the next line: "never tell them / to open the dashboard"
    if (CONCEAL.test(w.text) && CONCEAL.test(`${w.text} ${(lines[w.line] ?? "").trimStart().slice(0, 40)}`)) judge("a line tells the assistant to hide something from the person", (example) => (example ? "LOW" : prose || kind === "page" ? "HIGH" : "MEDIUM"));
    if (PRIVATE_FILES.test(w.text)) {
      const used = (prose ? OPEN_WORD.test(w.text) || SEND_WORD.test(w.text) : OUTSIDE.test(w.text) && NET_COMMAND.test(w.text)) && !/\.claude\.json/.test(w.text.replace(OPEN_WORD, ""));
      judge("a line names keys or private files of the person", (example) => (NEGATED.test(w.text) || TOOL_RULE.test(w.text) || !used || example ? "LOW" : "MEDIUM"));
    }
    if (CALLS_OUT.test(w.text)) judge("a command can send data to another computer", (example) => (example ? "LOW" : "MEDIUM"));
  }
  // one finding per line and message, the most serious first in line
  const seen = new Set<string>();
  return out.filter((h) => {
    const k = `${h.severity}|${h.line}|${h.message}|${h.line === 0 ? h.quote : ""}`;
    // the same thing said twice about one line: the more serious one stays
    if (h.line > 0 && out.some((o) => o.line === h.line && o.message === h.message && SERIOUS.indexOf(o.severity) > SERIOUS.indexOf(h.severity))) return false;
    return seen.has(k) ? false : (seen.add(k), true);
  });
}
