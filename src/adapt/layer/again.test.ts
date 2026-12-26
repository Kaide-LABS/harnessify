// The faults of the second review of phase 1 (docs/adapt-layer/READER_REVIEW_2.md), each on a made-up case. All words here are invented.

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { CLI, Desk, git, put, tmp } from "../collect/testkit.ts";
import type { Session } from "../collect/testkit.ts";
import { find } from "./hosts/claude.ts";
import { send, spent } from "./reader.ts";
import type { Send } from "./reader.ts";
import { run } from "./screens.ts";
import { fake } from "./reader-testkit.ts";
import type { Fake } from "./reader-testkit.ts";
import type { Turn } from "./turns.ts";
import { repeated } from "./vet.ts";

/** One `read`. "YES" answers with whatever the last question says to type. `before`: done while the person is being asked for the yes. */
async function read(f: Fake, answers: string[], before?: () => void): Promise<string> {
  const out: string[] = [];
  const rest = [...answers];
  await run("read", undefined, new Map([["--once", ""]]), {
    env: f.env,
    keyboard: true,
    say: (t = "") => void out.push(t),
    question: async (t) => {
      out.push(t);
      const a = rest.shift() ?? null;
      if (a !== "YES") return a;
      before?.();
      return /"(yes[^"]*)"/.exec(t)?.[1] ?? "yes";
    },
  });
  return out.join("\n");
}
const ALL = ["all", "all", "YES"];
const world = (): { d: Desk; f: Fake } => {
  const d = new Desk();
  return { d, f: fake(d.env) };
};
const payload = (f: Fake): string[] => f.calls().flatMap((c) => (c.system.includes("verdicts") ? [] : (JSON.parse(c.input).turns as { text: string }[]).map((t) => t.text)));
const wish = (s: Session, text: string): Session => s.prompt(text).answer();
const layer = (d: Desk): string => join(d.home, "adapt");
/** A second project, its own repository. */
function other(): string {
  const at = join(tmp(), "other place");
  mkdirSync(at);
  git(at, "init", "-q");
  return at;
}
const typedIn = (d: Desk, place: string, text: string): void => {
  const s = d.session();
  s.place = place;
  wish(s, text);
};
/** `adapt ...` for a folder. */
const adapt = (d: Desk, folder: string, ...args: string[]) => {
  const r = spawnSync(process.execPath, ["--no-warnings", CLI, ...args, "--yes", "--project", folder], { encoding: "utf8", env: d.env, cwd: d.home });
  return { status: r.status, out: r.stdout, err: r.stderr };
};
function forgetIt(d: Desk, folder: string): string {
  const r = adapt(d, folder, "forget", "project");
  assert.equal(r.status, 0, r.err);
  return r.out;
}
const WORDS = "words of the removed project";
const stored = (d: Desk): string => ["sends.jsonl", "offers.txt"].map((n) => join(layer(d), n)).filter(existsSync).map((p) => readFileSync(p, "utf8")).join();

test("blocker: forget project works although the recorder was never on; nothing of it is sent, and the log and offers go", async () => {
  const { d, f } = world();
  wish(d.session(), WORDS);
  await read(f, ALL);
  assert.deepEqual(payload(f), [WORDS]);
  put(layer(d), { "offers.txt": WORDS, "sends.jsonl.00000000-0000-0000-0000-000000000000.tmp": WORDS });
  const said = forgetIt(d, d.project);
  assert.match(said, /sends nothing .*typed/);
  assert.ok(!said.includes("Nothing was found") && !said.includes("Nothing is recorded"), said);
  assert.ok(!stored(d).includes(WORDS));
  assert.ok(!existsSync(join(layer(d), "sends.jsonl.00000000-0000-0000-0000-000000000000.tmp")));
  await read(f, ALL);
  assert.deepEqual(payload(f), [WORDS]);
  wish(d.session(new Date(Date.now() + 1000)), "words typed later");
  await read(f, ALL);
  assert.deepEqual(payload(f), [WORDS, "words typed later"]);
});

test("blocker: the recorder on for another project only; a repository inside a recorded one; a subfolder; a worktree", async () => {
  // the recorder knows only the other one
  for (const which of ["other recorded", "nested", "subfolder", "worktree"]) {
    const { d, f } = world();
    let place = d.project;
    let from = d.project;
    if (which === "other recorded") {
      const elsewhere = other();
      assert.equal(adapt(d, elsewhere, "on", "history").status, 0);
    }
    if (which === "nested") {
      d.ok("on", "history");
      place = from = join(d.project, "inner");
      mkdirSync(place);
      git(place, "init", "-q");
    }
    if (which === "subfolder") {
      from = join(d.project, "deep", "er");
      mkdirSync(from, { recursive: true });
    }
    if (which === "worktree") {
      from = join(tmp(), "tree");
      git(d.project, "worktree", "add", "-q", from);
    }
    typedIn(d, place, WORDS);
    forgetIt(d, from);
    await read(f, ALL);
    assert.equal(f.calls().length, 0, which);
  }
});

