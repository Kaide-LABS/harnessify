// Loads the OSA project config: `osa.config.json`, falling back to the deprecated
// `multi-loopr.config.json` with a warning (docs/osa/CONFLICTS.md C-03). A missing file is not an
// error -- every key has a default. A present-but-invalid file is a loud `UsageError` (exit 2).

import { readFile } from "node:fs/promises";
import { z } from "zod";
import { CONFIG_FILE_NAME, LEGACY_CONFIG_FILE_NAME } from "../domain/brand.ts";
import { UsageError } from "../domain/errors.ts";
import { OsaConfig } from "../domain/osa-config.ts";

/** The result of {@link loadOsaConfig}. */
export interface LoadedOsaConfig {
  readonly config: OsaConfig;
  /** Which file the config came from, or `null` when none exists and defaults apply. */
  readonly source: "osa.config.json" | "multi-loopr.config.json" | null;
  /** Deprecation / shadowing notices, in order. Always present, `[]` when there are none. */
  readonly warnings: readonly string[];
}

async function readIfExists(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch (err) {
    if (err instanceof Error && "code" in err && (err as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw new UsageError(`Failed to read config file "${path}": ${err instanceof Error ? err.message : String(err)}`, { path });
  }
}

function parseConfigText(text: string, path: string): OsaConfig {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (err) {
    throw new UsageError(`Config file "${path}" is not valid JSON: ${err instanceof Error ? err.message : String(err)}`, { path });
  }
  const result = OsaConfig.safeParse(json);
  if (!result.success) {
    throw new UsageError(`Config file "${path}" failed validation: ${z.prettifyError(result.error)}`, { path });
  }
  return result.data;
}

/** Loads the config for `repoDir` (see the module comment for the lookup order). */
export async function loadOsaConfig(repoDir: string): Promise<LoadedOsaConfig> {
  const primaryPath = `${repoDir}/${CONFIG_FILE_NAME}`;
  const legacyPath = `${repoDir}/${LEGACY_CONFIG_FILE_NAME}`;
  const [primary, legacy] = await Promise.all([readIfExists(primaryPath), readIfExists(legacyPath)]);

  if (primary !== null) {
    const warnings =
      legacy !== null
        ? [`${LEGACY_CONFIG_FILE_NAME} is deprecated and was ignored because ${CONFIG_FILE_NAME} exists; delete it.`]
        : [];
    return { config: parseConfigText(primary, primaryPath), source: CONFIG_FILE_NAME, warnings };
  }
  if (legacy !== null) {
    return {
      config: parseConfigText(legacy, legacyPath),
      source: LEGACY_CONFIG_FILE_NAME,
      warnings: [`${LEGACY_CONFIG_FILE_NAME} is deprecated; rename it to ${CONFIG_FILE_NAME}.`],
    };
  }
  return { config: OsaConfig.parse({}), source: null, warnings: [] };
}
