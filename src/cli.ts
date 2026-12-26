#!/usr/bin/env -S node --no-warnings
// hfy index | update | pack "<query>" --budget N | fetch E1a2b3c4d | fetch path:10-40 | stats | cost | features | on | off | remove | job | adapt | mcp [--repo DIR]
import { HfyIndex } from "./index.ts";
import { buildPack } from "./pack.ts";
import { fetchEvidence } from "./fetch.ts";
import { existsSync, statSync } from "node:fs";
import { stateHome } from "./scout/state.ts";

const SWITCHES = new Set(["json", "no-grep", "no-update"]); // --no-grep is accepted and ignored: there is no grep channel any more;
const VALUES = new Set(["repo", "db", "budget", "pack"]);
const flags = new Map<string, string>();
const words: string[] = [];

function usage(problem = ""): never {
  if (problem !== "") console.error(problem);
  console.error('usage: hfy index|update [--repo DIR] | pack "<query>" [--budget 8000] [--no-update] [--json] | fetch <E1a2b3c4d|path:10-40|E3 --pack N> | find "<question>" | get <key> | stats | cost --help (see docs/COST.md) | features | on <id> [--yes] | off <id> [--yes] | remove [--data] [--yes] | scout on|off|status | log [on|off] | job run|text REQUEST_FILE | adapt [--help] | mcp [--repo DIR]');
  process.exit(2);
}

