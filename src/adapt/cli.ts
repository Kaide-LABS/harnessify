#!/usr/bin/env -S node --no-warnings
// adapt check-skills: shows what Claude Code loads, which pieces run a command by themselves, what changed, and what was found. Read-only.
import { defaultPlaces, givenPiece } from "./inventory.ts";
import { basename, relative } from "node:path";
import { takeLook } from "./look.ts";
import { setup, renderDetails, renderShort } from "./output.ts";
import { recordPath } from "./record.ts";
import { show } from "./text.ts";

const USAGE = `adapt check-skills [FOLDER]    look at what Claude Code loads here, as far as these checks know the places, or only at one folder or file

  --details            everything about each piece, with the marks of the findings
  --json               the same for programs
  --project DIR        the project to look at (default: the folder you are in)
  --public NAME        this piece comes from a public source, so its package names may be looked up (may be repeated)
  --accept MARK --reason "..."   note a finding of grade medium or lower as read and accepted
  --no-record          do not remember this look
  --setup              how to install the optional second checker

It only reads, and writes only its own record. It switches nothing on or off, installs nothing, removes nothing and starts nothing that it finds.
`;

/** The words the person typed to get here: somebody who followed the Windows steps has no program called `adapt`. */
function howStarted(): string {
  const file = process.argv[1] ?? "";
  const name = basename(file);
  // Installed on Windows, npm's own `adapt.cmd` starts the launcher by its path below node_modules.
  if (/^adapt(?:\.cmd)?$/.test(name) || (name === "adapt.mjs" && file.split(/[\\/]/).includes("node_modules"))) return "adapt check-skills";
  const near = relative(process.cwd(), file);
  const at = near.startsWith("..") ? file : near;
  return `node --no-warnings ${/\s/.test(at) ? `"${show(at, 500)}"` : show(at, 500)} check-skills`;
}

function usage(problem: string): never {
  process.stderr.write(`${problem}\n\n${USAGE}`);
  process.exit(2);
}

async function main(argv: readonly string[]): Promise<number> {
  if (argv[0] === "--help" || argv[0] === "-h" || argv.length === 0) return process.stdout.write(USAGE), argv.length === 0 ? 2 : 0;
  if (argv[0] !== "check-skills") usage("The only command so far is: adapt check-skills");
  const switches = new Set<string>();
  const values = new Map<string, string[]>();
  const names: string[] = [];
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i] as string;
    if (["--details", "--json", "--no-record", "--setup", "--help"].includes(a)) switches.add(a);
    else if (["--project", "--public", "--accept", "--reason"].includes(a)) {
      const v = argv[++i];
      if (v === undefined || v === "") usage(`${a} needs a value.`);
      values.set(a, [...(values.get(a) ?? []), v]);
    } else if (a.startsWith("-")) usage(`Unknown option: ${show(a, 100)}`);
    else names.push(a);
  }
  if (switches.has("--help")) return process.stdout.write(USAGE), 0;
  if (switches.has("--setup")) return process.stdout.write(setup(howStarted())), 0;
  if (names.length > 1) usage("Name one folder at a time.");
  const mark = values.get("--accept")?.[0];
  const reason = values.get("--reason")?.[0];
  if ((mark === undefined) !== (reason === undefined)) usage("--accept and --reason belong together.");
  if (mark !== undefined && switches.has("--no-record")) usage("--accept needs the record, so it cannot be used with --no-record.");

  const places = defaultPlaces(values.get("--project")?.[0] ?? process.cwd());
  const publicNames = new Set(values.get("--public") ?? []);
  const project = givenPiece(places.project, false);
  if (typeof project === "string" || project.shape !== "folder") usage(typeof project === "string" && project.startsWith("NOT CHECKED") ? show(project) : "The project folder does not exist.");
  const given = names[0] === undefined ? undefined : givenPiece(names[0], publicNames.size > 0);
  if (typeof given === "string") usage(show(given));

  const tty = process.stderr.isTTY && !switches.has("--json");
  const look = await takeLook({
    places, publicNames, record: switches.has("--no-record") ? null : recordPath(), ...(given === undefined ? {} : { given }),
    ...(mark === undefined || reason === undefined ? {} : { accept: { finding: mark, reason } }),
    ...(tty ? { progress: (t: string) => void process.stderr.write(`\r${t.padEnd(40)}`) } : {}),
  });
  if (tty) process.stderr.write(`\r${" ".repeat(40)}\r`);
  if (switches.has("--json")) process.stdout.write(`${JSON.stringify(look, null, 1)}\n`);
  else if (look.acceptance !== undefined) process.stdout.write(`${look.acceptance.text}\n`);
  else process.stdout.write(switches.has("--details") ? renderDetails(look, howStarted()) : renderShort(look, howStarted()));
  return look.acceptance?.done === false ? 1 : 0;
}

process.on("SIGINT", () => process.exit(130));
process.on("SIGTERM", () => process.exit(143));
process.stdout.on("error", () => process.exit(0)); // the reader of a pipe went away
main(process.argv.slice(2)).then(
  (code) => (process.exitCode = code),
  (e: unknown) => {
    // the words of an unexpected error could quote a file, so only its kind is shown
    process.stderr.write(`The check broke off and is NOT complete (${e instanceof Error ? show(e.name, 40) : "unknown error"}). Nothing was changed.\n`);
    process.exitCode = 1;
  },
);
