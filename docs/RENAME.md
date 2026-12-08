# OSA is now Harnessify

For people who already use OSA (One-Shot Anything). The product name changed; nothing you have set up needs to change.

## What changed

- The product is called **Harnessify**. Help text, `doctor` output, setup messages, error and hint messages, MCP tool descriptions and the documentation say so.
- The npm package is now `@kaide-labs/harnessify` (it was `@kaide-labs/osa`). The version is unchanged.
- Help text and new documentation examples show the `harnessify` command.
- The project config can now be called `harnessify.config.json` (see the lookup order below).

## What did not change

- The `osa` command still works and is the same program as `harnessify` (both bin entries in `package.json` point to `dist/cli/main.js`). Existing scripts keep working.
- The MCP server is still named `osa`. Registrations in Claude Code, Cursor, VS Code and other clients keep working, and `osa setup` / `harnessify setup` still register the name `osa`.
- MCP tool names: `osa_plan`, `osa_spec`, `osa_build`, `osa_cancel`, `osa_status`, `run`, `drive`, `doctor`, `evidence`, `code_search`, `memory_read`, `memory_append`, `memory_save`, `memory_search`.
- `osa.config.json` is still read and written.
- The `.osa/` folders (runs, index, memory), `~/.osa/`, and every `OSA_*` environment variable.
- Event names, run-record fields and JSON schema keys, and the commit messages Harnessify writes (they still say "OSA run"), so older runs and repositories keep resuming.
- The prompts sent to model providers.
- The `docs/osa/` folder name. Archived reports keep their text; only their titles say "Harnessify (formerly OSA)".

## Config lookup order

For a project folder:

1. `harnessify.config.json`, if it exists.
2. Otherwise `osa.config.json`.
3. Otherwise the defaults.

If both files exist, `harnessify.config.json` is used and the run reports one notice: `osa.config.json is ignored`. Nothing is merged between the two. The user-level file (`~/.osa/config.json`, or the file named by `OSA_USER_CONFIG`) is still merged underneath whichever project file is used.

Commands that write the config keep writing the file that already exists. When neither exists they create `osa.config.json`. To move to the new name, rename the file yourself (`git mv osa.config.json harnessify.config.json`); the contents are the same.

## Switching the MCP registration (optional, later)

Nothing requires it, and Harnessify does not do it for you. The server name is the key your MCP client stores. If you want the new name later, remove the old entry and add a new one with the same command and arguments. For Claude Code:

```
claude mcp remove osa --scope user
claude mcp add --scope user --transport stdio harnessify -- node <path to dist/cli/main.js> mcp
```

`harnessify mcp-config` prints the current entry to adapt for other clients. Once you switch, your assistant sees the tools under the new server name, so any saved prompts or permissions that mention `mcp__osa__...` need the new prefix. The tool names themselves stay the same.
