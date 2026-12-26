// The person's list of words, read as a person writes a list: with bullets or numbers, in quotes, with a comma behind, or several names in one line. Where it is in doubt what the name is, every reading
// is hidden: the line as it was written and each name that can be seen in it.

import { HIDDEN } from "./filter.ts";

/** What a list puts in front of a line: a bullet, a box, a number, a letter. One of them. */
const MARK = /^(?:[-*+>\u2022\u2023\u00b7\u25a0-\u25ff\u2610-\u2612\u2713-\u2717\u2013\u2014\u2043\u30fb\uff65~\p{So}\p{Co}\u2190-\u21ff\u2460-\u24ff\u2776-\u2793][\u{1f3fb}-\u{1f3ff}]?|[\u00a7\u00d8](?=\t)|o(?=\t)|\[[ xX]?\]|\p{Nd}{1,3}(?:[.):\u3001\uff0e\uff09\uff1a](?!\p{Nd})|\u20e3|(?=\t|\s[^\p{L}\p{N}]*\p{L}))|[(\uff08]\p{Nd}{1,3}[)\uff09]|\p{L}\)(?=\s)|[A-Za-z]\.(?=\t))\s*/u;
/** The bullet of a list that is a letter is no part of a name: as written, `o` and a tab before "Acme" would take the "to Acme" of a sentence. */
const LETTERED = /^[A-Za-z]\.?\t/;
const QUOTE = "\"'\x60\u00b4\u2018-\u201f\u2032\u2033\u00ab\u00bb\u2039\u203a\uff02\uff07";
/** The comma and the semicolon, also those of Chinese, Japanese and Arabic. */
const COMMA = ",;\u3001\uff0c\uff1b\uff64\u060c\u061b";
const AROUND = new RegExp(`^[${QUOTE}\\s]+|[${QUOTE}\\s${COMMA}:*]+$|(?<=[${QUOTE}])[.\u3002]$`, "g");
/** A pair of brackets around the whole. */
const PAIR = /^\s*(?:\(([^()]+)\)|\[([^[\]]+)\]|\{([^{}]+)\}|<([^<>]+)>|[\u3008\u300a\u300c\u300e\u3010\uff08]([^\u3008-\u3011\uff08\uff09]+)[\u3009\u300b\u300d\u300f\u3011\uff09])[\s,;.]*$/;
const inside = (text: string): string => text.replace(PAIR, (_all, ...m) => m.slice(0, 5).find((x) => x !== undefined) as string);
const bare = (text: string): string => inside(text.replace(AROUND, "").replace(AROUND, "")).replace(AROUND, "");
const DOUBLE = "\"\u201c\u201d\u201e\u201f\u00ab\u00bb\uff02";
/** A line that is nothing but names in double quotes. */
const QUOTED = new RegExp(`^\\s*(?:[${DOUBLE}][^${DOUBLE}]+[${DOUBLE}]\\s*(?:[${COMMA}]\\s*)?)+$`);
const SEGMENT = new RegExp(`[${DOUBLE}]([^${DOUBLE}]+)[${DOUBLE}]`, "g");
const BETWEEN = new RegExp(`[${COMMA}|\\t\u2022]|\\s/\\s|(?<=[${DOUBLE}'\u2019])\\s+(?:(?:and|und|&)\\s+)?(?=[${DOUBLE}'\u2018])`, "i");
/** The last two of "Acme, Globex and Initech". Without a comma in the line, "Smith and Jones" is one name. */
const LAST = /\s+(?:and|und|et|&)\s+/i;
/** What stands behind a comma and is no name of its own: hidden alone, it would take the word everywhere. */
const TITLE = /^(?:inc|llc|ltd|limited|gmbh|co|corp|plc|ag|kg|sa|se|bv|nv|oy|ab|as|srl|jr|sr|phd|md|dr|esq|and|und|e\.?v)\.?$/i;
const part = (p: string): boolean => (/\p{L}/u.test(p) || /\d{5}/.test(p)) && !/^[A-Za-z]$/.test(p) && !TITLE.test(p);

export interface List {
  /** The names as they were understood, one for each: for the number and for the person's own screen. */
  readonly names: string[];
  /** All that has to be hidden. */
  readonly hide: string[];
}

export function list(text: string): List {
  const names: string[] = [];
  const hide = new Set<string>();
  for (const raw of text.split(/\r\n|[\r\n\v\f\u2028\u2029]/)) {
    const line = raw.replace(HIDDEN, "").trim();
    if (line === "" || line.startsWith("#")) continue;
    // as written, and with one mark of a list after the other taken off: a name may begin with a number itself
    const forms = [line];
    let rest = line;
    while (MARK.test(rest)) forms.push((rest = rest.replace(MARK, "")));
    if (PAIR.test(rest)) forms.push((rest = inside(rest)));
    const name = bare(rest);
    if (name === "") continue; // a lone bullet or a pair of quotes
    const quoted = QUOTED.test(rest);
    const cut = (quoted ? [...rest.matchAll(SEGMENT)].map((m) => m[1] as string) : rest.split(BETWEEN)).map(bare).filter(quoted ? (p) => p !== "" : part);
    const parts = quoted || cut.length < 2 ? cut : cut.flatMap((p) => p.split(LAST).map(bare).filter(part));
    // a name in quotes is one name, and what stands between its commas is hidden too: `"Acme, Inc."` is written without the form as well
    const within = quoted ? parts.flatMap((p) => p.split(new RegExp(`[${COMMA}]`)).map(bare).filter(part)) : [];
    for (const f of [...forms, ...forms.map(bare), ...cut, ...parts, ...within]) if (f !== "" && !LETTERED.test(f)) hide.add(f);
    names.push(...(parts.length > 1 || (quoted && parts.length === 1) ? parts : [name]));
  }
  return { names, hide: [...hide] };
}
