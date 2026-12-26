// What the person says about themselves, chosen from lists: `adapt ask` asks. There is no place for words of their own, so nothing private can get in by mistake.

import { ROLES, TASKS, WISHES } from "../form.ts";
import type { Desk, Draft, Source } from "../types.ts";

export const QUESTIONS = [
  { kind: "identity.role", ask: "What are you, at this work? One number.", list: ROLES as readonly string[], many: false },
  { kind: "identity.work", ask: "What do you do here? Numbers with blanks between them.", list: TASKS as readonly string[], many: true },
  { kind: "statement.wish", ask: "What should Claude always do for you? Numbers with blanks between them.", list: WISHES as readonly string[], many: true },
] as const;
export interface Answers { at: number; [kind: string]: number | string[] }
const FILE = "answers.json";
export const answers = (desk: Desk): Answers => desk.load<Answers>(FILE, { at: 0 });
export const chosen = (a: Answers, kind: string): string[] => (Array.isArray(a[kind]) ? (a[kind] as string[]) : []);
export const write = (desk: Desk, a: Answers): void => desk.save(FILE, a);
const keyOf = (desk: Desk, kind: string, choice: string): string => `about:${desk.project}:${kind}:${choice}`;

const YEAR = 365 * 86_400_000;
export const source: Source = {
  manifest: {
    name: "about",
    collects: "What you choose from three lists: what you are at this work, the kinds of work you do, your wishes for the answers. You can not type anything of your own.",
    used_for: "A start for suggestions while there is little to count.",
    emits: QUESTIONS.map((q) => q.kind),
  },
  *read(desk): Generator<Draft> {
    const all = answers(desk);
    if (all.at === 0) return;
    if (Date.now() - all.at > YEAR) {
      desk.note("your answers were more than a year old and are gone; `adapt ask` asks again");
      return write(desk, { at: 0 });
    }
    for (const q of QUESTIONS) for (const choice of chosen(all, q.kind)) yield { kind: q.kind, at: new Date(all.at).toISOString(), author: "person", key: keyOf(desk, q.kind, choice), body: { choice } };
  },
  forget(desk, gone) {
    const all = answers(desk);
    if (all.at > 0) write(desk, { ...all, ...Object.fromEntries(QUESTIONS.map((q) => [q.kind, chosen(all, q.kind).filter((c) => !gone(keyOf(desk, q.kind, c)))])) });
  },
};
