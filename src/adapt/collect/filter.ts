// Replaces what looks like a secret or a personal detail BEFORE anything is stored. It knows shapes, not meaning; docs/adapt/USE.md says what it can not find.
// It leans towards taking away: a harmless number that is gone costs little. Nothing is ever put back, so no list of the real values exists.

export const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]|[\u{e0000}-\u{e0fff}]/gu;
/** Longer texts are not stored anyway; the limit keeps every rule below fast, whatever the text. */
export const LONGEST = 4000;

// The text is taken apart into letters and accents before it is searched (NFD), so the words below are as well.
const any = (words: string): string => `(?:${words.normalize("NFD").trim().split(/\s*\|\s*/).map((w) => w.replaceAll(" ", "[ _-]?")).join("|")})`;
/** Words for "password", in the languages of many people. */
const PASS = any("password | passwort | passwd | passphrase | passcode | pwd | pw | kennwort | losungswort | mot de passe | mdp | contraseña | clave | senha | palavra passe | parola d'ordine | parola | parolă | hasło | heslo | lozinka | лозинка | пароль | wachtwoord | lösenord | adgangskode | kodeord | passord | salasana | jelszó | şifre | κωδικός | mật khẩu | kata sandi | סיסמה | كلمة المرور | كلمة السر | पासवर्ड");
const WEAK = any("secret | token | api key | access key | private key | client key | signing key | encryption key | master key | deploy key | account key | license key | credentials? | creds | pin | otp | totp | mfa");
const WORD = `(?:${PASS}|${WEAK})`;
const CODE = any("one time | 2fa | mfa | otp | totp | verification | confirmation | security | access | login | door | gate | entry | alarm | unlock | safe | sms | zugangs | bestätigungs | sicherheits | tür") + String.raw`[-_ ]?(?:[\p{L}\p{M}]{1,12}[-_ ])?(?:code|pin|combination|kombination)s?`;
/** What a person or an office gives a number to. */
const PAPER = any("passport | reisepass | pass nr | personalausweis | ausweis | ssn | social security | sozialversicherung | steuer | tax | ni | national insurance | insurance | driver'?s? licen[cs]e | driving licen[cs]e | führerschein | dni | nie | nif | cpf | cnpj | curp | bsn | pesel | personnummer | codice fiscale | aadhaar | vat | ust id | patient | customer | kunden | member | membership | account | konto | iban | licen[cs]e | serial | mrn");
const LETTER = String.raw`[\p{L}\p{M}\p{N}_'-]`;
const VALUE = String.raw`("[^"\n]*"|'[^'\n]*'|\x60[^\x60\n]*\x60|[^\s"'\x60,;]+)`;
const IS = String.raw`(?:\s*(?::=|=>|=|:|\uff1a)|['\u2019]s(?=\s)|\s(?:is|was|are|were|ist|war|lautet|est|c['\u2019]est|es|era|jest|e\u0300|e\u0301|a\u0308r|to)(?=\s)\s?:?)\s*`;
/** "the token is missing" names no token. */
const NO_VALUE = new RegExp(String.raw`^["'\x60(]*(?:${"not|n't|no|wrong|missing|required|invalid|valid|empty|expired|null|undefined|none|true|false|too|still|in|on|off|the|a|an|for|from|being|never|always|now|correct|incorrect|optional|string|number|boolean|and|or|any|unknown|void|object|stored|loaded|saved|set|unset|reset|used|unused|sent|shown|hidden|visible|hashed|encrypted|rotated|read|written|kept|needed|generated|passed|checked|validated|logged|leaked|exposed|expected|deprecated|configurable|broken|gone|lost|old|new|same|different|long|short|shorter|longer|slow|fast|weak|strong|ok|fine|here|there|what|where|when|why|how|that|this|it|my|your|our|by|with|at|as|of|if|only|also|just|already|again|be|been|public|private|secure|nicht|falsch|leer|weg|kein|incorrecta|vide|faux".normalize("NFD")})["'\x60.!?)]*$`, "i");
/** Not a plain word: letters with digits, a capital inside, or a sign. */
const odd = (v: string): boolean => v.length >= 5 && ((/\d/.test(v) && /\p{L}/u.test(v)) || /\p{Ll}\p{Lu}/u.test(v) || /[!#$%^&*+?~]\S/.test(v)) && !/^(?:oauth2?|saml2?|auth0|fido2|webauthn|sha\d+|argon2\w*|[A-Z]{2,5}s)$/i.test(v);
const value = (_: string, v: string | undefined): boolean => !NO_VALUE.test(v as string);
const strange = (_: string, v: string | undefined): boolean => odd(v as string);
const HOLDS = "field|reset|form|page|check|input|manager|hash|hashes|hashing|policy|prompt|length|strength|toggle|validation|change|changes|mail|email|box|column|hint|label|case|test|tests|protection|protected|less|handling|rules|store|file|flow|storage|dialog|screen|feature|and|or|again|please|too|now|here|there|instead|first|icon|limit|count|type|error|errors|route|endpoint|module|logic|command|works|fails|bug|issue";
/** The rest of a path; a blank belongs to it if a folder with a blank in its name goes on after it. */
const REST = String.raw`(?:[^\s"'\x60<>|]|[ ](?=(?:[^\s\\/"'\x60<>|]{1,30} )?[^\s\\/"'\x60<>|]{1,30}[\\/]))*`;
const DATE = String.raw`(?:\d{1,4}[./-]\d{1,2}[./-]\d{1,4}|\d{1,2}(?:st|nd|rd|th|\.)?\s+\p{L}[\p{L}\p{M}]{2,9}\.?,?\s+\d{4}|\p{L}[\p{L}\p{M}]{2,9}\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})`;
const ID = String.raw`(?<![A-Za-z0-9])`;
/** Before and after the @ of an e-mail address. Long limits: taken apart, one Korean letter is three signs, and what is over the limit would stay. */
const LOCAL = String.raw`(?:[\p{L}\p{M}\p{N}._%+-]{1,200}['\u2019]){0,3}[\p{L}\p{M}\p{N}._%+-]{1,200}`;
const PART = String.raw`[\p{L}\p{M}\p{N}-]{1,200}`;

/** Small words that can stand before a value, and also begin a plain sentence: "is now ...", "is still ...". */
const FILLER = new RegExp(String.raw`^(?:${any("now | still | just | also | already | again | always | only | here | there | actually | probably | currently | basically | simply | really | literally | apparently | temporarily | jetzt | gerade | halt | übrigens | ahora | actualmente | maintenant | toujours | adesso | agora | nu | teraz | сейчас")})[.!?)]*$`, "i");
/** One of our own labels: what stood there is gone, and it is no word of the person's. */
const LABEL = /\[\[[A-Z]+_\d+\]\]/;
const LABELS = new RegExp(LABEL, "g");
/** Looks like a password even far from its telling word: letters with digits, or with a sign. Not a version or a file. */
const strong = (v: string): boolean => {
  const t = v.replace(/[.!?)\]}:]+$/, "");
  return !LABEL.test(v) && /\p{L}/u.test(t) && ((t.length >= 7 && /\d/.test(t) && !/^v?\d+\.\d|\.[a-z]{1,5}\d?$/i.test(t)) || (t.length >= 5 && /[!#$%^&*]/.test(t)));
};
const digits = (v: string): number => (LABEL.test(v) ? 0 : v.replace(/\D/g, "").length);

/** A name and its password as one value, also in quotes with a blank inside. */
const pair = (sign: string): string => String.raw`("[^"\n${sign}]*${sign}[^"\n]+"|'[^'\n${sign}]*${sign}[^'\n]+'|[^\s${sign}"']{1,64}${sign}[^\s"'\x60]+)`;
interface Word { readonly v: string; readonly from: number; readonly to: number }
/** The words from `at` to the end of the sentence, the line or the command. */
function clause(text: string, at: number): Word[] {
  const next = new RegExp(VALUE, "g");
  next.lastIndex = at;
  const words: Word[] = [];
  for (let m = next.exec(text); m !== null && words.length < 60; m = next.exec(text)) {
    const before = words.at(-1);
    if (/^(?:\||\|\||&&)$/.test(m[0]) || (before !== undefined && text.slice(before.to, m.index).includes("\n"))) break;
    words.push({ v: m[0], from: m.index, to: m.index + m[0].length });
    if (/[.!?\u3002\uff01\uff1f]$/.test(m[0])) break;
  }
  return words;
}
/** What hangs on a password with no blank between, as in `Ot;ter`. Not the next `name=value` of a list. */
const GLUED = /^(?:[,;'"\x60](?![\w.-]{0,40}[=:])[^\s,;'"\x60)\]}>]+)+/;
/** From where to where is taken away, or null. `spaced`: a blank stood before the first word. */
type Span = (text: string, at: number, spaced: boolean) => readonly [number, number] | null;
/** "49 32": the groups of digits that follow belong to it. */
const grouped = (text: string, words: readonly Word[], end: number): number => {
  for (const w of words) if (w.from >= end && /^\d{1,8}[.!?#*]?$/.test(w.v) && /^[ -]*$/.test(text.slice(end, w.from))) end = w.to;
  return end;
};
const through = (words: readonly Word[], is: (v: string) => boolean): readonly [number, number] | null => {
  const found = words.filter((w) => is(w.v));
  return found.length === 0 ? null : [(found[0] as Word).from, (found.at(-1) as Word).to];
};
/**
 * The value after a telling word and "is". Which word it is can not be known: a small word of any language can stand before it. So a word that looks like a password is taken; with a
 * plain word the whole rest of the sentence goes, so that the real value never stays beside a label; and after a word that is no value, only what looks like a password.
 */
const told: Span = (text, at, spaced) => {
  const words = clause(text, at);
  const [first] = words;
  if (first === undefined) return null;
  const whole = (found: readonly [number, number] | null): readonly [number, number] | null => (found === null ? null : [found[0], found[1] + (GLUED.exec(text.slice(found[1]))?.[0].length ?? 0)]);
  // `name=value`, and a value in quotes, say themselves where they end
  if (/^["'\x60]/.test(first.v)) return NO_VALUE.test(first.v) ? through(words.slice(1), strong) : [first.from, first.to];
  if (!spaced) return NO_VALUE.test(first.v) ? through(words.slice(1), strong) : whole([first.from, first.to]);
  let i = 0;
  while (FILLER.test(words[i]?.v ?? "")) i++;
  const w = words[i];
  if (w !== undefined && !NO_VALUE.test(w.v) && !LABEL.test(w.v)) {
    // no small word has a digit or an underscore in it: then this is the value, or the name that stands in its place
    if (odd(w.v) || /[\d_]|^["'\x60]/.test(w.v)) {
      const found = whole(through(words.slice(i), (v) => v === w.v || strong(v))) as readonly [number, number];
      return [found[0], /^\d+$/.test(w.v) ? grouped(text, words, found[1]) : found[1]];
    }
    // after "now" or "still" a plain word counts only where the sentence ends soon
    if (i === 0 || words.length - i <= 2) return [w.from, (words.at(-1) as Word).to];
  }
  return whole(through(words, strong));
};
/** Far from the telling word, only what looks like a password. */
const faraway: Span = (text, at) => through(clause(text, at), strong);
/** A code is digits: the word at once if it has some, and every later one that has three. */
const code: Span = (text, at) => {
  const words = clause(text, at);
  const first = words[0]?.v;
  const found = through(words, (v) => (v === first && !LABEL.test(v) && /^\S{0,30}\d/.test(v)) || digits(v) >= 3);
  return found === null ? null : [found[0], grouped(text, words, found[1])];
};

type Rule = readonly [label: string, find: RegExp, only?: ((match: string, group: string | undefined) => boolean) | null, span?: Span];
/** The first group is what is taken away; without a group, all of it. With a span, the match ends before the value and the span says what goes. */
export const RULES: Rule[] = [
  ["KEY", /-----BEGIN [^\n]{0,60}PRIVATE KEY[^]*?(?:-----END [^\n]{0,60}-----|$)/g],
  ["KEY", /\bssh-(?:rsa|ed25519|dss) [A-Za-z0-9+/=]{20,}/g],
  // addresses: with a login or a token in them, or that lead into somebody's storage
  ["LOGIN", /(?<=:\/\/)[^\s/@"']{0,200}:[^\s"']{1,200}(?=@[\p{L}\p{N}_[])/gu],
  ["LOGIN", /(?<=:\/\/)(?!git@)[^\s/@"':]{1,200}(?=@)/g],
  ["ADDRESS", /(?<![\p{L}\p{M}\p{N}_.])[\p{L}\p{M}\p{N}_.+-]{1,200}@[\p{L}\p{M}\p{N}_.-]{1,200}:(?!\/\/)[^\s"'`]+/gu],
  ["ADDRESS", /\b(?:s3|s3a|gs|abfss?|wasbs?):\/\/[^\s"'`]+/g],
  ["TOKEN", /[?&#;][\w-]{0,40}(?:token|key|sig|signature|secret|pass|passwd|password|pwd|auth|code|session|sid|jwt|otp|invite)=([^\s&#"'`]+)/gi],
  ["TOKEN", /(?<=:\/\/[^\s"'`]{1,150}\/(?:invites?|join|reset|share|shared|verify|confirm|activate|magic|unsubscribe|webhooks?|services|hooks)\/)[^\s"'`?#]+/gi, (m) => /\d/.test(m)],
  ["TOKEN", /\b(?:cookie|session|sess|sid|auth)\w{0,10}=([^\s;&"'`]{6,})/gi, (_, v) => /\d/.test(v as string)],
  ["KEY", new RegExp(`${ID}(?:sk-|[sr]k_(?:live|test)_|whsec_|gh[pousr]_|github_pat_|glpat-|xox[abeprs]-|xapp-|npm_|pypi-|hf_|ya29\\.|AIza|SG\\.|shp[a-z]{2}_|dop_v1_|lin_api_|figd_|sq0[a-z]{3}-|key-|AGE-SECRET-KEY-)[A-Za-z0-9_.\\-]{10,}`, "g")],
  ["KEY", /\b(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{12,}/g],
  ["KEY", /\beyJ[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]*){0,4}/g],
  ["KEY", /(?<=\b(?:bearer|basic) )[A-Za-z0-9._~+/=-]{8,}/gi, (m) => !/^(?:auth\w*|functions?|functionality|settings|elements?|structure|javascript|typescript|security|validation|operations?)[.]?$/i.test(m)],
  // on a command line
  ["PASSWORD", /\b(?:mysql\w*|mariadb\w*|sshpass|docker login|podman login)\b[^\n]*?\s-p\s?("[^"\n]+"|'[^'\n]+'|[^\s"'`-][^\s"'`]*)/gi],
  ["PASSWORD", new RegExp(String.raw`\b(?:curl|wget|http)\b[^\n]*?\s(?:-u|--user)[ =]${pair(":")}`, "gi")],
  ["PASSWORD", /\b(?:zip|unzip|sqlcmd|bcp|mosquitto\w*)\b[^\n|;&]*?\s-P\s?("[^"\n]+"|'[^'\n]+'|[^\s"'`-][^\s"'`]*)/g, (_, v) => !/^(?:is|option|flag)$/.test(v as string)],
  ["PASSWORD", /\b7za?\b[^\n|;&]*?\s-p("[^"\n]+"|'[^'\n]+'|[^\s"'`]+)/g],
  ["PASSWORD", /\bredis-cli\b[^\n|;&]*?\s(?:-a|--pass)\s+("[^"\n]+"|'[^'\n]+'|[^\s"'`-][^\s"'`]*)/g],
  ["PASSWORD", /\bldap[a-z]+\b[^\n|;&]*?\s-w\s*("[^"\n]+"|'[^'\n]+'|[^\s"'`-][^\s"'`]*)/g],
  ["PASSWORD", new RegExp(String.raw`\b(?:smbclient|smbget|smbmount|rpcclient|net rpc)\b[^\n|;&]*?\s(?:-U|--user)[ =]?${pair("%")}`, "g")],
  ["PASSWORD", /\becho\s+(?:-n\s+)?("[^"\n]+"|'[^'\n]+'|[^\s"'`|$-][^\s"'`|]*)(?=\s*\|[^\n|]{0,80}?(?:\bsudo\s+(?:-\w+\s+)*-S\b|--password-stdin\b|\bpasswd\s+--stdin\b))/g],
  ["PASSWORD", /\s-pass(?:in|out)?\s+pass:([^\s"'`]+)/g],
  ["PASSWORD", /\bnet\s+use\s+(?:[A-Za-z*]:\s+)?\\\\[^\s"']+\s+("[^"\n]+"|[^\s"'`/*][^\s"'`]*)/gi],
  ["PASSWORD", new RegExp(String.raw`\bhttps?\b[^\n|;&]*?\s(?:-a|--auth)[ =]${pair(":")}`, "g")],
  // in a tag, a table, behind an arrow
  ["PASSWORD", new RegExp(String.raw`<[\w.:-]{0,40}(?:password|passwd|passwort|pwd|secret|token|api_?-?key)[\w.:-]{0,20}(?:\s[^<>]{0,120})?(?<!\/)>([^<\n]{1,200})(?=<\/)`, "gi"), value],
  ["PASSWORD", new RegExp(String.raw`\|[ \t*\x60]*${WORD}s?[ \t*\x60]*\|[ \t*\x60]*([^\s|*\x60]+)(?=[ \t*\x60]*\|)`, "giu"), (_, v) => odd(v as string) || digits(v as string) >= 3],
  ["PASSWORD", new RegExp(String.raw`(?<![\p{L}\p{M}])${WORD}s?${LETTER}{0,20}?\s*(?:->|\u2192|\u27f6)\s*${VALUE}`, "giu"), (_, v) => odd(v as string) || digits(v as string) >= 4],
  // beside a telling word: "the password for the server is ...", "PGPASSWORD=...", "pw ... for the zip"
  ["PASSWORD", new RegExp(String.raw`(?<![\p{L}\p{M}])${WORD}s?${LETTER}{0,20}?["']?(?:\s*\([^()\n]{0,40}\))?(?:\s+${LETTER}{1,20}){0,6}?${IS}`, "giu"), null, told],
  ["PASSWORD", new RegExp(String.raw`(?<![\p{L}\p{M}])${WORD}s?(?:\s+${LETTER}{1,20}){7,25}?${IS}`, "giu"), null, faraway],
  ["PASSWORD", new RegExp(String.raw`[\w-]{0,40}(?:password|passwd|passphrase|pwd|pass|secret|token|api_?key)[\w-]{0,20}["']?(?:\s*[=:]\s*|\s+to\s+)`, "gi"), null, told],
  ["PASSWORD", new RegExp(String.raw`(?<![\p{L}\p{M}])pass${IS}`, "giu"), null, told],
  ["PASSWORD", new RegExp(String.raw`(?<![\p{L}\p{M}])pass\s+${VALUE}`, "giu"), strange],
  ["PASSWORD", new RegExp(String.raw`(?<!\S)[^\s"'\x60]{5,100}(?=\s+(?:as|als|como|comme)\s+(?:\p{L}{1,4}\s+)?${PASS})`, "giu"), (m) => odd(m)],
  ["PASSWORD", new RegExp(String.raw`(?:密码|密碼|口令|パスワード|비밀번호|รหัสผ่าน)`.normalize("NFD") + String.raw`\s*(?:是|为|為|は|:|=|\uff1a)?\s*([!-~]+(?:[ \t]+[!-~]+){0,8})`, "gu"), (_, v) => (v as string).length >= 4 && !(v as string).startsWith("[[")],
  ["PASSWORD", new RegExp(String.raw`(?<![\p{L}\p{M}])${WORD}s?\s+(?=\S{0,100}\d)${VALUE}`, "giu")],
  ["PASSWORD", new RegExp(String.raw`(?<![\p{L}\p{M}])${PASS}s?\s+(?:from\s+|with\s+)?${VALUE}`, "giu"), (_, v) => /^["'\x60]/.test(v as string) || odd(v as string)],
  ["PASSWORD", new RegExp(String.raw`(?<![\p{L}\p{M}])${PASS}\s+(?!(?:${HOLDS})\b)([a-z]{5,})(?=\s*(?:$|[.!\n]|for the\b))`, "giu"), value],
  ["CODE", new RegExp(String.raw`(?<![\p{L}\p{M}])(?:${CODE}|pins?|otp|totp)(?:\s+${LETTER}{1,20}){0,4}?${IS}`, "giu"), null, code],
  ["CODE", new RegExp(String.raw`(?<![\p{L}\p{M}])${CODE}\s+(?=\S{0,30}\d)${VALUE}`, "giu")],
  ["CODE", /\b(?:recovery|seed|backup|mnemonic|passphrase)(?:\s+(?:words?|phrase|codes?|keys?))?\s*(?::|=|\bis\b|\bare\b)\s*([^\n.]{3,})/gi, value],
  ["PASSWORD", new RegExp(String.raw`\b(?:log(?:ged|ging)?[ -]?in|login|credentials?|creds|user(?:name)?|account)\b\s*(?:is|are|as|:|=)?\s*[^\s:/]{1,40}\s*[/: ]\s*${VALUE}`, "gi"), strange],
  ["PASSWORD", new RegExp(String.raw`\b(?:admin|root|guest|test|sa|postgres|demo|user)\s?[/:]\s?${VALUE}`, "gi"), strange],
  ["PASSWORD", new RegExp(String.raw`\b(?:log(?:ged|ging)?[ -]?in|sign(?:ed)?[ -]?in)\s+(?:as\s+\S+\s+)?(?:with|using)\s+${VALUE}`, "gi"), strange],
  // in every alphabet, with its accents and vowel signs
  ["EMAIL", new RegExp(String.raw`${LOCAL}(?:@|\uff20|\s?[[(]at[\])]\s?)${PART}(?:\.${PART})+`, "gu")],
  ["EMAIL", new RegExp(String.raw`${LOCAL}\s+at\s+${PART}(?:\s+(?:dot|punkt|punto|point)\s+${PART})+`, "giu")],
  // the whole path below a home folder: names of clients and projects stand in it as well
  ["PATH", new RegExp(String.raw`(?:file:\/\/|(?<![\w./]))\/(?:[\w.-]{1,30}\/){0,2}(?:homes?|Users|Documents and Settings)\/(?:[^\/\n"'<>|:*?]{1,60}\/)?${REST}`, "g")],
  ["PATH", new RegExp(String.raw`(?:file:\/{2,3})?(?<![A-Za-z])[A-Za-z]:[\\/]{1,2}(?!(?:Program Files|ProgramData|Windows|te?mp)\b)[^\s"'\x60<>|]${REST}`, "gi")],
  ["PATH", new RegExp(String.raw`\\\\[^\\\s"'\x60]{1,60}\\${REST}`, "g")],
  ["PATH", new RegExp(String.raw`(?<![\w~/.])~[\p{Script=Latin}_][\p{L}\p{M}\p{N}_.-]*(?:[\\/]${REST})?|(?<![\w~/.])~[\\/]${REST}`, "giu")],
  // a home folder reached from a folder beside it
  ["PATH", new RegExp(String.raw`(?:(?:\.\.[\\/]){2,}home|(?:\.\.[\\/])+Users)[\\/]${REST}`, "g")],
  ["PATH", new RegExp(String.raw`(?:\$\{?(?:env:)?(?:HOME|USERPROFILE|APPDATA|LOCALAPPDATA|OneDrive)\}?|%(?:HOME|HOMEPATH|USERPROFILE|APPDATA|LOCALAPPDATA|OneDrive)%)[\\/]${REST}`, "gi")],
  ["PATH", /\/root(?:\/[^\s"'`<>|]*|\b)/g],
  // numbers of accounts, cards and people: by their check digits, or beside a telling word
  ["IBAN", /(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){2,7}(?:[ -]?[A-Z0-9]{1,3})?(?![A-Za-z0-9])/g, (m) => mod97(m)],
  ["CARD", /(?<![\d.])[2-6]\d{3}(?:[ -]?\d){9,15}(?!\d)/g, (m) => luhn(m)],
  ["NUMBER", /(?<![A-Za-z0-9])(?:[XYZ]\d{7}|\d{8})-?[A-Z](?![A-Za-z0-9])/g, (m) => spanish(m)],
  ["NUMBER", /(?<![A-Za-z0-9])(?:[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]|[A-Z]{2} ?(?:\d{2} ?){3}[A-D]|[A-Z]{2}U?\d{8,12})(?![A-Za-z0-9])/g],
  ["NUMBER", new RegExp(String.raw`(?<![\p{L}\p{M}])${PAPER}(?:[-_ ]?(?:numbers?|nummer|nr|no|id|key|is|ist|es|it|\.|:|=|#)){0,4}\s*(?=[^\s,;]{0,30}\d)([^\s"'\x60,;]{5,})`, "giu")],
  ["DATE", new RegExp(String.raw`\b(?:born|birthday|birth ?date|date of birth|dob|geboren|geburtstag|geburtsdatum|nacid[oa]|cumplean\S+|ne\u0301e?)(?:[ :]+(?:is|was|ist|on|am|in|the|den|le|el)){0,3}[ :]+(${DATE})`, "giu")],
  ["PLACE", /(?<![\w.])[-+]?\d{1,3}\.\d{4,}\s?\u00b0?\s?[NS]?\s?[,;/ ]\s?[-+]?\d{1,3}\.\d{4,}(?:\s?\u00b0?\s?[EW]\b)?/g],
  ["PLACE", /\d{1,3}\u00b0\s?\d{1,2}['\u2032]\s?[\d.]{1,8}["\u2033]?\s?[NSEWO]\b/g],
  ["NETWORK", /(?<![\w:])(?:(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}|(?=[^\s]{0,40}\d)(?:[0-9a-f]{1,4}:){2,7}(?::?[0-9a-f]{1,4}){1,6})(?![\w:])/gi, (m) => m.includes("::") || m.split(/[:-]/).length > 4],
  ["NETWORK", /(?<![\w.])(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))(?:\.\d{1,3}){2}(?![\w]|\.\d)/g],
  ["PHONE", /(?<![\w.])(?:\+|00)\d(?:[\s().\/-]{0,3}\d){6,14}(?!\d)/g],
  ["NUMBER", /(?<![\w.])\(?\d(?:[\s().\/-]{0,3}\d){7,18}(?![\w])/g, (m) => !/^(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}(?:[ T.]\d{0,2})?|\d{1,2}[/.]\d{1,2}[/.]\d{4})$/.test(m)],
  // letters and digits mixed, too long for a word: keys of unknown make, but also ids and hashes
  ["KEY", /(?<![\w+=-])[\w+=-]{20,}/g, (m) => /\d/.test(m) && /[A-Za-z]/.test(m) && !m.split(/[_-]/).every((p) => /^(?:[A-Za-z]*|\d{1,4}|20\d{6}|[A-Za-z]{2,}\d{1,2})$/.test(p))],
  ["KEY", /(?<![\w+=/.-])[A-Za-z0-9]{10,19}(?![\w+=/-])/g, (m) => /[a-z]/.test(m) && /[A-Z]/.test(m) && /\d[A-Za-z]+\d/.test(m)],
  ["KEY", /(?<![\w-])(?=[A-Z0-9-]*\d)[A-Z0-9]{4,6}(?:-[A-Z0-9]{4,6}){2,}(?![\w-])/g, (m) => /[A-Z]/.test(m)],
  ["KEY", /(?<!\w)[A-Z2-7]{16,}(?!\w)/g, (m) => /\d/.test(m)],
];

/** The letter of a Spanish identity number follows from its digits. */
const spanish = (m: string): boolean => "TRWAGMYFPDXBNJZSQVHLCKE"[Number(m.replace(/^[XYZ]/, (c) => String("XYZ".indexOf(c))).replace(/\D/g, "")) % 23] === m.at(-1);
function mod97(m: string): boolean {
  const t = m.replace(/[ -]/g, "");
  let rest = 0;
  for (const c of `${t.slice(4)}${t.slice(0, 4)}`) rest = Number(`${rest}${parseInt(c, 36)}`) % 97;
  return rest === 1;
}
function luhn(text: string): boolean {
  const digits = text.replace(/\D/g, "");
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    const d = Number(digits[digits.length - 1 - i]) * (i % 2 === 1 ? 2 : 1);
    sum += d > 9 ? d - 9 : d;
  }
  return digits.length >= 13 && sum % 10 === 0;
}

/** Writings without blanks between words: Chinese, Japanese, Thai. The three signs at the end are used in Japanese only, but Unicode counts them to no writing. */
const DENSE = String.raw`[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}\u30fc\u3099\u309a]`;
/** A person types one sign, Word or a phone writes another: every apostrophe is one, and so is every quote. */
const ALIKE = ["'\u2018\u2019\u02bc\u00b4\u2032\uff07\x60", '"\u201c\u201d\u201e\u201f\u00ab\u00bb\u2033\uff02'];
/** A blank, or anything else that joins the words of a name. */
const JOIN = String.raw`[\s_.\p{Pd}-]`;
const JOINS = new RegExp(`${JOIN}+`, "gu");
/** A text or a name with all taken out in which the two may differ. A name whose bare letters are not in those of a text can not be in it: so thousands of names cost little. */
const squashed = (text: string): string =>
  ALIKE.reduce((t, a) => t.replace(new RegExp(`[${a}]`, "g"), a[0] as string), text.normalize("NFD").replace(/\p{M}/gu, "").replace(JOINS, "")).toLowerCase().toUpperCase().toLowerCase().replaceAll("\u03c2", "\u03c3");
interface Name { readonly plain: string; readonly key: string; rule?: Rule }
const namesOf = new WeakMap<readonly string[], Name[]>();
/**
 * The person's own list, whatever the case, the accents and what joins the words of a name. It is found anywhere in a word; one of three letters or fewer only with no letter beside it, or "Ed" would take
 * every "edit". The number or bullet of a list and the quotes around a name do not make a short one long. Only the rules for names that can be in this text are made.
 */
function listed(names: readonly string[], text: string): Rule[] {
  let all = namesOf.get(names);
  if (all === undefined) {
    const plain = names.map((n) => n.normalize("NFD").replace(/\p{M}/gu, "").replace(JOINS, " ").trim()).filter((n) => n !== "");
    all = [...new Set(plain)].sort((a, b) => b.length - a.length).map((n) => ({ plain: n, key: squashed(n) }));
    namesOf.set(names, all);
  }
  const has = all.length === 0 ? "" : squashed(text);
  return all.filter((n) => has.includes(n.key)).map((n) => (n.rule ??= ruleOf(n.plain)));
}
function ruleOf(n: string): Rule {
  const find = [...n].map((c) => {
    if (c === " ") return `${JOIN}*`;
    const alike = ALIKE.find((a) => a.includes(c));
    return alike === undefined ? `${c.replace(/[\\^$*+?()[\]{}|/]/g, "\\$&")}\\p{M}*` : `[${alike}]`;
  }).join("");
  const letter = `(?!${DENSE})[\\p{L}\\p{M}]`;
  const core = n.replace(/^[^\p{L}]+|["'\s,;]+$/gu, "") || n;
  return ["LISTED", new RegExp(core.length > 3 || new RegExp(DENSE, "u").test(n) ? find : `(?<!${letter})${find}(?!${letter})`, "giu")];
}

export interface Filtered { readonly text: string; readonly count: number; /** How many characters were taken away. */ readonly taken: number }

/** Nothing but our own labels, and signs between them. */
const DONE = /^(?:\[\[[A-Z]+_\d+\]\]|[^\p{L}\p{N}])*$/u;
/** Where a word ends: at a blank, or at a full-width stop, comma, colon or bracket. */
const END = /[\s\u3001\u3002\u3008-\u3011\u3014-\u301b\uff01\uff08\uff09\uff0c\uff1a\uff1b\uff1f]/;
const OUTER = new RegExp(DENSE, "u");
/** What may stay between a label and the end of its word: a sign or two, as in `acme),`. Not the brackets of a label. */
const stays = (rest: string): boolean => rest.length < 3 && !/[\p{L}\p{M}\p{N}]|\[\[|\]\]/u.test(rest);

/** A range of the text that a rule wants taken away. */
interface Mark { from: number; to: number; label: string; rank: number }
/** Every rule reads the same text, so what one finds hides nothing from another. */
function marks(text: string, rules: readonly Rule[]): Mark[] {
  const found: Mark[] = [];
  rules.forEach(([label, find, only, span], rank) => {
    const mark = (from: number, to: number): void => void found.push({ from, to, label, rank });
    let done = 0;
    for (const m of text.matchAll(find)) {
      const end = m.index + m[0].length;
      if (span === undefined) {
        const value = m[1] ?? m[0];
        if (!DONE.test(value) && only?.(m[0], m[1]) !== false) mark(end - value.length, end);
        continue;
      }
      const at = end < done ? null : span(text, end, /\s$/.test(m[0]));
      if (at === null || at[0] < done || DONE.test(text.slice(...at))) continue;
      mark(...at);
      done = at[1];
    }
  });
  return found;
}
/** The one rule for what goes: the whole word around what was found. At its two ends stay a sign or two, and letters of a writing without blanks, where the sentence goes on in the same "word". */
function widen(text: string, m: Mark): void {
  let { from, to } = m;
  while (from > 0 && !END.test(text[from - 1] as string)) from--;
  while (to < text.length && !END.test(text[to] as string)) to++;
  while (from < m.from && OUTER.test(text[from] as string)) from++;
  while (to > m.to && OUTER.test(text[to - 1] as string)) to--;
  if (!stays(text.slice(from, m.from))) m.from = from;
  if (!stays(text.slice(m.to, to))) m.to = to;
}
/** Ranges that overlap become one, under the label of the earliest rule among them. */
function joined(all: readonly Mark[]): Mark[] {
  const out: Mark[] = [];
  for (const m of [...all].sort((a, b) => a.from - b.from)) {
    const last = out.at(-1);
    if (last === undefined || m.from >= last.to) out.push({ ...m });
    else {
      last.to = Math.max(last.to, m.to);
      if (m.rank < last.rank) [last.label, last.rank] = [m.label, m.rank];
    }
  }
  return out;
}

/**
 * Labels are numbered inside one text: the same value gets the same label there. What only shows after a round of hiding is hidden in the next one; each takes letters away, so there is an end.
 * `name`: the name of a model or a tool, in which a number is no telephone.
 */
export function filter(input: string, names: readonly string[] = [], name = false): Filtered {
  if (input.length > LONGEST) throw new Error("text too long for the filter");
  const seen = new Map<string, string>();
  const numbers = new Map<string, number>();
  let count = 0;
  let taken = 0;
  let text = input.replace(HIDDEN, "").normalize("NFD");
  const rules = [...listed(names, text), ...RULES.filter(([label]) => !name || label !== "NUMBER")];
  for (let round = 1; ; round++) {
    const found = marks(text, rules);
    for (const m of found) widen(text, m);
    const ranges = joined(found).filter((m) => !DONE.test(text.slice(m.from, m.to)));
    if (ranges.length === 0) return { text: text.normalize("NFC"), count, taken };
    if (round > 9) ranges.splice(1, Infinity, { ...(ranges[0] as Mark), to: text.length }), ranges.shift(); // no prompt needs more than three; a text made to need hundreds would take seconds
    let out = "";
    let done = 0;
    for (const m of ranges) {
      const value = text.slice(m.from, m.to);
      let put = seen.get(value);
      if (put === undefined) {
        numbers.set(m.label, (numbers.get(m.label) ?? 0) + 1);
        seen.set(value, (put = `[[${m.label}_${numbers.get(m.label)}]]`));
      }
      count++;
      taken += value.replace(LABELS, "").length;
      out += text.slice(done, m.from) + put;
      done = m.to;
    }
    text = out + text.slice(done);
  }
}
