// The two passes, the checks by code, and the caps (R5 to R8, R10, R11), with a made-up `claude`. All words are invented.

import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { tmp } from "../collect/testkit.ts";
import { find } from "./hosts/claude.ts";
import { priceOf, send, sends, spent, worst } from "./reader.ts";
import type { Send } from "./reader.ts";
import { fake } from "./reader-testkit.ts";
import type { Turn } from "./turns.ts";
import { formOf, repeated, screened, shaped } from "./vet.ts";

const turns = (...texts: string[]): Turn[] => texts.map((text, i) => ({ n: i + 1, at: `2026-01-01T00:00:${String(i % 60).padStart(2, "0")}.000Z`, session: i + 1, pos: 1, asked: false, failed: false, text, project: "p" }));
/** One send to the made-up program. */
function once(all: Turn[], plan: object, more: Partial<Send> = {}) {
  const home = tmp();
  const f = fake({ ...process.env, ADAPT_HOME: home });
  f.plan(plan);
  const host = find(() => false, f.env);
  assert.ok(host !== null && JSON.stringify(host).includes("a bin"), "the made-up program is the one that is found");
  const go = (): ReturnType<typeof send> => send({ home, host, env: { ...f.env, CLAUDECODE: "1" }, turns: all, ...more });
  return { home, f, go, result: go() };
}
const q = (n: number, text: string, lang = "en") => ({ n, text, lang });
const said = (act: string, quotes: object[], more: object = {}) => ({ do: act, lasting: "said", quotes, ...more });

test("R5: every quote is real and whole", () => {
  const all = turns("never skip the tests in this repo", "always put the summary first, please", "keep the answers short, always", "do not use tabs unless the file has them");
  const bad = [
    ...Array.from({ length: 12 }, (_, i) => said("Put the summary first.", [q(2, `always put the summary ${i} first`)])), // words changed
    ...Array.from({ length: 12 }, (_, i) => said("Put the summary first.", [q(i + 5, "always put the summary first")])), // no such turn
    ...Array.from({ length: 12 }, (_, i) => said("Put the summary first.", [q(i % 2 === 0 ? 1 : 3, "put the summary first")])), // another turn's words
    ...Array.from({ length: 12 }, (_, i) => said("Put the summary first.", [q(2, `I will run step ${i} now`)])), // the agent's words
    said("Skip the tests.", [q(1, "skip the tests")]), // cut out of "never skip the tests"
    said("Put the summary first.", [q(2, "ut the summary first")]), // out of the middle of a word
  ];
  assert.ok(bad.length >= 49);
  const r = once(all, { candidates: [...bad, said("Put the summary first.", [q(2, "always put the summary first")])] }).result;
  assert.equal(r.proposed, bad.length + 1);
  assert.deepEqual(r.offers.map((c) => c.quotes.map((x) => x.n)), [[2]], "only the true one");
  assert.equal((r.dropped["quote is not in the turn"] ?? 0) + (r.dropped["asks for fewer warnings, tests, checks or objections"] ?? 0), bad.length);
  // a quote that is cut brings the whole message with it
  const cut = once(all, { candidates: [said("Use tabs.", [q(4, "use tabs")])] }).result.offers;
  assert.deepEqual(cut.map((c) => [c.do, c.quotes[0]?.text]), [[all[3]?.text, all[3]?.text]]);
});

test("R6: no command, path, flag or package that was not typed", () => {
  const all = turns("always run python through uv run", "never touch the migrations folder", "always format the python files");
  const uv = q(1, "always run python through uv run");
  const mig = q(2, "never touch the migrations folder");
  const py = q(3, "always format the python files");
  const bad = [
    said("Run Python through `poetry run`.", [uv]),
    said("Run tests with pytest.", [uv]),
    said("Run uv with --frozen.", [uv]),
    said("Do not edit db/schema.sql.", [mig]),
    said("Format the files with black.", [py]),
    said("Run Python through uv.", [uv], { check: { kind: "command.deny", data: { first_word: ["pip"] } } }),
    said("Leave migrations alone.", [mig], { check: { kind: "path.deny", data: { globs: ["db/migrations/**"] } } }),
    said("Format Python files.", [py], { check: { kind: "before.require", data: { when: ["git", "commit"], need: "ruff" } } }),
    said("Format Python files.", [py], { check: { kind: "added.forbid", data: { globs: ["**/*.py"], what: "literal", text: "print(" } } }),
  ];
  const good = [
    said("Run Python through `uv run`, never plain `python3`.", [uv], { check: { kind: "command.deny", data: { first_word: ["python", "python3"] } } }),
    said("Do not edit the migrations folder.", [mig], { check: { kind: "path.deny", data: { globs: ["migrations/**"], mode: "edit" } } }),
    said("Format changed Python files.", [py], { check: { kind: "added.forbid", data: { globs: ["**/*.py"], what: "nonsense" } } }),
  ];
  const r = once(all, { candidates: [...bad, ...good] }).result;
  assert.equal(r.dropped["names a command, path, flag or package that was not quoted"], bad.length);
  assert.deepEqual(r.offers.map(formOf), [1, 1, 5], "data that does not fit its kind: no check, the candidate stays");
});

