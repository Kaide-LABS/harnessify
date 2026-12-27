// Changes one place in a JSON text and leaves every other byte as it is: numbers no program can hold, keys that stand twice and the person's own layout all stay.

interface Span { readonly start: number; readonly end: number }
type Node = Span & ({ readonly kind: "object"; readonly members: readonly Member[] } | { readonly kind: "array"; readonly items: readonly Node[] } | { readonly kind: "other" });
interface Member extends Span { readonly key: string; readonly value: Node }

export const table = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Where everything stands. The text has to be good JSON; `JSON.parse` says so before. */
function scan(text: string): Node {
  let at = 0;
  const space = (): void => {
    while (/[ \t\r\n]/.test(text[at] ?? "")) at++;
  };
  const string = (): string => {
    const start = at++;
    while (text[at] !== '"') at += text[at] === "\\" ? 2 : 1;
    return JSON.parse(text.slice(start, ++at)) as string;
  };
  const list = <T>(close: string, one: () => T): T[] => {
    const all: T[] = [];
    for (at++, space(); text[at] !== close; space()) {
      if (text[at] === ",") at++;
      space();
      all.push(one());
    }
    at++;
    return all;
  };
  const value = (): Node => {
    space();
    const start = at;
    if (text[at] === "[") {
      const items = list("]", value);
      return { kind: "array", start, end: at, items };
    }
    if (text[at] === "{") {
      const members = list("}", (): Member => {
        const from = at;
        const key = string();
        space();
        at++; // the colon
        const v = value();
        return { key, value: v, start: from, end: v.end };
      });
      return { kind: "object", start, end: at, members };
    }
    if (text[at] === '"') string();
    else while (/[^\s,\]}]/.test(text[at] ?? "")) at++;
    return { kind: "other", start, end: at };
  };
  return value();
}

/** A key that stands twice counts as `JSON.parse` counts it: the last one. */
const child = (node: Node, key: string): Node | undefined => (node.kind === "object" ? node.members.findLast((m) => m.key === key)?.value : undefined);
const children = (node: Node): readonly Span[] => (node.kind === "object" ? node.members : node.kind === "array" ? node.items : []);

const lineEnd = (text: string): string => (text.includes("\r\n") ? "\r\n" : "\n");
const marginAt = (text: string, at: number): string => /^[ \t]*/.exec(text.slice(text.lastIndexOf("\n", at - 1) + 1))?.[0] ?? "";

/** Puts one more child, `lead` and then `value`, at the end of an object or array, laid out like the ones before it. */
function append(text: string, into: Node, lead: string, value: unknown): string {
  const eol = lineEnd(text);
  const unit = /\n([ \t]+)"/.exec(text)?.[1] ?? "  ";
  const all = children(into);
  const last = all.at(-1);
  if (last === undefined) {
    const oneLine = !text.trim().includes("\n") && text.trim() !== "{}";
    if (oneLine) return `${text.slice(0, into.start + 1)}${lead}${JSON.stringify(value)}${text.slice(into.end - 1)}`;
    const margin = marginAt(text, into.start);
    const shown = JSON.stringify(value, null, unit).replaceAll("\n", eol + margin + unit);
    return `${text.slice(0, into.start + 1)}${eol}${margin}${unit}${lead}${shown}${eol}${margin}${text.slice(into.end - 1)}`;
  }
  const between = text.slice(all.at(-2)?.end ?? into.start + 1, last.start).replace(/^\s*,/, "");
  const lines = between.lastIndexOf("\n");
  const shown = lines < 0 ? JSON.stringify(value) : JSON.stringify(value, null, unit).replaceAll("\n", eol + between.slice(lines + 1));
  return `${text.slice(0, last.end)},${between}${lead}${shown}${text.slice(last.end)}`;
}

/** Adds `value` at the end of the list that `path` leads to; what is missing on the way is made. */
export function add(text: string, path: readonly string[], value: unknown): string {
  let node = scan(text);
  for (const [i, key] of path.entries()) {
    const next = child(node, key);
    if (next === undefined) {
      const rest = path.slice(i + 1).reduceRight<unknown>((inner, k) => ({ [k]: inner }), [value]);
      return append(text, node, `${JSON.stringify(key)}: `, rest);
    }
    node = next;
  }
  return append(text, node, "", value);
}

function without(text: string, from: Node, index: number): string {
  const all = children(from);
  const [before, it, after] = [all[index - 1], all[index] as Span, all[index + 1]];
  const [start, end] = after !== undefined ? [it.start, after.start] : before !== undefined ? [before.end, it.end] : [from.start + 1, from.end - 1];
  return text.slice(0, start) + text.slice(end);
}

/** Takes the last entry that `is` ours out of the list at `path`. Null: there is none. */
export function take(text: string, path: readonly string[], is: (value: unknown) => boolean): string | null {
  const node = path.reduce<Node | undefined>((n, key) => n && child(n, key), scan(text));
  if (node?.kind !== "array") return null;
  const index = node.items.findLastIndex((n) => is(JSON.parse(text.slice(n.start, n.end))));
  return index < 0 ? null : without(text, node, index);
}

/** Takes the member at `path` out if it is an empty object or list. */
export function prune(text: string, path: readonly string[]): string {
  const parent = path.slice(0, -1).reduce<Node | undefined>((n, key) => n && child(n, key), scan(text));
  if (parent?.kind !== "object") return text;
  const index = parent.members.findLastIndex((m) => m.key === path.at(-1));
  const value = parent.members[index]?.value;
  return value === undefined || value.kind === "other" || children(value).length > 0 ? text : without(text, parent, index);
}