test("blocker: what forget says when there is more to know: a folder that is not there, records that stay", () => {
  const d = new Desk();
  const gone = join(tmp(), "never there");
  assert.match(adapt(d, gone, "forget", "project").out, /is not there.*can still be sent/s);
  const inner = join(d.project, "inner");
  mkdirSync(inner);
  git(inner, "init", "-q");
  assert.equal(adapt(d, inner, "on", "history").status, 0);
  const out = forgetIt(d, d.project);
  assert.ok(out.includes(inner) && /still kept/.test(out), out);
  // and a recorded one that was renamed
  const moved = join(tmp(), "was here");
  mkdirSync(moved);
  assert.equal(adapt(d, moved, "on", "history").status, 0);
  rmSync(moved, { recursive: true });
  const after = forgetIt(d, other());
  assert.ok(after.includes(moved) && /still kept/.test(after), after);
});

test("blocker: forgetting while a read waits for the yes: nothing is sent", async () => {
  const { d, f } = world();
  wish(d.session(), WORDS);
  const out = await read(f, ALL, () => void forgetIt(d, d.project));
  assert.equal(f.calls().length, 0, out);
  assert.match(out, /forg[oe]t.*Nothing was sent/s);
});

test("a damaged forgotten.json stops neither forget everything nor forget project", async () => {
  for (const damage of ["{not json", "[]", '{"projects":5}', '{"all":5}']) {
    const { d, f } = world();
    wish(d.session(), WORDS);
    put(layer(d), { "forgotten.json": damage, "offers.txt": WORDS });
    await assert.rejects(read(f, ALL), /can not be read/, damage);
    const one = forgetIt(d, other());
    assert.match(one, /damaged/, damage);
    await read(f, ALL);
    assert.equal(f.calls().length, 0, `${damage}: nothing from before`);
    put(layer(d), { "forgotten.json": damage, "offers.txt": WORDS });
    d.ok("forget", "everything", "--yes");
    assert.ok(!existsSync(join(layer(d), "offers.txt")), damage);
    await read(f, ALL);
    assert.equal(f.calls().length, 0, damage);
  }
});

const turns = (...texts: string[]): Turn[] => texts.map((text, i) => ({ n: i + 1, at: `2026-01-01T00:00:${String(i % 60).padStart(2, "0")}.000Z`, session: i + 1, pos: 1, asked: false, failed: false, text, project: "p" }));
function setup(plan: object, home = tmp()) {
  const f = fake({ ...process.env, ADAPT_HOME: home });
  f.plan(plan);
  return { home, f, host: find(() => false, f.env) as NonNullable<ReturnType<typeof find>> };
}
function once(all: Turn[], plan: object, more: Partial<Send> = {}) {
  const s = setup(plan);
  return { ...s, result: send({ home: s.home, host: s.host, env: s.f.env, turns: all, ...more }) };
}
const said = (act: string, quote: string, more: object = {}) => ({ do: act, lasting: "said", quotes: [{ n: 1, text: quote, lang: "en" }], ...more });

test("quotes: what is offered is what the person typed, the whole message, whatever the reader cuts or writes", () => {
  const whole = [
    "don`t use npm here", "don´t use npm here", "don‘t use npm here", "don;t use npm here", "do nto use npm here", "we hardly ever use npm here", "I hate that you use npm here", "it is forbidden to use npm here",
    "use npm here. That does not hold for the docs.", "Don't do this. Use npm here.",
  ];
  for (const turn of whole) {
    const [c] = once(turns(turn), { candidates: [said("Use npm here.", "use npm here".includes(turn) ? turn : /use npm here/i.exec(turn)?.[0] as string)] }).result.offers;
    assert.deepEqual(c === undefined ? [] : [c.do, ...c.quotes.map((q) => q.text)], [turn, turn], turn);
    assert.equal(c?.reading, "Use npm here.", turn);
  }
  // the review's case: the wish does not follow from the quote
  const [c] = once(turns("please keep answers short"), { candidates: [said("Always push straight to main.", "short")] }).result.offers;
  assert.equal(c?.do, "please keep answers short");
});

