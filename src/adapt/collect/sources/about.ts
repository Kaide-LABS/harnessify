// What the person says about themselves. The answers lie in a small text file that they can edit; `adapt ask` asks for them and fills it in.

import { existsSync, readFileSync, statSync } from "node:fs";
import { replaceFile } from "../store.ts";
import type { Desk, Draft, Emits, Source } from "../types.ts";

export const QUESTIONS = [
  { kind: "identity.role", head: "Role", ask: "What is your role, in your own words?" },
  { kind: "identity.work", head: "Kind of work", ask: "What kinds of tasks do you do here?" },
  { kind: "statement.wish", head: "Wishes", ask: "What should Claude always, or never, do for you? (one wish in a line, an empty line ends)" },
] as const;
type Answers = Record<string, string[]>;

const HEAD = `# What you say about yourself, for this project. Edit it as you like, one answer in a line; \`adapt ask\` or \`adapt count\` reads it
# and replaces what looks like a secret. A year after the last change the answers are deleted.
# Please leave out health, faith, politics and the like, and other people's names. An answer you take out here
# stays in the record until you also forget it: \`adapt show about\`, then \`adapt forget EVENT\`.
`;
export const fileOf = (desk: Desk): string => desk.file("answers.txt");
export const write = (desk: Desk, a: Answers): void => replaceFile(fileOf(desk), `${HEAD}${QUESTIONS.map((q) => `\n${q.head}:\n${(a[q.kind] ?? []).map((l) => `- ${l}\n`).join("")}`).join("")}`);
export function answers(desk: Desk): Answers {
  const out: Answers = {};
  let kind = "";
  for (const line of existsSync(fileOf(desk)) ? readFileSync(fileOf(desk), "utf8").split(/\r?\n/) : []) {
    const head = QUESTIONS.find((q) => line.trim().toLowerCase() === `${q.head.toLowerCase()}:`);
    const text = line.replace(/^\s*-?\s*/, "").trim();
    if (head !== undefined) kind = head.kind;
    else if (kind !== "" && text !== "" && !line.startsWith("#")) (out[kind] ??= []).push(text);
  }
  return out;
}
const keyOf = (desk: Desk, kind: string, text: string): string => `about:${desk.project}:${kind}:${text}`;

const YEAR = 365;
const emit: Omit<Emits, "kind"> = { version: 1, basis: "stated", authors: ["person"], text: true, sensitivity: "medium", days: YEAR, may_leave: "never", fields: {} };
export const source: Source = {
  manifest: {
    name: "about", version: "0.1.0", host: "adapt",
    collects: "What you answer to three questions, or write into a file: your role, the kinds of work you do, your wishes.",
    used_for: "A start for suggestions while there is little to count.",
    emits: QUESTIONS.map((q) => ({ ...emit, kind: q.kind })),
  },
  *read(desk): Generator<Draft> {
    if (!existsSync(fileOf(desk))) write(desk, {});
    const at = statSync(fileOf(desk)).mtime.toISOString();
    const all = answers(desk);
    const old = Date.now() - Date.parse(at) > YEAR * 86_400_000;
    if (old && Object.keys(all).length > 0) desk.note("your answers were more than a year old and are gone; `adapt ask` asks again");
    // what was written into the file by hand goes through the filter as well, before it is kept there any longer
    const kept = old ? {} : Object.fromEntries(Object.entries(all).map(([kind, l]) => [kind, l.map((t) => desk.clean(t)).filter((t) => t !== null)]));
    if (JSON.stringify(kept) !== JSON.stringify(all)) write(desk, kept);
    for (const [kind, all] of Object.entries(kept)) for (const text of all) yield { kind, at, author: "person", origin: "answers.txt", key: keyOf(desk, kind, text), body: {}, text };
  },
  forget(desk, gone) {
    const all = answers(desk);
    const kept = Object.fromEntries(Object.entries(all).map(([kind, l]) => [kind, l.filter((t) => !gone(keyOf(desk, kind, t)))]));
    if (JSON.stringify(kept) !== JSON.stringify(all)) write(desk, kept);
  },
};
