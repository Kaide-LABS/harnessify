// `hfy job run REQUEST_FILE [-- options for claude]`: one job with the text that asks for few tokens, and a true count at the end. docs/JOB.md
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { askGit } from "../git.ts";
import { records, start } from "./claude.ts";
import { commandIn, count, lineOf, requestOf, resultOf, withText } from "./core.ts";
import { keep } from "./history.ts";

const USAGE = "usage: hfy job run REQUEST_FILE [-- options for claude]\n       hfy job text REQUEST_FILE";

export async function main(argv: readonly string[]): Promise<number> {
  const stop = (text: string): number => (console.error(text), 2);
  const [command, file, dashes, ...options] = argv;
  if ((command !== "run" && command !== "text") || file === undefined || (dashes !== undefined && (dashes !== "--" || command === "text"))) return stop(USAGE);
  if (options.some((o) => /^--output-format(=|$)/.test(o))) return stop("hfy-job: --output-format can not be given; the count needs its own.");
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
  const began = new Date().toISOString();
  const { status, printed } = await start(withText(request), options);
  const result = resultOf(printed);
  const { record, helpers } = records(result?.session_id);
  const used = count(result, record, helpers);
  const last = result === null ? printed : (result.result ?? result.errors?.join("\n") ?? "");
  if (last !== "") console.log(last);
  console.log(lineOf(used));
  try {
    const project = createHash("sha256").update(folder).digest("hex").slice(0, 12);
    keep({ v: 1, date: began, project, new: tracked.status === 0 ? tracked.out.split("\0").length - 1 < 5 : null, ...used });
  } catch (e) {
    console.error(`hfy-job: the history could not be written (${(e as NodeJS.ErrnoException).code}); the job itself is not touched by that`);
  }
  return used.ok ? status : status || 1;
}
