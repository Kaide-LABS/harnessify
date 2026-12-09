import { join } from "node:path";
import { CorruptNotesFileError, loadNotes, saveNotes } from "./store.js";

const USAGE = "usage: notes add|list|done|rm";

export async function main(argv, env = {}) {
  const path = env.NOTES_FILE ?? join(env.cwd ?? ".", ".notes.json");
  const [cmd, ...rest] = argv;
  let state;
  try { state = await loadNotes(path); } catch (e) {
    if (e instanceof CorruptNotesFileError) return { code: 2, out: "corrupt notes file" };
    throw e;
  }
  const find = (arg) => { const id = Number(arg); return Number.isInteger(id) ? state.notes.find((n) => n.id === id) : undefined; };
  const missing = (arg) => ({ code: 1, out: `no such note: ${arg}` });
  if (cmd === "add") {
    const id = state.nextId;
    state.notes.push({ id, text: rest.join(" "), done: false });
    state.nextId = id + 1;
    await saveNotes(path, state);
    return { code: 0, out: `added ${id}` };
  }
  if (cmd === "list") {
    const open = rest.includes("--open");
    return { code: 0, out: state.notes.filter((n) => !open || !n.done).map((n) => `${n.id} [${n.done ? "x" : " "}] ${n.text}`).join("\n") };
  }
  if (cmd === "done" || cmd === "rm") {
    const note = find(rest[0]);
    if (note === undefined) return missing(rest[0]);
    if (cmd === "done") note.done = true; else state.notes = state.notes.filter((n) => n !== note);
    await saveNotes(path, state);
    return { code: 0, out: `${cmd === "done" ? "done" : "removed"} ${note.id}` };
  }
  return { code: 1, out: USAGE };
}
