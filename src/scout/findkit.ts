// Shared by the tests of `hfy find`: a project with enough code to need a scout, scouts that are made up, and the pipeline without a new process for each question.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HfyIndex } from "../index.ts";
import type { Files } from "../limit/testkit.ts";
import type { Ask } from "./back.ts";
import { find, render } from "./find.ts";
import type { Result, Tools } from "./find.ts";
import { layer } from "./state.ts";
import { desk } from "./testkit.ts";

export const WIDE = "how is a session renewed before it runs out";
/** Many files that all speak of sessions, and some that speak of one thing only. */
export function project(more: Files = {}): Files {
  const files: Files = { ".gitignore": "private/\n*.env\n", ...more };
  for (let i = 0; i < 12; i++) files[`src/area${i}/session${i}.js`] = `// session handling, part ${i}\nexport function renewSession${i}(session) {\n  // renewed before it runs out\n  const limit${i} = session.ttl - ${i};\n  return limit${i} > 0 ? extend${i}(session) : null;\n}\n\nexport function extend${i}(session) {\n  return { ...session, ttl: ${100 + i} };\n}\n`;
  for (let i = 0; i < 6; i++) files[`src/lone/lone${i}.js`] = `export const zebra${i}Colour = "striped${i}";\nexport function paint${i}() {\n  return zebra${i}Colour;\n}\n`;
  return files;
}

export interface Bench extends Tools { readonly ix: HfyIndex; readonly d: ReturnType<typeof desk>; calls: string[]; go(q: string, ask?: Ask | null, budget?: number): Promise<{ r: Result; text: string }> }
/** The pipeline on a project of its own; the index is brought up to date before each question, as the command does. */
export function bench(files: Files = project()): Bench {
  const d = desk(files);
  const ix = new HfyIndex(d.dir);
  const db = layer({ root: d.dir, dir: join(d.home, "state/hfy/test"), exclude: null } as never);
  process.prependListener("exit", () => (db.close(), ix.close())); // before the folder is taken away: Windows keeps open files
  const b: Bench = {
    ix, db, d, ask: null, why: "nobody", limits: { minFiles: 3, minTokens: 6000 }, timeout: 20, calls: [],
    async go(q, ask = null, budget = 2500) {
      ix.update();
      const counted: Ask | null = ask === null ? null : (prompt, ms) => (b.calls.push(prompt), ask(prompt, ms));
      const r = await find({ ...b, ask: counted }, q, budget);
      return { r, text: render(r) };
    },
  };
  return b;
}
export const answer = (v: unknown) => Promise.resolve({ text: typeof v === "string" ? v : JSON.stringify(v), usd: null });
export interface Seen { n: number; path: string; from: number; to: number; lines: string[] }
/** The numbered pieces, as a scout reads them from its prompt. */
export function seen(prompt: string): Seen[] {
  let path = "";
  return prompt.split(/^(?=piece \d+: )/m).slice(1).map((t) => {
    const [head = "", ...rest] = t.trimEnd().split("\n");
    const m = /^piece (\d+): (.*)$/.exec(head) as RegExpExecArray;
    const lines = rest.filter((l) => /^\d+\| ?/.test(l));
    const no = (l: string | undefined): number => Number(/^\d+/.exec(l ?? "")?.[0]);
    if (m[2] !== "(same file)") path = m[2] as string;
    return { n: Number(m[1]), path, from: no(lines[0]), to: no(lines.at(-1)), lines: lines.map((l) => l.replace(/^\d+\| ?/, "")) };
  });
}
export const isPicks = (prompt: string): boolean => prompt.includes('"picks": [{"piece": 3');
/** The second look, and what it shows: the picks so far and the new pieces. */
export const isAgain = (prompt: string): boolean => prompt.startsWith("This is a second look");
export const pick = (p: Seen, more: object = {}): object => ({ piece: p.n, from: p.from, to: p.to, anchor: /[A-Za-z_$][\w$]{2,}/.exec(p.lines.join("\n"))?.[0], ...more });
/** A scout that does its work: names and guesses nothing special, takes the first piece of each of the first `n` files and adds nothing at the second look. */
export const honest = (n = 2): Ask => (prompt) => answer(isAgain(prompt) ? { add: [] } : isPicks(prompt) ? { picks: seen(prompt).filter((p, i, all) => all[i - 1]?.path !== p.path).slice(0, n).map((p) => pick(p)), none: false } : { names: ["renewSession3", "no_such_name"], words: ["ttl", "extend", "blorpness"] });

/** A program for the `command` kind, and the settings that name it. `body` gets the whole prompt as `prompt`. */
export function program(d: ReturnType<typeof desk>, body: string, more: object = {}): void {
  const file = join(d.base, "a scout.cjs");
  writeFileSync(file, `let prompt = ""; process.stdin.on("data", (b) => (prompt += b)).on("end", () => {\n${body}\n});\n`);
  configure(d, { kind: "command", command: [process.execPath, file], price: { input: 0, output: 0 }, ...more });
}
export function configure(d: ReturnType<typeof desk>, scout: unknown): void {
  d.put({ "../my home/.config/hfy/config.json": JSON.stringify(typeof scout === "string" ? JSON.parse(scout) : { scout }) });
}
/** The body of a program that answers well. */
export const GOOD = `
if (!prompt.includes('"picks": [{"piece": 3')) return console.log('Sure! \`\`\`json\\n{"names": ["renewSession3"]}\\n\`\`\`');
const m = /^piece (\\d+): .*session3\\.js\\n([^]*?)\\n\\n/m.exec(prompt);
const nos = m[2].split("\\n").map((l) => parseInt(l));
console.log(JSON.stringify({ picks: [{ piece: Number(m[1]), from: nos[0], to: nos.at(-1), anchor: "session", why: "SCOUT-WORDS" }], none: false }));`;

/** A repeatable source of chance. */
export function chance(seed: number): (n: number) => number {
  return (n) => ((seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0), seed % n);
}
const numbered = (text: string): [string, string][] => {
  let path = "";
  return text.split("\n").flatMap((l): [string, string][] => {
    const head = /^(?:OK |MOVED )?(.+):\d+-\d+ E[0-9a-f]{8}/.exec(l);
    if (head !== null) path = head[1] as string;
    return /^\d+\| /.test(l) ? [[path, l]] : [];
  });
};
/** Every printed line stands on the disk at that place, letter for letter. */
export function live(dir: string, text: string): number {
  const all = numbered(text);
  for (const [path, l] of all) {
    const [, no, line] = /^(\d+)\| (.*)$/s.exec(l) as RegExpExecArray;
    assert.equal(line, readFileSync(join(dir, path), "utf8").split("\n")[Number(no) - 1], `${path}:${no}`);
  }
  return all.length;
}
