// Damages the code of phase 5 in one place at a time and looks whether a test notices.  node damage.mjs REPO EMPTY_FOLDER [HFY_CLAUDE set: the tests in Claude Code too]
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [repo, work] = process.argv.slice(2);
const DAMAGE = [
  ["hook", "limit asked for in folders that are off", ".enabled) return null;", ".enabled) void 0;"],
  ["hook", "chained commands are let through", "( [^\\n\\r;&|<>$`(){}\\\\]*)?$/", "( .*)?$/"],
  ["hook", "commands of the host are let through", "(plan|replan|except|status)(", "(plan|replan|except|status|close|raise)("],
  ["hook", "each prompt is a new task", "if (open && t.starting === null) return null;", ""],
  ["hook", "the first text at every prompt", "number === 1 && mode", "mode"],
  ["hook", "nothing told after compaction where a plan is open", "T.again(a.settings, open ? t : null)", "T.again(a.settings, null)"],
  ["hook", "a refusal is not passed on", 'decision === "ask" ? "ask" : "deny"', '"ask"'],
  ["hook", "$& in new text is read as a pattern", "plain.replace(from, () => to)", "plain.replace(from, to)"],
  ["hook", "line ends of Windows hide an edit", 'now.replaceAll("\\r\\n", "\\n")', "now"],
  ["hook", "the end is judged while agents work", "e.background_tasks?.some((b) => AGENTS.includes(b.type ?? \"\"))", "false"],
  ["hook", "a running dev server keeps the task open", 'AGENTS.includes(b.type ?? "")', "true"],
  ["hook", "never sent back", 'if (v.verdict === "send_back") return', 'if (v.verdict === "never") return'],
  ["hook", "a plan is lost when a question is asked", "|| (v.counted === 0 && t.plan !== null)", ""],
  ["hook", "the session's end closes nothing", "if (open) T.close(mine);", ""],
  ["hook", "a failure is told each time", "if (!ending && failedBefore(e)) return null;", ""],
  ["hook", "a git that hangs is waited for", '"PreToolUse" ? 3000 : 5000', '"PreToolUse" ? 60000 : 60000'],
  ["hook", "a failure ends with an error", "} catch (error) {\n    const reason", "} catch (error) {\n    process.exitCode = 1;\n    const reason"],
  ["task", "the sum is not kept", "    t.most += adds;\n", ""],
  ["task", "the sum alone refuses", "return counted(a, (box, t, c) => {\n    if (c === null || c.measure.counted === null) return allow;", "return counted(a, (box, t, c) => {\n    if (c !== null) (c.measure as { counted: number }).counted = t.most;\n    if (c === null || c.measure.counted === null) return allow;"],
  ["task", "a refused write stays in the sum", '(answer.decision === "refuse" ? 0 : Math.max(0, c.adds))', "Math.max(0, c.adds)"],
  ["task", "ignored files are limited", "if (known !== undefined || !isIgnored(place, path))", "if (true)"],
  ["task", "a repository inside is limited", "|| (git !== null && enclosing(real) !== root)", ""],
  ["task", "files outside are limited", 'path.split(sep)[0] === ".." ||', ""],
  ["task", "an agent means any open task", "(session === undefined || o.agent === null)", "true"],
  ["task", "an agent closes its task", "permit(t.settings.host_key, t.agent !== null)", "permit(t.settings.host_key, false)"],
  ["task", "an agent opens a second task", "tasks.some((t) => !t.closed && t.agent !== null)", "false"],
  ["task", "a folder below is a folder of its own without git", "(closing || id === undefined) &&", "closing &&"],
  ["budget", "the estimate does not move the line", 's.refuse_at === "estimate" ? cap : 0', "0"],
  ["budget", "a plan is asked for from 300 units on", "counted + projected > s.plan_above", "counted + projected > s.min_units"],
  ["switch", "off is open to the agent", "  permit(settings?.host_key ?? null, true);\n", ""],
  ["switch", "off takes the hooks away from all folders", "if (anyOn(record(root, false))) return", "if (anyOn(record(root, false)) && false) return"],
  ["switch", "the hook program is found by its name", "command: process.execPath", 'command: "node"'],
  ["switch", "off keeps what is open", "if (a !== null) closeAll(a);", ""],
  ["switch", "a full disk leaves half a plugin", "    if (!others) remove();\n    throw e;", "    throw e;"],
  ["switch", "files are written in place", "    writeFileSync(temporary, text, { mode });\n    renameSync(temporary, file);", "    writeFileSync(file, text, { mode });"],
  ["switch", "a folder of someone else is taken over", "if (strange.length > 0) throw", "if (strange.length > 99) throw"],
];

/** The tests that look at each file. */
const TESTS = { hook: ["hook"], task: ["hook"], budget: ["budget"], switch: ["switch", "hook"] };
const run = (dir, file) =>
  new Promise((done) => {
    const files = [...TESTS[file], ...(process.env.HFY_CLAUDE ? ["claude"] : [])].map((f) => join(dir, `src/limit/${f}.test.ts`));
    const p = spawn(process.execPath, ["--no-warnings", "--test", "--test-concurrency=1", ...files], { cwd: dir });
    let out = "";
    p.stdout.on("data", (b) => (out += b));
    p.on("close", () => done(/^ *not ok \d+ - (?!in Claude Code)(?!.*test\.ts$)(.*)$/m.exec(out)?.[1]));
  });
let noticed = 0;
const lines = [];
const todo = DAMAGE.map((d, i) => [i, ...d]).filter(([, , name]) => new RegExp(process.env.ONLY ?? "").test(name));
await Promise.all([1, 2, 3, 4].map(async () => {
  for (let next = todo.shift(); next !== undefined; next = todo.shift()) {
    const [i, file, name, from, to] = next;
    const dir = join(work, String(i));
    mkdirSync(dir, { recursive: true });
    cpSync(join(repo, "src"), join(dir, "src"), { recursive: true });
    cpSync(join(repo, "package.json"), join(dir, "package.json"));
    const path = join(dir, `src/limit/${file}.ts`);
    const text = readFileSync(path, "utf8");
    const fits = text.split(from).length > 1;
    if (fits) writeFileSync(path, text.split(from).join(to));
    const by = fits ? await run(dir, file) : undefined;
    if (by !== undefined) noticed++;
    lines.push(`${!fits ? "NOT APPLIED" : by === undefined ? "NOT NOTICED" : "noticed"} | ${file} | ${name}${by === undefined ? "" : ` | ${by}`}`);
  }
}));
console.log(`${noticed} of ${lines.length} noticed`);
console.log(lines.sort().join("\n"));
