import { test } from "node:test";
import assert from "node:assert/strict";
import { filter, LONGEST } from "./filter.ts";

// put together here, so that no whole key stands in this file
const letters = (n: number, from = 7): string => Array.from({ length: n }, (_, i) => "aB3dE5fG7hJ9kL2mN4pQ6rS8tU1vW0xY"[(i * from) % 32]).join("");
const KEYS = [["sk-", "ant-api03-", letters(40)], ["sk-", letters(30)], ["sk_", "live_", letters(24)], ["gh", "p_", letters(36)], ["github", "_pat_", letters(40)], ["glpat", "-", letters(20)], ["xox", "b-1234-", letters(24)], ["AK", "IA", "IOSFODNN7EXAMPLE"], ["AI", "za", letters(35)], ["npm", "_", letters(36)], ["hf", "_", letters(30)], ["eyJ", letters(20), ".eyJ", letters(20), ".", letters(20)], ["whsec", "_", letters(24)], [letters(44, 5)]].map((p) => p.join(""));
const PLACES: ((k: string) => string)[] = [(k) => `use ${k} please`, (k) => `const k = "${k}";`, (k) => `{"value":"${k}"}`, (k) => `https://x.example/?q=${k}&b=1`, (k) => `curl -H 'X: ${k}' x`, (k) => `ERROR ${k}: refused`];

test("keys and tokens of known shape are replaced in every place", () => {
  for (const k of KEYS) for (const p of PLACES) assert.ok(!filter(p(k)).text.includes(k.slice(6)), p(k));
});

test("passwords beside a telling word, logins in addresses, private keys", () => {
  for (const [text, secret] of [["password: Tulip-Garden", "Tulip"], ["DB_PASSWORD=tulip", "tulip"], ["--password tulip7", "tulip7"], ["the password for the db is tulip", "tulip"], ['"api_key": "tulip garden"', "garden"], ["my pin is 4711", "4711"], ["Passwort: tulpe", "tulpe"], ["https://jane:tulip@db.example/x", "tulip"], ["token = 'tu lip'", "lip"], [`${"-----BEGIN "}RSA PRIVATE KEY-----\nabcdef\n`, "abcdef"], ["Authorization: Bearer tuliptulip", "tuliptulip"]] as const) assert.ok(!filter(text).text.includes(secret), `${text} => ${filter(text).text}`);
});

test("a telling word in many languages, in every accent and case, and on a command line", () => {
  for (const [text, secret] of [["contrase\u00f1a: tortuga", "tortuga"], ["CONTRASEN\u0303A: tortuga", "tortuga"], ["has\u0142o: pierogi", "pierogi"], ["\u043f\u0430\u0440\u043e\u043b\u044c: borsch", "borsch"], ["le mot de passe est fougere", "fougere"], ["das Passwort f\u00fcr den Server ist Wolke", "Wolke"], ["la password \u00e8 zanzara", "zanzara"], ["\u5bc6\u7801\u662fpanda99", "panda99"], ["\u30d1\u30b9\u30ef\u30fc\u30c9: sakura", "sakura"], ["pw is tulip", "tulip"], ["the password's Tulip44", "Tulip44"], ["change the password from OldBarn9 now", "OldBarn9"], ["admin pwd tulip", "tulip"], ["PGPASSWORD=tulip psql", "tulip"], ["mysql -u root -pTulip4", "Tulip4"], ["curl -u jane:Tulip4 localhost", "Tulip4"], ["sshpass -p Tulip4 ssh box", "Tulip4"], ["sshpass -p 'Tulip.4' ssh box", "Tulip"], ["docker login x.example -u ci -p tulip_4", "tulip"], ["set PGPASSWORD to tulip and go", "tulip"], ["user bob / pass Tulip!4 there", "Tulip"], ["Tulip^4 as password for the zip", "Tulip"], ["le mot de passe de la base c'est Tulipe", "Tulipe"], ["die PIN von der Karte im Terminal ist 9054", "9054"], ["2fa code 493271", "493271"], ["the login code for the shop is Tulip-22", "Tulip-22"], ["credentials: jane / Tulip-4", "Tulip-4"], ["recovery words: apple river stone", "river"]] as const) assert.ok(!filter(text).text.includes(secret), `${text} => ${filter(text).text}`);
});

