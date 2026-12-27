// `hfy job run REQUEST_FILE [--check COMMAND] [--lean] [-- options for claude]`: one job with the text that asks for few tokens, and a true count at the end. docs/JOB.md
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { askGit } from "../git.ts";
import { runCheck, strange } from "./check.ts";
import type { Checked } from "./check.ts";
import { records, start } from "./claude.ts";
import { again, both, commandIn, count, effortOf, forAgain, given, lineOf, paidAgain, requestOf, resultOf, valueOf, withText } from "./core.ts";
import { keep } from "./history.ts";
import { leanOption } from "./lean.ts";
import { stopped } from "./stop.ts";

const USAGE = `usage: hfy job run REQUEST_FILE [--check "COMMAND" [--check-minutes 10]] [--lean] [-- options for claude]\n       hfy job text REQUEST_FILE`;

interface Own { check: string | null; minutes: number; lean: boolean }
/** Our own options, which stand before the `--`; null if one is wrong. */
function ownOf(words: readonly string[]): Own | null {
  const own: Own = { check: null, minutes: 10, lean: false };
  for (let i = 0; i < words.length; i++) {
    if (words[i] === "--lean") own.lean = true;
    else if (words[i] === "--check" && own.check === null && (words[i + 1] ?? "").trim() !== "") own.check = words[++i] as string;
    else if (words[i] === "--check-minutes" && Number(words[i + 1]) > 0 && Number(words[i + 1]) <= 1440) own.minutes = Number(words[++i]);
    else return null;
  }
  return own.check === null && words.includes("--check-minutes") ? null : own;
}

/** Claude Code once, with its last message on the screen. */
async function part(text: string, options: readonly string[]) {
  const { status, printed, started } = await start(text, options);
  const result = resultOf(printed);
  const { record, helpers } = records(result?.session_id);
  const last = result === null ? printed : (result.result ?? result.errors?.join("\n") ?? "");
  if (last !== "") console.log(last);
  return { status, started, record, helpers, session: result?.session_id as unknown, used: count(result, record, helpers) };
}

