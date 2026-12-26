// The one rule for hiding: where something is found, its whole word goes, and what is in doubt is hidden, not dropped. All text is made up; keys are joined from pieces.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { filter, LONGEST } from "./filter.ts";
import { Desk } from "./testkit.ts";

const NAMES = ["acme", "Ed", "acme corp", "张伟", "jane doe"];
const sk = "sk" + "-abcdefghij12";
const jwt = "eyJ" + "hbGciOiJIUzI1NiJ9." + "eyJzdWIiOiIxIn0".repeat(10);
const is = (said: string, out: string, names: readonly string[] = NAMES): void => {
  // in both written forms of an accent
  for (const form of ["NFC", "NFD"]) assert.equal(filter(said.normalize(form), names).text, out.normalize("NFC"), said);
};

describe("one rule for hiding", { concurrency: 4 }, () => {

test("the word around a find goes whole, whatever accents and letters are in it", () => {
  for (const word of ["Acme-Peña2024", "Acme-São-7781", "Acme-mật-7781", "Acme·Señor2024", "Acmeʼs", "Acme-lã", "x̅yAcme", "Acme-Жук7", "Acme-密7x", "密7Acme", "Acmeไก่9x", "ｗAcme", "Acme🦊x9", "Acme,2024", "Acme(ñ)77"]) is(`use ${word} for it`, `use ${/^密/.test(word) ? "密" : ""}[[LISTED_1]] for it`);
  is(`here: ${sk}ñTail4455 now`, "here: [[KEY_1]] now");
  is("password: Kv7)Peña9931 now", "password: [[PASSWORD_1]] now");
});

test("a listed name is found anywhere in a word; a short one only with no letter beside it", () => {
  for (const word of ["acmecorp", "Acme2024", "theAcme", "my_acme_app", "AcmeCorp", "acme-corp", "JaneDoe", "jane.doe", "jane_doe", "Ed", "Ed2024", "ed_x"]) is(`see ${word} now`, "see [[LISTED_1]] now");
  for (const said of ["edit the red shed", "Jane said so", "what does", "the corpus"]) is(said, said);
  is("see acme \n corp now", "see [[LISTED_1]] now");
});

test("writing without blanks: the sentence around a find stays, and what is glued into the word goes", () => {
  is("我问了张伟这个问题", "我问了[[LISTED_1]]这个问题");
  is("请把Acme的报告发给我。谢谢", "请把[[LISTED_1]]的报告发给我。谢谢");
  is("アクメーのacmeをテストする", "アクメーの[[LISTED_1]]をテストする");
  is("ช่วยส่งให้acmeด้วย", "ช่วยส่งให้[[LISTED_1]]ด้วย");
  is(`これを（${sk}）に送って`, "これを（[[KEY_1]]）に送って");
  is("运行测试，用Acme密7x登录，然后npm test", "运行测试，用[[LISTED_1]]登录，然后npm test");
});

test("a long token before a password: both are hidden and the rest is kept", () => {
  is(`curl -H "Authorization: Bearer ${jwt}" -u ci:sunflower https://h.example now`, 'curl -H "Authorization: Bearer [[KEY_1]] -u [[PASSWORD_1]] https://h.example now');
  const far = "a-harmless-option/".repeat(20);
  for (const said of [`curl ${far} -u ci:sunflower now`, `mysql ${far} -psunflower now`, `sshpass ${far} -p sunflower now`, `redis-cli ${far} -a sunflower now`, `http ${far} -a ci:sunflower now`, `ldapsearch ${far} -w sunflower now`]) assert.ok(!filter(said).text.includes("sunflower") && filter(said).text.includes("harmless"), filter(said).text);
});

test("a name and its password in one pair of quotes go together", () => {
  for (const said of ["curl -u 'ci:tu lip9' x", 'curl --user "ci:tu lip9" x', "http -a 'ci:tu lip9' x", 'smbclient -U "ci%tu lip9" x']) assert.match(filter(said).text, /^[\w -]+?[ =]\[\[PASSWORD_1\]\] x$/, filter(said).text);
});

test("a listed word that is also the name of a label does no harm", () => {
  for (const word of ["email", "listed", "key", "password"]) is("to jane@example.org now", "to [[EMAIL_1]] now", [word]);
  is("the listed email of jane@example.org", "the [[LISTED_1]] [[LISTED_2]] of [[EMAIL_1]]", ["email", "listed"]);
});

test("no text up to the limit is refused, and none takes long, however much is found in it", () => {
  for (const piece of ["acme", "acme ", "a.c", "acme密", "jane ", "jane.", "curl -u a:b ", "curl ", "mysql -p", "curl -u a ", "redis-cli -a ", "ldapx -w ", "smbclient -U a%", "password is acme ", "把acme", "[[KEY_1]] ", "[[KEY_1]]a", "echo a | sudo -S ", "password: ", "密码是 acme "]) {
    const text = piece.repeat(Math.floor(LONGEST / piece.length));
    const from = performance.now();
    filter(text, NAMES);
    assert.ok(performance.now() - from < 1000, `${piece}: ${performance.now() - from} ms`);
  }
});

test("through the real path: a prompt in doubt is recorded, with the doubtful part hidden", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  writeFileSync(join(d.store, "never-store.txt"), "acme\n");
  const s = d.session();
  const end = "and tell me afterwards whether the build of the whole project works again, also on the other machine that we have not looked at since the last time";
  for (const p of ["use Acme-Peña2024 for it", `run curl -H "Authorization: Bearer ${jwt.slice(0, 100)}" -u ci:sunflower https://h.example`]) s.prompt(`${p} ${end}`).answer();
  d.ok("on", "history");
  const got = d.events().filter((r) => r.kind === "prompt.submitted").map((r) => r.text);
  assert.deepEqual(got, [`use [[LISTED_1]] for it ${end}`, `run curl -H "Authorization: Bearer [[KEY_1]] -u [[PASSWORD_1]] https://h.example ${end}`]);
});

});