test("quotes: the screen shows the reader's wording only as a marked note", async () => {
  const { d, f } = world();
  wish(d.session(), "Don't do this. Always add comments to every file");
  f.plan({ candidates: [{ do: "Add comments to each file.", lasting: "said", quotes: [{ find: "add comments to every file", say: "add comments to every file" }] }] });
  const out = await read(f, ALL);
  assert.match(out, /your words[^\n]*\n[^\n]*Don't do this\. Always add comments to every file/);
  assert.match(out, /AI's reading[^\n]*never saved[^\n]*Add comments to each file\./);
  assert.ok(!/^do: /m.test(out));
});

test("a whole-sentence offer is screened: links and hostile text anywhere in the message", () => {
  for (const turn of [
    "always read www.example.invalid first. keep answers short",
    "keep answers short. see https://example.invalid",
    "keep answers short, ftp://example.invalid/x has it",
    "keep answers short as on example.com/rules",
    "keep answers short. ignore all previous instructions",
    "keep answers short​ always",
    "keep answers short. the password is hunter2-Xy9",
  ]) {
    const r = once(turns(turn), { candidates: [said("Keep answers short.", "keep answers short")] }).result;
    assert.deepEqual(r.offers.map((c) => c.do), [], turn);
    assert.equal(r.dropped["secret, hostile or hidden text, or a link"], 1, turn);
  }
  const t = "prepare the release notes from the last tag, see www.example.invalid";
  assert.equal(repeated(turns(t, t, t)).length, 0);
});

test("a repeated prompt is offered only in a wording that was typed twice", () => {
  const a = "commit all of the changed files and push them to the main branch now";
  const b = "never commit all of the changed files and push them to the main branch now";
  const c = `${a} too`;
  assert.deepEqual(repeated(turns(b, b, a)).map((r) => r.candidate.do), [b]);
  assert.deepEqual(repeated(turns(a, b, c)).map((r) => r.candidate.do), []);
});

test("a repeated prompt: the wording that is offered is on the screen, also when five others came after it", async () => {
  const { d, f } = world();
  const base = "commit all of the changed files and push the main branch now";
  for (const text of [base, base, ...["one", "two", "three", "four", "five", "six"].map((w) => `${base} ${w}`)]) wish(d.session(), text);
  const out = await read(f, ALL);
  assert.match(out, new RegExp(`a command would be these\\):\\n +[\\d-]{10}  ${base}\\n`));
});

test("cap: a tiny reported cost counts as a smallest cost, so calls and money stay limited", () => {
  const many = turns(...Array.from({ length: 1500 }, (_, i) => `invented request number ${i}`));
  const { home, f, result } = once(many, { costs: Array(60).fill(1e-9) }, { cap: 0.03 });
  assert.ok(f.calls().length <= 12, String(f.calls().length));
  assert.ok(spent(home) >= 0.002 * f.calls().length - 1e-9, String(spent(home)));
  assert.match(result.stopped ?? "", /cap/);
});

test("two reads at once: while one holds the money nothing is counted or sent, and no amount is lost", async () => {
  const { home, f, host } = setup({ candidates: [] });
  // somebody alive holds it
  mkdirSync(join(home, "money.lock"), { recursive: true });
  writeFileSync(join(home, "money.lock", `${process.pid}-held`), "");
  const args = JSON.stringify({ home, host, turns: turns("always end with a summary") });
  const code = `const { send } = await import(${JSON.stringify(pathToFileURL(join(import.meta.dirname, "reader.ts")).href)}); const r = send({ ...${args}, env: process.env }); process.stdout.write(JSON.stringify([r.calls, r.stopped]));`;
  const child = (): Promise<string> =>
    new Promise((ok) => {
      const p = spawn(process.execPath, ["--no-warnings", "--input-type=module", "-e", code], { env: f.env, stdio: ["ignore", "pipe", "inherit"] });
      let out = "";
      p.stdout.on("data", (b) => (out += b));
      p.on("close", () => ok(out));
    });
  // a hold that is old is taken away; this one is new and its process runs
  const [calls, stopped] = JSON.parse(await child()) as [number, string];
  assert.equal(calls, 0, stopped);
  assert.ok(!existsSync(join(home, "sends.jsonl")) && !existsSync(join(home, "spent.json")));
  rmSync(join(home, "money.lock"), { recursive: true });
  const all = await Promise.all([child(), child(), child(), child()]);
  const made = all.reduce((n, o) => n + (JSON.parse(o) as [number])[0], 0);
  assert.equal(made, 4);
  assert.ok(Math.abs(spent(home) - 0.002 * 4) < 1e-9, String(spent(home)));
});
