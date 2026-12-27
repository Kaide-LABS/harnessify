/** What AI tools set in the shells they start. Claude Code is tried; the others are by their own documents. Not every tool sets one, so it stops accidents and is no wall. */
export const AGENTS = ["CLAUDECODE", "AI_AGENT", "OPENCODE", "CURSOR_AGENT", "GEMINI_CLI", "CODEX_CI", "CODEX_THREAD_ID", "CODEX_SANDBOX", "CLINE_ACTIVE"] as const;
/** The variable that says that an AI tool started this program; undefined: none does. */
export const byAgent = (env: NodeJS.ProcessEnv = process.env): string | undefined => AGENTS.find((name) => (env[name] ?? "") !== "");
