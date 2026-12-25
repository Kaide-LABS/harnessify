// Replaces what looks like a secret or a personal detail BEFORE anything is stored. It knows shapes, not meaning; docs/adapt/USE.md says what it can not find.
// It leans towards taking away: a harmless number that is gone costs little. Nothing is ever put back, so no list of the real values exists.

const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]|[\u{e0000}-\u{e0fff}]/gu;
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

type Rule = readonly [label: string, find: RegExp, only?: (match: string, group: string | undefined) => boolean];
/** The first group is what is taken away; without a group, all of it. */
const RULES: readonly Rule[] = [
  ["KEY", /-----BEGIN [^\n]{0,60}PRIVATE KEY[^]*?(?:-----END [^\n]{0,60}-----|$)/g],
  ["KEY", /\bssh-(?:rsa|ed25519|dss) [A-Za-z0-9+/=]{20,}/g],
  // addresses: with a login or a token in them, or that lead into somebody's storage
  ["LOGIN", /(?<=:\/\/)[^\s/@"']{0,200}:[^\s"']{1,200}(?=@[\w[])/g],
  ["LOGIN", /(?<=:\/\/)(?!git@)[^\s/@"':]{1,200}(?=@)/g],
  ["ADDRESS", /(?<![\w.])[\w.+-]{1,64}@[\w.-]{1,200}:(?!\/\/)[^\s"'`]+/g],
  ["ADDRESS", /\b(?:s3|s3a|gs|abfss?|wasbs?):\/\/[^\s"'`]+/g],
  ["TOKEN", /[?&#;][\w-]{0,40}(?:token|key|sig|signature|secret|pass|passwd|password|pwd|auth|code|session|sid|jwt|otp|invite)=([^\s&#"'`]+)/gi],
  ["TOKEN", /(?<=:\/\/[^\s"'`]{1,150}\/(?:invites?|join|reset|share|shared|verify|confirm|activate|magic|unsubscribe|webhooks?|services|hooks)\/)[^\s"'`?#]+/gi, (m) => /\d/.test(m)],
  ["TOKEN", /\b(?:cookie|session|sess|sid|auth)\w{0,10}=([^\s;&"'`]{6,})/gi, (_, v) => /\d/.test(v as string)],
  ["KEY", new RegExp(`${ID}(?:sk-|[sr]k_(?:live|test)_|whsec_|gh[pousr]_|github_pat_|glpat-|xox[abeprs]-|xapp-|npm_|pypi-|hf_|ya29\\.|AIza|SG\\.|shp[a-z]{2}_|dop_v1_|lin_api_|figd_|sq0[a-z]{3}-|key-|AGE-SECRET-KEY-)[A-Za-z0-9_.\\-]{10,}`, "g")],
  ["KEY", /\b(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{12,}/g],
  ["KEY", /\beyJ[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]*){0,4}/g],
  ["KEY", /(?<=\b(?:bearer|basic) )[A-Za-z0-9._~+/=-]{8,}/gi, (m) => !/^(?:auth\w*|functions?|functionality|settings|elements?|structure|javascript|typescript|security|validation|operations?)[.]?$/i.test(m)],
  // on a command line
  ["PASSWORD", /\b(?:mysql\w*|mariadb\w*|sshpass|docker login|podman login)\b[^\n]{0,80}?\s-p\s?("[^"\n]+"|'[^'\n]+'|[^\s"'`-][^\s"'`]*)/gi],
  ["PASSWORD", /\b(?:curl|wget|http)\b[^\n]{0,120}?\s(?:-u|--user)[ =][^\s:]{1,64}:([^\s"'`]+)/gi],
  // beside a telling word: "the password for the server is ...", "PGPASSWORD=...", "pw ... for the zip"
  ["PASSWORD", new RegExp(String.raw`(?<![\p{L}\p{M}])${WORD}s?${LETTER}{0,20}?["']?(?:\s+${LETTER}{1,20}){0,6}?${IS}${VALUE}`, "giu"), value],
  ["PASSWORD", new RegExp(String.raw`[\w-]{0,40}(?:password|passwd|passphrase|pwd|pass|secret|token|api_?key)[\w-]{0,20}["']?(?:\s*[=:]\s*|\s+to\s+)${VALUE}`, "gi"), value],
  ["PASSWORD", new RegExp(String.raw`(?<![\p{L}\p{M}])pass${IS}${VALUE}`, "giu"), value],
  ["PASSWORD", new RegExp(String.raw`(?<![\p{L}\p{M}])pass\s+${VALUE}`, "giu"), strange],
  ["PASSWORD", new RegExp(String.raw`(?<!\S)[^\s"'\x60]{5,100}(?=\s+(?:as|als|como|comme)\s+(?:\p{L}{1,4}\s+)?${PASS})`, "giu"), (m) => odd(m)],
  ["PASSWORD", new RegExp(String.raw`(?:密码|密碼|口令|パスワード|비밀번호|รหัสผ่าน)`.normalize("NFD") + String.raw`\s*(?:是|为|為|は|:|=|\uff1a)?\s*([!-~]{4,})`, "gu")],
  ["PASSWORD", new RegExp(String.raw`(?<![\p{L}\p{M}])${WORD}s?\s+(?=\S{0,100}\d)${VALUE}`, "giu")],
  ["PASSWORD", new RegExp(String.raw`(?<![\p{L}\p{M}])${PASS}s?\s+(?:from\s+|with\s+)?${VALUE}`, "giu"), (_, v) => /^["'\x60]/.test(v as string) || odd(v as string)],
  ["PASSWORD", new RegExp(String.raw`(?<![\p{L}\p{M}])${PASS}\s+(?!(?:${HOLDS})\b)([a-z]{5,})(?=\s*(?:$|[.!\n]|for the\b))`, "giu"), value],
  ["CODE", new RegExp(String.raw`(?<![\p{L}\p{M}])${CODE}(?:(?:\s+${LETTER}{1,20}){0,4}?${IS}|\s+)(?=\S{0,30}\d)${VALUE}`, "giu")],
  ["CODE", /\b(?:recovery|seed|backup|mnemonic|passphrase)(?:\s+(?:words?|phrase|codes?|keys?))?\s*(?::|=|\bis\b|\bare\b)\s*([^\n.]{3,})/gi, value],
  ["PASSWORD", new RegExp(String.raw`\b(?:log(?:ged|ging)?[ -]?in|login|credentials?|creds|user(?:name)?|account)\b\s*(?:is|are|as|:|=)?\s*[^\s:/]{1,40}\s*[/: ]\s*${VALUE}`, "gi"), strange],
  ["PASSWORD", new RegExp(String.raw`\b(?:admin|root|guest|test|sa|postgres|demo|user)\s?[/:]\s?${VALUE}`, "gi"), strange],
  ["PASSWORD", new RegExp(String.raw`\b(?:log(?:ged|ging)?[ -]?in|sign(?:ed)?[ -]?in)\s+(?:as\s+\S+\s+)?(?:with|using)\s+${VALUE}`, "gi"), strange],
  ["EMAIL", /[\p{L}\p{N}._%+-]{1,64}(?:@|\s?[[(]at[\])]\s?)[\p{L}\p{N}-]{1,63}(?:\.[\p{L}\p{N}-]{1,63})+/gu],
  ["EMAIL", /[\p{L}\p{N}._%+-]{1,64}\s+at\s+[\p{L}\p{N}-]{1,63}(?:\s+(?:dot|punkt|punto|point)\s+[\p{L}\p{N}-]{2,63})+/giu],
  // the whole path below a home folder: names of clients and projects stand in it as well
  ["PATH", new RegExp(String.raw`(?:file:\/\/|(?<![\w./]))\/(?:[\w.-]{1,30}\/){0,2}(?:homes?|Users|Documents and Settings)\/(?:[^\/\n"'<>|:*?]{1,60}\/)?${REST}`, "g")],
  ["PATH", new RegExp(String.raw`(?:file:\/{2,3})?(?<![A-Za-z])[A-Za-z]:[\\/]{1,2}(?!(?:Program Files|ProgramData|Windows|te?mp)\b)[^\s"'\x60<>|]${REST}`, "gi")],
  ["PATH", new RegExp(String.raw`\\\\[^\\\s"'\x60]{1,60}\\${REST}`, "g")],
  ["PATH", new RegExp(String.raw`(?<![\w~/.])~[a-z_][\w.-]*(?:[\\/]${REST})?|(?<![\w~/.])~[\\/]${REST}`, "gi")],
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

/** Whole words of the person's own list, whatever the case and the accents. */
const listed = (names: readonly string[]): Rule[] =>
  names.map((n) => n.normalize("NFD").replace(/\p{M}/gu, "").trim()).filter((n) => n !== "").sort((a, b) => b.length - a.length)
    .map((n) => ["LISTED", new RegExp(`(?<![\\p{L}\\p{N}])${[...n].map((c) => (/\s/.test(c) ? "\\s+" : `${c.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&")}\\p{M}*`)).join("")}(?![\\p{L}\\p{N}])`, "giu")]);

export interface Filtered { readonly text: string; readonly count: number; /** How many characters were taken away. */ readonly taken: number }

/** Nothing but our own labels, and signs between them. */
const DONE = /^(?:\[\[[A-Z]+_\d+\]\]|[^\p{L}\p{N}])*$/u;
/** Labels are numbered inside one text: the same value gets the same label there. Throws if it can not vouch for the result; then nothing may be stored. `name`: the name of a model or a tool, in which a number is no telephone. */
export function filter(input: string, names: readonly string[] = [], name = false): Filtered {
  if (input.length > LONGEST) throw new Error("text too long for the filter");
  const rules = [...listed(names), ...RULES.filter(([label]) => !name || label !== "NUMBER")];
  const seen = new Map<string, string>();
  const numbers = new Map<string, number>();
  let count = 0;
  let taken = 0;
  const pass = (text: string): string => {
    for (const [label, find, only] of rules)
      text = text.replace(find, (match: string, ...rest: unknown[]) => {
        const group = typeof rest[0] === "string" ? rest[0] : undefined;
        const value = group ?? match;
        if (DONE.test(value) || only?.(match, group) === false) return match;
        let put = seen.get(value);
        if (put === undefined) {
          numbers.set(label, (numbers.get(label) ?? 0) + 1);
          seen.set(value, (put = `[[${label}_${numbers.get(label)}]]`));
        }
        count++;
        taken += value.length;
        return match.slice(0, match.length - value.length) + put;
      });
    return text;
  };
  const text = pass(input.replace(HIDDEN, "").normalize("NFD")).normalize("NFC");
  const before = count;
  pass(text.normalize("NFD"));
  if (count !== before) throw new Error("the filter still finds something in its own result");
  return { text, count, taken };
}
