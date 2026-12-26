// `node src/job/cli.ts run REQUEST_FILE [-- options for claude]`: one job with the text that asks for few tokens, and a true count at the end. docs/JOB.md
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { records, start } from "./claude.ts";
import { count, lineOf, resultOf, withText } from "./core.ts";

const USAGE = "node src/job/cli.ts run REQUEST_FILE [-- options for claude]\nnode src/job/cli.ts text REQUEST_FILE";
function stop(text: string): never {
  console.error(text);
  process.exit(2);
}

const [command, file, dashes, ...options] = process.argv.slice(2);
if ((command !== "run" && command !== "text") || file === undefined || (dashes !== undefined && (dashes !== "--" || command === "text"))) stop(USAGE);
if (options.some((o) => /^--output-format(=|$)/.test(o))) stop("hfy-job: --output-format can not be given; the count needs its own.");
let request = "";
try {
  request = readFileSync(file, "utf8");
} catch (e) {
  stop(`hfy-job: ${file} can not be read (${(e as NodeJS.ErrnoException).code})`);
}
if (request.trim() === "") stop(`hfy-job: ${file} is empty`);

if (command === "text") console.log(withText(request));
else {
  const tracked = spawnSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 1 << 28 });
  const began = new Date().toISOString();
  const { status, printed } = await start(withText(request), options);
  const result = resultOf(printed);
  const { record, helpers } = records(result?.session_id);
  const used = count(result, record, helpers);
  const last = result === null ? printed : (result.result ?? result.errors?.join("\n") ?? "");
  if (last !== "") console.log(last);
  console.log(lineOf(used));
  try {
    const dir = join(process.env.XDG_STATE_HOME || join(homedir(), ".local/state"), "hfy-job");
    const project = createHash("sha256").update(realpathSync(process.cwd())).digest("hex").slice(0, 12);
    mkdirSync(dir, { recursive: true });
    appendFileSync(join(dir, "history.jsonl"), `${JSON.stringify({ v: 1, date: began, project, new: tracked.status === 0 ? tracked.stdout.split("\0").length - 1 < 5 : null, ...used })}\n`);
  } catch (e) {
    console.error(`hfy-job: the history could not be written (${(e as NodeJS.ErrnoException).code}); the job itself is not touched by that`);
  }
  process.exitCode = used.ok ? status : status || 1;
}
