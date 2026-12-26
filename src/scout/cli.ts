// `hfy scout on | off | status`, and the commands of the helpers: keep, get, check, log.

import { parseArgs } from "node:util";
import { HfyIndex } from "../index.ts";
import { find, off, on, planOn, status } from "./install.ts";
import type { Settings } from "./install.ts";
import { keep, served } from "./layer.ts";
import { config, destination, settings } from "./back.ts";
import { keysSet } from "./why.ts";
import { indexError, spent } from "./find.ts";
import { listFiles } from "../files.ts";
import { check, log } from "./run.ts";
import { summary } from "./log.ts";
import { layer, project, tooWide } from "./state.ts";
import type { Project } from "./state.ts";

const USAGE = "usage: hfy scout on [--model M] [--min-files N] [--min-tokens N] [--yes] | off | status | keep --question Q REF... | get Q | check 'COMMAND' [--timeout SECONDS] | log R [--lines A-B] [--grep TEXT]   (all take --repo DIR)";

/** What AI tools set in the shells they start. Claude Code is tried; the others are by their own documents. */
const BY_AI = ["CLAUDECODE", "AI_AGENT", "OPENCODE", "CURSOR_AGENT"];

/** Which files may be sent. Without an answer from git no ignore list counts, a .gitignore neither, and that must not look otherwise. */
const privately = (p: Project): string =>
  p.exclude !== null && listFiles(p.root).warning === "" ? "nothing that git ignores" : "git does not say here which files are private, so NO ignore list counts, a .gitignore neither: any file of code, settings or text may be sent, only names that look like secrets are left out";

/** Said before the question and in `status`: the day's limit is not all that can be spent. */
const limit = (cap: number): string => `At most $${cap} a day is spent on questions to \`hfy find\` in this repository. What the helpers \`reader\` and \`checker\` cost is not counted and has no limit here.`;

/** Free to check: no model is called. Claude Code takes these before the person's sign-in. Only the name is said, never the value. */
function keyWarning(): string[] {
  try {
    if (config().kind !== "command") return []; // there the key is named in the settings
  } catch {
    // the settings are wrong, which is said elsewhere; the usual ones are a command
  }
  return keysSet().map((name) => `WARNING: ${name} is set in this environment: the cheap model is then paid through this key and not through your sign-in.`);
}

export async function main(argv: string[]): Promise<number> {
  try {
    const { values: o, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { ...Object.fromEntries(["repo", "model", "min-files", "min-tokens", "question", "timeout", "lines", "grep"].map((n) => [n, { type: "string" as const }])), yes: { type: "boolean" as const } } });
    const [command = "", ...rest] = positionals;
    const text = o as Record<string, string | undefined>;
    const p = project(text.repo ?? process.cwd());
    const whole = (name: string): number | undefined => (text[name] === undefined ? undefined : /^\d+$/.test(text[name]) ? Number(text[name]) : Number.NaN);
    if (command === "on") {
      // Only the person decides that code goes to a model. This keeps an AI from doing it by the way; it is no wall against one that sets out to get around it.
      const by = BY_AI.find((name) => (process.env[name] ?? "") !== "");
      if (by !== undefined) throw new Error(`only a person switches the scout on, in an ordinary terminal: this one was started by an AI tool ($${by} is set). Nothing was changed`);
      // there the helpers would be the person's own, in every project, and no hook would hold them; on Windows `cd D:\\...` without /d stays in the home folder
      if (tooWide(p.root)) throw new Error(`${p.root} is your home folder or a whole disk, not a project. Go into the folder of one project first (on Windows: cd /d "D:\\path\\to\\it"). Nothing was changed`);
      const c = settings();
      const given = { find: destination(c), model: text.model, minFiles: whole("min-files"), minTokens: whole("min-tokens") };
      const wanted = Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined)) as Partial<Settings>;
      const plan = planOn(p, wanted);
      console.log(`\`hfy scout on\` gives Claude Code in ${p.root} two helpers on a cheap model, \`reader\` and \`checker\`, with hooks that hold them.\nFrom then on \`hfy find\` may ask a cheap model. It sends the question, names and pieces of this project's code (${privately(p)})\nto: ${destination(c)}.\nKeys and passwords of common forms are taken out first, but not every secret is recognised: do not switch this on where a secret in the code must not reach that provider.\n${limit(c.dailyCap)}\n\`hfy find --no-scout\` sends nothing. Another provider: docs/FIND.md. To stop: hfy scout off.`);
      for (const w of keyWarning()) console.log(w);
      if (plan.make.length + plan.change.length > 0) {
        const { agreed, show, terminal } = await import("../setup/main.ts");
        const io = terminal();
        show({ ...plan, remove: [], stays: [] }, io);
        console.log("What was there before is kept outside the project, so that `off` puts it back.");
        const stop = await agreed((o as Record<string, unknown>).yes === true, io);
        if (stop !== null) return stop;
      }
      console.log(on(p, wanted));
    } else if (command === "off") console.log(off(p));
    else if (command === "status") {
      console.log(status(p));
      for (const w of keyWarning()) console.log(w);
      const to = find(p)?.record.settings.find || "nowhere";
      const db = layer(p);
      console.log(`hfy find may send code to: ${to}${to === "nowhere" ? "" : to === destination(settings()) ? `. Set aside or spent today on those questions: $${spent(db).toFixed(4)}` : ". WARNING: config.json now names another place; hfy find asks nobody until you run `hfy scout on` again"}`);
      db.close();
      if (to !== "nowhere") console.log(limit(settings().dailyCap));
      console.log(`\n${summary()}`);
    }
    else if (command === "log" && rest[0] !== undefined) process.stdout.write(log(p, rest[0], { lines: text.lines, grep: text.grep }));
    else if (command === "check" && rest.length === 1) {
      const db = layer(p);
      try {
        const seconds = whole("timeout");
        if (seconds !== undefined && !(seconds >= 1 && seconds <= 7200)) throw new Error("--timeout is in seconds, from 1 to 7200");
        const run = await check(p, db, rest[0] as string, text.repo === undefined ? process.cwd() : p.root, seconds);
        console.log(run.report);
        return run.verdict === "PASS" || (run.verdict === "NO_TEST_SEEN" && run.exit === 0) ? 0 : 1;
      } finally {
        db.close();
      }
    } else if ((command === "keep" && text.question !== undefined) || (command === "get" && rest[0] !== undefined)) {
      let ix: HfyIndex;
      try {
        ix = new HfyIndex(p.root);
      } catch (e) {
        throw indexError(p, e);
      }
      const db = layer(p);
      try {
        ix.update();
        if (command === "keep") {
          const kept = keep(ix, db, text.question as string, rest);
          process.stdout.write(kept.text);
          return kept.id === "" ? 1 : 0;
        }
        const f = served(ix, db, rest[0] as string);
        if (f === null) throw new Error(`no finding has the key ${(rest[0] as string).slice(0, 40)}`);
        process.stdout.write(f.text);
        return f.fresh ? 0 : 3;
      } catch (e) {
        throw indexError(p, e);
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
