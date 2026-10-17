// OSA (One-Shot Anything) -- formerly "multi-loopr". One place for every product-name constant, so the
// rename (and the deprecated-alias behaviour) is a single greppable fact instead of scattered literals.
// Deliberately NOT renamed: the `.multi-loopr/` on-disk data directory (renaming would orphan existing
// run data and chat logs) and the git repository itself -- see docs/osa/CONFLICTS.md A-02.

/** Human-facing product name. */
export const PRODUCT_NAME = "OSA -- One-Shot Anything";

/** The CLI binary and the MCP server name. */
export const CLI_NAME = "osa";

/** The pre-rename binary; kept as a deprecated alias that prints one notice line and forwards. */
export const LEGACY_CLI_NAME = "multi-loopr";

/** The MCP server name `osa mcp` announces and `osa setup` registers. */
export const MCP_SERVER_NAME = "osa";

/** The pre-rename MCP server name. Still *accepted* (a registration under it keeps working) for one release. */
export const LEGACY_MCP_SERVER_NAME = "multi-loopr";

/** Project config file (JSON only -- no parser dependency is permitted, boundary rule B2). */
export const CONFIG_FILE_NAME = "osa.config.json";

/** Pre-rename config file name; read only as a fallback, with a deprecation warning. */
export const LEGACY_CONFIG_FILE_NAME = "multi-loopr.config.json";

/** The one-line notice the deprecated `multi-loopr` binary prints (to stderr) before forwarding. */
export const LEGACY_CLI_NOTICE =
  `${LEGACY_CLI_NAME} is now ${CLI_NAME} (${PRODUCT_NAME}); the ${LEGACY_CLI_NAME} command is deprecated ` +
  `-- forwarding to ${CLI_NAME}.\n`;
