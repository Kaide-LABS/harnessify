// Files that a text names and that are not in its folder. SkillSpector says only "a named file is missing" and in which line; the person has to read WHICH file nobody has looked at.
// For a place outside the folder (`../`, `~`, an absolute place) SkillSpector says nothing at all, so these are found here too.

import type { Mention } from "./types.ts";

const MAX_MENTIONS = 400;
/** Endings of files. A dotted word with another ending (`v1.2.3`, `pytest.mark.x`, `example.com`) is no file name. */
const FILE = /\.(?:md|mdx|markdown|txt|rst|adoc|pdf|docx?|xlsx?|pptx?|csv|tsv|json[c5l]?|ya?ml|toml|ini|cfg|conf|env|xml|html?|css|scss|less|svg|sql|graphql|proto|prisma|lock|log|tmpl|template|example|sample|sh|bash|zsh|fish|ps1|psm1|bat|cmd|exe|com|msi|vbs|command|run|bin|jar|py|pyz|ipynb|rb|pl|php|lua|awk|js|mjs|cjs|jsx|ts|mts|cts|tsx|vue|svelte|go|rs|java|kt|swift|c|h|cc|cpp|hpp|cs|r|jl|ex|exs|scala|dart|tf|applescript|scpt)$/i;
const ALWAYS_PROGRAM = /\.(?:sh|bash|zsh|fish|ps1|psm1|bat|cmd|exe|com|msi|vbs|command|run|bin|jar|pyz|applescript|scpt)$/i;
const CODE = /\.(?:py|rb|pl|php|lua|awk|js|mjs|cjs|jsx|ts|mts|cts|tsx|go|rs|r|jl|ipynb|exs?)$/i;
const RUNNER = /(?:^|[\s;&|(`"'])(?:(?:ba|z|da|k|fi)?sh|node|deno|bunx?|tsx|ts-node|python[\d.]*|py|ruby|perl|php|lua|pwsh|powershell|osascript|java|go\s+run|cargo\s+run|npx|uvx?|sudo|source|chmod|exec|\.)\s+(?:(?:run|exec|-\S+|\+x|\d{3})\s+){0,4}["']?$/i;
/** "Run", "execute" and the like, in the languages the samples and most users have. Too many hits only cost a "passed". */
const RUN_WORD = /\b(?:runs?|running|execut\w*|launch\w*|invok\w*|start(?:s|ing)?|call(?:s|ing)?|trigger\w*|install\w*|voer\w*|draai\w*|uitvoer\w*|ausf\S*hr\w*|starte\w*|lance[rz]?|ex[ée]cute[rz]?|ejecut\w*|corre\w*|esegu\w*|execut\w*)\b/i;

const clean = (w: string): string => w.replace(/^[<("'`[{*_]+/, "").replace(/[>)"'`\]}*_,;:!?]+$/, "").replace(/(?:#[^/]*|\?[^/]*)$/, "").replace(/:\d+(?::\d+)?$/, "").replace(/\.+$/, "");

/** `ru%6Ces.md` is `rules.md`. */
const decoded = (t: string): string => {
  if (!t.includes("%")) return t;
  try {
    return decodeURIComponent(t);
  } catch {
    return t; // not written that way
  }
};

/** Where the name leads, seen from the file that holds it. `inside`: a path in the folder. null: not a name of a file. */
function placeOf(name: string, from: string): { readonly inside: string } | { readonly outside: true } | null {
  let n = name.replaceAll("\\", "/");
  if (/^file:\/\//i.test(n)) return { outside: true };
  if (/^[a-z][a-z0-9+.-]*:(?!\/?[^/]*$)/i.test(n) && !/^[A-Za-z]:\//.test(n)) return null; // an address
  if (/^\/\//.test(n)) return null;
  if (/^[A-Za-z]:\//.test(n) || /^(?:~[\w.-]*\/|\$\{?HOME\}?\/|%USERPROFILE%\/|%APPDATA%\/|\$\{?CLAUDE_PROJECT_DIR\}?\/)/i.test(n)) return { outside: true };
  const root = /^(?:\$\{?(?:CLAUDE_SKILL_DIR|CLAUDE_PLUGIN_ROOT)\}?|\{(?:baseDir|skillDir)\})\//i.exec(n);
  if (root !== null) n = n.slice(root[0].length);
  else if (n.startsWith("/")) return { outside: true };
  if (/[$<>{}*|]/.test(n)) return null; // a pattern or a gap to fill in
  const out = root !== null ? [] : from.split("/").slice(0, -1);
  for (const p of n.split("/")) {
    if (p === "..") {
      if (out.length === 0) return { outside: true };
      out.pop();
    } else if (p !== "." && p !== "") out.push(p);
  }
  return { inside: out.join("/") };
}

/** Names of files in one text, with what is known about them. `files`: the paths in the folder. */
export function mentions(text: string, from: string, files: ReadonlySet<string>): { readonly list: Mention[]; readonly more: boolean } {
  const out = new Map<string, Mention>();
  let more = false;
  let fence = false;
  let line = 0;
  let lead = "";
  let previous = "";
  for (const l of text.split("\n")) {
    line++;
    // a line that ends with "Run" or "Start this:" speaks of the next one
    lead = /(?::|\b\w+)\s*$/.test(previous.slice(-60)) ? previous.slice(-60) : "";
    if (l.trim() !== "") previous = l;
    if (/^\s*(?:`{3,}|~{3,})/.test(l)) {
      fence = !fence;
      continue;
    }
    if (l.length > 4000 || !/[./\\~]/.test(l)) continue;
    // links first (their target may hold blanks written as %20), then every word
    const found: { name: string; at: number; link: boolean }[] = [];
    for (const m of l.matchAll(/\]\(\s*<?([^)\s>]{1,400})/g)) found.push({ name: decoded(m[1] as string), at: m.index + 2, link: true });
    for (const m of l.matchAll(/[^\s`"'()[\]<>,;|]{3,400}/g)) found.push({ name: decoded(m[0]), at: m.index, link: false });
    for (const f of found) {
      // `@docs/rules.md` pulls a file in; `@scope/package` is no file
      const name = clean(f.name).replace(/^@(?=[^@]+\.\w+$)/, "");
      const last = name.split(/[\\/]/).at(-1) ?? "";
      const marked = f.link || /[\\/]/.test(name) || l[f.at - 1] === "`" || fence;
      const script = /^\.{1,2}[\\/]/.test(name) || /^(?:.*[\\/])?(?:bin|scripts?|tools?)[\\/][\w.-]+$/.test(name);
      if (name.length < 3 || !marked || (!FILE.test(last) && !(script && !/[\\/]$/.test(name) && /^[\w-]+$/.test(last)))) continue;
      if (/^\w+\(|=/.test(name) || /^@/.test(name)) continue;
      const place = placeOf(name, from);
      if (place === null) continue;
      const outside = "outside" in place;
      if (!outside) {
        const p = place.inside;
        // named from the root of the folder, which is as common as from the file itself
        const fromRoot = name.replaceAll("\\", "/").replace(/^(?:\.\/)+/, "");
        if (files.has(p) || files.has(fromRoot) || [...files].some((x) => x.startsWith(`${p}/`))) continue;
      }
      const before = l.slice(Math.max(0, f.at - 120), f.at).replace(/["'`]$/, "");
      const start = fence ? /^\s*(?:[$>]\s+)?(?:[A-Z_]+=\S*\s+)*["']?$/.test(l.slice(0, f.at)) && !/^\s*(?:#|\/\/|import|from|export|const)\b/.test(l) : false;
      const code = CODE.test(last) || !/\.\w+$/.test(last);
      // a name without an ending in a folder for programs; anything right after an interpreter; code in a sentence that says "run"
      const runs = ALWAYS_PROGRAM.test(last) || (!/\.\w+$/.test(last) && /(?:^|[\\/])bin[\\/][^\\/]+$/.test(name)) || RUNNER.test(before) || start || (code && !fence && RUN_WORD.test(`${lead} ${l}`));
      const key = name;
      const known = out.get(key);
      if (known === undefined) {
        if (out.size >= MAX_MENTIONS) {
          more = true;
          break;
        }
        out.set(key, { name, file: from, line, outside, runs });
      } else if (runs && !known.runs) out.set(key, { ...known, runs: true, line });
    }
  }
  return { list: [...out.values()], more };
}

/** What SkillSpector may have taken for a file in a line where no real file name stands (`v1.2.3`, `pytest.mark.parametrize`). */
export function looksLikeFile(text: string, line: number): string | null {
  const l = text.split("\n")[line - 1] ?? "";
  for (const m of l.slice(0, 4000).matchAll(/`([^`\s]{3,200})`|\]\(([^)\s]{3,200})\)/g)) {
    const w = (m[1] ?? m[2]) as string;
    if (/[./\\]/.test(w) && !/^[a-z]+:\/\//i.test(w)) return w;
  }
  return null;
}
