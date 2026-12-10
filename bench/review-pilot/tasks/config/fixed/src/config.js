import { readFile } from "node:fs/promises";

export class ConfigError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = "ConfigError";
  }
}

export const DEFAULTS = Object.freeze({ port: 3000, host: "localhost", debug: false });

const VALIDATORS = {
  port: (v) => Number.isInteger(v) && v >= 1 && v <= 65535,
  host: (v) => typeof v === "string" && v.length > 0,
  debug: (v) => typeof v === "boolean",
};

export function parseConfig(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new ConfigError(`config is not valid JSON: ${err.message}`, { cause: err });
  }
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    throw new ConfigError("config must be a JSON object");
  }
  for (const [key, value] of Object.entries(data)) {
    const valid = VALIDATORS[key];
    if (valid === undefined) throw new ConfigError(`unknown config key: ${key}`);
    if (!valid(value)) throw new ConfigError(`invalid value for ${key}`);
  }
  return { ...DEFAULTS, ...data };
}

export async function loadConfig(path) {
  let text;
  try {
    text = await readFile(path, "utf8");
  } catch (err) {
    if (err?.code === "ENOENT") return { ...DEFAULTS };
    throw new ConfigError(`cannot read config file ${path}: ${err.message}`, { cause: err });
  }
  return parseConfig(text);
}