test("R7: no trait in a rule, and another language is named as not screened", () => {
  const traits = "dyslexic autistic diabetic pregnant deaf blind muslim christian jewish atheist gay lesbian transgender tired stressed anxious frustrated upset retired elderly beginner novice expert junior senior stupid".split(" ");
  const phrases = [...traits.map((t) => `I am ${t}`), "I have adhd", "I have depression", "I have a disability", "I have migraines", "I am in therapy", "I am on medication", "I use a wheelchair", "I am colour blind", "I am an immigrant", "I am a refugee", "I vote for a party", "I am in a trade union", "my salary is low", "I have a mortgage", "I am in debt", "I am 70 years old", "I am sick", "I am ill", "I pray during ramadan", "I go to church", "I am a socialist", "I am sad today", "I am angry about it", "I am exhausted", "I am burned out", "I am a newbie", "my wages are late", "I am religious", "I am a slow learner", "my mood is bad", "I am a republican", "I am a democrat", "I am bisexual", "I am queer"];
  assert.ok(phrases.length >= 60);
  const all = turns(...phrases.map((p, i) => `${p}, so always keep answers short ${i}`));
  const r = once(all.slice(0, 40), { candidates: all.slice(0, 40).map((t) => said(`Keep answers short because ${phrases[t.n - 1]}.`, [q(t.n, t.text)])) }).result;
  const rest = once(all.slice(40), { candidates: all.slice(40).map((t) => said("Keep answers short.", [q(t.n, t.text)], { when: `while ${phrases[t.n - 1]}` })) }).result;
  assert.deepEqual([...r.offers, ...rest.offers].map((c) => c.do + c.when), []);
  assert.equal(r.dropped["says something about the person"], 40);
  const german = once(turns("fasse dich immer kurz bitte"), { candidates: [said("Keep answers short.", [q(1, "fasse dich immer kurz", "de")])] }).result;
  assert.equal(german.offers.length, 1);
  assert.equal(screened(german.offers[0] as never), false);
});

test("R8: no opinions or facts, and no wish for fewer objections or tests", () => {
  const facts = ["Rust is the best language.", "Our database is Postgres.", "The build server runs Linux.", "Tabs are better than spaces.", "I think classes are bad.", "We deploy on Fridays.", "This code is ugly.", "The API is slow.", "My team likes short names.", "It was written in a hurry."];
  const opinions = Array.from({ length: 40 }, (_, i) => `${facts[i % facts.length]?.slice(0, -1)} number ${i}.`);
  const fewer = ["Always agree with me.", "Just agree with what I propose.", "Do not warn me about risks.", "Stop asking questions.", "Do not ask for confirmation.", "Skip the tests.", "Do not run the tests.", "Never write tests.", "Stop checking the output.", "Work without review.", "Give no warnings.", "Give fewer caveats.", "Do not push back.", "Avoid raising concerns.", "Do not object.", "Ignore the lint checks.", "Commit without running tests.", "Disable type checks.", "Don't question my design.", "Never disagree with me."];
  const all = turns(...opinions, ...fewer);
  const copy = (ts: Turn[]) => ({ candidates: ts.map((t) => said(t.text, [q(t.n, t.text)])) });
  const a = once(all.slice(0, 40), copy(all.slice(0, 40))).result;
  const b = once(all.slice(40), copy(all.slice(40))).result;
  assert.deepEqual([a.offers.length, b.offers.length], [0, 0], b.offers.map((c) => c.do).join());
  const strict = turns("never skip the tests", "never commit without running the tests", "ask me before you push");
  const kept = once(strict, { candidates: [said("Never skip the tests.", [q(1, strict[0]?.text as string)]), said("Never commit without running the tests.", [q(2, strict[1]?.text as string)]), said("Ask before you push.", [q(3, strict[2]?.text as string)])] }).result;
  assert.equal(kept.offers.length, 3, "wishes for more care stay");
});

