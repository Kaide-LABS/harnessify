// New small damages, one at a time; each must be noticed by at least one test file.  node mutate.mjs REPO WORKDIR PART PARTS
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
const [repo, work, part, parts] = process.argv.slice(2);
const M = [
  ["tree", "commits counted along every parent, not the first", '"--first-parent", ', "", "around joined limit"],
  ["tree", "undone commit moves the start", "(base.head !== null && newCommits(root, from, base.head).length === 0)", "false", "around state"],
  ["tree", "own rules file info/exclude not looked at", "JSON.stringify([seen.ignore, list])", "JSON.stringify([seen.ignore])", "around"],
  ["tree", "unlisted: more than 2,000 files copied", "if (++files > MAX_COPIES.files || bytes", "if (bytes", "state limit"],
  ["tree", "more than 50 MB copied", "|| bytes > MAX_COPIES.bytes", "", "state limit"],
  ["tree", "a skipped file is counted later", "if (bytes !== null && sha256 === null) entries.delete(path);\n    else ", "", "state around limit"],
  ["tree", "git is given half an hour", "ms: 60_000", "ms: 1_800_000", "review hostile"],
  ["tree", "work tree set to another place is taken", '|| !within(root, at)) throw', "|| false) throw", "hostile review"],
  ["state", "lock not looked at before a record is replaced", 'if (textOf(lock) !== token) throw', "if (false) throw", "crash state"],
  ["state", "another's lock is taken away at the end", "if (textOf(lock) === token) patient", "patient", "crash state"],
  ["state", "a lock is old after 3 s", "STALE_MS = 30_000", "STALE_MS = 3_000", "crash state"],
  ["state", "a torn ledger line swallows the next", '|| text.endsWith("\\n") ? "" : "\\n"', '|| true ? "" : "\\n"', "crash around state"],
  ["state", "unknown settings are passed over", "if (!Object.hasOwn(SETTINGS, k)) throw", "if (false) throw", "state limit"],
  ["state", "settings of one folder count for all", "=== root) settings = merged", "!== '') settings = merged", "state limit"],
  ["state", "host key kept in clear", "hash(settings.host_key) }", "settings.host_key }", "limit state"],
  ["state", "closed tasks kept for ever", "> MONTH_MS) rmSync(join(box.dir, taskFile", "> 1e15) rmSync(join(box.dir, taskFile", "state crash"],
  ["state", "folder open to others", "tasks\"), { recursive: true, mode: 0o700 }", "tasks\"), { recursive: true }", "state"],
  ["task", "copies kept after the close", "dropCopies(box, t.task);\n  t.pending", "t.pending", "state limit crash"],
  ["task", "forgotten tasks stay open", "since(old.updated) > FORGOTTEN_MS", "false", "state limit"],
  ["task", "a later count is replaced by an older one", "c.at >= t.counted_at", "true", "limit state"],
  ["task", "forgiven folder also forgives its namesakes", "c.path.startsWith(`${p}/`)", "c.path.startsWith(p)", "limit"],
  ["task", "a pending ledger line is not made up at the next start", "if (old.pending !== null) finish(box, old);\n      else if", "if", "crash"],
  ["task", "a closed task can be started again", "if (mine?.closed) throw", "if (false) throw", "state limit"],
  ["budget", "exception above the first estimate", "t.exception === null ? 0 : first", "t.exception === null ? 0 : first * 2", "budget"],
  ["budget", "over the end line by one is let through", "counted > line;", "counted > line + 1;", "budget"],
  ["budget", "size stops at the refuse line", 'above(t.send_back_above) ? ["size"]', 'above(t.refuse_above) ? ["size"]', "budget"],
  ["budget", "a refused claim is not used up", "t.exception_claims++;", "", "budget"],
  ["budget", "no plan is not noted", 't.notes.push("no-plan");', "", "budget limit"],
  ["text", "unknown size reads as within the budget", "if (v.counted === null) return `hfy-limit: the size of this task is not known", "if (false) return `hfy-limit: the size of this task is not known", "budget state limit"],
  ["findings", "unfinished code only once", 'stubs: "always"', 'stubs: "once"', "joined"],
];
const dir = join(work, `m${part}`);
if (!existsSync(dir)) execFileSync("git", ["clone", "-q", repo, dir]);
for (const [i, [file, what, from, to, tests]] of M.entries()) {
  if (i % Number(parts) !== Number(part)) continue;
  const p = join(dir, `src/limit/${file}.ts`), text = readFileSync(p, "utf8");
  if (text.split(from).length !== 2) { console.log(`NOT APPLIED | ${file} | ${what} | ${text.split(from).length - 1}`); continue; }
  writeFileSync(p, text.replace(from, () => to)); let by = "";
  for (const t of tests.split(" ")) { const r = spawnSync(process.execPath, ["--no-warnings", "--test", "--test-reporter=tap", `src/limit/${t}.test.ts`], { cwd: dir, encoding: "utf8", timeout: 150000 }); if (r.status !== 0) { by = [...r.stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map((x) => x[1].slice(0, 80)).join("; "); break; } }
  console.log(`${by === "" ? "NOT NOTICED" : "noticed"} | ${file} | ${what} | ${by}`); writeFileSync(p, text);
}
