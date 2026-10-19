// The spec-chain prompts are TEMPLATE FILES, not strings in the source (WS9): `templates/spec-chain/step6_lateral.md`, `step7_synthesis.md`,
// `step8_validation_gate.md` (the author's originals are kept unchanged in `templates/spec-chain/originals/`). A person can edit them, or point
// `specChain.templatesDir` at their own copies. At run time OSA fills them from the locked PRD.
//
// Syntax (deliberately tiny, no dependency):
//   {{NAME}}                 replaced by the value of NAME
//   {{#if NAME}} ... {{/if}} kept when the flag NAME is true, removed (with its lines) otherwise; blocks do not nest
// An unknown NAME is an error, never silently left in the prompt.

import { readFile } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { StageError } from "../domain/errors.ts";

export const TEMPLATE_NAMES = ["step6_lateral", "step7_synthesis", "step8_validation_gate"] as const;
export type TemplateName = (typeof TEMPLATE_NAMES)[number];

/** The shipped templates, relative to this file (works from `src/` and from the compiled `dist/`). */
export const SHIPPED_TEMPLATES_DIR = resolve(new URL("../../templates/spec-chain/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

/** Loads a template file: from `templatesDir` (relative paths are against `repoDir`) when set, else the shipped one. */
export async function loadTemplate(name: TemplateName, o: { readonly repoDir: string; readonly templatesDir: string }): Promise<string> {
  const dir = o.templatesDir === "" ? SHIPPED_TEMPLATES_DIR : isAbsolute(o.templatesDir) ? o.templatesDir : resolve(o.repoDir, o.templatesDir);
  const path = resolve(dir, `${name}.md`);
  try {
    return (await readFile(path, "utf8")).replace(/\r\n/g, "\n");
  } catch (err) {
    throw new StageError(`The spec-chain template "${name}.md" could not be read from ${dir}: ${err instanceof Error ? err.message : String(err)}`, { name, dir });
  }
}

const IF_BLOCK = /\{\{#if ([A-Z0-9_]+)\}\}\n?([\s\S]*?)\{\{\/if\}\}\n?/g;
const PLACEHOLDER = /\{\{([A-Z0-9_]+)\}\}/g;

/**
 * Fills `template`. Conditionals are resolved first and the skeleton is tidied (three or more blank lines collapse to one), then variables are
 * substituted in ONE pass, so a value that itself contains `{{X}}` (a PRD or a web page can) is never re-expanded. Throws on a flag or variable the
 * caller did not supply, and on a stray `{{#if` / `{{/if}}`. Pure.
 */
export function renderTemplate(template: string, vars: Readonly<Record<string, string>>, flags: Readonly<Record<string, boolean>>): string {
  const skeleton = template
    .replace(IF_BLOCK, (_all, name: string, body: string) => {
      const flag = flags[name];
      if (flag === undefined) throw new StageError(`The spec-chain template uses the unknown condition {{#if ${name}}}.`, { name });
      return flag ? body : "";
    })
    .replace(/\n{3,}/g, "\n\n");
  if (/\{\{#if|\{\{\/if\}\}/.test(skeleton)) throw new StageError("The spec-chain template has an unbalanced {{#if}} / {{/if}}.");
  return skeleton.replace(PLACEHOLDER, (_all, name: string) => {
    const value = vars[name];
    if (value === undefined) throw new StageError(`The spec-chain template uses the unknown placeholder {{${name}}}.`, { name });
    return value;
  });
}
