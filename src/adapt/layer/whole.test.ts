// The third review of phase 1 (docs/adapt-layer/READER_REVIEW_3.md): a message goes out and is offered only when it is exactly what the person typed; and the first three points of
// "Fix later". Each on a made-up case. All words here are invented.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { CLI, Desk, git, tmp } from "../collect/testkit.ts";
import type { Session } from "../collect/testkit.ts";
import { run } from "./screens.ts";
import { fake } from "./reader-testkit.ts";
import type { Fake } from "./reader-testkit.ts";

/** One `read`; "YES" answers with whatever the last question says to type. */
async function read(f: Fake): Promise<string> {
  const out: string[] = [];
  const rest = ["all", "all", "YES"];
  await run("read", undefined, new Map([["--once", ""]]), {
    env: f.env,
    keyboard: true,
    say: (t = "") => void out.push(t),
    question: async (t) => {
      out.push(t);
      const a = rest.shift() ?? null;
      return a === "YES" ? (/"(yes[^"]*)"/.exec(t)?.[1] ?? "yes") : a;
    },
  });
  return out.join("\n");
}
const world = (): { d: Desk; f: Fake } => {
  const d = new Desk();
  return { d, f: fake(d.env) };
};
const payload = (f: Fake): string[] => f.calls().flatMap((c) => (c.system.includes("verdicts") ? [] : (JSON.parse(c.input).turns as { text: string }[]).map((t) => t.text)));
const wish = (s: Session, text: string): Session => s.prompt(text).answer();
/** A wish that is sent, so that there is always a call to look at. */
const PLAIN = "always end with a summary";

const CUT: readonly (readonly [text: string, why: string])[] = [
  // the review's table
  ["Always push after you commit ```unless I say otherwise```", "holds a code block"],
  ["Never use ```git add -A``` in this repo without asking", "holds a code block"],
  ["Always push to main, but not when a file has ``` in it", "holds a code block"],
  ["Always run the tests before a commit, except when:\n> only the docs changed", "holds quoted lines"],
  ["/tmp is where you always put scratch files, never the repo", "begins with a path or a slash word"],
  ["Don't build pages that look like [Image #1] again", "holds an image"],
  ["Always deploy on green <local-command-x> but never on a friday", "holds text that looks like a tag"],
  // and their like
  ["> never do this\nAlways add a changelog line", "holds quoted lines"],
  ["/deploy always to staging first", "begins with a path or a slash word"],
  ["<command-message>deploy</command-message>\n<command-name>/deploy</command-name>\n<command-args>always to staging first</command-args>", "begins with a path or a slash word"],
  ["Always keep answers <system-reminder>unless asked</system-reminder> short", "holds text that looks like a tag"],
  ["<system-reminder>only on fridays</system-reminder> is when you always deploy", "holds text that looks like a tag"],
  ["Always push\u200b after you commit", "holds hidden or control characters"],
  ["Always push\u0007 after you commit", "holds hidden or control characters"],
  ["Always push after you commit\ronly on fridays", "holds hidden or control characters"],
  [`Always keep it short ${"and plain ".repeat(100)}except in the docs`, "too long, or no words"],
  ["Always explain like [Pasted text #2 +9 lines] does", "holds pasted text"],
];

test("blocker: a message from which anything of the person's was taken out is not sent, not offered, and counted with its reason", async () => {
  for (const [text, why] of CUT) {
    const { d, f } = world();
    wish(d.session(), PLAIN).queued(text).answer();
    wish(d.session(), text);
    f.plan({ candidates: [{ do: "Always do it.", lasting: "said", quotes: [{ find: "lways", say: "lways" }] }] });
    const out = await read(f);
    assert.deepEqual(payload(f), [PLAIN], text);
    assert.match(out, new RegExp(`\\n +2 {2}${why}\\n`), `${text}\n${out}`);
    assert.ok(!/as you typed[^\n]*\n[^\n]*(?:push|deploy|scratch|pages|answers|changelog|keep it|explain)/.test(out), out);
  }
});

