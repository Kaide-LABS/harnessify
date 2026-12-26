// Shared by the tests of the reader: a made-up `claude` that answers as it is told and notes what it got. All words here are invented.

import { chmodSync, existsSync, readFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { put, tmp } from "../collect/testkit.ts";

// CommonJS: it lies where npm would put Claude Code, which is also where Windows looks
const FAKE = String.raw`
const fs = require("node:fs"), path = require("node:path");
const dir = process.env.FAKE_DIR, argv = process.argv.slice(2);
const read = (f, or) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); } catch { return or; } };
const plan = read("plan.json", {});
if (argv[0] === "auth") {
  if (plan.auth === null) process.exit(1);
  console.log(JSON.stringify(plan.auth ?? { loggedIn: true, apiProvider: "firstParty", authMethod: "x", orgId: "o-1", orgName: "Invented Org", email: "nobody@example.invalid" }));
  process.exit(0);
}
const input = fs.readFileSync(0, "utf8"), n = read("calls.json", []).length;
const home = process.env.ADAPT_HOME;
const log = fs.existsSync(path.join(home, "sends.jsonl")) ? fs.readFileSync(path.join(home, "sends.jsonl"), "utf8").trim().split("\n") : [];
const system = fs.readFileSync(argv[argv.indexOf("--system-prompt-file") + 1], "utf8");
fs.writeFileSync(path.join(dir, "calls.json"), JSON.stringify([...read("calls.json", []), { argv, input, system, inFolder: fs.readdirSync(process.cwd()), nested: process.env.CLAUDECODE ?? null, mark: process.env.ADAPT_READER, logged: log.length > 0 && JSON.parse(log.at(-1)).chars === input.length + system.length && !log.join().includes("turns\\"), sends: log.length }]));
if ((plan.fail ?? []).includes(n)) process.exit(1);
const q = JSON.parse(input);
let result;
if (system.includes("verdicts")) result = { verdicts: q.candidates.map((c) => ({ id: c.id, answer: plan.verdict ?? "keep", path: plan.path })) };
else result = { candidates: (plan.candidates ?? []).flatMap((c) => {
  const quotes = c.quotes.flatMap((x) => (x.find === undefined ? [x] : q.turns.filter((t) => t.text.includes(x.find)).map((t) => ({ n: t.n, text: x.say ?? x.find, lang: x.lang ?? "en" }))));
  return quotes.length === 0 ? [] : [{ when: "", where: "project", lasting: "repeated", about_answers: false, on: null, check: null, ...c, quotes }];
}) };
console.log(JSON.stringify({ type: "result", subtype: "success", is_error: false, result: plan.raw ?? "\`\`\`json\n" + JSON.stringify(result) + "\n\`\`\`", total_cost_usd: (plan.costs ?? [])[n] ?? 0.001 }));
`;

export interface Fake {
  readonly dir: string;
  readonly bin: string;
  readonly env: NodeJS.ProcessEnv;
  plan(plan: object): void;
  calls(): { argv: string[]; input: string; system: string; inFolder: string[]; nested: string | null; mark: string; logged: boolean; sends: number }[];
}
export function fake(base: NodeJS.ProcessEnv): Fake {
  const dir = tmp();
  const bin = join(dir, "a bin");
  const cli = join(bin, "node_modules/@anthropic-ai/claude-code/cli.js");
  put(bin, {
    "node_modules/@anthropic-ai/claude-code/cli.js": FAKE,
    "claude.cmd": "rem made up\r\n",
    claude: `#!/bin/sh\nexec '${process.execPath}' '${cli}' "$@"\n`,
  });
  chmodSync(join(bin, "claude"), 0o755);
  const env: NodeJS.ProcessEnv = { ...base, FAKE_DIR: dir };
  delete env.Path;
  delete env.CLAUDECODE;
  delete env.ANTHROPIC_BASE_URL;
  env.PATH = `${bin}${delimiter}${process.env.PATH}`;
  return {
    dir,
    bin,
    env,
    plan: (plan) => put(dir, { "plan.json": JSON.stringify(plan) }),
    calls: () => (existsSync(join(dir, "calls.json")) ? JSON.parse(readFileSync(join(dir, "calls.json"), "utf8")) : []),
  };
}