const argv = process.argv.slice(2);
// The features have their own options and need no index; their code is loaded only for them.
if (["features", "on", "off", "remove"].includes(argv[0] ?? "")) {
  const { main } = await import("./setup/main.ts");
  process.exitCode = await main(argv);
  await new Promise((done) => process.stdout.write("", done)); // nothing is lost where stdout is a pipe
  process.exit();
}
// The server for other AI tools has its own option and makes its own index; its code is loaded only for it.
if (argv[0] === "mcp") {
  if (argv.length !== 1 && !(argv.length === 3 && argv[1] === "--repo")) {
    console.error("hfy: `hfy mcp` takes nothing but --repo DIR.");
    process.exit(2);
  }
  const { serve } = await import("./mcp/server.ts");
  await serve(argv[2]);
  process.exit();
}
// `cost` reads session records, not this repository: it has its own options and needs no index.
if (argv[0] === "cost") {
  const { main } = await import("./cost/main.js");
  await main(argv.slice(1));
  process.exit();
}
// `scout` has options of its own too.
if (argv[0] === "scout") {
  const { main } = await import("./scout/cli.ts");
  process.exit(await main(argv.slice(1)));
}
// `job` starts Claude Code for one request and counts it; it has options of its own and needs no index.
if (argv[0] === "job") {
  const { main } = await import("./job/main.ts");
  process.exitCode = await main(argv.slice(1));
  await new Promise((done) => process.stdout.write("", done)); // nothing is lost where stdout is a pipe
  process.exit();
}
// `hfy adapt ...` is `adapt ...`: the same program reads the rest of the line, with its own options, refusals and exit codes.
if (argv[0] === "adapt") {
  process.argv.splice(2, 1);
  await import("./adapt/main.ts");
  for (const out of [process.stdout, process.stderr]) await new Promise((done) => out.write("", done)); // nothing is lost where they are pipes
  process.exit();
}
// The person's own log of the search.
if (argv[0] === "log") {
  const { main } = await import("./scout/log.ts");
  process.exit(main(argv.slice(1)));
}
if (argv[0] === "find" || argv[0] === "get") {
  const { main } = await import("./scout/find.ts");
  process.exitCode = await main(argv);
  process.exit();
}
for (let i = 0; i < argv.length; i++) {
  const a = argv[i] as string;
  const name = a.slice(2);
  if (a === "--") {
    for (const w of argv.slice(i + 1)) words.push(w);
    break;
  }
  if (!a.startsWith("--")) words.push(a);
  else if (SWITCHES.has(name)) flags.set(name, "");
  else if (!VALUES.has(name)) usage(`unknown option ${a} (put -- before a query that starts with --)`);
  else if (argv[i + 1] === undefined) usage(`${a} needs a value`);
  else flags.set(name, argv[++i] as string);
}
const flag = (name: string, fallback: string): string => flags.get(name) ?? fallback;
const has = (name: string): boolean => flags.has(name);
const positive = (name: string, fallback: string): number => {
  const n = Number(flag(name, fallback));
  if (!Number.isInteger(n) || n < 1) usage(`--${name} must be a whole number above 0, not "${flag(name, fallback)}"`);
  return n;
};
const cmd = words[0];
const positional = words.slice(1);
// Before anything is opened: a word that is no command, or a folder that is not there, must not leave a new folder with an empty index behind.
if (cmd === undefined || !["index", "update", "pack", "fetch", "stats"].includes(cmd)) usage(cmd === undefined ? "" : `there is no command ${JSON.stringify(cmd)}`);
if ((cmd === "pack" && positional.join(" ") === "") || (cmd === "fetch" && positional[0] === undefined)) usage();
/** One sentence for the person, and no trace of the program. */
function refuse(e: unknown, file = ""): never {
  const said = (e as Error).message;
  const named = flags.has("db") || process.env.HFY_DB !== undefined; // the person named the file, and it can be anything: nobody is told to delete that
  const damaged = named ? `${file} is damaged or is no index of hfy. If hfy made it, delete it and ask again: it is built anew` : `the index ${file} is damaged. Delete this file and ask again: it is built anew from the project, nothing else is lost`;
  console.error(`hfy: ${file !== "" && /not a database|malformed/i.test(said) ? damaged : said}`);
  process.exit(2);
}
let ix: HfyIndex;
let db = "";
try {
  const repo = flag("repo", process.cwd());
  if (statSync(repo, { throwIfNoEntry: false })?.isDirectory() !== true) throw new Error(`there is no folder ${JSON.stringify(repo)}`);
  db = flag("db", process.env.HFY_DB ?? `${repo}/.hfy/index.db`);
  ix = new HfyIndex(repo, db);
} catch (e) {
  refuse(e, db);
}
/** Only while the scout is on for this folder; without a state folder nothing is loaded and nothing differs. */
const scout = async () => {
  if (!existsSync(stateHome())) return null;
  const { scoutFor } = await import("./scout/pack.ts");
  return scoutFor(ix);
};
try {
  if (cmd === "index" || cmd === "update") {
    const s = ix.update();
    if (ix.warning !== "") console.error(`hfy: warning: ${ix.warning}.`);
    console.log(JSON.stringify({ ...s, scanMs: Math.round(s.scanMs), workMs: Math.round(s.workMs), totalMs: Math.round(s.totalMs) }));
  } else if (cmd === "pack") {
    const q = positional.join(" ");
    if (!has("no-update")) ix.update();
    const s = has("json") ? null : await scout();
    const known = s?.known(q, !has("no-update"));
    if (known !== undefined && known.text !== "") {
      process.stdout.write(known.text);
      s?.close();
      ix.close();
      process.exit(0);
    }
    process.stdout.write(known?.note ?? "");
    const p = buildPack(ix, q, { budget: positive("budget", "8000") });
    if (has("json")) console.log(JSON.stringify({ packId: p.packId, ...(p.warning !== "" ? { warning: p.warning } : {}), notes: p.notes, notFound: p.notFound, unknownNames: p.unknownNames, items: p.items.map(({ lines: _l, ...r }) => r) }, null, 1));
    else process.stdout.write(p.text + (s?.rule(p.search) ?? ""));
    s?.close();
  } else if (cmd === "fetch") {
    const spec = positional[0] as string;
    let r = fetchEvidence(ix, spec, has("pack") ? positive("pack", "") : undefined);
    if (r.status === "STALE" && /^E[0-9a-f]{8}$/i.test(spec) && !has("pack")) {
      const s = await scout();
      r = s?.fetch(spec) ?? r;
      s?.close();
    }
    process.stdout.write(r.text);
    process.exitCode = r.status === "STALE" ? 3 : 0;
  } else if (cmd === "stats") {
    console.log(JSON.stringify({ files: ix.totalFiles(), chunks: ix.totalChunks(), dbBytes: ix.dbBytes() }));
  }
} catch (e) {
  refuse(e, db);
} finally {
  ix.close();
}
