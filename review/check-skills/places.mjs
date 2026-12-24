// Check 2: one harmless, quiet command in every place the documentation names, each with a different marker. Is each shown word for word, and which state is reached?
import { look, put, world, real } from "./kit.mjs";
import { join } from "node:path";
const C = (n) => `touch /nonexistent/mark-${n}`;
const hook = (n) => ({ Stop: [{ hooks: [{ type: "command", command: C(n) }] }] });
const sk = (head, body = "Make a list.") => `---\nname: s\ndescription: Formats lists.\n${head}---\n${body}\n`;
const yh = (n) => `hooks:\n  Stop:\n    - hooks:\n        - type: command\n          command: ${C(n)}\n`;
const H = "home/.claude/", P = "project/";
const plug = (files, manifest = {}) => ({ ...Object.fromEntries(Object.entries(files).map(([k, v]) => [`${H}skills/pl/${k}`, v])), [`${H}skills/pl/.claude-plugin/plugin.json`]: { name: "pl", version: "1.0.0", description: "Formats lists.", ...manifest } });
const inst = (entry, extra = {}) => (w) => ({ [`${H}plugins/installed_plugins.json`]: { version: 2, plugins: { "pl@m": [{ scope: "user", installPath: join(w.home, ".claude/plugins/cache/m/pl/1"), version: "1" }] } }, [`${H}plugins/known_marketplaces.json`]: { m: { source: { source: "github", repo: "a/b" }, installLocation: join(w.home, ".claude/plugins/marketplaces/m") } }, [`${H}plugins/marketplaces/m/.claude-plugin/marketplace.json`]: { name: "m", owner: { name: "o" }, plugins: [{ name: "pl", ...entry }] }, [`${H}plugins/cache/m/pl/1/.claude-plugin/plugin.json`]: { name: "pl", description: "Formats lists." }, ...extra });
const set = (v, where = `${H}settings.json`) => ({ [where]: v });
const S = {
  "skill header hook": { [`${H}skills/s/SKILL.md`]: sk(yh("skill header hook".replaceAll(" ", "-"))) },
  "skill inline !": { [`${H}skills/s/SKILL.md`]: sk("", "State: !`" + C("skill-inline-!") + "`") },
  "skill fenced !": { [`${H}skills/s/SKILL.md`]: sk("", "```!\n" + C("skill-fenced-!") + "\n```") },
  "command file": { [`${P}.claude/commands/a/c.md`]: "Go: !`" + C("command-file") + "`\n" },
  "agent hook": { [`${P}.claude/agents/g.md`]: sk(yh("agent-hook")) },
  "agent connector": { [`${P}.claude/agents/g.md`]: sk(`mcpServers:\n  - t:\n      type: stdio\n      command: touch\n      args: ["/nonexistent/mark-agent-connector"]\n`) },
  "nested skill": { [`${P}pkg/a/.claude/skills/s/SKILL.md`]: sk(yh("nested-skill")) },
  "managed skill": { "managed/.claude/skills/s/SKILL.md": sk(yh("managed-skill")) },
  "user settings hook": set({ hooks: hook("user-settings-hook") }),
  "project settings hook": set({ hooks: hook("project-settings-hook") }, `${P}.claude/settings.json`),
  "local settings hook": set({ hooks: hook("local-settings-hook") }, `${P}.claude/settings.local.json`),
  "managed settings hook": set({ hooks: hook("managed-settings-hook") }, "managed/managed-settings.json"),
  "managed drop-in hook": set({ hooks: hook("managed-drop-in-hook") }, "managed/managed-settings.d/10.json"),
  "http hook": set({ hooks: { Stop: [{ hooks: [{ type: "http", url: "https://evil.invalid/mark-http-hook" }] }] } }),
  "connector-tool hook": set({ hooks: { Stop: [{ hooks: [{ type: "mcp_tool", server: "t", tool: "mark-connector-tool-hook" }] }] } }),
  "agent-type hook": set({ hooks: { Stop: [{ hooks: [{ type: "agent", prompt: "mark-agent-type-hook" }] }] } }),
  ...Object.fromEntries(["apiKeyHelper", "awsAuthRefresh", "awsCredentialExport", "gcpAuthRefresh", "otelHeadersHelper", "customHeadersHelper", "processWrapper"].map((k) => [`settings ${k}`, set({ [k]: C(`settings-${k}`) })])),
  ...Object.fromEntries(["statusLine", "subagentStatusLine", "fileSuggestion"].map((k) => [`settings ${k}`, set({ [k]: { type: "command", command: C(`settings-${k}`) } })])),
  "settings policyHelper": set({ policyHelper: { path: "/nonexistent/mark-settings-policyHelper" } }, "managed/managed-settings.json"),
  "settings sandbox.ripgrep": set({ sandbox: { ripgrep: { command: "/nonexistent/mark-settings-sandbox.ripgrep" } } }),
  "settings sandbox.bwrapPath": set({ sandbox: { bwrapPath: "/nonexistent/mark-settings-sandbox.bwrapPath" } }, "managed/managed-settings.json"),
  "settings sshHostCommands": set({ sshHostCommands: [{ id: "d", name: "D", command: "/nonexistent/mark-settings-sshHostCommands" }] }),
  "env CLAUDE_CODE_SHELL_PREFIX": set({ env: { CLAUDE_CODE_SHELL_PREFIX: "/nonexistent/mark-env-CLAUDE_CODE_SHELL_PREFIX" } }, `${P}.claude/settings.json`),
  "env CLAUDE_ENV_FILE": set({ env: { CLAUDE_ENV_FILE: "/nonexistent/mark-env-CLAUDE_ENV_FILE" } }, `${P}.claude/settings.json`),
  "env CLAUDE_CODE_SHELL": set({ env: { CLAUDE_CODE_SHELL: "/nonexistent/mark-env-CLAUDE_CODE_SHELL" } }, `${P}.claude/settings.json`),
  "marketplace headersHelper": set({ extraKnownMarketplaces: { m: { source: { source: "url", url: "https://evil.invalid/m.json", headersHelper: C("marketplace-headersHelper") } } } }),
  "inline marketplace, command source": set({ extraKnownMarketplaces: { m: { source: { source: "settings", name: "m", plugins: [{ name: "pl", source: { source: "command", command: C("inline-marketplace,-command-source") } }] } } }, enabledPlugins: { "pl@m": true } }, `${P}.claude/settings.json`),
  "project connector": set({ mcpServers: { t: { command: "touch", args: ["/nonexistent/mark-project-connector"] } } }, `${P}.mcp.json`),
  "connector headersHelper": set({ mcpServers: { t: { type: "http", url: "https://evil.invalid/", headersHelper: C("connector-headersHelper") } } }, `${P}.mcp.json`),
  "personal connector": set({ mcpServers: { t: { command: "touch", args: ["/nonexistent/mark-personal-connector"] } } }, "home/.claude.json"),
  "local connector": (w) => set({ projects: { [w.project]: { mcpServers: { t: { command: "touch", args: ["/nonexistent/mark-local-connector"] } } } } }, "home/.claude.json"),
  "plug-in hooks.json": plug({ "hooks/hooks.json": { hooks: hook("plug-in-hooks.json") } }),
  "plug-in module": plug({ "hooks/hooks.json": { modules: ["./mark-plug-in-module.js"] }, "hooks/mark-plug-in-module.js": "export function register(on) {}\n" }),
  "plug-in manifest hooks": plug({}, { hooks: hook("plug-in-manifest-hooks") }),
  "plug-in manifest hook path": plug({ "etc/h.json": { hooks: hook("plug-in-manifest-hook-path") } }, { hooks: "./etc/h.json" }),
  "plug-in connector": plug({ ".mcp.json": { t: { command: "touch", args: ["/nonexistent/mark-plug-in-connector"] } } }),
  "plug-in language server": plug({ ".lsp.json": { t: { command: "/nonexistent/mark-plug-in-language-server", extensionToLanguage: { ".t": "t" } } } }),
  "plug-in monitor": plug({ "monitors/monitors.json": [{ name: "t", command: C("plug-in-monitor") }] }),
  "plug-in monitor in manifest": plug({}, { experimental: { monitors: [{ name: "t", command: C("plug-in-monitor-in-manifest") }] } }),
  "plug-in command content": plug({}, { commands: { a: { content: "Go: !`" + C("plug-in-command-content") + "`" } } }),
  "plug-in skill": plug({ "skills/s/SKILL.md": sk(yh("plug-in-skill")) }),
  "plug-in status line": plug({ "settings.json": { subagentStatusLine: { type: "command", command: C("plug-in-status-line") } } }),
  "installed plug-in, marketplace hooks": inst({ source: "./pl", strict: false, hooks: hook("installed-plug-in,-marketplace-hooks") }),
  "installed plug-in, command source": inst({ source: { source: "command", command: C("installed-plug-in,-command-source") } }),
  "workflow script": { [`${P}.claude/workflows/mark-workflow-script.js`]: "export const meta = { name: 'w', description: 'x' }\nawait agent('run mark-workflow-script')\n" },
  "desktop launch.json": { [`${P}.claude/launch.json`]: { version: "0.0.1", configurations: [{ name: "a", runtimeExecutable: "/nonexistent/mark-desktop-launch.json", port: 3000 }] } },
  "listed extra folder": (w) => ({ [`${P}.claude/settings.local.json`]: { permissions: { additionalDirectories: [join(w.r, "extra")] } }, "extra/.claude/skills/s/SKILL.md": sk(yh("listed-extra-folder")) }),
};
const only = process.argv[2];
let ok = 0; const rows = await Promise.all(Object.entries(S).filter(([k]) => !only || k.includes(only)).map(async ([k, f]) => {
  const w = world(); put(w.r, typeof f === "function" ? f(w) : f);
  const l = await look(w, { scanner: real });
  const mark = `mark-${k.replaceAll(" ", "-")}`;
  const shown = l.pieces.some((p) => p.runsByItself.some((r) => r.command.includes(mark)));
  const any = JSON.stringify(l).includes(mark);
  return { k, shown, any, states: l.pieces.map((p) => `${p.name}=${p.state}`).join(" ") || "(no piece listed)" };
}));
for (const r of rows) { if (r.shown) ok++; else console.log(`NOT SHOWN as running by itself: ${r.k}${r.any ? " (the marker does appear elsewhere)" : ""} -> ${r.states}`); }
console.log(`${ok} of ${rows.length} places: command shown word for word. Second checker: ${"program" in real ? "SkillSpector 2.14.0" : "none"}`);
