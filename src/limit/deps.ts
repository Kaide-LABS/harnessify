// New dependencies, read from the manifests of four ecosystems without a parser package (SPEC.md 5.4).

import type { Change } from "./tree.ts";
import type { Class } from "./classify.ts";

export interface Dependency { readonly name: string; readonly manifest: string; readonly kind: "runtime" | "dev"; readonly charged: boolean }
type Names = Map<string, Dependency["kind"]>;

const leading = (s: string): string => (/^[A-Za-z0-9_.-]*/.exec(s) as RegExpExecArray)[0].toLowerCase();

function packageJson(text: string): Names {
  const names: Names = new Map();
  const all = JSON.parse(text) as Record<string, unknown> | null;
  for (const key of ["dependencies", "optionalDependencies", "peerDependencies", "devDependencies"]) {
    const list = all?.[key];
    if (typeof list === "object" && list !== null) for (const name of Object.keys(list)) if (!names.has(name)) names.set(name, key === "devDependencies" ? "dev" : "runtime");
  }
  return names;
}

function requirements(text: string, path: string): Names {
  const kind = /dev|test|\bdocs\b/i.test(path.slice(path.lastIndexOf("/") + 1)) ? "dev" : "runtime";
  return new Map(text.split("\n").map((l) => leading(l.trim())).filter((n) => /^[a-z0-9]/.test(n)).map((n) => [n, kind]));
}

function goMod(text: string): Names {
  const names: Names = new Map();
  let block = false;
  for (const raw of text.split("\n")) {
    const l = raw.trim();
    if (/^require\s*\($/.test(l)) block = true;
    else if (l.startsWith(")")) block = false;
    else if (!l.startsWith("//") && !/\/\/ indirect$/.test(l)) {
      const name = block ? l.split(/\s/)[0] : /^require\s+([^\s(]+)/.exec(l)?.[1];
      if (name) names.set(name, "runtime");
    }
  }
  return names;
}

const QUOTED = /"[^"]*"|'[^']*'/g;
/** TOML line by line: `[section]`, `key = …`, and arrays of strings that run to the first line with a `]` outside quotes. */
function toml(text: string, keyKind: (section: string) => Dependency["kind"] | undefined, arrayKind: (section: string, key: string) => Dependency["kind"] | undefined): Names {
  const names: Names = new Map();
  let section = "";
  let array: Dependency["kind"] | "other" | undefined;
  for (const raw of text.split("\n")) {
    let l = raw.trim();
    if (l === "" || l.startsWith("#")) continue;
    if (array === undefined) {
      const head = /^\[{1,2}([^\[\]]+)\]/.exec(l)?.[1];
      if (head !== undefined) {
        section = head.trim();
        const sub = /^(.*dependencies)\.([^.]+)$/.exec(section);
        const kind = sub === null ? undefined : keyKind(sub[1] as string);
        if (kind !== undefined) names.set((sub as RegExpExecArray)[2]?.replace(/["']/g, "") as string, kind);
        continue;
      }
      const eq = l.indexOf("=");
      if (eq < 0) continue;
      const key = l.slice(0, eq).trim();
      const kind = keyKind(section);
      if (kind !== undefined) names.set((key.startsWith('"') ? key : (key.split(".")[0] as string)).replace(/["']/g, ""), kind);
      l = l.slice(eq + 1).trim();
      if (!l.startsWith("[")) continue;
      array = arrayKind(section, key) ?? "other";
    }
    if (array !== "other") for (const [q] of l.matchAll(QUOTED)) if (leading(q.slice(1)) !== "") names.set(leading(q.slice(1)), array);
    if (l.replace(QUOTED, "").replace(/#.*/, "").includes("]")) array = undefined;
  }
  if (array !== undefined) throw new Error("an array is not closed");
  return names;
}

const pyproject = (text: string): Names => {
  const names = toml(
    text,
    (s) => (s === "tool.poetry.dependencies" ? "runtime" : /^tool\.poetry\.(group\.[^.]+\.dependencies|dev-dependencies)$/.test(s) ? "dev" : undefined),
    (s, k) => (s === "project" && k === "dependencies" ? "runtime" : s === "project.optional-dependencies" || s === "dependency-groups" ? "dev" : undefined),
  );
  names.delete("python");
  return names;
};
const cargo = (text: string): Names => toml(text, (s) => (s === "dependencies" ? "runtime" : /^(dev|build)-dependencies$/.test(s) ? "dev" : undefined), () => undefined);

const READERS: readonly (readonly [RegExp, (text: string, path: string) => Names])[] = [
  [/(^|\/)package\.json$/, packageJson],
  [/(^|\/)requirements[^\/]*\.txt$/, requirements],
  [/(^|\/)pyproject\.toml$/, pyproject],
  [/(^|\/)go\.mod$/, goMod],
  [/(^|\/)Cargo\.toml$/, cargo],
];

/** Dependencies named now and not before. Only a runtime one in a manifest that existed is charged: a new manifest is a new project, not code swapped for a package.
 * After a merge `old` is put together line by line and need not read as a manifest, so every version is read whole, also those of one that is gone and may have been renamed. What any of them names is not new. */
export function newDependencies(changes: readonly (Change & { readonly cls: Class })[], notes: string[]): Dependency[] {
  const out: Dependency[] = [];
  const nameOf = (path: string): string => path.slice(path.lastIndexOf("/") + 1);
  for (const { path, cls, old, now } of changes) {
    const read = READERS.find(([re]) => re.test(path))?.[1];
    if (read === undefined || cls === "vendored" || cls === "uncounted" || typeof now?.text !== "string") continue;
    try {
      const renamed = changes.filter((c) => c.now === null && nameOf(c.path) === nameOf(path)).flatMap((c) => c.old?.versions ?? []);
      const before: Names = new Map([...(old?.versions ?? [old]), ...renamed].flatMap((s) => (s === null ? [] : [...read(s.text ?? "", path)])));
      for (const [name, listed] of read(now.text, path)) {
        const kind = cls === "test" || cls === "data" || /(^|\/)docs?\//.test(path) ? "dev" : listed;
        if (!before.has(name)) out.push({ name, manifest: path, kind, charged: old !== null && kind === "runtime" });
      }
    } catch {
      notes.push(`manifest-unreadable:${path}`);
    }
  }
  return out;
}
