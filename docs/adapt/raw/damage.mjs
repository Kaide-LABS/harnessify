// Makes one small damage at a time in a copy of the collector and looks whether the tests notice. node docs/adapt/raw/damage.mjs [from] [to]
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../../", import.meta.url));
// file, old text, new text, the test file that should notice, what it means
const ALL = [
  // no damage: these have to come out as NOT SEEN, or "noticed" means nothing
  ...["record", "store", "count", "git", "switch", "filter"].map((t) => ["types.ts", "export type Author", "export type Author", t, `control, nothing changed (${t})`]),
  ["transcript.ts", 'e.origin?.kind === "human" && e.isMeta !== true &&', 'e.origin?.kind !== "task-notification" &&', "record", "a planned prompt counts as typed"],
  ["transcript.ts", 'if (e.isSidechain === true ||', 'if (', "record", "prompts to sub-agents count as typed"],
  ["transcript.ts", 'a.origin?.kind === "human" && a.isMeta !== true', 'true', "record", "a queued message of a program counts as typed"],
  ["transcript.ts", '.replace(/^[ \\t]*>.*$/gm, "")', '', "record", "quoted lines are kept"],
  ["transcript.ts", '(?:<\\/pasted_content(?: id="\\1")?>|$)', '<\\/pasted_content(?: id="[^"]*")?>', "record", "a false end mark lets pasted text out"],
  ["transcript.ts", 'c.offset += length + 1;', 'c.offset += length;', "record", "reading goes on at the wrong place"],
  ["transcript.ts", 'if (e.isApiErrorMessage === true ||', 'if (', "count", "an error of the service is an answer"],
  ["claude.ts", 'text: theirs ? text : null', 'text', "record", "the words of programs are kept"],
  ["claude.ts", 'if (f.at >= desk.since) yield f', 'yield f', "record", "live also records what was before the yes"],
  ["seal.ts", 'if (!rule.authors.includes(d.author))', 'if (false)', "record", "a source may name anybody as the writer"],
  ["seal.ts", 'text = f.taken * 2 > text.length ? null : f.text;', 'text = f.text;', "record", "a text that is mostly secret is kept"],
  ["seal.ts", 'body[name] = typeof value === "string" ? clean(value) : value;', 'body[name] = value;', "record", "names of tools are not filtered"],
  ["filter.ts", 'input.replace(HIDDEN, "")', 'input', "filter", "hidden characters hide a key"],
  ["filter.ts", '(m) => luhn(m)', '() => false', "filter", "card numbers under the wrong label"],
  ["filter.ts", 'if (count !== before) throw', 'if (false) throw', "filter", "the last look of the filter is gone"],
  ["store.ts", 'if (r.v !== 1) return "other";', '', "store", "newer versions are read as if known"],
  ["store.ts", 'last[0] === 10 ? "" : "\\n"', '""', "store", "half a line spoils the next record"],
  ["store.ts", 'openSync(this.events(project), "a+", 0o600)', 'openSync(this.events(project), "a+", 0o644)', "store", "others can read the record"],
  ["store.ts", '> 10_000) rmSync(lock', '> 10_000_000) rmSync(lock', "store", "a lock left behind holds for hours"],
  ["core.ts", 'if (known.has(key) || forgotten.has(key)) continue;', 'if (known.has(key)) continue;', "store", "forgotten events come back"],
  ["hook.ts", 'writeFileSync(rest, "", { mode: 0o600 });', '', "store", "no rest after a failure"],
  ["hook.ts", 'const clock = setTimeout(() => process.exit(0), LONGEST);', 'const clock = setTimeout(() => {}, 0);', "switch", "a hook without a deadline"],
  ["hook.ts", 'limit(2000);', '', "git", "git without a limit in a hook"],
  ["plugin.ts", 'found[st.isFile() && ours(path, st.size) ? "ours" : "theirs"]', 'found["ours"]', "switch", "off removes other people's files"],
  ["plugin.ts", '["SessionEnd", "Interrupt"].includes(e) ? run : { ...run, async: true }', 'run', "switch", "hooks are waited for"],
  ["gitrun.ts", '!/^(?:GIT_|NODE_|LD_|DYLD_)/i.test(k)', 'true', "git", "git gets the variables of the project"],
  ["cli.ts", '!/[\\\\/]node_modules([\\\\/]|$)/.test(p)', 'true', "git", "a program of a package is taken for git"],
  ["sources/git.ts", 'if (look && !busy.now)', 'if (look)', "git", "judged while the assistant is at work"],
  ["sources/git.ts", 'if ((branch ??= branchOf(desk)) !== w.branch) return false;', '', "git", "a change of branch is a correction"],
  ["sources/git.ts", 'w.lines = split(w.lines, removed).gone;', '', "git", "the assistant's own changes are the person's"],
  ["count.ts", 'if (!during && t.opener === null)', 'if (t.opener === null)', "count", "a queued message begins a turn"],
  ["count.ts", 'r.body.unsure === true ? "unclear" : "yes"', '"yes"', "git", "what is unsure is counted"],
  ["count.ts", 'if (t.verdict !== "unclear") s.all++;', 's.all++;', "count", "unclear turns count as none in the A/A check"],
  ["judge.ts", 'same >= 0.8', 'same >= 0.3', "count", "a loosely similar prompt is a complaint"],
];
const some = ALL.slice(Number(process.argv[2] ?? 0), Number(process.argv[3] ?? ALL.length));
let next = 0;
async function lane() {
  while (next < some.length) {
    const [file, from, to, test, what] = some[next++];
    const dir = mkdtempSync(join(tmpdir(), "damage-"));
    try {
      cpSync(join(root, "src"), join(dir, "src"), { recursive: true });
      cpSync(join(root, "docs/adapt"), join(dir, "docs/adapt"), { recursive: true });
      cpSync(join(root, "package.json"), join(dir, "package.json"));
      const path = join(dir, "src/adapt/collect", file);
      const text = readFileSync(path, "utf8");
      if (text.split(from).length !== 2) { console.log(`NOT MADE  ${file}: ${what}`); continue; }
      writeFileSync(path, text.replace(from, () => to));
      const p = spawn(process.execPath, ["--no-warnings", "--test", "--test-reporter=tap", join(dir, `src/adapt/collect/${test}.test.ts`)], { stdio: ["ignore", "pipe", "ignore"] });
      let out = "";
      p.stdout.on("data", (b) => (out += b));
      await new Promise((done) => p.on("close", done));
      const failed = [...out.matchAll(/^\s*not ok \d+ - (.*)$/gm)].map((m) => m[1]).filter((n) => !["recording", "the record", "turns", "live", "switching"].includes(n));
      console.log(`${failed.length > 0 ? "noticed   " : "NOT SEEN  "}${file}: ${what}${failed.length > 0 ? ` <- ${test}.test.ts: ${failed[0].slice(0, 70)}` : ""}`);
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    }
  }
}
await Promise.all([lane(), lane()]);
