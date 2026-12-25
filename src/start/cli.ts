// hfy start scan | usage. Phase A1 of docs/search-spec/SPEC.md: it reports and changes no setting.

import { statSync } from "node:fs";
import { defaultPlaces } from "../adapt/inventory.ts";
import { asJson, renderScan, renderUsage, takeReport } from "./scan.ts";
import { DEFAULTS } from "./usage.ts";

const USAGE = `hfy start scan    lists what Claude Code loads at the start of a session here, with its size and use. Writes nothing
hfy start usage   counts what the last sessions loaded and used, and what that cost. Saves counts in .hfy/start and in .hfy/log of your home folder

  --repo DIR      the project (default: the folder you are in)
  --window N      how many of the last sessions to look at (default ${DEFAULTS.window}, at most 200)
  --agent NAME    only claude-code so far
  --json          the same for programs

It switches nothing on or off and sends nothing anywhere.
`;

const print = (to: NodeJS.WriteStream, text: string): Promise<void> => new Promise((done) => {
  to.once("error", () => done()); // the reader of a pipe went away
  to.write(text, () => done());
});

/** Runs the command and gives the exit code: 0 done, 1 broke off, 2 wrong usage, 3 nothing found, 5 not supported for this agent. */
export async function start(argv: readonly string[]): Promise<number> {
  const wrong = async (problem: string): Promise<number> => (await print(process.stderr, `${problem}\n\n${USAGE}`), 2);
  const command = argv[0];
  if (command === "--help" || command === "-h") return await print(process.stdout, USAGE), 0;
  if (command !== "scan" && command !== "usage") return wrong("The commands so far are: hfy start scan, hfy start usage");
  let repo = process.cwd();
  let agent = "claude-code";
  let window: number = DEFAULTS.window;
  let json = false;
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i] as string;
    if (a === "--json") json = true;
    else if (a === "--help") return await print(process.stdout, USAGE), 0;
    else if (a === "--repo" || a === "--agent" || a === "--window") {
      const v = argv[++i];
      if (v === undefined || v === "") return wrong(`${a} needs a value.`);
      if (a === "--repo") repo = v;
      else if (a === "--agent") agent = v;
      else if (/^\d{1,3}$/.test(v) && Number(v) >= 1 && Number(v) <= 200) window = Number(v);
      else return wrong("--window must be a whole number from 1 to 200.");
    } else return wrong("Unknown option.");
  }
  if (agent === "codex" || agent === "gemini-cli") return await print(process.stderr, `hfy start ${command}: ${agent} is not supported yet; its session records were not verified.\n`), 5;
  if (agent !== "claude-code") return wrong("--agent must be claude-code, codex or gemini-cli.");
  if (statSync(repo, { throwIfNoEntry: false })?.isDirectory() !== true) return wrong("The project folder does not exist.");
  try {
    const r = takeReport(defaultPlaces(repo), window, command === "usage");
    const none = r.usage.sessions.length === 0;
    if (json) await print(process.stdout, asJson(r));
    else if (command === "usage" && none) await print(process.stdout, `hfy start usage: no session of this project is on record. Claude Code keeps its records for 30 days unless told otherwise.\n${r.notices.map((n) => `note: ${n}\n`).join("")}`);
    else await print(process.stdout, command === "scan" ? renderScan(r) : renderUsage(r));
    return none && (command === "usage" || r.usage.items.length === 0) ? 3 : 0;
  } catch (e) {
    // the words of an unexpected error could quote a file, so only its kind is shown
    await print(process.stderr, `hfy start ${command} broke off (${e instanceof Error && /^[A-Za-z]{1,40}$/.test(e.name) ? e.name : "unknown error"}). No setting was changed.\n`);
    return 1;
  }
}
