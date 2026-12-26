// The person's list of words, read as a person writes a list: with bullets or numbers, in quotes, with a comma behind, or several names in one line. Where it is in doubt what the name is, every reading
// is hidden: the line as it was written and each name that can be seen in it.

import { HIDDEN } from "./filter.ts";

/** What a list puts in front of a line: a bullet, a box, a number, a letter. One of them. */
const MARK = /^(?:[-*+>\u2022\u2023\u2043\u00b7\u25a0-\u25ff\u2610-\u2612\u2713-\u2717\u27a2\u27a4\u2013\u2014\p{Co}]|[\u00a7\u00d8](?=\t)|o(?=\t)|\[[ xX]?\]|\d{1,3}[.)](?!\d)|\(\d{1,3}\)|\d{1,3}(?=\t)|[A-Za-z]\)(?=\s)|[A-Za-z]\.(?=\t))\s*/u;
/** The bullet of a list that is a letter is no part of a name: as written, `o` and a tab before "Acme" would take the "to Acme" of a sentence. */
const LETTERED = /^[A-Za-z]\.?\t/;
const QUOTE = "\"'\x60\u00b4\u2018-\u201f\u2032\u2033\u00ab\u00bb\u2039\u203a\uff02\uff07";
const AROUND = new RegExp(`^[${QUOTE}\\s]+|[${QUOTE}\\s,;]+$`, "g");
const bare = (text: string): string => text.replace(AROUND, "");
const DOUBLE = "\"\u201c\u201d\u201e\u201f\u00ab\u00bb\uff02";
/** A line that is nothing but names in double quotes. */
const QUOTED = new RegExp(`^\\s*(?:[${DOUBLE}][^${DOUBLE}]+[${DOUBLE}]\\s*(?:[,;]\\s*)?)+$`);
const SEGMENT = new RegExp(`[${DOUBLE}]([^${DOUBLE}]+)[${DOUBLE}]`, "g");
const BETWEEN = new RegExp(`[,;|\\t]|(?<=[${DOUBLE}])\\s+(?=[${DOUBLE}])`);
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
    const name = bare(rest);
    if (name === "") continue; // a lone bullet or a pair of quotes
    const quoted = QUOTED.test(rest);
    const parts = (quoted ? [...rest.matchAll(SEGMENT)].map((m) => m[1] as string) : rest.split(BETWEEN)).map(bare).filter(quoted ? (p) => p !== "" : part);
    // a name in quotes is one name, and what stands between its commas is hidden too: `"Acme, Inc."` is written without the form as well
    const within = quoted ? parts.flatMap((p) => p.split(/[,;]/).map(bare).filter(part)) : [];
    for (const f of [...forms, ...forms.map(bare), ...parts, ...within]) if (f !== "" && !LETTERED.test(f)) hide.add(f);
    names.push(...(parts.length > 1 || (quoted && parts.length === 1) ? parts : [name]));
  }
  return { names, hide: [...hide] };
}
