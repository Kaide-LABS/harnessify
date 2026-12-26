// The blocker of the third review: a rule took a piece of a password, and the rest stayed beside its label. All text is made up; keys are joined from pieces.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as current from "./filter.ts";
import { random } from "./count.ts";
import { judge } from "./judge.ts";
import { Desk, tmp } from "./testkit.ts";

const { filter } = current;
const NAMES = ["acme"];
const sk = "sk" + "-abcdefghij12";
const aws = "AK" + "IAABCDEFGHIJKL";

// ---- sentences with a known secret, built from pieces that several rules match

const PIECES = ["Acme", "acme", sk, aws, "gh" + "p_Aa1Bb2Cc3Dd4Ee5Ff6Gg7Hh8", "eyJ" + "hbGciOiJIUzI1", "key=abc123def", "?token=Qz81kd", "jane@host.example", "+4930555012", "192.168.40.17", "~/plans", "/home/jane/x", "4111111111111111", "DE89370400440532013000", "Otter4463", "Zz9", "2024", "7781", "Xy!q", "sunflower", "C:\\Users\\jane", "redis://u:pw9x@h", "born"];
const JOINS = ["", "", "!", "#", "-", "_", ".", "@", "=", ":", "/", "?", "&", ",", ";", "$", "%", "'", "(", ")"];
const PLACES = [
  "the password is {}", "password: {}", "the db password is {}", "the wifi password is {} ok", "DB_PASSWORD={}", "pw {} for the zip", "{} as the password", "my api key is {}", "the secret is {}.",
  "Passwort: {}", "the password is now {}", "the token was changed to {}", "mysql -u root -p{} shop", "curl -u ci:{} localhost", "sshpass -p {} ssh box", "credentials: ops / {}",
  "le mot de passe est {}", "the door code is {}", "export SMTP_PASS='{}'", "\"password\": \"{}\"", "use {} please", "{}", "I typed {} there, why?", "the password for the old server in the cellar is {}",
];
interface Made { readonly said: string; readonly secret: string; readonly around: string }
function made(count: number, seed = 3): Made[] {
  const next = random(seed);
  const pick = <T>(all: readonly T[]): T => all[Math.floor(next() * all.length)] as T;
  return Array.from({ length: count }, () => {
    let secret = pick(PIECES);
    for (let more = 1 + Math.floor(next() * 3); more > 0; more--) secret += pick(JOINS) + pick(PIECES);
    const place = pick(PLACES);
    return { said: place.replace("{}", () => secret), secret, around: place.replace("{}", "\u0000") };
  });
}
/** What the filter stores; null if it refuses, and then nothing is stored. */
const stored = (of: (t: string, n: readonly string[]) => { text: string }, said: string): string | null => {
  try {
    return of(said, NAMES).text;
  } catch (e) {
    assert.match((e as Error).message, /still finds/);
    return null;
  }
};
const LABELS = /\[\[[A-Z]+_\d+\]\]/g;
/** The pieces of three signs of the secret that are in what is stored; not those that the sentence has anyway. */
const leftOf = (out: string, m: Made): string[] => {
  const plain = out.replace(LABELS, "\u0000");
  return Array.from({ length: Math.max(0, m.secret.length - 2) }, (_, i) => m.secret.slice(i, i + 3)).filter((p) => !m.around.includes(p) && plain.includes(p));
};

