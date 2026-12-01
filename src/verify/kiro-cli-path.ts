// Where the Kiro CLI program is. `kiro-cli` on PATH wins; otherwise the Windows install folder under %LOCALAPPDATA%; otherwise the plain name,
// so a missing CLI fails at spawn as "not installed" rather than running some guessed path. KIRO_CLI_PATH overrides all of it. Pure given
// the environment and the existence check, so tests pass a fake filesystem.

import { existsSync } from "node:fs";
import { delimiter, join, win32 } from "node:path";

/** The environment variable that names the Kiro CLI program explicitly. */
export const KIRO_CLI_PATH_ENV = "KIRO_CLI_PATH";

export function resolveKiroCliPath(env: Readonly<Record<string, string | undefined>> = process.env, exists: (path: string) => boolean = existsSync): string {
  const override = env[KIRO_CLI_PATH_ENV]?.trim();
  if (override !== undefined && override !== "") return override;
  const dirs = (env["PATH"] ?? env["Path"] ?? "").split(delimiter).filter((d) => d !== "");
  for (const dir of dirs) {
    if (exists(join(dir, "kiro-cli")) || exists(join(dir, "kiro-cli.exe"))) return "kiro-cli";
  }
  const localAppData = env["LOCALAPPDATA"];
  if (localAppData !== undefined && localAppData !== "") {
    const installed = win32.join(localAppData, "Kiro-Cli", "kiro-cli.exe");
    if (exists(installed)) return installed;
  }
  return "kiro-cli";
}
