// The three blockers of the second review, the test that failed once, and what it listed to fix later. All text is made up.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { filter, LONGEST } from "./filter.ts";
import { CLI, Desk, git, put, tmp } from "./testkit.ts";

const prompts = (d: Desk): (string | null)[] => d.events().filter((r) => r.kind === "prompt.submitted").map((r) => r.text);
/** What our files hold after these prompts, through the real path. */
function stored(said: readonly string[]): string {
  const d = new Desk();
  const s = d.session();
  for (const t of said) s.prompt(t).answer();
  d.ok("on", "history");
  assert.equal(prompts(d).length, said.length);
  return readFileSync(join(d.folder, "record.jsonl"), "utf8");
}
const both = (t: string): string[] => [t.normalize("NFC"), t.normalize("NFD")];
/** No part of three signs or more of these may be left, in either written form. */
function gone(out: string, secret: string, said: string): void {
  const plain = out.normalize("NFD");
  for (const part of secret.normalize("NFD").split(/[@.\s:/]+/).filter((p) => [...p].length >= 3 && !/^(?:example|com|org)$/.test(p))) assert.ok(!plain.includes(part), `${said} => ${out}`);
}

describe("the second repair", { concurrency: 4 }, () => {

// ---- blocker 1: e-mail addresses with accents and other alphabets

const ADDRESSES = ["zoë@example.com", "josé.álvarez@example.org", "mara@büro.example", "łukasz.wróbel@poczta.example", "nguyễn.thị@thư.example", "борис@пример.рф", "ελένη@παράδειγμα.gr", "דוד@דוגמה.example", "محمد@مثال.example", "राहुल@उदाहरण.भारत", "สมชาย@ตัวอย่าง.ไทย", "김민준@예시.example", "山田@例え.jp", "o'brien@example.com", "zoë'anne@example.com", "anne-marie.d’arc@exemple.example", "zoë+rechnung@müller-büro.example", "jürgen (at) köln.example", "jürgen at köln dot example", `${"é".repeat(60)}@example.com`];

test("an e-mail address goes as a whole, with accents as one sign or as two, and in other alphabets", () => {
  for (const address of ADDRESSES)
    for (const said of both(`write to ${address} today`)) {
      const out = filter(said).text;
      assert.equal(out.normalize("NFC"), "write to [[EMAIL_1]] today", said);
    }
});

test("through the real path: nothing of an address with accents is in the store", () => {
  const said = ADDRESSES.flatMap((a) => both(`mail ${a} now`));
  const out = stored(said);
  ADDRESSES.forEach((a) => gone(out, a, a));
});

test("the same letters do not stop the rules for logins, hosts and home folders", () => {
  for (const [text, secret] of [["scp jürgen@büro:/srv/angebote .", "rgen"], ["https://maja:Tulpe77@пример.рф/x", "Tulpe77"], ["cd ~zoë/angebote && ls", "angebote"], ["see ~jürgen", "rgen"]] as const)
    for (const said of both(text)) assert.ok(!filter(said).text.normalize("NFD").includes(secret.normalize("NFD")), `${said} => ${filter(said).text}`);
});

// ---- blocker 2: a small word takes the place of the password

// the listed ones, more of their kind, other languages, and words that no list can hold
const SMALL = ["actually", "probably", "currently", "basically", "now", "still", "just", "also", "simply", "literally", "apparently", "temporarily", "jetzt", "übrigens", "gerade", "halt", "ahora", "actualmente", "maintenant", "toujours", "adesso", "agora", "nu", "teraz", "сейчас", "zorgly", "only just", "now actually", "changed to", "set to", "something like", "still the old"];
const SENTENCES: ((w: string, v: string) => string)[] = [
  (w, v) => `the password is ${w} ${v}`,
  (w, v) => `the password was ${w} ${v} since monday`,
  (w, v) => `das Passwort ist ${w} ${v}`,
  (w, v) => `la contraseña es ${w} ${v}`,
  (w, v) => `the db password: ${w} ${v}`,
  (w, v) => `set the password to ${w} ${v}`,
  (w, v) => `my pin is ${w} ${v}`,
  (w, v) => `the api key is ${w}, ${v}`,
];

test("a password like Otter4463 does not stand, whatever small word is before it", () => {
  for (const w of SMALL)
    for (const [i, say] of SENTENCES.entries()) {
      const said = say(w, "Otter4463");
      assert.ok(!filter(said).text.includes("Otter4463"), `${i} ${said} => ${filter(said).text}`);
    }
});

test("a password that is a plain word: it is never shown as replaced while it stands beside", () => {
  for (const w of SMALL)
    for (const say of SENTENCES) {
      const said = say(w, "sunflower");
      const out = filter(said).text;
      assert.ok(!(out.includes("[[") && out.includes("sunflower")), `${said} => ${out}`);
    }
  // and after the words that could as well begin a plain sentence, at the end of it, it goes
  for (const said of ["the password is now sunflower", "the password is still sunflower.", "das Passwort ist jetzt Sonnenblume"]) assert.match(filter(said).text, /\[\[PASSWORD_1\]\]$/, said);
  assert.equal(filter("the password is sunflower seeds").text, "the password is [[PASSWORD_1]]");
  assert.equal(filter("password: tulip garden. Then run it").text, "password: [[PASSWORD_1]] Then run it");
});

test("the same for codes, and for the Chinese and Japanese words", () => {
  for (const text of ["the door code is actually 4417#", "the verification code is now 771204", "the pin is 2 digits longer now: 493271", "密码是 now Otter4463", "パスワードは currently Otter4463"]) assert.doesNotMatch(filter(text).text, /4417|771204|493271|Otter4463/, text);
});

test("no part of a value is left beside its label: signs inside it, digits in groups", () => {
  for (const [text, left] of [["password: Otter;4463", "4463"], ["PASSWORD=Ot,ter4463", "ter4463"], ["the password is Tr0ub'4dor", "4dor"], ["the pin is 49 32", "32"], ["the door code is 4417 8080", "8080"]] as const) assert.ok(!filter(text).text.includes(left), `${text} => ${filter(text).text}`);
  // since the third repair a label takes its whole word
  assert.equal(filter("password=Otter4463,timeout=30").text, "[[PASSWORD_1]]");
  assert.equal(filter("password=Otter4463, timeout=30").text, "[[PASSWORD_1]], timeout=30");
});

test("our own labels are not taken for a value: the filter does not refuse such a text", () => {
  for (const text of ['password: "q r" secret name name a@b.example', "now password: 4111 1111 1111 1111 wrong <password> the 4111 1111 1111 1111 now born on 1.2.1990 as password", "密码是 curl -u a:b v2.1.358 secret a server born on 1.2.1990", "密码是 sunflower a b c d e f g h Otter4463 4111 1111 1111 1111", "the password of jane@x.example is Otter4463, not the card 4111 1111 1111 1111"]) assert.doesNotThrow(() => filter(text), text);
});

test("through the real path: the value behind a small word is not in the store", () => {
  const said = ["the password is actually Otter4463", "the password was changed to Otter4464", "das Passwort ist übrigens Otter4465", "my password is still Otter4466", "the password is probably sunflower"];
  assert.doesNotMatch(stored(said), /Otter44|sunflower/);
});

// ---- blocker 3 and the test that failed once: faults of the tests

test("the tests' git starts nothing in the background, which would change files while they are read", () => {
  const dir = tmp();
  const trace = join(tmp(), "trace");
  git(dir, "init", "-q");
  put(dir, { "a.txt": "x" });
  git(dir, "add", "-A");
  process.env.GIT_TRACE = trace;
  try {
    git(dir, "commit", "-q", "-m", "c");
  } finally {
    delete process.env.GIT_TRACE;
  }
  assert.doesNotMatch(readFileSync(trace, "utf8"), /maintenance|gc --auto/);
});

test("half a line left by a killed hook: the program counts it as damaged, and the tests can read the rest", () => {
  const d = new Desk();
  d.session().prompt("one").answer();
  d.ok("on", "history");
  const file = join(d.folder, "record.jsonl");
  const whole = d.all().length;
  // a kill cuts an append where a page ends, so anywhere in a line
  appendFileSync(file, readFileSync(file, "utf8").slice(0, 275));
  assert.match(d.ok("status"), /1 damaged line, not read/);
  assert.equal(d.all({ cut: true }).length, whole);
  assert.throws(() => d.all(), SyntaxError, "without saying so, a test does not pass over damage");
});

// ---- the missing test: `forget everything` takes the switches away first

test("forget everything: nothing is switched on any more while it still waits for a session that is writing", async () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const held = await d.hold();
  const p = spawn(process.execPath, ["--no-warnings", CLI, "forget", "everything", "--yes", "--project", d.project], { env: d.env, cwd: d.home, stdio: "ignore" });
  const over = new Promise((ok) => p.on("close", ok));
  assert.ok(d.seenWaiting(), "it did not come to the lock");
  assert.equal(existsSync(join(d.store, "config.json")), false);
  await held.let();
  assert.equal(await over, 0);
  assert.equal(existsSync(d.store), false);
});

// ---- what was to be fixed later

test("passwords on more command lines", () => {
  for (const [text, secret] of [["zip -P Marmot-71 out.zip docs", "Marmot-71"], ["unzip -P 'Marmot 71' x.zip", "Marmot"], ["7z a -pMarmot-71 x.7z d", "Marmot"], ["sqlcmd -S db -U sa -P Marmot-72", "Marmot"], ["redis-cli -h x -a Marmot-73 ping", "Marmot"], ["smbclient //box/share -U maja%Marmot-74", "Marmot"], ["echo Marmot-75 | sudo -S apt update", "Marmot"], ["echo 'Marmot-75' | docker login -u ci --password-stdin", "Marmot"], ["openssl rsa -in k.pem -passin pass:Marmot-76", "Marmot"], ["net use Z: \\\\box\\share Marmot-77 /user:maja", "Marmot"], ["mosquitto_pub -u maja -P Marmot-78 -t a", "Marmot"], ["ldapsearch -D cn=admin -w Marmot-80", "Marmot"], ["http --auth maja:Marmot-81 get x", "Marmot"], ["http -a maja:Marmot-81 get x", "Marmot"]] as const) assert.ok(!filter(text).text.includes(secret), `${text} => ${filter(text).text}`);
});

test("a tag, a table cell, an arrow, words in brackets, a long sentence before the value", () => {
  for (const text of ["<password>Otter4455</password>", "<db-password type=\"x\">sunflower</db-password>", "| password | Otter4455 |", "| Passwort |  Otter4455 |", "password -> Otter4455", "password → Otter4455", "pwd (read only user) = Otter4455", "the password for the staging server on the second rack is Otter4455", "the password that the person from the other team sent us this morning is Otter4455"]) assert.doesNotMatch(filter(text).text, /Otter4455|sunflower/, text);
});

test("private network addresses and a home folder reached from beside it", () => {
  for (const [text, secret] of [["ssh to 10.0.0.5 and restart", "10.0.0.5"], ["ping 192.168.1.1", "168.1"], ["db on 172.16.254.101:5432", "254"], ["see ../../home/majaq/x.txt", "majaq"], ["see ../Users/majaq/x", "majaq"]] as const) assert.ok(!filter(text).text.includes(secret), `${text} => ${filter(text).text}`);
});

test("the new rules leave ordinary text alone", () => {
  for (const t of ["| password | required | string |", "| password | Password |", "<password>string</password>", "the flow is password -> hash -> store", "token -> user lookup is slow", "zip -r out.zip docs", "redis-cli -h cache -p 6379 ping", "sqlcmd -S db -E -Q \"select 1\"", "grep -a -w token app.log", "net use Z: /delete", "ping 127.0.0.1 and see", "bind to 0.0.0.0 in docker", "use version 1.2.3.4 of the schema", "upgrade from 10.4.1 to 10.5.0", "the password is now required for admins", "the password is still showing in the logs", "the token is just a string here", "see ../shared/home/index.ts"]) assert.equal(filter(t).text, t);
});

test("still fast for every text up to the limit", () => {
  for (const piece of ["é@", "a'", "a.é", "password is now ", "password is a ", "pin is 1 ", "| password ", "<password>", "<pin a", "password (", "echo a | ", "echo ", "zip -P", "zip a ", "-U a%", "password word word ", "密码是 a ", "../", "10.", "password is x. "]) {
    const text = piece.repeat(Math.floor(LONGEST / piece.length)).slice(0, LONGEST / 2);
    const from = performance.now();
    try {
      filter(text);
    } catch (e) {
      assert.match((e as Error).message, /still finds/);
    }
    assert.ok(performance.now() - from < 1500, `${piece}: ${performance.now() - from} ms`);
  }
});

// ---- the count

/** One plain answer, and then these prompts, each answered. */
function counted(said: readonly string[]): Desk {
  const d = new Desk();
  const s = d.session().prompt("add a parser").answer();
  for (const t of said) s.prompt(t).answer();
  d.ok("on", "history");
  return d;
}

test("the count says `at least`, also when the rules find nothing unclear", () => {
  const d = counted(["great, commit it", "no, use tabs"]);
  assert.match(d.ok("count"), /^Corrections per 100 answers: at least 33\.3$/m);
  // a polite correction, which the rules take for none: so nothing they say is an upper bound
  assert.match(counted(["Could we please go with tabs here"]).ok("count"), /^Corrections per 100 answers: at least 0\.0$/m);
  const out = counted(["make it shorter"]).ok("count");
  assert.match(out, /^Corrections per 100 answers: at least 0\.0$/m);
  assert.match(out, /1 of 2 answers is unclear to the rules[^]*If all of those were corrections: 50\.0/);
  assert.doesNotMatch(out, /somewhere from|none unclear/);
});

test("the count says how many answers the person judged, also those judged as no correction", () => {
  const d = counted(["Please use tabs in the file", "Please use tabs in the file", "great, commit it"]);
  assert.match(d.ok("count"), /You judged 0 of 4 answers yourself/);
  d.adapt(["count", "--label"], "n\nn\nq\n");
  assert.match(d.ok("count"), /You judged 2 of 4 answers yourself/);
});

test("answers about yourself that are a year old go at the next `count` or `ask`, not when a session starts, as the guide says", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  d.ok("on", "about");
  d.adapt(["ask", "--yes"], "2\n\n\n");
  const file = join(d.folder, "about-answers.json");
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), at: Date.now() - 366 * 86_400_000 }));
  d.hook("SessionStart", d.session(), { source: "startup" });
  assert.match(readFileSync(file, "utf8"), /designer/);
  d.ok("count");
  assert.doesNotMatch(readFileSync(file, "utf8"), /designer/);
});

});
