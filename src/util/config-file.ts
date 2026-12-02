// Loads the OSA project config: `osa.config.json`. A missing file is not an
// error -- every key has a default. A present-but-invalid file is a loud `UsageError` (exit 2).

import { readFile } from "node:fs/promises";
import { z } from "zod";
import { CONFIG_FILE_NAME } from "../domain/brand.ts";
import { UsageError } from "../domain/errors.ts";
import { OsaConfig, applyRoles, rolesSetSeats } from "../domain/osa-config.ts";
import type { ExplicitFeatureKeys } from "../features/features.ts";
import { NO_EXPLICIT_KEYS } from "../features/features.ts";

/** The result of {@link loadOsaConfig}. */
export interface LoadedOsaConfig {
  readonly config: OsaConfig;
  /** Which file the config came from, or `null` when none exists and defaults apply. */
  readonly source: "osa.config.json" | null;
  /** Deprecation / shadowing notices, in order. Always present, `[]` when there are none. */
  readonly warnings: readonly string[];
  /** Which feature switches the file sets itself (everything else is a default): feeds `osa features` and the `feature_state` event. */
  readonly explicit: ExplicitFeatureKeys;
  /** The config file sets `providers.pair` itself. When it does not, OSA chooses the seats from the providers that are installed. */
  readonly pairSet: boolean;
}

/** Which of the feature switches appear in the raw JSON of the config file. Pure. */
export function explicitFeatureKeys(json: unknown): ExplicitFeatureKeys {
  const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const root = obj(json);
  return {
    indexEngine: "engine" in obj(root["index"]),
    trim: "enabled" in obj(root["trim"]),
    quoteStatedRules: "quoteStatedRules" in obj(root["intake"]),
    historyRunFiles: "runFiles" in obj(root["history"]),
  };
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

/** The lower-level keys that `roles` overrides, when the file sets both. Pure. */
export function keysShadowedByRoles(json: unknown): readonly string[] {
  const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const root = obj(json);
  if (!("roles" in root)) return [];
  const roles = obj(root["roles"]);
  const has = (o: Record<string, unknown>, k: string): boolean => k in o;
  const providers = obj(root["providers"]);
  const research = obj(root["research"]);
  const agents = obj(root["agents"]);
  const out: string[] = [];
  const seatRoles = "planner" in roles || "builder" in roles || "reviewer" in roles;
  if (seatRoles) for (const k of ["pair", "seatModels", "rolePins", "planner"]) if (has(providers, k)) out.push(`providers.${k}`);
  if ("builder" in roles && has(providers, "builderModel")) out.push("providers.builderModel");
  if ("reviewer" in roles && has(providers, "reviewerModel")) out.push("providers.reviewerModel");
  if ("researcher" in roles && has(research, "researcher")) out.push("research.researcher");
  if ("crossChecker" in roles && has(research, "crossChecker")) out.push("research.crossChecker");
  const pairs: readonly [string, readonly string[]][] = [["lateralArchitecture", ["lateralArchitectureProvider", "lateralArchitectureModel"]], ["implication", ["implicationProvider", "implicationModel"]], ["application", ["applicationProvider", "applicationModel"]], ["redTeam", ["redTeamProvider", "redTeamModel"]]];
  for (const [role, keys] of pairs) if (role in roles) for (const k of keys) if (has(agents, k)) out.push(`agents.${k}`);
  return out;
}

function parseConfigText(text: string, path: string): { readonly config: OsaConfig; readonly explicit: ExplicitFeatureKeys; readonly pairSet: boolean; readonly warnings: readonly string[] } {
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
  const providersJson = typeof json === "object" && json !== null ? (json as Record<string, unknown>)["providers"] : undefined;
  const pairSet = (typeof providersJson === "object" && providersJson !== null && "pair" in (providersJson as Record<string, unknown>)) || rolesSetSeats(result.data);
  let config: OsaConfig;
  try {
    config = applyRoles(result.data);
  } catch (err) {
    if (err instanceof UsageError) throw new UsageError(`Config file "${path}": ${err.message}`, { path });
    throw err;
  }
  const shadowed = keysShadowedByRoles(json);
  const warnings: string[] = shadowed.length === 0 ? [] : [`osa.config.json sets both "roles" and ${shadowed.join(", ")}; the role assignments win and those keys are ignored.`];
  if (config.notify !== undefined && typeof config.notify !== "boolean") {
    warnings.push('osa.config.json: "notify" must be true or false; it is treated as false.');
    config = { ...config, notify: false };
  }
  return { config, explicit: explicitFeatureKeys(json), pairSet, warnings };
}

/** Loads the config for `repoDir` (see the module comment for the lookup order). */
export async function loadOsaConfig(repoDir: string): Promise<LoadedOsaConfig> {
  const primaryPath = `${repoDir}/${CONFIG_FILE_NAME}`;
  const primary = await readIfExists(primaryPath);

  if (primary !== null) {
    return { ...parseConfigText(primary, primaryPath), source: CONFIG_FILE_NAME };
  }
  return { config: OsaConfig.parse({}), source: null, warnings: [], explicit: NO_EXPLICIT_KEYS, pairSet: false };
}
