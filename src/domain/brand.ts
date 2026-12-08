// Harnessify (formerly OSA, One-Shot Anything). One place for every product-name constant, so the name is a single greppable fact
// instead of scattered literals.

/** Human-facing product name. */
export const PRODUCT_NAME = "Harnessify";

/** One-line descriptor of what the product does, for help headers and the package description. */
export const PRODUCT_TAGLINE = "one prompt in, a locked baby PRD, then a build checked by an independent reviewer";

// The three constants below keep their pre-rename values ON PURPOSE: existing users have the `osa` MCP server registered in their assistant configs,
// scripts that call `osa`, and repositories with `osa.config.json`. Changing any of them would break all of that. See docs/RENAME.md.

/** The CLI binary name that existing scripts call. `harnessify` is the same command (see {@link PREFERRED_CLI_NAME}). */
export const CLI_NAME = "osa";

/** The command shown in help text and new documentation examples. package.json maps both bin names to the same file. */
export const PREFERRED_CLI_NAME = "harnessify";

/** The MCP server name `osa mcp` announces and `osa setup` registers (existing registrations depend on it). */
export const MCP_SERVER_NAME = "osa";

/** The existing project config file name (JSON only -- no parser dependency is permitted, boundary rule B2). Still read and written. */
export const CONFIG_FILE_NAME = "osa.config.json";

/** The new project config file name. When both files exist this one wins; see `resolveConfigFile` in util/config-file.ts. */
export const PREFERRED_CONFIG_FILE_NAME = "harnessify.config.json";