test("blocker: a picture beside the words, and a repeated prompt that lost something", async () => {
  const { d, f } = world();
  wish(d.session(), PLAIN);
  d.session().prompt("", { message: { role: "user", content: [{ type: "text", text: "never build pages that look like this one" }, { type: "image", source: {} }] } }).answer();
  for (let i = 0; i < 3; i++) wish(d.session(), "commit all of the changed files and push them to the main branch ```unless told otherwise```");
  const out = await read(f);
  assert.deepEqual(payload(f), [PLAIN]);
  assert.match(out, /1 {2}holds an image/);
  assert.match(out, /3 {2}holds a code block/);
  assert.ok(!out.includes("a command would be these"), out);
});

// one for each thing that the program is known to add to what was typed; nothing else is ever taken off
const ADDED: Readonly<Record<string, string>> = {
  "system-reminder": "<system-reminder>\nThe date is invented.\n</system-reminder>",
  "ide_opened_file": "<ide_opened_file>The user opened the file a.ts.</ide_opened_file>",
  "ide_selection": "<ide_selection>lines 1 to 2: one two</ide_selection>",
  "user-prompt-submit-hook": "<user-prompt-submit-hook>a note of a hook</user-prompt-submit-hook>",
};
for (const [name, added] of Object.entries(ADDED))
  test(`what the program adds is removed and the message is whole: ${name}`, async () => {
    const { d, f } = world();
    wish(d.session(), `${added}\nalways end with a short list`);
    wish(d.session(), `always begin with the answer\n${added}`);
    d.session().prompt("", { message: { role: "user", content: [{ type: "text", text: added }, { type: "text", text: "always name the file you changed" }] } }).answer();
    await read(f);
    assert.deepEqual(payload(f).sort(), ["always begin with the answer", "always end with a short list", "always name the file you changed"]);
  });

test("what is sent and offered is what was typed, with its paragraphs and indents; a Windows line end is a line end", async () => {
  const { d, f } = world();
  const typed = "always keep this order:\n\n  tests first, then code";
  wish(d.session(), `${typed.replaceAll("\n", "\r\n")}\n`);
  f.plan({ candidates: [{ do: "Keep the order.", lasting: "said", quotes: [{ find: "tests first", say: "tests first" }] }] });
  const out = await read(f);
  assert.deepEqual(payload(f), [typed]);
  assert.match(out, /as you typed them[^\n]*\n +[\d-]{10} {2}always keep this order: +tests first, then code\n/);
});

/** `adapt forget project` for a folder; gives what it said. */
function forget(d: Desk, folder: string): string {
  const r = spawnSync(process.execPath, ["--no-warnings", CLI, "forget", "project", "--yes", "--project", folder], { encoding: "utf8", env: d.env, cwd: d.home });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}
const WORDS = "words of the removed project";
const typedIn = (d: Desk, place: string, text: string): void => {
  const s = d.session();
  s.place = place;
  wish(s, text);
};

test("fix later 1: forget in a worktree of a bare repository does not take the folder that holds the repository", async () => {
  const { d, f } = world();
  const holder = tmp();
  const bare = join(holder, "lib.git");
  git(holder, "clone", "-q", "--bare", d.project, bare);
  const tree = join(holder, "tree");
  git(bare, "worktree", "add", "-q", tree);
  const neighbour = join(holder, "neighbour");
  mkdirSync(neighbour);
  git(neighbour, "init", "-q");
  typedIn(d, neighbour, "words of the other place");
  const out = forget(d, tree);
  assert.ok(out.includes(`${bare} or a folder`) && !out.includes(`${holder} or`) && !out.includes(`and ${holder} `), out);
  await read(f);
  assert.deepEqual(payload(f), ["words of the other place"]);
});

test("fix later 2: a project that was moved, forgotten there, and moved back is still not sent", async () => {
  const { d, f } = world();
  wish(d.session(), WORDS);
  const moved = join(tmp(), "moved here");
  renameSync(d.project, moved);
  forget(d, moved);
  renameSync(moved, d.project);
  await read(f);
  assert.equal(f.calls().length, 0);
  wish(d.session(new Date(Date.now() + 1000)), "words typed later");
  await read(f);
  assert.deepEqual(payload(f), ["words typed later"]);
});

test("fix later 3: forget for a subfolder that is not there forgets the repository that would hold it", async () => {
  const { d, f } = world();
  wish(d.session(), WORDS);
  const out = forget(d, join(d.project, "not", "there"));
  assert.match(out, /is not there/);
  assert.ok(out.includes(`${d.project} or a folder`) || out.includes(`and ${d.project} `), out);
  await read(f);
  assert.equal(f.calls().length, 0);
});