export async function main(argv: readonly string[]): Promise<number> {
  const stop = (text: string): number => (console.error(text), 2);
  const [command, file, ...rest] = argv;
  const dashes = rest.indexOf("--");
  const options = dashes < 0 ? [] : rest.slice(dashes + 1);
  const own = ownOf(dashes < 0 ? rest : rest.slice(0, dashes));
  if ((command !== "run" && command !== "text") || file === undefined || own === null || (rest.length > 0 && command === "text")) return stop(USAGE);
  if (options.some((o) => /^--output-format(=|$)/.test(o))) return stop("hfy-job: --output-format can not be given; the count needs its own.");
  if (own.check !== null && given(options, "--no-session-persistence")) return stop("hfy-job: --check can not be used with --no-session-persistence: a job that is not kept can not be continued when the check fails. Nothing was started.");
  if (own.check !== null && (given(options, "--worktree") || options.some((o) => /^-w/.test(o)))) return stop("hfy-job: --check can not be used with --worktree: the check would look at this folder and Claude would work in another. Nothing was started.");
  const odd = own.check === null ? null : strange(own.check);
  if (odd !== null) return stop(`hfy-job: this check can not be used: ${odd}. Nothing was started.`);
  let request: string | null;
  try {
    request = requestOf(readFileSync(file));
  } catch (e) {
    return stop(`hfy-job: ${file} can not be read (${(e as NodeJS.ErrnoException).code})`);
  }
  if (request === null) return stop(`hfy-job: ${file} is not plain text in UTF-8 or UTF-16. Save it as UTF-8; nothing was started.`);
  if (request.trim() === "") return stop(`hfy-job: ${file} is empty`);
  const other = commandIn(request);
  if (other !== null) return stop(`hfy-job: ${file} begins with ${JSON.stringify(other.slice(0, 60))}, which Claude Code can run as a command of its own in place of your request. Nothing was started. Put a word in front of it to send it as text.`);
  if (command === "text") {
    console.log(withText(request));
    return 0;
  }

  const folder = realpathSync(process.cwd());
  const tracked = askGit(folder, ["ls-files", "-z"]);
  const look = async (): Promise<Checked | null> => (own.check === null || stopped.yes ? null : await runCheck(own.check, own.minutes));
  const before = await look();
  if (stopped.yes) return console.error("hfy-job: stopped during the check. Claude Code was not started."), 1;
  if (before?.missing === true) return stop(`hfy-job: the program of the check was not found: ${own.check}\nClaude Code was not started.`);
  if (before?.passed === false) console.error(`hfy-job: the check fails already before the job (${before.why}). It is used all the same.`);

  // Their own effort, given here or in the variable that Claude Code itself puts before the option, is left alone in both parts.
  const theirs = own.check === null || given(options, "--effort") || (process.env.CLAUDE_CODE_EFFORT_LEVEL ?? "") !== "";
  const effort = (level: string): string[] => (theirs ? [] : ["--effort", level]);
  const lean = own.lean ? leanOption(options) : [];
  const began = new Date().toISOString();
  let now = await part(withText(request), [...effort("low"), ...lean, ...options]);
  let checked = now.started ? await look() : null;
  let anewText = "";
  if (checked?.passed === false && !stopped.yes) {
    const first = now;
    const cap = valueOf(options, "--max-budget-usd");
    const left = cap === null ? null : Number(cap) - (first.used.dollars ?? Infinity); // Claude Code counts a cap from its start, not over the conversation
    const not = first.status !== 0 || !first.used.ok ? "the job did not end well" : typeof first.session !== "string" || first.record === null ? "Claude Code kept no record of it" : left !== null && !(left >= 0.0001) ? "nothing is left of --max-budget-usd" : null;
    if (not !== null) console.error(`hfy-job: the check fails (${checked.why}). The conversation is not continued: ${not}.`);
    else {
      console.error(`hfy-job: the check fails (${checked.why}). The same conversation is continued once${theirs ? "" : " at medium"}. Until here: ${lineOf(first.used).slice("hfy-job: ".length)}`);
      now = await part(again(own.check as string, checked.why, checked.tail), ["--resume", first.session as string, ...effort("medium"), ...(left === null ? [] : [`--max-budget-usd=${left.toFixed(4)}`]), ...lean, ...forAgain(options)]);
      now.used = both(first.used, now.used, [first.record, ...first.helpers], [now.record, ...now.helpers]);
      const anew = paidAgain(first.record, now.record);
      if (anew !== null) anewText = ` The conversation was paid again when it was continued: ${anew.toLocaleString("en-US")} tokens written to the cache anew (the check took ${checked.minutes < 1 ? "less than a minute" : `${Math.round(checked.minutes)} min`}).`;
      checked = await look();
    }
  }
  if (stopped.yes) checked = null; // a check that was cut off says nothing
  const { used, status } = now;
  const verdict = checked === null ? "not run" : checked.passed ? `passed at ${effortOf(now.record) ?? "an effort that is not known"}` : "failed";
  if (checked?.passed === false) console.error(`hfy-job: the end of what the check printed:\n${checked.tail}`);
  console.log(`${lineOf(used)}${anewText}${own.check === null ? "" : checked?.passed === false ? ` The check still fails (${checked.why}).` : ` Check ${verdict}${checked?.passed === true && before?.passed === true ? ", but it passed before the job too: it does not show that the job was done" : ""}.`}`);
  try {
    const project = createHash("sha256").update(folder).digest("hex").slice(0, 12);
    keep({ v: 1, date: began, project, new: tracked.status === 0 ? tracked.out.split("\0").length - 1 < 5 : null, ...used, ...(own.check === null ? {} : { check: verdict, check_before: before?.passed === true ? "passed" : "failed" }) });
  } catch (e) {
    console.error(`hfy-job: the history could not be written (${(e as NodeJS.ErrnoException).code}); the job itself is not touched by that`);
  }
  const failed = !used.ok || (own.check !== null && checked?.passed !== true);
  return failed ? status || 1 : status;
}