test("addresses with a password or a token in them", () => {
  for (const [text, secret] of [["redis://:tulip@cache:6379", "tulip"], ["ftp://jane:p@ss/8@files.example", "ss/8"], ["https://tulip77@git.example/x", "tulip77"], ["https://x.example/reset?token=short", "short"], ["https://x.example/#access_token=Qe72", "Qe72"], ["https://x.example/invite/x9Kd2", "x9Kd2"], ["git@host.example:acme/plan.git", "acme"], ["s3://acme-payroll/x.csv", "acme"]] as const) assert.ok(!filter(text).text.includes(secret), `${text} => ${filter(text).text}`);
});

test("home folders in every form, and not every path", () => {
  for (const text of ["see ~/acme/x", "ls ~jane/acme", "cd ~acme && ls", "$HOME/acme/x", "${HOME}/acme/x", "%USERPROFILE%\\acme\\x", "$env:USERPROFILE\\acme", "%APPDATA%\\acme\\x", "/home/jane/my files/acme/x", "/var/home/acme/x", "/volume1/homes/acme/x", "/Users/jane/Mobile Documents/acme.txt", "C:\\Users\\Jane Doe\\My acme\\x", "c:/users/acme/x", "file:///home/acme/x", "scp box:/home/acme/x .", "file:///C:/Users/jane/acme.pdf", "D:\\Work\\acme GmbH\\x.docx", "\\\\nas\\acme\\x"]) assert.ok(!filter(text).text.includes("acme"), `${text} => ${filter(text).text}`);
  for (const t of ["/etc/nginx/nginx.conf", "GET /api/users/42", "the /home page", "https://x.example/home/start", "src/home/index.ts", "a ~ b, about ~5 files"]) assert.equal(filter(t).text, t);
});

test("numbers of papers and accounts: by their check digits, or beside a telling word", () => {
  // a digit more or less, and it is not one: then only the telling word helps
  assert.equal(filter("from GB29NWBK60161331926819 now").text, "from [[IBAN_1]] now");
  assert.doesNotMatch(filter("from GB28 NWBK 6016 1331 9268 19 now").text, /IBAN/);
  assert.equal(filter("from 12345678Z now").text, "from [[NUMBER_1]] now");
  assert.equal(filter("order 12345678A now").text, "order 12345678A now");
  for (const [text, secret] of [["RSSMRA85T10A562S", "RSSMRA"], ["QQ123456C", "QQ12"], ["passport no L898902C3", "L898"], ["patient id PT-558123", "PT-5"], ["license ABCD-1234-EFGH-5678", "EFGH"], ["born on 14.03.1987", "1987"], ["date of birth: 3 July 1988", "July"], ["48\u00b051'12.4\"N", "12.4"], ["at 52.52031, 13.40495", "13.4"], ["2001:db8:85a3::8a2e:370:7334", "85a3"], ["3c:22:fb:9a:1b:7e", "9a"]] as const) assert.ok(!filter(text).text.includes(secret), `${text} => ${filter(text).text}`);
});

test("e-mail, phone, cards, paths of all three systems, the person's own list", () => {
  for (const [text, secret] of [["to jane.doe+x@mail.example.org now", "jane"], ["to jane [at] example.org", "jane"], ["call +49 171 1234567", "1234567"], ["call (555) 123-4567", "4567"], ["call 0171/1234567", "1234567"], ["card 4111 1111 1111 1111", "1111"], ["card 5500000000000004", "0004"], ["in /home/jane/acme/x.ts", "acme"], ["in /Users/jane/acme/x.ts", "jane"], ["in C:\\Users\\Jane Doe\\acme\\x.ts", "Doe"], ["in \\\\srv\\c$\\Users\\jane\\x", "jane"], ["in /mnt/c/Users/jane/x", "jane"], ["ask JOSE\u0301 now", "JOS"], ["for Acme  Corp now", "Corp"]] as const) {
    const f = filter(text, ["jos\u00e9", "ACME corp"]);
    assert.ok(!f.text.includes(secret), `${text} => ${f.text}`);
    assert.match(f.text, /\[\[[A-Z]+_\d+\]\]/);
  }
});

