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

test("the last look: what only shows after the first round is not let through", () => {
  // the name is part of a longer word until the number before it is gone
  assert.throws(() => filter("+49 171 1234567jane", ["jane"]), /still finds something/);
});

test("hidden characters do not hide a key", () => {
  const k = KEYS[0] as string;
  assert.equal(filter(`${k.slice(0, 9)}\u200b${k.slice(9)}`).text, "[[KEY_1]]");
});

test("ordinary prompts stay as they are", () => {
  for (const t of ["No, shorter. Just the function, no explanation.", "the token is missing here", "rename getUserAccountSettings to load", "run test_user_login_returns_404_when", "bump to v2.1.358 on 2026-12-25", "port 8080 is taken", "use type token: string", "add a 3-column grid", "Pr\u00fcfe bitte die Datei", "see src/adapt/collect/filter.ts:12", "\u65e5\u672c\u8a9e\u3067"]) assert.equal(filter(t, ["acme"]).text, t);
});

test("DOCUMENTED LIMITS: what the filter does not find. If this changes, docs/adapt/USE.md has to change", () => {
  for (const t of ["the password is, well, tulip garden", "it is the same as the wifi one: tulip", "sk - ant - tulip", "Jane Doe lives at 5 Mill Lane", "jane at example dot com", "call 555-1234", "swordfish"]) assert.equal(filter(t).text, t);
  // only the first word of a password of several words
  assert.match(filter("password: tulip garden").text, /garden/);
});

test("it is fast for every text up to its limit, and refuses longer ones", () => {
  assert.throws(() => filter("a".repeat(LONGEST + 1)));
  for (const piece of ["a", "1", " ", "a@", "a.", "password ", "password is ", "+1 ", "/home/", "eyJa.", "-----BEGIN PRIVATE KEY", "[[", "a_1-", "\\\\a\\", "4111 ", "://a:"]) {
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
