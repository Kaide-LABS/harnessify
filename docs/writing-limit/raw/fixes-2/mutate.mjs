// Small damages, one at a time; each must be noticed by a test. The 30 of the second review where their place still exists, and new ones for the fixes.
//   node mutate.mjs REPO WORKDIR SECOND_REVIEW_MUTATE.mjs PART PARTS
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [repo, work, review, part, parts] = process.argv.slice(2);
const list = /const M = (\[[\s\S]*?\n\]);/.exec(readFileSync(review, "utf8"))[1];
const old = Function(`return ${list}`)().map((m) => [...m.slice(0, 2), m[2].replace("\n    else ", "\n      else "), m[3], `fixes2 ${m[4]}`]);
const fresh = [
  ["classify", "files named test.* are code again", "(^|[-_.\\/])(unit)?tests?", "([-_.])(unit)?tests?"],
  ["classify", "any name that ends in spec is a test", "[-_]spec\\.(rb|lua|cr|sh|[cm]?[jt]sx?)$", "[-_]spec\\."],
  ["classify", "a virtual environment is code", "|\\.?venv|site-packages", ""],
  ["findings", "imports from a-test.ts are not seen", '|| (/^[.~\\/]/.test(p)', '|| (/^[~]/.test(p)'],
  ["findings", "NotImplementedError counts as unfinished", "BASE.test(l.text)", "false"],
  ["findings", "a moved test counts as removed", "- pick(also, re).length", ""],
  ["findings", "scripts for the tests count as a start", "&& FOR_TESTS.test(l.text)) return false", ") return false"],
  ["findings", "a comment that names a test file counts as a start", "l.text.length - lineParts(l.path, l.text).comment.length", "l.text.length"],
  ["tree", "a merge not yet committed is not looked at", ", repository?.merging ?? null]", "]"],
  ["tree", "a rebased branch is not credited", "...(to === null || base.head === null ? [] : [base.head])", ""],
  ["tree", "only the first merge is credited", "done.push(tip);", ""],
  ["tree", "lines the others removed are asked for", "lines(old).filter((l) => !take(l, -1))", "lines(old)"],
  ["tree", "the whole of the other side is credited, whatever the file holds", "if (b * by <= 0 || w * by <= 0) return false;", "if (b * by <= 0) return false;"],
  ["tree", "nothing is credited in a file both sides changed", 'if ([old, was, theirs, now].some((s) => s?.text === null)) return old;', "return old;"],
  ["tree", "its own pushed commits pass for those of others", "&& !mine.has(id)", ""],
  ["tree", "everything new passes for the work of others", "held.has(id) &&", ""],
  ["tree", "a pull that only moves forward passes for its own work", "(?!.*(: fast-forward$|\\((start|finish)\\)))", ""],
  ["tree", "tags of a server are named", '|| free.has(commit(l))', "|| true"],
  ["tree", "signatures are checked", '"--no-show-signature", ', ""],
  ["tree", "a device is read as the list of ignored files", "st.isFile() && st.size <= 1_000_000", "true"],
  ["tree", "secret names only in small letters", "(\\.(json|ya?ml|toml|ini|cfg|xml))?)$/i", "(\\.(json|ya?ml|toml|ini|cfg|xml))?)$/"],
  ["tree", "large folders of packages are read", "s.files > LARGE.files || s.bytes > LARGE.bytes", "false"],
  ["tree", "a folder left out at the start comes up later", "known.includes(`folder-not-read:${f}`) || ", ""],
  ["task", "a failed count stops the close", "if (!closing) throw e;", "throw e;"],
  ["task", "a failed count passes for one in every command", "if (!closing) throw e;", ""],
  ["task", "a start cut short stops the close", "&& !closing) throw", ") throw"],
  ["task", "the task is not found from a folder inside", "if (closing && around === here)", "if (false)"],
  ["task", "findings in the work of others are sent back", "...mine.findings.filter(ofTask)", "...m.findings.filter(ofTask)"],
  ["task", "what others added is listed as its largest additions", "files: mine.files, ", ""],
  ["budget", "the work of others counts for the send-back", "const own = counted - c.fetched;", "const own = counted;"],
  ["text", "the agent is not told to leave the work of others", "...(v.fetched > 0 ? [`", "...(false ? [`"],
  ["text", "the agent is not told to leave taken over code", " Code taken over from others, by a merge, a pull or a picked commit, is not to be cut.", ""],
  ["text", "the person is not told of the work of others", "foreign(v.fetched) +\n", ""],
  ["text", "every note is a sentence", "> MOST_SAID ?", "> 1e9 ?"],
  ["state", "a damaged ledger line stops a start", "Array.isArray(l.notes) && l.notes.includes", "l.notes?.includes"],
  ["state", "the ledger line is not forced to the disk", "fsyncSync(fd); // the record", "// the record"],
  ["state", "a command that lost its turn writes to the ledger", "  box.mine();\n", ""],
].map((m) => [...m, "fixes2 findings counter"]);
const dir = join(work, `m${part}`);
execFileSync("git", ["clone", "-q", repo, dir]);
for (const [i, [file, what, from, to, tests]] of [...old, ...fresh].entries()) {
  if (i % Number(parts) !== Number(part)) continue;
  const p = join(dir, `src/limit/${file}.ts`);
  const text = readFileSync(p, "utf8");
  if (text.split(from).length !== 2) { console.log(`NOT APPLIED | ${file} | ${what} | ${text.split(from).length - 1}`); continue; }
  writeFileSync(p, text.replace(from, () => to));
  let by = "";
  for (const t of tests.split(" ")) {
    const r = spawnSync(process.execPath, ["--no-warnings", "--test", "--test-reporter=tap", `src/limit/${t}.test.ts`], { cwd: dir, encoding: "utf8", timeout: 150_000 });
    if (r.status !== 0) { by = /^not ok \d+ - (.*)$/m.exec(r.stdout)?.[1].slice(0, 90) ?? "the test file stops"; break; }
  }
  console.log(`${by === "" ? "NOT NOTICED" : "noticed"} | ${file} | ${what} | ${by}`);
  writeFileSync(p, text);
}
