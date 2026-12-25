// Twenty new small damages to the lines changed since 806e27a, others than those of raw/fixes-5/damage.mjs. HFY_CLAUDE=… node damage.mjs EMPTY_FOLDER
import { spawn } from "node:child_process"; import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { ROOT } from "./lib.mjs";
const work = process.argv[2];
const D = [
  ["hook", "B1: a bracket or brace is let through", "$`(){}\\\\]*)?$/", "$`{}\\\\]*)?$/"],
  ["hook", "B1: raise needs no question", "(plan|replan|except|status)", "(plan|replan|except|status|raise)"],
  ["hook", "B1: any blank before the command, or none (the repair of this review)", "/^\\s*hfy-limit", "/^[ \\t\\n]*hfy-limit"],
  ["hook", "B1: a line may follow", "[^\\n\\r;&|", "[^\\r;&|"],
  ["switch", "B2: an unreadable file counts as ours", "  } catch {\n    return false;\n  }\n}\n\n/** Takes", "  } catch {\n    return true;\n  }\n}\n\n/** Takes"],
  ["switch", "B2: on goes ahead beside foreign files", "if (strange !== undefined) throw", "if (false) throw"],
  ["switch", "B2: a very large file with the sentence is ours", "size < 1_000_000 &&", "true &&"],
  ["switch", "B2: a folder of the person below ours is emptied too", "FOLDERS.some((f) => join(plugin(), f) === path)", "true"],
  ["switch", "off that fails says nothing of the reason", ": ${(e as Error).message.split(\"\\n\")[0]}.", "."],
  ["switch", "S6: the prompt waits a minute for a hanging program", "timeout: 10,", "timeout: 60,"],
  ["hook", "S1: a write has 5 seconds too", "? 3000 : 5000", "? 5000 : 5000"],
  ["state", "S1: a lock is waited for beyond the time of the hook", "Math.min(WAIT_MS, Math.max(1000, DEADLINE.at - Date.now()))", "WAIT_MS"],
  ["hook", "S1: after a failure the limit goes on", "    if (!ending) return null;", ""],
  ["hook", "S5: the note of an old copy at every task", "if (number > 1) return null;", "if (number > 9) return null;"],
  ["copy", "S5: a new file in the repository is not seen", "JSON.stringify(all));", "JSON.stringify(all.slice(0, 3)));"],
  ["cli", "S2: status is open in a session", '"except", "status"].includes(name)', '"except"].includes(name)'],
  ["hook", "S3: two writes at once after the last line are a failure", 'if (/is being started/.test((error as Error).message)) return null; // two writes at once', ""],
  ["text", "B3: with refusals before a second session it still says nothing was limited", "v.plan_refused || v.refusals + v.send_backs_used > 0", "v.refusals + v.send_backs_used > 0"],
  ["budget", "B3: over its estimate without a plan", "Math.max(s.default_estimate, s.plan_above);", "s.plan_above;"],
  ["text", "B3: the send-back names an estimate nobody gave", 'v.notes.includes("no-plan") ? "there was no plan"', 'false ? "there was no plan"'],
  ["task", "worktree: the line in the record comes with each prompt", "if (ledger(box).some((l) => l.task === session)) return false;", ""],
  ["text", "lines and units mixed up in the reply to a plan", "(t.budget as number) / UNITS_PER_LINE", "(t.budget as number)"],
];
const run = (dir, file) => new Promise((ok) => { const p = spawn(process.execPath, ["--no-warnings", "--test", "--test-reporter=tap", "--test-skip-pattern=the time of each hook|under 10 seconds", `src/limit/${file}.test.ts`], { cwd: dir, env: { ...process.env, NODE_TEST_CONTEXT: undefined } }); let out = ""; p.stdout.on("data", (b) => (out += b)); p.on("close", (c) => ok(c === 0 ? "" : ([...out.matchAll(/not ok \d+ - (.*)/g)].map((m) => m[1]).find((n) => n !== "in Claude Code") ?? "error"))); });
const said = []; const list = D.map((d, i) => [i, ...d]);
await Promise.all([1, 2, 3, 4].map(async () => { for (let d; (d = list.shift()); ) { const [i, file, what, from, to] = d; const dir = join(work, String(i)); mkdirSync(dir, { recursive: true }); for (const f of ["src", "package.json"]) cpSync(join(ROOT, f), join(dir, f), { recursive: true }); const at = join(dir, `src/limit/${file}.ts`); const t = readFileSync(at, "utf8"); let by = "";
  if (t.split(from).length !== 2) by = `BAD DAMAGE (${t.split(from).length - 1} places)`; else { writeFileSync(at, t.replace(from, () => to)); for (const s of ["budget", "switch", "hook", "claude"]) if ((by = await run(dir, s)) !== "") break; }
  said[i] = `${by === "" ? "NOT NOTICED" : "noticed    "} | ${file.padEnd(6)} | ${what} | ${by.slice(0, 100)}`; rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } }));
console.log(said.join("\n"));
