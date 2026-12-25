// Replaces what looks like a secret or a personal detail BEFORE anything is stored. It knows shapes, not meaning; docs/adapt/USE.md says what it can not find.
// It leans towards taking away: a harmless number that is gone costs little. Nothing is ever put back, so no list of the real values exists.

const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]|[\u{e0000}-\u{e0fff}]/gu;
/** Longer texts are not stored anyway; the limit keeps every rule below fast, whatever the text. */
export const LONGEST = 4000;

const WORD = String.raw`(?:pass(?:word|wort|wd|phrase|code)?|kennwort|contrase\u00f1a|mot de passe|pwd|secret|token|api[-_ ]?key|access[-_ ]?key|private[-_ ]?key|client[-_ ]?key|credentials?|pin)`;
const VALUE = String.raw`("[^"\n]*"|'[^'\n]*'|\x60[^\x60\n]*\x60|[^\s"'\x60,;]+)`;
/** "the token is missing" names no token. */
const NO_VALUE = /^["'`]?(?:not|n't|no|wrong|missing|required|invalid|valid|empty|expired|null|undefined|none|true|false|too|still|in|on|the|a|an|for|from|being|never|always|now|correct|incorrect|optional|string|number|boolean|and|or)["'`.!?)]*$/i;
const ID = String.raw`(?<![A-Za-z0-9])`;

type Rule = readonly [label: string, find: RegExp, only?: (match: string, group: string | undefined) => boolean];
const RULES: readonly Rule[] = [
  ["KEY", /-----BEGIN [^\n]{0,60}PRIVATE KEY[^]*?(?:-----END [^\n]{0,60}-----|$)/g],
  ["KEY", /\bssh-(?:rsa|ed25519|dss) [A-Za-z0-9+/=]{20,}/g],
  ["LOGIN", /(?<=:\/\/)[^\s/@"']{1,200}:[^\s/@"']{1,200}(?=@)/g],
  ["KEY", new RegExp(`${ID}(?:sk-|[sr]k_(?:live|test)_|whsec_|gh[pousr]_|github_pat_|glpat-|xox[abeprs]-|xapp-|npm_|pypi-|hf_|ya29\\.|AIza|SG\\.|shp[a-z]{2}_|dop_v1_|lin_api_|figd_|sq0[a-z]{3}-|key-|AGE-SECRET-KEY-)[A-Za-z0-9_.\\-]{10,}`, "g")],
  ["KEY", /\b(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{12,}/g],
  ["KEY", /\beyJ[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]*){0,4}/g],
  ["KEY", /(?<=\b(?:bearer|basic) )[A-Za-z0-9._~+/=-]{8,}/gi],
  ["PASSWORD", new RegExp(String.raw`(?<![A-Za-z])${WORD}s?(?:[\w-]{0,20})["']?(?:\s+\w{1,20}){0,4}?\s*(?::=|=>|=|:|\s(?:is|was|are|ist|lautet|to)\s(?::\s?)?)\s*${VALUE}`, "gi"), (_, v) => !NO_VALUE.test(v as string)],
  ["PASSWORD", new RegExp(String.raw`(?<![A-Za-z])${WORD}\s+(?=\S{0,100}\d)${VALUE}`, "gi")],
  ["EMAIL", /[\p{L}\p{N}._%+-]{1,64}(?:@|\s?[[(]at[\])]\s?)[\p{L}\p{N}-]{1,63}(?:\.[\p{L}\p{N}-]{1,63})+/gu],
  // the whole path below a home folder: names of clients and projects stand in it as well
  ["PATH", /(?:\/mnt\/[a-z]|\b[A-Za-z]:|\\\\[^\\\s]{1,60}\\[^\\\s]{1,60})?[\\/]{1,2}(?:home|Users|Documents and Settings)[\\/]{1,2}(?:[^\\/\n"'<>|:*?]{1,60}[\\/])?[^\s"'`<>|]*/gi],
  ["PATH", /\/root(?:\/[^\s"'`<>|]*|\b)/g],
  ["CARD", /(?<![\d.])[2-6]\d{3}(?:[ -]?\d){9,15}(?!\d)/g, (m) => luhn(m)],
  ["PHONE", /(?<![\w.])(?:\+|00)\d(?:[\s().\/-]{0,3}\d){6,14}(?!\d)/g],
  ["NUMBER", /(?<![\w.])\(?\d(?:[\s().\/-]{0,3}\d){7,18}(?![\w])/g, (m) => !/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}(?:[ T.]\d{0,2})?$/.test(m)],
  // letters and digits mixed, too long for a word: keys of unknown make, but also ids and hashes
  ["KEY", /(?<![\w+=-])[\w+=-]{20,}/g, (m) => /\d/.test(m) && /[A-Za-z]/.test(m) && !m.split(/[_-]/).every((p) => /^(?:[A-Za-z]*|\d{1,4}|[A-Za-z]{2,}\d{1,2})$/.test(p))],
];

function luhn(text: string): boolean {
  const digits = text.replace(/\D/g, "");
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    const d = Number(digits[digits.length - 1 - i]) * (i % 2 === 1 ? 2 : 1);
    sum += d > 9 ? d - 9 : d;
  }
  return digits.length >= 13 && sum % 10 === 0;
}

/** Whole words of the person's own list, whatever the case and the accents. */
const listed = (names: readonly string[]): Rule[] =>
  names.map((n) => n.normalize("NFD").replace(/\p{M}/gu, "").trim()).filter((n) => n !== "").sort((a, b) => b.length - a.length)
    .map((n) => ["LISTED", new RegExp(`(?<![\\p{L}\\p{N}])${[...n].map((c) => (/\s/.test(c) ? "\\s+" : `${c.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&")}\\p{M}*`)).join("")}(?![\\p{L}\\p{N}])`, "giu")]);

export interface Filtered { readonly text: string; readonly count: number; /** How many characters were taken away. */ readonly taken: number }

/** Labels are numbered inside one text: the same value gets the same label there. Throws if it can not vouch for the result; then nothing may be stored. */
export function filter(input: string, names: readonly string[] = []): Filtered {
  if (input.length > LONGEST) throw new Error("text too long for the filter");
  const rules = [...listed(names), ...RULES];
  const seen = new Map<string, string>();
  const numbers = new Map<string, number>();
  let count = 0;
  let taken = 0;
  const pass = (text: string): string => {
    for (const [label, find, only] of rules)
      text = text.replace(find, (match: string, ...rest: unknown[]) => {
        const group = typeof rest[0] === "string" ? rest[0] : undefined;
        const value = group ?? match;
        if (value.includes("[[") || only?.(match, group) === false) return match;
        let name = seen.get(value);
        if (name === undefined) {
          numbers.set(label, (numbers.get(label) ?? 0) + 1);
          seen.set(value, (name = `[[${label}_${numbers.get(label)}]]`));
        }
        count++;
        taken += value.length;
        return match.slice(0, match.length - value.length) + name;
      });
    return text;
  };
  const text = pass(input.replace(HIDDEN, "").normalize("NFD")).normalize("NFC");
  const before = count;
  pass(text.normalize("NFD"));
  if (count !== before) throw new Error("the filter still finds something in its own result");
  return { text, count, taken };
}
