// Takes the types out of this package's own sources when they are loaded. Node refuses to do that below node_modules, where an installed package lies.
import { readFileSync } from "node:fs";
import { registerHooks, stripTypeScriptTypes } from "node:module";

const SOURCES = new URL("../src/", import.meta.url).href;

// Node calls taking types out, and on Node 22 also SQLite, "experimental". That is not for the person. All other warnings pass.
const emit = process.emitWarning;
process.emitWarning = (warning, ...rest) => {
  const type = typeof rest[0] === "object" && rest[0] !== null ? rest[0].type : rest[0];
  if ((typeof type === "string" ? type : warning?.name) !== "ExperimentalWarning") emit.call(process, warning, ...rest);
};

registerHooks({
  load(url, context, next) {
    if (!url.startsWith(SOURCES) || !url.endsWith(".ts")) return next(url, context);
    return { format: "module", shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(url), "utf8")) };
  },
});
