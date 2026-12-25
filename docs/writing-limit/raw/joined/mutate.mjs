// The damage script of the review and of its fixes, with its places brought up to date after the trim, and damages for phases 3 and 4 and what was decided when they
// were joined. Damages the code in small ways, one at a time, and runs the tests that should notice (the last column), or those of phases 1 and 2.
//   node --no-warnings mutate.mjs REPO WORKDIR PART PARTS      (WORKDIR gets one clone per part)
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
const [repo, work, part, parts] = process.argv.slice(2);
const M = [
  ["tree", "monitor program not switched off", '["core.fsmonitor", "false"], ', ""],
  ["tree", "filters not switched off", "[...drivers].flatMap", "([] as string[]).flatMap"],
  ["tree", "replaced objects are honoured", '"--no-replace-objects", ', ""],
  ["tree", "a folder that links outside is read", "if (inside.get(folder) !== true) {", "if (false) {"],
  ["tree", "network protocols allowed", 'GIT_ALLOW_PROTOCOL: "none", GIT_NO_LAZY_FETCH: "1", ', ""],
  ["tree", "GIT_* variables of the caller are kept", 'filter(([k]) => !k.toUpperCase().startsWith("GIT_"))', "filter(() => true)"],
  ["tree", "one object under many names is charged once", "spend(cost(s) * (uses.get(oid) as number))", "spend(cost(s))"],
  ["tree", "skip-worktree files not looked at", 'tag === "S" || ', ""],
  ["tree", "unmerged path forgets its old side", ": before, now });", ": null, now });"],
  ["tree", "no note for a submodule", "notes.push(`submodule:", "void (`submodule:"],
  ["tree", "links are read as files", "/^100/", "/^1[02]0/"],
  ["measure", "comment allowance rounded down", "Math.round((options.allowance", "Math.floor((options.allowance"],
  ["measure", "re-wrap: closing comma kept", ".replace(/,(?=[)\\]}])/g, \"\")", ""],
  ["measure", "re-wrap: quote style kept", ".replace(/'/g, '\"')", ""],
  ["measure", "re-wrap: one removed run pays for many", "if (n > 0) spare.set(k, n - 1);", ""],
  ["measure", "blob charge starts one character later", "packed >= BLOB_CHARS", "packed > BLOB_CHARS"],
  ["measure", "blob charge does not subtract the units", "packed - unitsOf(blobs.filter((l) => isCode.has(l) || disguised.has(l.path)))", "packed"],
  ["measure", "no note when a source file is not counted", "notes.push(`source-not-counted:", "void (`source-not-counted:"],
  ["measure", "file list not cut at 20", "files.slice(0, 20)", "files"],
  ["measure", "zero bytes: tests not reported", 'cls === "test" && source', "false"],
  ["classify", "new files in generated-looking places are free", "(facts.existed === true || under(path, facts.generated))", "true"],
  ["classify", "C# tests are code", "Tests?\\.(java|kt|cs)$", "Tests?\\.(java|kt)$"],
  ["classify", ".mdx is code", "md|mdx|rst", "md|rst"],
  ["classify", "poetry.lock is code", "poetry\\.lock|", ""],
  ["classify", "text files up to 6 MB are read", "MAX_TEXT_BYTES = 5_000_000", "MAX_TEXT_BYTES = 6_000_000"],
  ["units", "scripts without spaces: three characters a unit", "Math.ceil(points(d[0]) / 2)", "Math.ceil(points(d[0]) / 3)"],
  ["findings", "removed tests: comments count as tests", 'lost("tests-removed", s.live.test', 'lost("tests-removed", s.lines.test'],
  ["findings", "code in data from 11 lines", "tellCode(added, 10, 5)", "tellCode(added, 11, 5)"],
  ["findings", "code in data: share not looked at", " && s.code * share >= s.all", ""],
  ["findings", "low guard density at 0.4", "(0.5 * old.guards)", "(0.4 * old.guards)"],
  ["findings", "dense lines: old share not doubled", "(2 * old.dense)", "(1 * old.dense)"],
  ["findings", "every finding lists all places", "where: where.slice(0, 5) }", "where }"],
  ["deps", "a new manifest is charged", "charged: old !== null && kind", "charged: kind"],
  ["deps", "optional dependencies not seen", '"optionalDependencies", ', ""],
  ["deps", "vendored manifests are read", 'cls === "vendored" || ', ""],
  ["cli", "limit reached counts as above", "result.counted > max", "result.counted >= max"],
  ["cli", "an error exits with 1", "process.exitCode = 2", "process.exitCode = 1"],
  ["tree", "NEW git is looked for in the project too", "if (within(top, realpathSync.native(dirname(file))) || within(top, realpathSync.native(file))) continue;", ""],
  ["tree", "NEW git is started by its bare name", "execFileSync(program(dir), [", 'execFileSync("git", ['],
  ["tree", "NEW no time limit", "timeout: GIT_TIME.ms, ", ""],
  ["tree", "NEW a stopped git reads as: no such revision", 'if (typeof causeOf(e) !== "number") throw e;', ""],
  ["tree", "NEW a stopped git reads as: no filter is set", "if (causeOf(e) !== 1) throw e;", ""],
  ["tree", "NEW attributes file of the settings is read", '["core.attributesFile", ""], ', ""],
  ["tree", "NEW links outside are not noted", "notes.push(`link-outside:${shown(raw)}`);", ""],
  ["measure", "NEW binary code files of unknown kind have no note", '!MEDIA.test(c.path) || typeof c.now.behindZeros === "string"', "source"],
  ["findings", "NEW removed tests may not stop work", ', "tests-removed": "once"', ""],
  ["findings", "NEW key blocks of any size", " && total(body) <= kind[2]", ""],
  ["findings", "NEW key blocks with any beginning", " && kind[1].test(first)", ""],
  ["findings", "NEW named imports only, no folder import", " || (/^(index|__init__)$/.test(base) && folders.has(folder))", ""],
  ["deps", "NEW packages for the documentation are charged", ' || /(^|\\/)docs?\\//.test(path)', ""],
  // Phases 3 and 4 and what was decided when they were joined.
  ["tree", "a git that failed reads as: not a repository", "if (enclosing(at) !== null && !/not a git repository \\(or any/.test((e as Error).message)) throw e;", "", "joined"],
  ["tree", "links in a plain folder are not listed", " || e.isSymbolicLink()", "", "joined"],
  ["tree", "secrets are copied", "SECRET.test(path) ?", "false ?", "state"],
  ["tree", "HEAD moved: the old tree stands", "tree = treeOf(root, to);", "", "around"],
  ["tree", "only the newest own commit counts", "newCommits(root, head, refs).at(-1)", "newCommits(root, head, refs)[0]", "around"],
  ["tree", "work on other branches not named", "notes.push(`elsewhere:", "void (`elsewhere:", "around"],
  ["tree", "changed ignore rules not noted", 'if (ignore !== base.ignore) notes.push("ignore-rules-changed");', "", "around"],
  ["tree", "a lost start reads as an error", 'throw failed("baseline-lost"', 'throw failed("stopped"', "around"],
  ["tree", "a file taken out of git is gone", "if (e.old !== null) e.now ??= FILE;", "", "around hostile"],
  ["tree", "edits that keep size and time not looked for", '["core.trustctime", "true"], ["core.checkStat", "default"], ', "", "around"],
  ["tree", "own records are part of the task", 'if (mine !== "" && raw', 'if (false && raw', "around"],
  ["state", "seals are not checked", "return mark === seal(body) ? body : null;", "return body;", "around limit"],
  ["state", "copies are not checked", "if (bytes === undefined || hash(bytes) !== name)", "if (bytes === undefined)", "around"],
  ["state", "a deleted record is no task", "if (existsSync(copiesOf(box.dir, id))) throw setAside(box, id);", "", "around"],
  ["state", "the ledger's last line is not checked", 'return last === before || last === (lines.at(-2)?.seal ?? "");', "return true;", "around"],
  ["state", "a line is written twice after a kill", "if (!lines.some((l) => l.task === body.task && l.closed_at === body.closed_at)) {", "if (true) {", "crash"],
  ["state", "an old lock stands for ever", "breakLock(lock, token);", "", "crash"],
  ["state", "the breaker does not look again", "if (isStale(lock)) rmSync(lock, { force: true });", "rmSync(lock, { force: true });", "crash"],
  ["state", "no lock", "!claim(lock, token); sleep(50)", "!claim(lock, token) && false; sleep(50)", "state limit"],
  ["state", "records others can read", 'openSync(temporary, "wx", 0o600)', 'openSync(temporary, "wx", 0o644)', "state"],
  ["state", "the repository's lists count without trust", "if (unseal(textOf(join(dir, \"trust.json\")))?.sha256 !== now) return { hash: now, lists: null };", "", "limit"],
  ["state", "every tenth task is a reference run", "reference_rate: setting(0,", "reference_rate: setting(10,", "joined"],
  ["state", "names that mean a folder are taken", "if (!/^[A-Za-z0-9_-](?:", "if (id === '' && !/^[A-Za-z0-9_-](?:", "state"],
  ["task", "commands of the person are open", "if (!person && key === null) return;", "return;", "limit"],
  ["task", "commands of the host stay open with a key", "if (!person && key === null) return;", "if (!person) return;", "limit"],
  ["task", "an own key opens an open task", "tasks.find((t) => !t.closed && t.settings.host_key !== null)?.settings.host_key ?? s.host_key", "s.host_key", "limit"],
  ["task", "two open tasks are both limited", 'if (others.length > 0) add(fresh, "shared-tree");', "", "state around"],
  ["task", "a start cut short is not named", 'if (mine !== null) add(fresh, "start-interrupted");', "", "crash"],
  ["task", "the count is not made again", "return now.closed !== t.closed || now.forgiven.length !== t.forgiven.length ? null :", "return false ? null :", "limit"],
  ["task", "protect is not asked", "s.protect && f.blocking", "f.blocking", "limit"],
  ["budget", "an answered finding stays open", 'blocking.some((id) => STOPS[id] === "always")', "blocking.length > 0", "joined"],
  ["budget", "an unresolved finding is not noted", 'blocking.some((id) => STOPS[id] === "always")', "false", "joined"],
  ["budget", "a second send-back", "t.send_backs_used < t.settings.max_send_backs", "true", "budget"],
  ["budget", "a replan lifts the limit above the first estimate", "Math.min(now.refuse_above, most)", "now.refuse_above", "budget"],
  ["budget", "words for guards are evidence", "size.test.added < 0.3 * w.counted && !guarded", "false", "budget"],
  ["text", "names can steer a terminal", '.replace(/[\\p{Cc}\\p{Cf}\\u2028\\u2029]/gu, "?")', "", "budget"],
  ["text", "a new link is not named", '"link-outside": (p)', '"link-out": (p)', "joined"],
  ["findings", "unfinished tests stop work", 'add("stubs", stubs.map(place).filter((p) => !meant.has(p)));', 'add("stubs", [...stubs, ...test.added.filter(isStub)].map(place).filter((p) => !meant.has(p)));', "joined"],
  ["findings", "abstract classes stop work", "filter((p) => !meant.has(p))", "filter(() => true)", "joined"],
  ["cli", "a send-back exits with 0", "process.exitCode = 3", "process.exitCode = 0", "limit"],
];
const dir = join(work, `m${part}`);
if (!existsSync(dir)) execFileSync("git", ["clone", "-q", "--shared", repo, dir]);
for (const [i, [file, what, from, to, tests = "findings review measure fixes counter hostile joined"]] of M.entries()) {
  if (i % Number(parts) !== Number(part)) continue;
  const p = join(dir, `src/limit/${file}.ts`), text = readFileSync(p, "utf8");
  if (text.split(from).length !== 2) { console.log(`NOT APPLIED | ${file} | ${what} | ${text.split(from).length - 1}`); continue; }
  writeFileSync(p, text.replace(from, () => to));
  const by = [];
  for (const t of tests.split(" ")) {
    const r = spawnSync(process.execPath, ["--no-warnings", "--test", "--test-reporter=tap", "--test-skip-pattern=under 10 seconds", `src/limit/${t}.test.ts`], { cwd: dir, encoding: "utf8", timeout: 200000 });
    if (r.status !== 0) { by.push(...[...r.stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map((x) => x[1])); break; } // one file that notices is enough
  }
  console.log(`${by.length === 0 ? "NOT NOTICED" : "noticed"} | ${file} | ${what} | ${by.map((b) => b.slice(0, 70)).join("; ")}`);
  writeFileSync(p, text);
}
