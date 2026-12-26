// Takes the types out of this package's own sources when they are loaded. Node refuses to do that below node_modules, where an installed package lies.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks, stripTypeScriptTypes } from "node:module";

const SOURCES = new URL("../src/", import.meta.url).href;

// Node calls taking types out, and on Node 22 also SQLite, "experimental". That is not for the person. All other warnings pass.
const emit = process.emitWarning;
process.emitWarning = (warning, ...rest) => {
  const type = typeof rest[0] === "object" && rest[0] !== null ? rest[0].type : rest[0];
  if ((typeof type === "string" ? type : warning?.name) !== "ExperimentalWarning") emit.call(process, warning, ...rest);
};

// Taking the types out costs a third of the time of a short command, so the result is kept: in the package's own folder and nowhere else, where it is as safe as the
// sources beside it and goes with them. It counts only for the very text and the version of Node it was made from. If it can not be read or written, all is as without it.
const KEPT = new URL("../.cache/stripped.json", import.meta.url);
const sha = (text) => createHash("sha256").update(text).digest("hex");
const kept = () => {
  try {
    const all = JSON.parse(readFileSync(KEPT, "utf8"));
    if (all.node === process.version && typeof all.files === "object" && all.files !== null) return all.files;
  } catch {
    // none yet, or not usable
  }
  return {};
};
const had = kept();
const fresh = {};

registerHooks({
  load(url, context, next) {
    if (!url.startsWith(SOURCES) || !url.endsWith(".ts")) return next(url, context);
    const text = readFileSync(new URL(url), "utf8");
    const [name, id] = [url.slice(SOURCES.length), sha(text)];
    const old = Object.hasOwn(had, name) ? had[name] : null;
    if (Array.isArray(old) && old[0] === id && typeof old[1] === "string" && sha(old[1]) === old[2]) return { format: "module", shortCircuit: true, source: old[1] };
    const source = stripTypeScriptTypes(text);
    fresh[name] = [id, source, sha(source)];
    return { format: "module", shortCircuit: true, source };
  },
});

process.on("exit", () => {
  if (Object.keys(fresh).length === 0) return;
  const own = new URL(`../.cache/${process.pid}-${Math.random().toString(36).slice(2)}.tmp`, import.meta.url);
  try {
    // npm keeps the sources from being written by others whatever the umask is; what runs in their place must not be open to more people
    mkdirSync(new URL("../.cache/", import.meta.url), { recursive: true, mode: 0o755 });
    writeFileSync(own, JSON.stringify({ node: process.version, files: { ...kept(), ...fresh } }), { mode: 0o644 });
    renameSync(own, KEPT); // whole or not at all: other commands may read it now
  } catch {
    try {
      rmSync(own, { force: true });
    } catch {
      // then it stays; it is never read
    }
  }
});