describe("the third repair", { concurrency: 4 }, () => {

test("the passwords of the review, through the real path", () => {
  const cases = ["the password is Acme!2024", "password: Acme-7781#q", `the db password is ${sk}!Zz9`, "the password is Otter4463#key=abc123def", `the wifi password is ${aws}!x9q`, "use Acme!2024 for it", "use Zz!9-jane@host.example-Qq7 for it"];
  const d = new Desk();
  d.ok("on", "hooks");
  writeFileSync(join(d.store, "never-store.txt"), "acme\n");
  const s = d.session();
  for (const p of cases) s.prompt(`${p} and tell me afterwards whether the build of the whole project works again`).answer();
  d.ok("on", "history");
  assert.equal(d.events().filter((r) => r.kind === "prompt.submitted").length, cases.length);
  const got = readFileSync(join(d.folder, "record.jsonl"), "utf8");
  for (const part of ["2024", "7781", "Zz9", "Otter", "x9q", "Qq7", "abcdefghij"]) assert.ok(!got.replace(/"(?:id|session|turn|at|expires_at)":"[^"]+"/g, "").includes(part), part);
  for (const p of cases) assert.match(filter(p, NAMES).text, /\[\[[A-Z]+_1\]\]/, p);
});

test("6,000 made-up secrets: where a label is, no three signs of the secret are", () => {
  const all = made(6000);
  let labelled = 0;
  let refused = 0;
  const bad: string[] = [];
  for (const m of all) {
    const out = stored(filter, m.said);
    if (out === null) refused++;
    else if (out.search(LABELS) >= 0) {
      labelled++;
      if (leftOf(out, m).length > 0) bad.push(`${m.said} => ${out}`);
    }
  }
  assert.equal(bad.length, 0, `${bad.length}, such as: ${bad.slice(0, 5).join(" | ")}`);
  // the test means something: nearly every sentence got a label
  assert.ok(labelled > 5500 && refused < 60, `${labelled} labelled, ${refused} refused`);
});

test("the order of the rules does not matter for what is left over", () => {
  const rules = (current as unknown as { RULES?: unknown[] }).RULES;
  assert.ok(rules, "the rules are not there to be put in another order");
  const all = made(1500, 11).map((m) => m.said);
  const bare = (): (string | null)[] => all.map((t) => stored(filter, t)?.replace(LABELS, "[[]]") ?? null);
  const forward = bare();
  rules.reverse();
  try {
    assert.deepEqual(bare(), forward);
  } finally {
    rules.reverse();
  }
});

test("a label takes its whole word, and only its word", () => {
  for (const [said, out] of [
    ["ask acme-nightly now", "ask [[LISTED_1]] now"],
    ["(see acme), then", "(see [[LISTED_1]]), then"],
    ["mail jane@host.example.", "mail [[EMAIL_1]]."],
    [`これを${sk}に送って`, "これを[[KEY_1]]に送って"],
    ["acme!?#x y", "[[LISTED_1]] y"],
    ["x#!?acme y", "[[LISTED_1]] y"],
    ["acme!?# y", "[[LISTED_1]] y"],
    ["#$%acme y", "[[LISTED_1]] y"],
  ] as const) assert.equal(filter(said, NAMES).text, out);
});

/** The filters before this repair, from the history of this repository; a shallow copy does not have them. */
for (const commit of ["cd83436", "99d734d"]) {
  test(`nothing is stored that the filter of ${commit} took away`, async (t) => {
    const root = fileURLToPath(new URL("../../../", import.meta.url));
    const git = spawnSync("git", ["show", `${commit}:src/adapt/collect/filter.ts`], { cwd: root, encoding: "utf8" });
    if (git.status !== 0) return t.skip("this copy has no history");
    const file = join(tmp(), "filter.ts");
    writeFileSync(file, git.stdout);
    const old = (await import(pathToFileURL(file).href)) as typeof current;
    const bad: string[] = [];
    for (const m of made(6000)) {
      const [before, now] = [stored(old.filter, m.said), stored(filter, m.said)];
      if (before === null || now === null) continue; // nothing is stored of it
      const had = new Set(leftOf(before, m));
      if (leftOf(now, m).some((p) => !had.has(p))) bad.push(`${m.said} => ${now} (then ${before})`);
    }
    assert.equal(bad.length, 0, `${bad.length}, such as: ${bad.slice(0, 5).join(" | ")}`);
  });
}

test("a no that agrees is not counted as a correction", () => {
  for (const t of ["no, that is fine, continue", "No, keep it as it is. Great work", "no, looks good", "Nope, leave it. Thanks"]) assert.equal(judge(t, null, null).verdict, "unclear", t);
  for (const t of ["no, that is wrong", "no. use the other file", "No, not like that"]) assert.equal(judge(t, null, null).verdict, "yes", t);
});

});
