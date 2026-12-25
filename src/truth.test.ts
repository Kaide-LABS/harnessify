// Every sentence that an answer about callers can contain, against every kind of thing that can not be looked at and every kind of place where the name can stand.
// The truth comes from the table and from a plain search of the files, never from the tool. A sentence that is not in SENTENCES fails the test, so a new one needs its own check.
// (docs/results/SEARCH_FINAL_FIXES.md; the fault it guards against: "seen in one place only" beside other places, and places that the second question no longer names.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { HfyIndex } from "./index.ts";
import { buildPack } from "./pack.ts";
import { OUTSIDE } from "./words.ts";

type Files = Record<string, string | Buffer>;
const git = (d: string, ...a: string[]): void => void execFileSync("git", ["-c", "user.name=x", "-c", "user.email=x@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...a], { cwd: d, stdio: "ignore" });
function put(d: string, files: Files): void {
  for (const [p, t] of Object.entries(files)) {
    mkdirSync(dirname(join(d, p)), { recursive: true });
    writeFileSync(join(d, p), t);
  }
}
const bytes = (start: string, size = 0): Buffer => Buffer.concat([Buffer.from(`${start}\0 target_fn(1) `, "latin1"), Buffer.alloc(size)]);

// ---- what can not be looked at -----------------------------------------------------------------------------------------------------

/** `weak`: "none found" must not be said beside it, and the answer names it like this. `beside`: the sentence that names it without weakening the answer. `counts`: how many files it is for git. */
interface Hidden { readonly make: (d: string) => void; readonly weak?: string; readonly beside?: string; readonly counts: number }
const HIDDEN: Record<string, Hidden> = {
  "too large": { make: (d) => put(d, { "big.dat": Buffer.concat([Buffer.from("target_fn(1)\n"), Buffer.alloc(5_000_001, "x\n")]) }), weak: "big.dat (too large)", counts: 1 },
  "a repository inside": { make: (d) => { put(d, { "in/v.erb": "target_fn(1)\n" }); git(join(d, "in"), "init", "-q"); }, weak: "in/ (a folder that is not searched)", counts: 1 },
  "a file that is gone": { make: (d) => { put(d, { "gone.py": "target_fn(1)\n" }); git(d, "add", "gone.py"); rmSync(join(d, "gone.py")); }, weak: "gone.py (missing or not readable)", counts: 1 },
  "over the limit": { make: (d) => put(d, { "x.log": "x\n".repeat(1500) }), weak: "x.log (over the limit for all files outside the index)", counts: 1 },
  "over the limit for zero bytes": { make: (d) => put(d, { "x.bin": bytes("x", 500) }), weak: "x.bin (over the limit for files with zero bytes)", counts: 1 },
  "not clear": { make: (d) => put(d, { "odd.md": "\u00e9target_fn\n" }), weak: "odd.md (holds its letters, in text that is not clear)", counts: 1 },
  ...(process.platform === "win32" ? {} : { "a link that leads out": { make: (d: string) => symlinkSync(tmpdir(), join(d, "link")), weak: "link (a link to something that is not searched)", counts: 1 } }),
  "packed": { make: (d) => put(d, { "x.zip": bytes("PK\x03\x04") }), beside: "1 packed file was not opened: x.zip", counts: 1 },
  "a tar": { make: (d) => put(d, { "x.gem": Buffer.concat([Buffer.from("data.txt".padEnd(257, "\0")), Buffer.from("ustar\0target_fn(1)")]) }), beside: "1 packed file was not opened: x.gem", counts: 1 },
  "a program": { make: (d) => put(d, { "x.so": bytes("\x7fELF") }), beside: "1 program or library was not searched: x.so", counts: 1 },
  "a picture": { make: (d) => put(d, { "x.png": bytes("\x89PNG") }), beside: "1 picture, sound or font was not searched", counts: 1 },
  "a secret": { make: (d) => put(d, { ".env": "target_fn\n" }), beside: "1 file whose name looks like a secret was not looked at: .env", counts: 1 },
  "a submodule": { make: (d) => { git(d, "update-index", "--add", "--cacheinfo", "160000,1234567890123456789012345678901234567890,sub"); mkdirSync(join(d, "sub")); }, beside: "submodules that are not checked out, or files replaced by an empty folder: sub", counts: 1 },
  "ignored": { make: (d) => put(d, { "out/b.js": "target_fn(1);\n" }), beside: "git ignores, so not looked at: out/", counts: 0 },
};
const [weak, beside] = [Object.keys(HIDDEN).filter((h) => HIDDEN[h]?.weak !== undefined), Object.keys(HIDDEN).filter((h) => HIDDEN[h]?.beside !== undefined && h !== "packed")];
/** Alone, each weak one with one that is only named, all of a sort, and all. */
const TOGETHER: string[][] = [[], ...Object.keys(HIDDEN).map((h) => [h]), ...weak.map((w, i) => [w, beside[i % beside.length] as string]), weak, beside, [...weak, ...beside]];

// ---- where the name can stand ------------------------------------------------------------------------------------------------------

/** What the scanner of code must say of the files: how many certain calls, uses without a call, calls in tests and in the definition itself. The other places are found by `search`. */
interface Use { readonly files: Files; readonly calls?: number; readonly values?: number; readonly tests?: number; readonly own?: number; readonly unsure?: number }
const DEFINITION = "def target_fn(x):\n    return x\n";
const USES: Record<string, Use> = {
  "nowhere else": { files: {} },
  "three lines of a template": { files: { "v.erb": "<%= target_fn(1) %>\n<%= target_fn(2) %>\nx\n<%= target_fn(3) %>\n" } },
  "two templates and a Makefile": { files: { "v.erb": "target_fn\n", "w.haml": "target_fn\ntarget_fn\n", Makefile: "all:\n\ttarget_fn\n" } },
  "a text that is indexed": { files: { "b.md": "Use target_fn here.\n" } },
  "a text that is indexed and a template": { files: { "b.md": "Use target_fn here.\n", "v.erb": "target_fn(1)\n" } },
  "after a backslash": { files: { "b.py": 'x = "a\\ntarget_fn"\n' } },
  "after a backslash, and a template": { files: { "b.py": 'x = "a\\ntarget_fn"\n', "v.erb": "target_fn(1)\n" } },
  "with a hyphen": { files: { "b.html": "<target-fn></target-fn>\n" } },
  "with a hyphen, in a template": { files: { "v.vue": "<target-fn/>\n\n<target-fn/> target_fn\n" } },
  "a folder that is not indexed": { files: { "vendor/b.py": "target_fn(1)\ntarget_fn(2)\n" } },
  "a value": { files: { "b.py": "from a import target_fn\nx = go(target_fn)\n" }, values: 1 },
  "a string that looks like a call, and a template": { files: { "b.py": "x = 'target_fn(1)'\n", "v.erb": "target_fn(1)\n" }, unsure: 1 },
  "a test": { files: { "tests/test_a.py": "target_fn(1)\n", "v.erb": "target_fn(1)\n" }, tests: 1 },
  "its own definition": { files: { "a.py": "def target_fn(x):\n    return target_fn(x - 1)\n", "v.erb": "target_fn(1)\n" }, own: 1 },
  "two calls": { files: { "b.py": "target_fn(1)\n\n\ntarget_fn(2)\n", "v.erb": "target_fn(1)\n" }, calls: 2 },
};

/** Every line of the files that holds the name, and whether it is written with a hyphen only. */
function search(files: Files): Map<string, boolean> {
  const out = new Map<string, boolean>();
  for (const [path, text] of Object.entries(files)) String(text).split("\n").forEach((l, i) => {
    const line = l.replace(/\\[a-z]/g, "  ");
    if (/\btarget_fn\b/.test(line)) out.set(`${path}:${i + 1}`, false);
    else if (/\btarget-fn\b/.test(line)) out.set(`${path}:${i + 1}`, true);
  });
  return out;
}
const INDEXED = /^(?!vendor\/).*\.(?:py|md|html)$/;

// ---- the sentences -----------------------------------------------------------------------------------------------------------------

interface Truth {
  readonly use: Use;
  readonly files: Files;
  /** All places that the tool can see, with "is it another spelling?" */
  readonly all: ReadonlyMap<string, boolean>;
  readonly weak: readonly string[];
  readonly beside: readonly string[];
  readonly count: number;
  readonly git: boolean;
  /** The whole answer. */
  readonly answer: string;
}
const PLACES = String.raw`(?:[\w./]+:[\d,]+(?:, and \d+ more)?(?:, )?)+`;
/** "a.py:1,3, b.py:2" */
const placesIn = (s: string): string[] => [...s.matchAll(/([\w./]+):(\d+(?:,\d+)*)/g)].flatMap((m) => (m[2] as string).split(",").map((l) => `${m[1]}:${l}`));
const real = (s: string, t: Truth): void => { for (const p of placesIn(s)) assert.ok(t.all.has(p), `the name does not stand in ${p}`); };
const SCOPE = "only indexed files that the name leads to were searched, so it may stand in others";
const UNSEEN = String.raw`not looked at, or not clear, and may hold`;
/** The places in files that the answer says it has searched. */
const searched = (t: Truth): [string, boolean][] => {
  const all = [...t.all];
  if (t.answer.includes("every file outside the index")) return all.filter(([p]) => INDEXED.test(p.replace(/:\d+$/, "")));
  return all;
};
const unseen = (list: string, t: Truth): void => {
  const more = Number(/, and (\d+) more$/.exec(list)?.[1] ?? 0);
  const named = t.weak.filter((w) => list.includes(w));
  if (t.answer.includes(SCOPE)) assert.ok(named.length > 0 && named.length + more <= t.weak.length); // the rest is in the files that were not searched
  else assert.equal(named.length + more, t.weak.length, "each thing that was not looked at is named or counted");
  assert.equal(list.replace(/, and \d+ more$/, "").length, named.join(", ").length, "and nothing else is");
};
const SENTENCES: [RegExp, (m: RegExpExecArray, t: Truth) => void][] = [
  [/^calls of target_fn: none found outside (\S+:\d+), the only place of the name in the (\d+) files? (that git does not ignore|of this folder)$/, (m, t) => {
    assert.deepEqual([...t.all.keys()], [m[1]]);
    assert.deepEqual(t.weak, []);
    assert.equal(Number(m[2]), t.count);
    assert.equal(m[3] === "that git does not ignore", t.git);
  }],
  [/^calls of target_fn: (\d+) found, (?:all )?shown$/, (m, t) => assert.equal(Number(m[1]), t.use.calls)],
  [new RegExp(String.raw`^calls of target_fn: no certain call( outside tests and its own definition)?(?:, but (\d+) other places? with "target_fn\(" not counted as (?:a call|calls), the likeliest first: 1 in a string \((${PLACES})\))?$`), (m, t) => {
    assert.equal(t.use.calls ?? 0, 0);
    if (m[1] === undefined) assert.equal((t.use.tests ?? 0) + (t.use.own ?? 0), 0);
    assert.equal(Number(m[2] ?? 0), t.use.unsure ?? 0);
    real(m[3] ?? "", t);
  }],
  [/^every indexed code file that the name leads to was read \((\d+)\)$/, (m, t) => assert.equal(Number(m[1]), Object.entries(t.files).filter(([p, x]) => p.endsWith(".py") && INDEXED.test(p) && /\btarget_fn/.test(String(x))).length)],
  [/^uses without a call \(passed on, assigned, or a type\): (\d+) found, (?:all )?shown$/, (m, t) => assert.equal(Number(m[1]), t.use.values)],
  [new RegExp(`^imports, not shown: (${PLACES})$`), (m, t) => real(m[1] as string, t)],
  [new RegExp(`^calls in tests, not shown: (${PLACES})$`), (m, t) => { real(m[1] as string, t); assert.equal(placesIn(m[1] as string).length, t.use.tests); }],
  [new RegExp(`^calls inside a definition of target_fn itself, not shown: (${PLACES})$`), (m, t) => { real(m[1] as string, t); assert.equal(placesIn(m[1] as string).length, t.use.own); }],
  [/^the name also stands in the text in (at least )?(\d+) other places?(?:, written in another way in (\d+) of them)?: (.*)$/, (m, t) => {
    real(m[4] as string, t);
    assert.equal(m[1] !== undefined, t.answer.includes(SCOPE), "the number is exact only if every file was searched");
    const rest = t.answer.replace(m[0], "");
    const others = searched(t).filter(([p]) => !placesIn(rest).includes(p) && (!t.answer.includes(SCOPE) || INDEXED.test(p.replace(/:\d+$/, ""))));
    if (t.use.values !== undefined) others.splice(0, others.length, ...others.filter(([p]) => p !== "b.py:2")); // it is shown
    assert.equal(Number(m[2]), others.length, "the number of other places");
    assert.equal(Number(m[3] ?? 0), others.filter(([, other]) => other).length, "how many of them are written in another way");
  }],
  [new RegExp(`^the name was seen in one place only, but this was ${UNSEEN} it: (.*)$`), (m, t) => {
    assert.equal(searched(t).length, 1, "it was seen elsewhere too");
    assert.doesNotMatch(t.answer, /also stands/);
    unseen(m[1] as string, t);
  }],
  [new RegExp(`^this was ${UNSEEN} the name too: (.*)$`), (m, t) => { assert.ok(searched(t).length > 1); unseen(m[1] as string, t); }],
  [new RegExp(`^${SCOPE}$`), () => {}], // true of every answer; what must follow from its absence is checked below
  [/^some of the places named here may be calls$/, () => {}],
  // the lines after the first
  [new RegExp(`^(?:definition of|not a call of) target_fn(?:, not a call)?: (${PLACES})$`), (m, t) => real(m[1] as string, t)],
  [/^That line, which the index lists as a definition: def target_fn\(x\):$/, () => {}],
  [/^Calls that do not write the name as a word of its own \(by a framework, an operator, or a name made at run time\) can not be seen$/, () => {}],
];

function check(answer: string, t: Omit<Truth, "answer">): void {
  const truth: Truth = { ...t, answer };
  const seen = new Set<string>();
  for (const s of answer.split("\n").flatMap((l) => (l.startsWith("That line") ? [l] : l.split("; ")))) {
    assert.ok(!seen.has(s), `said twice: ${s}`);
    seen.add(s);
    if (t.beside.includes(s) || (/^\d+ packed files were not opened: /.test(s) && t.beside.some((b) => b.includes("packed")))) continue;
    const known = SENTENCES.map(([p, truthOf]) => [p.exec(s), truthOf] as const).filter(([m]) => m !== null);
    assert.equal(known.length, 1, `a sentence that this test does not know: ${s}`);
    (known[0]?.[1] as (m: RegExpExecArray, t: Truth) => void)(known[0]?.[0] as RegExpExecArray, truth);
  }
  if ((t.use.calls ?? 0) > 0 || answer.includes(SCOPE)) return; // it says that it has not looked everywhere
  for (const b of t.beside) assert.ok(answer.includes(b), `not said: ${b}`);
  if (t.weak.length > 0) assert.match(answer, new RegExp(UNSEEN));
  for (const p of t.all.keys()) if (t.all.size <= 5) assert.ok(placesIn(answer).includes(p) || p === "b.py:2" && t.use.values === 1, `not named: ${p}`);
}

/** Asks with a new index, and again, as another process would, with what the index keeps. */
function ask(d: string): string[] {
  rmSync(join(d, ".hfy"), { recursive: true, force: true });
  return [0, 1].map(() => {
    const ix = new HfyIndex(d, join(d, ".hfy/index.db"));
    ix.update();
    const lines = buildPack(ix, "what calls target_fn()?", { save: false }).text.split("\n");
    ix.close();
    return lines.slice(lines.findIndex((l) => l.startsWith("calls of ")), lines.findIndex((l) => l.startsWith("words of the question"))).join("\n");
  });
}

function table(d: string, name: string, t: Pick<Truth, "weak" | "beside" | "git"> & { count: number }): void {
  for (const [where, use] of Object.entries(USES)) {
    const files: Files = { "a.py": DEFINITION, ...use.files };
    put(d, files);
    const [first, second] = ask(d) as [string, string];
    const away = !t.git && files["vendor/b.py"] !== undefined; // without git such a folder is not searched
    const visible: Files = away ? { "a.py": DEFINITION } : files;
    const weak = away && !t.weak.includes("every file outside the index") ? [...t.weak, "vendor/ (a folder that is not searched)"] : t.weak;
    try {
      check(first, { ...t, weak, use, files, all: search(visible), count: t.count + Object.keys(files).length });
      assert.equal(second, first, "the second question gives another answer");
    } catch (e) {
      throw new Error(`${name} / ${where}: ${(e as Error).message}\n${first}`, { cause: e });
    }
    for (const p of Object.keys(files)) rmSync(join(d, p));
  }
}

const limits = { ...OUTSIDE };
for (const part of [0, 1, 2, 3]) test(`every sentence is true, whatever could not be looked at and wherever the name stands, the first time and the second (part ${part + 1})`, () => {
  try {
    Object.assign(OUTSIDE, { most: 2500, zeros: 400 });
    TOGETHER.forEach((names, i) => {
      if (i % 4 !== part) return;
      const d = mkdtempSync(join(tmpdir(), "hfy-truth-"));
      git(d, "init", "-q");
      put(d, { ".gitignore": "out/\n.hfy/\n" });
      const hidden = names.map((n) => HIDDEN[n] as Hidden);
      for (const h of hidden) h.make(d);
      const is = (k: "weak" | "beside"): string[] => hidden.flatMap((h) => h[k] ?? []);
      table(d, names.join(" + ") || "nothing hidden", { weak: is("weak"), beside: is("beside"), git: true, count: 1 + hidden.reduce((n, h) => n + h.counts, 0) });
      rmSync(d, { recursive: true, force: true, maxRetries: 3 });
    });
  } finally {
    Object.assign(OUTSIDE, limits);
  }
});

test("every sentence is true where there is no git: alone, with node_modules/, and with a file that looks like a secret", () => {
  const CASES: [string, Files, string[]][] = [
    ["alone", {}, []],
    ["node_modules/", { "node_modules/x.js": "target_fn(1);\n" }, ["node_modules/ (a folder that is not searched)"]],
    ["a secret", { ".env": "target_fn\n" }, ["every file outside the index", "files left out because their names look like secrets, or that git does not list"]],
  ];
  for (const [name, files, weakened] of CASES) {
    const d = mkdtempSync(join(tmpdir(), "hfy-truth-"));
    put(d, files);
    table(d, name, { weak: weakened, beside: [], git: false, count: 0 });
    rmSync(d, { recursive: true, force: true, maxRetries: 3 });
  }
});
