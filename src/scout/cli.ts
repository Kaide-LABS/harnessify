// `hfy scout on | off | status`, and the commands of the helpers: keep, get, check, log.

import { parseArgs } from "node:util";
import { HfyIndex } from "../index.ts";
import { off, on, status } from "./install.ts";
import type { Settings } from "./install.ts";
import { keep, served } from "./layer.ts";
import { check, log } from "./run.ts";
import { layer, project } from "./state.ts";

const USAGE = "usage: hfy scout on [--model M] [--min-files N] [--min-tokens N] | off | status | keep --question Q REF... [--say TEXT] | get Q | check 'COMMAND' [--timeout SECONDS] | log R [--lines A-B] [--grep TEXT]   (all take --repo DIR)";

export async function main(argv: string[]): Promise<number> {
  try {
    const { values: o, positionals } = parseArgs({ args: argv, allowPositionals: true, options: Object.fromEntries(["repo", "model", "min-files", "min-tokens", "question", "say", "timeout", "lines", "grep"].map((n) => [n, { type: "string" as const }])) });
    const [command = "", ...rest] = positionals;
    const text = o as Record<string, string | undefined>;
    const p = project(text.repo ?? process.cwd());
    const whole = (name: string): number | undefined => (text[name] === undefined ? undefined : /^\d+$/.test(text[name]) ? Number(text[name]) : Number.NaN);
    if (command === "on") {
      const wanted = { model: text.model, minFiles: whole("min-files"), minTokens: whole("min-tokens") };
      console.log(on(p, Object.fromEntries(Object.entries(wanted).filter(([, v]) => v !== undefined)) as Partial<Settings>));
    } else if (command === "off") console.log(off(p));
    else if (command === "status") console.log(status(p));
    else if (command === "log" && rest[0] !== undefined) process.stdout.write(log(p, rest[0], { lines: text.lines, grep: text.grep }));
    else if (command === "check" && rest.length === 1) {
      const db = layer(p);
      try {
        const seconds = whole("timeout");
        if (seconds !== undefined && !(seconds >= 1 && seconds <= 7200)) throw new Error("--timeout is in seconds, from 1 to 7200");
        const run = await check(p, db, rest[0] as string, process.cwd() === p.root || text.repo === undefined ? process.cwd() : p.root, seconds);
        console.log(run.report);
        return run.verdict === "PASS" || (run.verdict === "NO_TEST_SEEN" && run.exit === 0) ? 0 : 1;
      } finally {
        db.close();
      }
    } else if ((command === "keep" && text.question !== undefined) || (command === "get" && rest[0] !== undefined)) {
      const ix = new HfyIndex(p.root);
      const db = layer(p);
      try {
        ix.update();
        if (command === "keep") {
          const kept = keep(ix, db, text.question as string, rest, text.say ?? "");
          process.stdout.write(kept.text);
          return kept.id === "" ? 1 : 0;
        }
        const f = served(ix, db, rest[0] as string);
        if (f === null) throw new Error(`no finding has the key ${(rest[0] as string).slice(0, 40)}`);
        process.stdout.write(f.text);
        return f.fresh ? 0 : 3;
      } finally {
        db.close();
        ix.close();
      }
    } else {
      console.error(USAGE);
      return 2;
    }
    return 0;
  } catch (e) {
    console.error(`hfy scout: ${(e as Error).message}`);
    return 2;
  }
}