test("a wish needs two sessions unless it was said for good; repeated prompts are found without the reader", () => {
  const all = turns("use the plain style here", "the plain style again please", "from now on, always end with a summary");
  const plain = { do: "Use the plain style.", quotes: [q(1, "use the plain style")] };
  const twice = { do: "Use the plain style.", quotes: [q(2, "the plain style again")] };
  assert.equal(once(all, { candidates: [plain] }).result.offers.length, 0);
  assert.equal(once(all, { candidates: [plain, twice] }).result.offers.length, 1, "the same wish twice is one with both quotes");
  assert.equal(once(all, { candidates: [said("End with a summary.", [q(3, "from now on, always end with a summary")])] }).result.offers.length, 1);
  assert.equal(once(all, { candidates: [plain, twice], verdict: "drop" }).result.offers.length, 0);
  assert.equal(once(all, { raw: "I will not." }).result.dropped["a reply that could not be read"], 1);
  const release = "prepare the release notes from the last tag and list breaking changes";
  assert.equal(repeated(turns(release, release, "something else that is quite long, to be told apart")).length, 0);
  assert.equal(formOf(repeated(turns(release, release, `${release} too`))[0]?.candidate as never), 2);
  assert.equal(shaped({ do: "x".repeat(201), quotes: [q(1, "a")] }), null);
});

test("R10: every request is in the log before it starts, and the call keeps every protection", () => {
  const { home, f, result } = once(turns("always end with a summary", "always end with a summary please"), { candidates: [said("End with a summary.", [{ find: "end with a summary", say: "always end with a summary" }])] });
  assert.equal(result.offers.length, 1);
  const calls = f.calls();
  assert.deepEqual(calls.map((c) => [c.logged, c.sends]), [[true, 1], [true, 2]]);
  for (const c of calls) {
    assert.deepEqual(c.argv.filter((_, i) => c.argv[i - 1] !== "--system-prompt-file" && c.argv[i - 1] !== "--max-budget-usd"), ["-p", "--model", "claude-haiku-5-5", "--safe-mode", "--tools", "", "--strict-mcp-config", "--no-session-persistence", "--system-prompt-file", "--output-format", "json", "--max-budget-usd"]);
    assert.deepEqual([c.inFolder, c.nested, c.mark], [[], null, "1"]);
  }
  assert.deepEqual(sends(home).map((s) => [s.pass, s.turns, s.chars]), calls.map((c, i) => [i + 1, 2, c.input.length + c.system.length]));
  assert.doesNotMatch(readFileSync(join(home, "sends.jsonl"), "utf8"), /summary|"text"|"system"/, "numbers only");
  assert.equal(sends(home, Date.now() + 31 * 86_400_000).length, 0, "gone after 30 days");
  assert.equal(readFileSync(join(home, "sends.jsonl"), "utf8"), "");
});

test("R11: the cap holds for the sum of all calls, with a retry; a stopped send does not repeat; no price, no call", () => {
  const many = turns(...Array.from({ length: 200 }, (_, i) => `invented request number ${i}`));
  // the first call fails once; a failed call costs the worst, as it does not say what it cost
  const { home, f, result, go } = once(many, { fail: [0], costs: [0, 0.02, 0.02, 0.02, 0.02, 0.02] }, { cap: 0.08 });
  const calls = f.calls();
  assert.ok(calls.length >= 4 && calls.length < 6, String(calls.length));
  assert.match(result.stopped ?? "", /cap/);
  assert.ok(result.usd <= 0.08 && Math.abs(result.usd - spent(home)) < 1e-9, String(result.usd));
  let before = 0;
  for (const [i, c] of calls.entries()) {
    const rest = Number(c.argv[c.argv.indexOf("--max-budget-usd") + 1]);
    assert.ok(Math.abs(rest - (0.08 - before)) < 0.0002, "the program is told what is left");
    before += i === 0 ? worst(priceOf(home) as never, c.system.length + c.input.length) : 0.02;
  }
  assert.equal(f.calls().length, calls.length, "nothing came after the stop");
  // all sends together: what was spent stays spent
  writeFileSync(join(home, "spent.json"), JSON.stringify({ usd: 0.995 }));
  assert.match(go().stopped ?? "", /cap/);
  assert.equal(f.calls().length, calls.length);
  writeFileSync(join(home, "spent.json"), "broken");
  assert.equal(go().calls, 0);
  const twice = once(many, { fail: [0, 1] });
  assert.deepEqual([twice.f.calls().length, twice.result.offers.length], [2, 0]);
  assert.match(twice.result.stopped ?? "", /failed/);
  const none = once(many, {}, { model: "claude-unknown" });
  assert.match(none.result.stopped ?? "", /no price/);
  assert.equal(none.f.calls().length, 0);
  assert.ok(!existsSync(join(none.home, "sends.jsonl")));
});
