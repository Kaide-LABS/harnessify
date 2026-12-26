// hfy cost [--records DIR | --all] [--since DATE] [--replay restart|easy|explore|all] [--prices FILE] [--watch] [--json]
// Reads an agent's session records and says where the money goes. It calls no model, sends nothing and writes
// nothing but its answer. Plain JavaScript, so that any Node 22 runs it from a fresh clone.
import { statSync } from "node:fs";
import { join, resolve } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import { readRecords, readFile, listFiles } from "./records.js";
import { loadPrices } from "./prices.js";
import { report } from "./report.js";
import { summary } from "./text.js";
import { watchLine } from "./watch.js";

const USAGE = "usage: hfy cost [--records DIR | --all] [--since YYYY-MM-DD] [--replay restart|easy|explore|all] [--prices FILE] [--watch] [--json]";

function options(argv) {
  const o = { replay: "all" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json" || a === "--all" || a === "--watch") o[a.slice(2)] = true;
    else if (["--records", "--since", "--replay", "--prices"].includes(a) && argv[i + 1] !== undefined) o[a.slice(2)] = argv[++i];
    else return null;
  }
  if (!["restart", "easy", "explore", "all"].includes(o.replay)) return null;
  if (o.since !== undefined && Number.isNaN(Date.parse(o.since))) return null;
  return o;
}

/** Claude Code's folder for the records of one project, or of all of them. */
export function defaultRecords(all, cwd = process.cwd(), env = process.env) {
  const projects = join(env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "projects");
  return all ? projects : join(projects, resolve(cwd).replace(/[^a-zA-Z0-9]/g, "-"));
}

/** Returns the exit code and what to print. No message holds a path or text from the records. */
export async function run(argv) {
  const o = options(argv);
  if (o === null) return { code: 2, err: USAGE };
  const root = o.records ?? defaultRecords(o.all);
  let prices;
  try {
    prices = loadPrices(o.prices === undefined ? undefined : pathToFileURL(resolve(o.prices)));
  } catch {
    return { code: 2, err: "hfy cost: the price file could not be read" };
  }
  try {
    if (!statSync(root).isDirectory()) throw new Error();
  } catch {
    return { code: 1, err: "hfy cost: no folder of session records there (give one with --records DIR, or use --all)" };
  }
  const records = await readRecords(root);
  if (!records.chains.some((c) => c.requests.length > 0)) return { code: 1, err: "hfy cost: no readable record found" };
  const result = report(records, prices, o.since === undefined ? -Infinity : Date.parse(o.since));
  const out = o.json ? `${JSON.stringify(result, null, 1)}\n` : summary(result, o.replay);
  if (records.broken > records.lines / 100) return { code: 1, out, err: "hfy cost: more than 1 line in 100 could not be read; do not trust these sums" };
  return { code: 0, out };
}

/** Prints the advice for the running conversation once a minute. */
async function watch(argv) {
  const o = options(argv);
  const root = o.records ?? defaultRecords(o.all);
  const prices = loadPrices(o.prices === undefined ? undefined : pathToFileURL(resolve(o.prices)));
  for (;;) {
    console.log(await watchLine(root, prices, Date.now(), { listFiles, readFile }));
    await new Promise((done) => setTimeout(done, 60_000));
  }
}

export async function main(argv) {
  let result;
  try {
    if (options(argv)?.watch === true) await watch(argv);
    result = await run(argv);
  } catch (e) {
    result = { code: 1, err: `hfy cost: failed (${e.code ?? e.name})` };
  }
  if (result.out !== undefined) await new Promise((done) => process.stdout.write(result.out, done));
  if (result.err !== undefined) console.error(result.err);
  process.exitCode = result.code;
}
