// A helper's shell command is allowed only if it is one plain call of hfy: no pipe, no second command, nothing the shell would expand.

import { CLI, NODE } from "./texts.ts";

/** The words of a shell command, or null if the shell could do anything more than pass these words to one program. */
export function words(command: string): string[] | null {
  const out: string[] = [];
  let word: string | null = null;
  const text = command.trim();
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string;
    if (c === " " || c === "\t") {
      if (word !== null) out.push(word);
      word = null;
    } else if (c === "'" || c === '"') {
      const end = text.indexOf(c, i + 1);
      const inside = text.slice(i + 1, end);
      if (end < 0 || (c === '"' && /[$`\\!]/.test(inside))) return null;
      word = (word ?? "") + inside;
      i = end;
    } else if (c === "\\" && text[i + 1] === "'") {
      word = `${word ?? ""}'`;
      i++;
    } else if (/[\p{L}\p{N}_./:=@,+%-]/u.test(c)) word = (word ?? "") + c;
    else return null;
  }
  if (word !== null) out.push(word);
  return out;
}

/** What is asked of hfy, if the command is a call of this hfy by its full path and names no other folder or index: ["pack", ...] or ["scout", "check", ...]. */
export function hfyCall(command: string): string[] | null {
  const w = words(command);
  if (w === null || w[0] !== NODE || w[1] !== "--no-warnings" || w[2] !== CLI) return null;
  const rest = w.slice(3);
  return rest.some((a) => /^--(repo|db)(=|$)/.test(a)) ? null : rest;
}
