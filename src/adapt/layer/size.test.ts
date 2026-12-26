// `adapt sizes` (phase 1b): R47 to R49. All words, names and files here are invented.
import assert from "node:assert/strict";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { Desk, print, put, Session, tmp } from "../collect/testkit.ts";
import { changes, typed } from "../collect/transcript.ts";
import { count, hint, LISTS, measurement, readHistory, sizes, verdict } from "./size.ts";
import type { Lists } from "./size.ts";
import { projects } from "./turns.ts";

/** A home folder with a space in its name, as on many Windows computers. */
function made(): Desk {
  const desk = new Desk();
  const claude = join(tmp(), "a home", ".claude");
  Object.defineProperty(desk, "claude", { get: () => claude });
  desk.env.CLAUDE_CONFIG_DIR = claude;
  return desk;
}
const session = (desk: Desk, minutesAgo = 600): Session => new Session(desk, new Date(Date.now() - minutesAgo * 60_000));
const many = (sign: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${sign}line ${i}`);
/** An edit as the main session notes it: with a result that says what changed. */
function edit(s: Session, name: string, lines = 1, more: object = {}, error = false): Session {
  const file = join(s.desk.project, name);
  return s.tool("Edit", { file_path: file, old_string: "a", new_string: "b" }, error ? "Error: no" : { filePath: file, structuredPatch: [{ lines: many("+", lines) }] }, more, error);
}
const bash = (s: Session, command: string, result: object = {}, error = false): Session => s.tool("Bash", { command }, { stdout: "", ...result }, {}, error);
const commit = (s: Session): Session => bash(s, 'git add -A && git commit -q -m "a step"');
/** A sub-agent's own file. Its edits have no result beside the call, only whether it went through. */
function helper(parent: Session, name = "agent-1"): Session {
  const file = join(dirname(parent.file), parent.id, "subagents", `${name}.jsonl`);
  mkdirSync(dirname(file), { recursive: true });
  return Object.assign(new Session(parent.desk, new Date(parent.now)), { file, id: parent.id });
}
function call(s: Session, name: string, input: object, error = false, more: object = {}): Session {
  const id = `toolu_${s.now}_${name}`;
  s.line({ type: "assistant", isSidechain: true, message: { role: "assistant", content: [{ type: "tool_use", id, name, input }] } });
  return s.line({ type: "user", isSidechain: true, message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "x", is_error: error }] }, ...more });
}
const read = (desk: Desk, lists: Lists = LISTS) => readHistory(desk.claude, projects([]), lists);
const counted = (desk: Desk, lists: Lists = LISTS) => count(read(desk, lists), new Set([desk.project]));
const shape = (desk: Desk) => counted(desk).jobs.map((j) => `${j.files} files ${j.lines} lines ${j.large ? "large" : "not large"} ${j.call}`);

test("R47: a job is what the session's own edits changed; by hand and by the shell is not counted, and a commit of the agent begins a new job", () => {
  const desk = made();
  const s = session(desk).prompt("please look after these").answer();
  for (let i = 1; i <= 6; i++) edit(s, `f${i}.ts`, i);
  put(desk.project, { "by-hand.ts": "typed by the person\n" });
  bash(s, "sed -i s/a/b/ by-sed.ts");
  assert.deepEqual(shape(desk), ["6 files 21 lines large unsure"]);
  commit(s);
  edit(s, "f1.ts", 2);
  assert.deepEqual(shape(desk), ["6 files 21 lines large unsure", "1 files 2 lines not large unsure"]);
  const c = counted(desk);
  assert.equal(c.shellFiles, 0);
  assert.equal(c.shellUnnamed, 1, "the sed; neither git add nor git commit");
  // where the session file names what the shell changed, those files are counted as not counted
  bash(s, "sed -i s/a/b/ x y", { bashEditDiff: { files: [{ filePath: join(desk.project, "x") }, { filePath: join(desk.project, "f1.ts") }] } });
  assert.equal(counted(desk).shellFiles, 1, "f1.ts was edited, so it is counted");
});

test("large from 6 files or 200 lines, and not one less", () => {
  const desk = made();
  const s = session(desk);
  for (let i = 1; i <= 5; i++) edit(s, `f${i}.ts`);
  commit(s);
  edit(s, "one.ts", 199);
  commit(s);
  edit(s, "one.ts", 100);
  edit(s, "one.ts", 100);
  assert.deepEqual(shape(desk).map((x) => x.replace(" unsure", "")), ["5 files 5 lines not large", "1 files 199 lines not large", "1 files 200 lines large"]);
});

test("lines: a new file counts whole, a changed line once, Windows line ends as others, and Claude Code's own files not at all", () => {
  const desk = made();
  const s = session(desk);
  const at = (name: string) => join(desk.project, name);
  s.tool("Write", { file_path: at("new.ts"), content: "1\r\n2\r\n3\r\n" }, { type: "create", filePath: at("new.ts"), structuredPatch: [] });
  s.tool("Edit", { file_path: at("e.ts"), old_string: "a\r\nb\r\nc", new_string: "a\nB\nc" }, {});
  s.tool("MultiEdit", { file_path: at("m.ts"), edits: [{ old_string: "a", new_string: "b" }, { old_string: "c\nd\ne", new_string: "" }] }, {});
  s.tool("Edit", { file_path: at("p.ts"), old_string: "", new_string: "" }, { structuredPatch: [{ lines: [" kept", "-old", "+new", "+more"] }] });
  for (const own of [join(desk.claude, "projects", "x", "memory", "n.md"), join(desk.claude, "plans", "p.md"), join(tmp(), "claude-1000", "x", "scratchpad", "t.py")]) s.tool("Write", { file_path: own, content: "1\n".repeat(500) }, {});
  assert.deepEqual(shape(desk), ["4 files 10 lines not large unsure"]);
});

test("an edit that failed or was refused changes nothing, and a commit that failed ends no job", () => {
  const desk = made();
  const s = session(desk);
  edit(s, "a.ts", 3);
  edit(s, "b.ts", 500, {}, true);
  edit(s, "c.ts", 500, { toolDenialKind: "user-rejected" }, true);
  bash(s, "git commit -m x", {}, true);
  edit(s, "d.ts", 1);
  assert.deepEqual(shape(desk), ["2 files 4 lines not large unsure"]);
});

test("what a commit is", () => {
  const yes = ["git commit -m x", "git add . && git commit -qm 'y'", 'git -C "/a folder" commit', "git -c user.name=t commit --amend", "A=1 git commit", "npm test; git commit -m \"$(cat <<'E'\nmessage\nE\n)\""];
  const no = ["git commit-tree abc", "git log --grep commit", 'echo "git commit"', "git commit --dry-run", "git status", 'grep "; git commit" notes', "gitx commit"];
  for (const [command, ends] of [...yes.map((c) => [c, true] as const), ...no.map((c) => [c, false] as const)]) {
    const desk = made();
    const s = session(desk);
    edit(s, "a.ts");
    bash(s, command);
    edit(s, "b.ts");
    assert.equal(counted(desk).jobs.length, ends ? 2 : 1, command);
  }
});

test("an apostrophe in a comment hides no commit, and a comment is none", () => {
  const yes = ["# Let's commit\ngit commit -m 'x'", "npm test # it's fine\ngit commit -m 'x'", "# don't\n# can't, won't\ngit add -A && git commit -m \"it's done\"", "echo '# not a comment'; git commit -m 'x'", 'git -C "/a #1 folder" commit -m \'x\'', "git add a#b.ts; git commit -m 'x'"];
  const no = ["# git commit -m x", "ls # then; git commit -m x", "echo \"# it's\n; git commit\"", "ls # Let's\necho '; git commit'"];
  for (const [command, ends] of [...yes.map((c) => [c, true] as const), ...no.map((c) => [c, false] as const)]) {
    const desk = made();
    const s = session(desk);
    edit(s, "a.ts");
    bash(s, command);
    edit(s, "b.ts");
    assert.equal(counted(desk).jobs.length, ends ? 2 : 1, command);
  }
});

test("a hostile command of 200,000 letters takes no time, here and in the recorder", () => {
  for (const command of ["a/".repeat(100_000), "git x ".repeat(33_000), `git${" ".repeat(200_000)}`, `x${"\n".repeat(199_000)}`]) {
    const desk = made();
    bash(session(desk), command);
    const from = performance.now();
    counted(desk);
    assert.ok(performance.now() - from < 2000, `${command.slice(0, 8)}: ${performance.now() - from} ms`);
  }
});

test("which commands may change files is judged as before", () => {
  const before = /\b(?:git\s+(?:\S+\s+)*?(?:checkout|restore|reset|stash|revert|apply|am|pull|merge|rebase|switch|clean|cherry-pick)|sed|perl|awk|mv|rm|cp|tee|patch|truncate|dd|python3?|node|npx|prettier|eslint|biome|ruff|black|gofmt|rustfmt|(?:\S*\s)?(?:format|fmt|fix))\b|>/;
  const parts = ["git", " ", "  ", "\n", "checkout", "am", "fix", "format", "x", "/", "-", "_", "sed", "é", "digit", ".", "merge", "cherry-pick", "'", "log"];
  let n = 7;
  const next = (below: number): number => (n = (n * 48271) % 2147483647) % below;
  for (let i = 0; i < 100_000; i++) {
    const command = Array.from({ length: 1 + next(9) }, () => parts[next(parts.length)]).join("");
    assert.equal(changes(command), before.test(command), JSON.stringify(command));
  }
});

test("what a sub-agent changed belongs to the job of its session, also from a folder of its own; what it was told is no request", () => {
  const desk = made();
  const s = session(desk).prompt("a redesign, please");
  edit(s, "a.ts");
  const h = helper(s);
  h.line({ type: "user", isSidechain: true, message: { role: "user", content: "rename this small thing" }, origin: { kind: "human" } });
  h.place = join(desk.project, "..", "a worktree that is gone");
  for (let i = 1; i <= 5; i++) call(h, "Edit", { file_path: join(desk.project, `h${i}.ts`), old_string: "a", new_string: "b" });
  call(h, "Write", { file_path: join(desk.project, "failed.ts"), content: "x" }, true);
  assert.deepEqual(shape(desk), ["6 files 6 lines large large"]);
  s.now = h.now;
  commit(s);
  assert.equal(counted(desk).jobs.length, 1, "the helper's edits were made before the commit");
});

test("a session that was taken up again holds copies: one job is counted once, also when it was forked", () => {
  const desk = made();
  const first = session(desk).prompt("support for a second colour");
  edit(first, "a.ts", 150);
  const copy = (): Session => {
    const s = session(desk, 500);
    appendFileSync(s.file, readFileSync(first.file));
    return s;
  };
  const [second, third] = [copy(), copy()];
  edit(second, "b.ts", 60);
  edit(third, "c.ts", 1);
  assert.deepEqual(shape(desk), ["3 files 211 lines large large"]);
  // what was committed before stays a job of its own
  const other = made();
  const one = session(other);
  edit(one, "a.ts");
  commit(one);
  edit(one, "b.ts");
  const again = session(other, 500);
  appendFileSync(again.file, readFileSync(one.file));
  edit(again, "c.ts");
  assert.deepEqual(counted(other).jobs.map((j) => j.files), [1, 2]);
});

test("the call of a job is the last line that the lists would have shown before its first edit", () => {
  const desk = made();
  const s = session(desk).prompt("is a redesign needed?").answer().prompt("just a small thing: the heading").answer().prompt("yes, go");
  edit(s, "a.ts");
  s.queued("and now migrate all of it");
  edit(s, "b.ts");
  commit(s);
  edit(s, "c.ts"); // committed by the agent in one go: no request before it, so no line
  assert.deepEqual(counted(desk).jobs.map((j) => j.call), ["small", "unsure"]);
  s.prompt("now commit, then support for French");
  commit(s);
  edit(s, "d.ts");
  s.prompt("redesign the whole thing", { promptSource: "sdk", origin: undefined });
  commit(s);
  s.prompt("redesign the whole thing", { promptSource: "sdk" }).prompt("typo", { isMeta: true });
  edit(s, "e.ts");
  assert.deepEqual(counted(desk).jobs.map((j) => j.call), ["small", "unsure", "large", "unsure"], "a script's request is counted nowhere");
});

test("R49: unsure is silent; 60 typed requests each give what 23.4 names", () => {
  const is = {
    small: ["rename this in `a.ts`", "not a redesign, just a typo", "fix the typo in the heading", "bump the version", "a small change to the footer", "a quick look and mend", "one line: the date is wrong", "Rename the button", "typo in a.ts and b.ts", "don't redesign it, this is a small fix", "quick: src/a.ts and src\\b.ts", "a typo in the “new feature” list", "rename the `migrate` script", 'the label says "from scratch", a typo', "a small one, it's in the menu"],
    large: ["support for French", "a new feature: export", "redesign the start page", "migrate the data", "change it everywhere", "update all files", "build it from scratch", "mend a.ts, b.ts and c.ts", "mend x/index.ts, y/index.ts and z/index.ts", "`a.py` `b.py` `c.py` disagree", "no more waiting: add support for dates", "Redesign it", "not the menu but the whole page, redesign"],
    unsure: [
      "fix the login bug", "look at `a.ts`", "fix the typo everywhere", "a small new feature", "rename it in all files", "quick redesign", "bump and migrate", "a typo and support for French", "small thing from scratch", "one line everywhere",
      "rename a.ts, b.ts and c.ts", "why does this fail?", "please go on", "yes", "read the logs", "the smallest one", "renaming is hard", "typos are fine", "newfeature", "a feature that is new",
      "do not redesign this", "no new feature here", "don't migrate anything", "don’t migrate anything", "not a small one", "look at https://example.invalid/a.ts https://example.invalid/b.ts https://example.invalid/c.ts", "see a.ts and b.ts", "see e.g. version 1.2.3", "no plan, rename it", "just do it: redesign", "first a plan for the migrate step", "the 'redesign' branch",
    ],
  };
  assert.ok(Object.values(is).flat().length >= 60);
  for (const [call, all] of Object.entries(is)) for (const text of all) assert.equal(hint(typed(text).text), call, text);
  // what was pasted, in a code block or quoted is not the person's
  for (const text of ['<pasted_content id="1">no plan, redesign everywhere</pasted_content id="1">\nrename it', "rename it\n```\nredesign everywhere\n```", "> migrate everywhere\nrename it"]) assert.equal(hint(typed(text).text), "small", text);
  assert.equal(hint(typed(`redesign ${"x".repeat(1200)}`).text), "unsure", "longer than what is typed by hand");
});

test("the marks of section 27", () => {
  assert.equal(verdict(39, 39, 10, 10), "too little data");
  assert.equal(verdict(100, 14, 14, 14), "too little data");
  assert.equal(verdict(40, 15, 10, 8), "pass");
  assert.equal(verdict(100, 35, 10, 7), "pass", "7 in 10 and twice the share, both just met");
  assert.equal(verdict(100, 36, 10, 7), "between", "not twice the share");
  assert.equal(verdict(100, 20, 10, 5), "between", "5 in 10");
  assert.equal(verdict(100, 20, 100, 49), "stop", "under 5 in 10");
  assert.equal(verdict(100, 60, 10, 6), "stop", "no better than the share");
  assert.equal(verdict(100, 20, 0, 0), "stop", "nothing was ever called large");
});

test("R48: on 90 small and 20 large jobs, lists that call every job small, or every job large, give no hint; under 15 large ones is too little data", () => {
  const history = (small: number, large: number): Desk => {
    const desk = made();
    const s = session(desk);
    for (let i = 0; i < small + large; i++) {
      edit(s.prompt("please do the next one"), "a.ts", i < small ? 1 : 200);
      commit(s);
    }
    return desk;
  };
  const all = history(90, 20);
  for (const [lists, lines] of [
    [{ small: ["please"], large: [] }, ["called small and wrong: 20", "called large and right: 0"]],
    [{ small: [], large: ["please"] }, ["called large and right: 20", "called large and wrong: 90"]],
  ] as const) {
    const h = read(all, lists);
    const out = measurement(count(h, new Set([all.project])), 1, h);
    for (const line of ["jobs: 110", "large jobs: 20", "share of large jobs in all: 18%", "verdict: stop (no hint before the work, ever", ...lines]) assert.ok(out.includes(line), `${line}\n${out}`);
  }
  const few = history(90, 14);
  assert.match(measurement(counted(few), 1, read(few)), /verdict: too little data/);
});

test("`adapt sizes`: you choose the projects; numbers only, nothing written, and only at a keyboard", async () => {
  const desk = made();
  const other = new Desk({ "z.ts": "z\n" });
  const s = session(desk).prompt("secretword redesign of the zebra page");
  edit(s, "zebrafile.ts", 300);
  const t = Object.assign(new Session(desk, new Date(Date.now() - 3600_000)), { place: other.project });
  t.prompt("rename otherword");
  t.tool("Write", { file_path: join(other.project, "otherfile.ts"), content: "x" }, {});
  const old = session(desk, 45 * 24 * 60);
  edit(old, "ancient.ts");
  const before = [print(desk.project), print(desk.claude), print(desk.home)];
  const run = async (answer: string, keyboard = true): Promise<string> => {
    let out = "";
    await sizes(undefined, { say: (x = "") => void (out += `${x}\n`), question: async (q) => ((out += q), answer), keyboard, env: desk.env });
    return out;
  };
  await assert.rejects(run("all", false), /Run it yourself/);
  // the command itself, started through a pipe
  assert.match(desk.adapt(["sizes"]).err, /`adapt sizes` asks you which projects take part\. Run it yourself/);
  assert.match(await run(""), /No project chosen/);
  const listed = await run("all");
  assert.match(listed, /1 {2}1 jobs/);
  assert.match(listed, /2 {2}1 jobs/);
  assert.match(listed, /projects chosen: 2\njobs: 2\nlarge jobs: 1\n/);
  const one = await run("1");
  assert.match(one, /projects chosen: 1\njobs: 1\n/);
  const report = listed.slice(listed.indexOf("Measurement"));
  assert.doesNotMatch(report, /secretword|otherword|zebra|otherfile|ancient|project[\\/]|adapt-collect|[\\/]tmp/i);
  assert.doesNotMatch(listed, /secretword|otherword|zebra|otherfile/);
  assert.deepEqual([print(desk.project), print(desk.claude), print(desk.home)], before);
});

test("a large file is read in pieces: lines of megabytes, and one too long to read is said", () => {
  const desk = made();
  const s = session(desk);
  edit(s, "a.ts");
  const big = "y".repeat(3_000_000);
  for (let i = 0; i < 8; i++) s.tool("Read", { file_path: "b" }, { content: big });
  edit(s, "b.ts");
  s.tool("Read", { file_path: "b" }, { content: "y".repeat(17_000_000) });
  edit(s, "c.ts");
  s.raw('{"type":"user", half a line');
  const h = read(desk);
  assert.equal(h.long, 1);
  assert.deepEqual(count(h, new Set([desk.project])).jobs.map((j) => j.files), [3]);
});
