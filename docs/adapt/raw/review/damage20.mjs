// 20 small damages of the reviewer, one at a time in a copy: does the suite notice? node docs/adapt/raw/review/damage20.mjs
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../../../", import.meta.url));
const ALL = [
  ["transcript.ts", '!["system", "sdk"].includes(e.promptSource)', "true", "a prompt of the SDK counts as typed"],
  ["transcript.ts", 'const TYPED = { chars: 1000, lines: 6 };', "const TYPED = { chars: 3000, lines: 60 };", "long prompts are kept"],
  ["transcript.ts", '.replace(/```[^]*?(?:```|$)/g, " ")', "", "code blocks are kept"],
  ["transcript.ts", "text = text.replace(HOST, \" \");", "", "text of the program inside a prompt is kept"],
  ["transcript.ts", "if (fstatSync(fd).size < c.offset) Object.assign(c, start());", "", "a file that was cut is never read again"],
  ["transcript.ts", "e.isCompactSummary === true", "false", "a summary by Claude is a prompt"],
  ["claude.ts", "inside(sessions(desk.claude), file)", "true", "any file named by a hook is read"],
  ["claude.ts", "if (now - s.at > FORGET_AFTER) delete seen[path];", "", "paths of sessions are kept for ever"],
  ["filter.ts", 'if (input.length > LONGEST) throw new Error("text too long for the filter");', "", "no limit on the length in the filter"],
  ["filter.ts", '["LOGIN", ', '["LOGIN", /(?!)/g], ["X", ', "logins in addresses under another label"],
  ["filter.ts", '.normalize("NFD").replace(/\\p{M}/gu, "")', "", "accents in the person's list"],
  ["seal.ts", "if (rule === undefined) throw", "if (false) throw", "a kind that was not announced"],
  ["seal.ts", "at + rule.days * DAY", "now + rule.days * DAY", "the 90 days begin at the reading"],
  ["store.ts", "if (size > LARGEST) throw", "if (false) throw", "no limit on the size of the record"],
  ["store.ts", '["config" /*never*/]', "", "control: can not be made"],
  ["hook.ts", 'if (c?.projects[id] === undefined) return;', "if (c === null) return;", "forgotten while we waited"],
  ["hook.ts", "c.projects[id]?.on[s.manifest.name] === undefined", "false", "switched off while we waited"],
  ["core.ts", "if (Date.parse(r.expires_at) > Date.now()) sealed.push(r);", "sealed.push(r);", "events past their time are stored"],
  ["cli.ts", "store.addForgotten(id, [what]);", "", "forgotten events come back"],
  ["cli.ts", 'if (d === "never") {}', "", "control: can not be made"],
  ["sources/git.ts", "at - w.at > HALF_HOUR", "false", "after the half hour it is still sure"],
  ["sources/history.ts", "!ofProject(desk, file)", "false", "sessions of another project with a like name"],
  ["access.ts", "return chmodSync(folder, 0o700)", "return", "an old folder stays open to others"],
];
let next = 0;
async function lane() {
  while (next < ALL.length) {
    const [file, from, to, what] = ALL[next++];
    const dir = mkdtempSync(join(tmpdir(), "damage-"));
    try {
      cpSync(join(root, "src"), join(dir, "src"), { recursive: true }); cpSync(join(root, "docs/adapt"), join(dir, "docs/adapt"), { recursive: true }); cpSync(join(root, "package.json"), join(dir, "package.json"));
      const path = join(dir, "src/adapt/collect", file); const text = readFileSync(path, "utf8");
      if (text.split(from).length !== 2) { console.log(`NOT MADE  ${file}: ${what} (${text.split(from).length - 1} places)`); continue; }
      writeFileSync(path, text.replace(from, () => to));
      const p = spawn(process.execPath, ["--no-warnings", "--test", "--test-concurrency=2", "--test-reporter=tap", ...["record", "store", "count", "git", "switch", "filter"].map((t) => join(dir, `src/adapt/collect/${t}.test.ts`))], { stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, ADAPT_CLAUDE: "" } });
      let out = ""; p.stdout.on("data", (b) => (out += b)); await new Promise((ok) => p.on("close", ok));
      const failed = [...out.matchAll(/^\s*not ok \d+ - (.*)$/gm)].map((m) => m[1]).filter((n) => n.length > 14 && !/the time of each hook/.test(n));
      console.log(`${failed.length ? "noticed   " : "NOT SEEN  "}${file}: ${what}${failed.length ? ` <- ${failed[0].slice(0, 80)}` : ""}`);
    } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
  }
}
await Promise.all([lane(), lane(), lane()]);