test("the same value gets the same label, another value another one", () => {
  assert.equal(filter("a@x.example b@x.example a@x.example").text, "[[EMAIL_1]] [[EMAIL_2]] [[EMAIL_1]]");
});

test("a card is called a card, and another long number is not", () => {
  assert.equal(filter("pay with 4111 1111 1111 1111").text, "pay with [[CARD_1]]");
  assert.equal(filter("order 4111 1111 1111 1112").text, "order [[NUMBER_1]]");
});

test("the last look: what only shows after the first round is hidden as well, and nothing is refused", () => {
  // a listed word that is also the name of a label does not find our own label
  assert.equal(filter("to jane@example.org now", ["email"]).text, "to [[EMAIL_1]] now");
  // the value of `echo ... | sudo -S` is one word only after the key in it is a label
  assert.equal(filter(`echo \u0e44\u0e01\u0e489'${"AK" + "IAQWERTYUIOPAS"} | sudo -S ls`).text, "echo [[PASSWORD_1]] | sudo -S ls");
});

test("hidden characters do not hide a key", () => {
  const k = KEYS[0] as string;
  assert.equal(filter(`${k.slice(0, 9)}\u200b${k.slice(9)}`).text, "[[KEY_1]]");
  // inside a telling word: the whole word of a key goes anyway, so only this shows that they are taken out first
  assert.equal(filter("tok\u200ben: tulip").text, "token: [[PASSWORD_1]]");
});

test("ordinary prompts stay as they are", () => {
  for (const t of ["No, shorter. Just the function, no explanation.", "the token is missing here", "rename getUserAccountSettings to load", "run test_user_login_returns_404_when", "bump to v2.1.358 on 2026-12-25", "port 8080 is taken", "use type token: string", "add a 3-column grid", "Pr\u00fcfe bitte die Datei", "see src/adapt/collect/filter.ts:12", "\u65e5\u672c\u8a9e\u3067", "the secret is stored in vault", "credentials are loaded from the keychain", "add a password field to the form", "the password reset mail is not sent", "hash the passwords with argon2", "all tests pass now, commit it", "use bearer authentication", "log in with OAuth2", "release on 24.12.2026 at 10:30", "the passport module of express is outdated", "add iban validation", "std::vector and 10:30:45", "error code 404", "npm install typescript@5", "claude-made-up-4-5"]) assert.equal(filter(t, ["acme"]).text, t);
});

test("DOCUMENTED LIMITS: what the filter does not find. If this changes, docs/adapt/USE.md has to change", () => {
  for (const t of ["the password is, well, tulip garden", "it is the same as the wifi one: tulip", "sk - ant - tulip", "Jane Doe lives at 5 Mill Lane", "slack me, I am @jane.doe", "call 555-1234", "swordfish", "passphrase correct for the key", "I am on chemo", "I earn 4,150 euros", "Acme is our client", "see /srv/acme/plan.txt"]) assert.equal(filter(t).text, t);
  // of several words, only the first one where no blank stands before it
  assert.match(filter("password=tulip garden").text, /garden/);
});

test("it is fast for every text up to its limit, and refuses longer ones", () => {
  assert.throws(() => filter("a".repeat(LONGEST + 1)));
  for (const piece of ["a", "1", " ", "a@", "a.", "password ", "password is ", "+1 ", "/home/", "eyJa.", "-----BEGIN PRIVATE KEY", "[[", "a_1-", "\\\\a\\", "4111 ", "://a:", "~a/", "/home/a b/", "C:\\a b\\", "password a ", "passport no ", "login a ", "code ", "a at b dot ", "GB29", "GB29 NWBK ", "aB1", "1:", "::", "?key=", "mysql a ", "curl -u ", "a@b.c:", "https://a/hooks/", "born on ", "1.12345,", "\\\\a\\b ", "ABCD-", "A1B2C3D4E5F6"]) {
    const text = piece.repeat(Math.floor(LONGEST / piece.length));
    const from = performance.now();
    try {
      filter(text, ["acme corp", "jane"]);
    } catch (e) {
      assert.match((e as Error).message, /still finds/);
    }
    assert.ok(performance.now() - from < 1000, `${piece}: ${performance.now() - from} ms`);
  }
});
