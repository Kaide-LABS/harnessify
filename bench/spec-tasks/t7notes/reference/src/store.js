// The seam with cli.js. File format: JSON { "version": 1, "nextId": number, "notes": [{ "id": number, "text": string, "done": boolean }] }.
//   loadNotes(path)  -> Promise<{ nextId, notes }>   a missing file gives { nextId: 1, notes: [] }; an unreadable one throws CorruptNotesFileError
//   saveNotes(path, { nextId, notes }) -> Promise<void>
import { readFile, writeFile } from "node:fs/promises";

export class CorruptNotesFileError extends Error {
  constructor(path) { super(`corrupt notes file: ${path}`); this.name = "CorruptNotesFileError"; }
}

export async function loadNotes(path) {
  let raw;
  try { raw = await readFile(path, "utf8"); } catch (e) { if (e && e.code === "ENOENT") return { nextId: 1, notes: [] }; throw e; }
  let v;
  try { v = JSON.parse(raw); } catch { throw new CorruptNotesFileError(path); }
  const ok = v && v.version === 1 && Number.isInteger(v.nextId) && Array.isArray(v.notes) && v.notes.every((n) => n && Number.isInteger(n.id) && typeof n.text === "string" && typeof n.done === "boolean");
  if (!ok) throw new CorruptNotesFileError(path);
  return { nextId: v.nextId, notes: v.notes };
}

export async function saveNotes(path, state) {
  await writeFile(path, JSON.stringify({ version: 1, nextId: state.nextId, notes: state.notes }, null, 2));
}
