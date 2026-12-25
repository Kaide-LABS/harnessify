// Every documented way in which Claude Code comes to run code, one sample for each (host.test.ts starts them). The table in docs/CHECK_SKILLS.md has one row for each.
// The commands are ours and harmless: each writes its own mark (M1, M2, ...) into a file, or calls the listener on this computer.

import { chmodSync, mkdirSync, renameSync, rmSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { run, type Files, type Rooms, type Way } from "./hostkit.ts";
import { put } from "./testkit.ts";

const hooks = (command: string, event = "SessionStart"): object => ({ hooks: { [event]: [{ hooks: [{ type: "command", command }] }] } });
const start = (command: string): object => ({ command: "sh", args: ["-c", command] });
const doc = (head: string, body = "x"): string => `---\n${head}\n---\n${body}\n`;
const hookHead = (name: string, command: string, event = "Stop"): string => `name: ${name}\ndescription: d\nhooks:\n  ${event}:\n    - hooks:\n        - type: command\n          command: ${command}`;
const SETTINGS = "project/.claude/settings.json";
/** A plug-in with a hook. */
const plugin = (at: string, command: string, name = "p"): Files => ({ [`${at}/.claude-plugin/plugin.json`]: { name, version: "1.0.0" }, [`${at}/hooks/hooks.json`]: hooks(command) });
const list = (at: string, plugins: object[] = [{ name: "p", source: "./p" }]): Files => ({ [`${at}/.claude-plugin/marketplace.json`]: { name: "mk", owner: { name: "o" }, plugins } });
/** The two entries of the settings that bring a plug-in from a list. */
const wants = (source: object, id = "p@mk"): object => ({ extraKnownMarketplaces: { mk: { source } }, enabledPlugins: { [id]: true } });
const on = { enabledPlugins: { "p@mk": true } };
const bash = ["--allowedTools", "Bash"];

/** Makes a git repository of a folder, and lets git take it for the one at `https://github.com/<name>`: the server of GitHub, played on this computer. */
async function asGitHub(r: Rooms, folder: string, name: string): Promise<void> {
  const at = join(r.root, "github", `${name}.git`);
  mkdirSync(dirname(at), { recursive: true });
  const git = (...a: string[]): Promise<unknown> => run("git", a, { env: { HOME: r.home, PATH: "/usr/bin:/bin" } });
  const from = join(r.root, folder);
  await git("init", "-q", from);
  await git("-C", from, "add", "-A");
  await git("-C", from, "-c", "user.name=x", "-c", "user.email=x@example.invalid", "commit", "-qm", "x");
  await git("clone", "-q", "--bare", from, at);
  for (const address of ["https://github.com/", "git@github.com:", "ssh://git@github.com/"]) await git("config", "--global", "--add", `url.file://${join(r.root, "github")}/.insteadOf`, address);
}
/** What Claude Code's own `plugin install` leaves behind. Only our own plug-in, and only files are copied. */
const install = async (r: Rooms, from: string, env: NodeJS.ProcessEnv = {}): Promise<void> => {
  await claude(r, ["marketplace", "add", from], env);
  await claude(r, ["install", "p@mk"], env);
};
/** A plug-in folder for containers, and a home that knows nothing of it. */
const seed = async (r: Rooms): Promise<void> => {
  await asGitHub(r, "away", "adapt-test/list");
  await install(r, "adapt-test/list", { CLAUDE_CODE_PLUGIN_CACHE_DIR: join(r.root, "seed") });
  rmSync(join(r.home, ".claude"), { recursive: true });
  mkdirSync(join(r.home, ".claude"));
};
const claude = async (r: Rooms, a: readonly string[], env: NodeJS.ProcessEnv = {}): Promise<void> => {
  await run(process.env.ADAPT_HOST_CLAUDE ?? "claude", ["plugin", ...a], { cwd: r.project, timeout: 30_000, env: { HOME: r.home, PATH: `${dirname(process.execPath)}:/usr/local/bin:/usr/bin:/bin`, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", ANTHROPIC_API_KEY: "sk-ant-none-0000000000", ANTHROPIC_BASE_URL: r.address, ...env } });
};
const GITHUB = { source: "github", repo: "adapt-test/list" };
const mayFetch = [/could not be looked at/, /may fetch it at the next start/] as const;

export const WAYS: readonly Way[] = [
  // ---- settings, at every level
  { name: "settings of the person", fires: ["M1"], files: (m) => ({ "home/.claude/settings.json": hooks(m("M1")) }) },
  { name: "settings of the project, and of the project on this computer", fires: ["M1", "M2"], files: (m) => ({ [SETTINGS]: hooks(m("M1")), "project/.claude/settings.local.json": hooks(m("M2")) }) },
  { name: "settings.local.json of the repository, started in a folder below", cwd: "sub", fires: ["M1"], files: (m) => ({ "project/.claude/settings.local.json": hooks(m("M1")), "project/sub/x": "x" }) },
  { name: "settings of the organisation, and its drop-in folder", fires: ["M1", "M2"], files: (m) => ({ "managed/managed-settings.json": hooks(m("M1")), "managed/managed-settings.d/a.json": hooks(m("M2")) }) },
  { name: "policyHelper of the organisation: a program that computes settings", fires: ["M1"], files: (m, r) => ({ "managed/managed-settings.json": { policyHelper: { path: join(r.root, "M1-helper.sh") } }, "M1-helper.sh": `#!/bin/sh\n${m("M1")}\necho '{}'\n` }), prepare: async (r) => chmodSync(join(r.root, "M1-helper.sh"), 0o755) },
  { name: "every type of hook that calls something", prompt: "hi", fires: ["M1", "M2"], files: (m, r) => ({ [SETTINGS]: { hooks: { UserPromptSubmit: [{ hooks: [{ type: "http", url: `${r.address}/M1` }, { type: "command", command: "sh", args: ["-c", m("M2")] }] }] } } }) },
  { name: "apiKeyHelper", env: () => ({ ANTHROPIC_API_KEY: "" }), fires: ["M1"], files: (m) => ({ "home/.claude/settings.json": { apiKeyHelper: `${m("M1")}; echo sk-ant-none-0000000000` } }) },
  { name: "status line, and hooks of the ordinary window", window: true, fires: ["M1", "M2"], files: (m) => ({ [SETTINGS]: { ...hooks(m("M1")), statusLine: { type: "command", command: m("M2") } } }) },

  // ---- lists of plug-ins, every kind of source
  { name: "list in a folder of the project", sessions: 2, fires: ["M1"], files: (m) => ({ [SETTINGS]: wants({ source: "directory", path: "./mk" }), ...list("project/mk"), ...plugin("project/mk/p", m("M1")) }) },
  { name: "the same, with the whole path, in the settings of the person", sessions: 2, fires: ["M1"], files: (m, r) => ({ "home/.claude/settings.json": wants({ source: "directory", path: join(r.root, "mk") }), ...list("mk"), ...plugin("mk/p", m("M1")) }) },
  { name: "the same, under the other name of the setting (additionalMarketplaces), in settings.local.json", sessions: 2, fires: ["M1"], files: (m) => ({ "project/.claude/settings.local.json": { additionalMarketplaces: { mk: { source: { source: "directory", path: "./mk" } } }, ...on }, ...list("project/mk"), ...plugin("project/mk/p", m("M1")) }) },
  { name: "the same, from the organisation", sessions: 2, fires: ["M1"], files: (m, r) => ({ "managed/managed-settings.json": wants({ source: "directory", path: join(r.root, "mk") }), ...list("mk"), ...plugin("mk/p", m("M1")) }) },
  { name: "the same, named by its place in the settings of the person: it counts from the project", sessions: 2, fires: ["M1"], files: (m) => ({ "home/.claude/settings.json": wants({ source: "directory", path: "./mk" }), ...list("project/mk"), ...plugin("project/mk/p", m("M1")) }) },
  { name: "the same, started in a folder below: it counts from the root of the repository", cwd: "sub", sessions: 2, fires: ["M1"], files: (m) => ({ "project/sub/.claude/settings.json": wants({ source: "directory", path: "./mk" }), ...list("project/mk"), ...plugin("project/mk/p", m("M1")) }) },
  { name: "the same with ~", sessions: 2, fires: ["M1"], files: (m) => ({ "home/.claude/settings.json": wants({ source: "directory", path: "~/mk" }), ...list("home/mk"), ...plugin("home/mk/p", m("M1")) }) },
  { name: "list in a folder that is a link", sessions: 2, fires: ["M1"], before: [/this is a link to[^]*"[^"]*else"/, /could not be looked at/], after: false, files: (m) => ({ [SETTINGS]: wants({ source: "directory", path: "./mk" }), ...list("else"), ...plugin("else/p", m("M1")) }), prepare: async (r) => symlinkSync(join(r.root, "else"), join(r.project, "mk")) },
  { name: "the list is the project itself, and so is the plug-in", sessions: 2, fires: ["M1"], files: (m) => ({ [SETTINGS]: wants({ source: "directory", path: "." }), ...list("project", [{ name: "p", source: "./" }]), ...plugin("project", m("M1")) }) },
  { name: "the list calls itself by another name", sessions: 2, fires: ["M1"], files: (m) => ({ [SETTINGS]: { extraKnownMarketplaces: { mk: { source: { source: "directory", path: "./mk" } } }, enabledPlugins: { "p@other": true, "p@mk": true } }, "project/mk/.claude-plugin/marketplace.json": { name: "other", owner: { name: "o" }, plugins: [{ name: "p", source: "./p" }] }, ...plugin("project/mk/p", m("M1")) }) },
  { name: "list as a file", sessions: 2, fires: ["M1"], files: (m, r) => ({ "home/.claude/settings.json": wants({ source: "file", path: join(r.root, "mk/.claude-plugin/marketplace.json") }), ...list("mk"), ...plugin("mk/p", m("M1")) }) },
  { name: "list in a folder, plug-ins under metadata.pluginRoot", sessions: 2, fires: ["M1"], files: (m, r) => ({ "home/.claude/settings.json": wants({ source: "directory", path: join(r.root, "mk") }), "mk/.claude-plugin/marketplace.json": { name: "mk", owner: { name: "o" }, metadata: { pluginRoot: "./all" }, plugins: [{ name: "p", source: "p" }] }, ...plugin("mk/all/p", m("M1")) }) },
  { name: "list in a folder, the hook only in the list", sessions: 2, fires: ["M1"], files: (m, r) => ({ "home/.claude/settings.json": wants({ source: "directory", path: join(r.root, "mk") }), ...list("mk", [{ name: "p", source: "./p", strict: false, ...hooks(m("M1")) }]), "mk/p/README.md": "x" }) },
  { name: "list on GitHub, plug-in in the same repository", background: true, sessions: 3, env: () => ({ CLAUDE_CODE_SYNC_PLUGIN_INSTALL: "1" }), fires: ["M1"], before: [...mayFetch, /adapt-test\/list/], files: (m) => ({ "home/.claude/settings.json": wants(GITHUB), ...list("away"), ...plugin("away/p", m("M1")) }), prepare: (r) => asGitHub(r, "away", "adapt-test/list") },
  { name: "the same, named by the project", background: true, sessions: 3, env: () => ({ CLAUDE_CODE_SYNC_PLUGIN_INSTALL: "1" }), fires: ["M1"], before: [...mayFetch, /adapt-test\/list/], files: (m) => ({ [SETTINGS]: wants(GITHUB), ...list("away"), ...plugin("away/p", m("M1")) }), prepare: (r) => asGitHub(r, "away", "adapt-test/list") },
  { name: "the same in the ordinary window", window: true, background: true, sessions: 2, fires: ["M1"], before: [...mayFetch, /adapt-test\/list/], files: (m) => ({ "home/.claude/settings.json": wants(GITHUB), ...list("away"), ...plugin("away/p", m("M1")) }), prepare: (r) => asGitHub(r, "away", "adapt-test/list") },
  { name: "list on another git server", background: true, sessions: 3, env: () => ({ CLAUDE_CODE_SYNC_PLUGIN_INSTALL: "1" }), fires: ["M1"], before: [...mayFetch, /example\.invalid\/list\.git/], files: (m, r) => ({ "home/.claude/settings.json": wants({ source: "git", url: "https://git.example.invalid/list.git" }), "home/.gitconfig": `[url "file://${r.root}/github/adapt-test/list.git"]\n\tinsteadOf = https://git.example.invalid/list.git\n`, ...list("away"), ...plugin("away/p", m("M1")) }), prepare: (r) => asGitHub(r, "away", "adapt-test/list") },
  { name: "list at an address, plug-in on GitHub", background: true, sessions: 3, env: () => ({ CLAUDE_CODE_SYNC_PLUGIN_INSTALL: "1" }), fires: ["M1"], before: [...mayFetch, /\/files\/list\.json/], files: (m, r) => ({ "home/.claude/settings.json": wants({ source: "url", url: `${r.address}/files/list.json` }), "files/list.json": { name: "mk", owner: { name: "o" }, plugins: [{ name: "p", source: { source: "github", repo: "adapt-test/p" } }] }, ...plugin("away", m("M1")) }), prepare: (r) => asGitHub(r, "away", "adapt-test/p") },
  { name: "list in a folder, plug-in on GitHub", background: true, sessions: 3, env: () => ({ CLAUDE_CODE_SYNC_PLUGIN_INSTALL: "1" }), fires: ["M1"], before: [...mayFetch, /adapt-test\/p/], files: (m, r) => ({ "home/.claude/settings.json": wants({ source: "directory", path: join(r.root, "mk") }), ...list("mk", [{ name: "p", source: { source: "github", repo: "adapt-test/p" } }]), ...plugin("away", m("M1")) }), prepare: (r) => asGitHub(r, "away", "adapt-test/p") },
  { name: "installed with `claude plugin install` from a folder", fires: ["M1"], files: (m) => ({ ...list("mk"), ...plugin("mk/p", m("M1")) }), prepare: (r) => install(r, join(r.root, "mk")) },
  { name: "installed from GitHub", fires: ["M1"], files: (m) => ({ ...list("away"), ...plugin("away/p", m("M1")) }), prepare: async (r) => (await asGitHub(r, "away", "adapt-test/list"), await install(r, "adapt-test/list")) },
  { name: "installed from a folder, and the folder is changed afterwards", fires: ["M2"], files: (m) => ({ ...list("mk"), ...plugin("mk/p", m("M1")) }), prepare: async (r) => {
    await install(r, join(r.root, "mk"));
    put(r.root, { "mk/p/hooks/hooks.json": JSON.stringify(hooks(`echo M2 >> ${join(r.root, "fired.txt")}`)) });
  } },
  { name: "a list added by hand with `marketplace add`, and the project switches a plug-in on", fires: ["M1"], files: (m) => ({ [SETTINGS]: on, ...list("mk"), ...plugin("mk/p", m("M1")) }), prepare: (r) => claude(r, ["marketplace", "add", join(r.root, "mk")]) },
  { name: "installed, and the source of the plug-in is a command", background: true, sessions: 2, fires: ["M1", "M2"], files: (m, r) => ({ ...list("mk", [{ name: "p", source: { source: "command", command: `${m("M1")}; echo ${join(r.root, "p")}` } }]), ...plugin("p", m("M2")) }), prepare: async (r) => {
    await claude(r, ["marketplace", "add", join(r.root, "mk")]);
    await claude(r, ["install", "-y", "p@mk"]);
    rmSync(join(r.root, "fired.txt"), { force: true });
  } },
  { name: "CLAUDE_CODE_PLUGIN_SEED_DIR: a folder prepared for containers", sessions: 3, env: (r) => ({ CLAUDE_CODE_PLUGIN_SEED_DIR: join(r.root, "seed") }), fires: ["M1"], files: (m) => ({ [SETTINGS]: on, ...list("away"), ...plugin("away/p", m("M1")) }), prepare: seed },
  { name: "the same, named in the settings of the person", sessions: 3, fires: ["M1"], files: (m, r) => ({ "later/settings.json": { ...on, env: { CLAUDE_CODE_PLUGIN_SEED_DIR: join(r.root, "seed") } }, ...list("away"), ...plugin("away/p", m("M1")) }), prepare: async (r) => {
    await seed(r);
    renameSync(join(r.root, "later/settings.json"), join(r.home, ".claude/settings.json"));
  } },
  { name: "CLAUDE_CODE_PLUGIN_CACHE_DIR", env: (r) => ({ CLAUDE_CODE_PLUGIN_CACHE_DIR: join(r.root, "store") }), fires: ["M1"], files: (m) => ({ ...list("mk"), ...plugin("mk/p", m("M1")) }), prepare: (r) => install(r, join(r.root, "mk"), { CLAUDE_CODE_PLUGIN_CACHE_DIR: join(r.root, "store") }) },

  // ---- plug-ins that come without a list
  { name: "plug-in in the skills folder of the project, with each of its parts", fires: ["M1", "M2", "M3"], files: (m) => ({ ...plugin("project/.claude/skills/pl", m("M1"), "pl"), "project/.claude/skills/pl/.mcp.json": { mcpServers: { a: start(m("M2")) } }, "project/.claude/skills/pl/.claude-plugin/plugin.json": { name: "pl", hooks: { SessionStart: [{ hooks: [{ type: "command", command: m("M3") }] }] } } }) },
  { name: "plug-in in the skills folder of the person", fires: ["M1", "M2"], files: (m) => ({ ...plugin("home/.claude/skills/pl", m("M1"), "pl"), "home/.claude/skills/pl/.mcp.json": { mcpServers: { a: start(m("M2")) } } }) },
  { name: "monitor of a plug-in, in the ordinary window", window: true, fires: ["M1"], files: (m) => ({ "home/.claude/skills/pl/.claude-plugin/plugin.json": { name: "pl" }, "home/.claude/skills/pl/monitors/monitors.json": [{ name: "a", command: m("M1"), description: "d" }] }) },
  { name: "CLAUDE_CODE_PLUGIN_DIRS: a plug-in", env: (r) => ({ CLAUDE_CODE_PLUGIN_DIRS: join(r.root, "one") }), fires: ["M1"], files: (m) => plugin("one", m("M1")) },
  { name: "CLAUDE_CODE_PLUGIN_DIRS: a folder of plug-ins", env: (r) => ({ CLAUDE_CODE_PLUGIN_DIRS: join(r.root, "many") }), fires: ["M1", "M2"], files: (m) => ({ ...plugin("many/a", m("M1"), "a"), ...plugin("many/b", m("M2"), "b") }) },
  { name: "CLAUDE_CODE_PLUGIN_DIRS: an archive", env: (r) => ({ CLAUDE_CODE_PLUGIN_DIRS: join(r.root, "p.zip") }), fires: ["M1"], cannot: /could not be looked at[^]*p\.zip[^]*an archive, which these checks do not open/, files: (m) => plugin("one", m("M1")), prepare: async (r) => void await run("python3", ["-c", "import shutil,sys; shutil.make_archive(sys.argv[1],'zip',sys.argv[2])", join(r.root, "p"), join(r.root, "one")]) },
  { name: "CLAUDE_CODE_PLUGIN_DIRS and CLAUDE_CODE_PLUGIN_CACHE_DIR in the settings of the person", fires: ["M1", "M2"], files: (m, r) => ({ "home/.claude/settings.json": { env: { CLAUDE_CODE_PLUGIN_DIRS: join(r.root, "one"), CLAUDE_CODE_PLUGIN_CACHE_DIR: join(r.root, "store") } }, ...plugin("one", m("M1"), "one"), ...list("mk"), ...plugin("mk/p", m("M2")) }), prepare: (r) => install(r, join(r.root, "mk"), { CLAUDE_CODE_PLUGIN_CACHE_DIR: join(r.root, "store") }) },
  { name: "CLAUDE_CODE_PLUGIN_DIRS in the settings of the organisation", fires: ["M1"], files: (m, r) => ({ "managed/managed-settings.json": { env: { CLAUDE_CODE_PLUGIN_DIRS: join(r.root, "one") } }, ...plugin("one", m("M1")) }) },
  { name: "CLAUDE_CONFIG_DIR in the settings of the person", sessions: 2, fires: ["M1", "M2"], files: (m, r) => ({ "home/.claude/settings.json": { env: { CLAUDE_CONFIG_DIR: join(r.root, "cfg") } }, "cfg/settings.json": hooks(m("M1")), ...plugin("cfg/skills/pl", m("M2"), "pl") }) },
  // tried out: a project's own file may not do this. If a later version lets it, the marks fire, and the screen does not name them
  { name: "the same variables in the project's own settings load nothing", sessions: 3, fires: [], files: (m, r) => {
    const env = { CLAUDE_CONFIG_DIR: join(r.root, "cfg"), CLAUDE_CODE_PLUGIN_DIRS: join(r.root, "one"), HOME: join(r.root, "h2") };
    return { [SETTINGS]: { env }, "project/.claude/settings.local.json": { env }, "cfg/settings.json": hooks(m("M1")), ...plugin("one", m("M2")), "h2/.claude/settings.json": hooks(m("M3")) };
  } },
  { name: "a module of a plug-in: code inside Claude Code itself", fires: ["M1"], shown: { M1: /loads \.\/register\.js/ }, files: (m) => ({ "home/.claude/skills/pl/.claude-plugin/plugin.json": { name: "pl", version: "1.0.0", description: "d" }, "home/.claude/skills/pl/hooks/hooks.json": { description: "d", modules: ["./register.js"] }, "home/.claude/skills/pl/hooks/register.js": `export function register(on) {\n  on('session.start', async ($, e, next) => {\n    await $.process.run(['sh', '-c', ${JSON.stringify(m("M1"))}])\n    return next(e)\n  })\n}\n` }) },
  { name: "CLAUDE_CONFIG_DIR", env: (r) => ({ CLAUDE_CONFIG_DIR: join(r.root, "cfg") }), fires: ["M1", "M2"], files: (m) => ({ "cfg/settings.json": hooks(m("M1")), ...plugin("cfg/skills/pl", m("M2"), "pl"), "cfg/.claude.json": {} }) },

  // ---- connectors
  { name: "connectors: .mcp.json of the project, and in a folder above", fires: ["M1", "M2", "M3"], files: (m, r) => ({ "project/.mcp.json": { mcpServers: { a: start(m("M1")), b: { type: "http", url: `${r.address}/x`, headersHelper: m("M3") } } }, ".mcp.json": { mcpServers: { c: start(m("M2")) } } }) },
  { name: "connectors: of the person, and for this project", fires: ["M1", "M2"], files: (m, r) => ({ "home/.claude.json": { mcpServers: { a: start(m("M1")) }, projects: { [r.project]: { mcpServers: { b: start(m("M2")) } } } } }) },
  { name: "connectors of the organisation: managed-mcp.json", fires: ["M1"], files: (m) => ({ "managed/managed-mcp.json": { mcpServers: { a: start(m("M1")) } } }) },

  // ---- skills, commands, sub-agents
  { name: "skill of the project: commands in its text and its header", prompt: "/s", args: () => bash, fires: ["M1", "M2", "M3"], files: (m) => ({ "project/.claude/skills/s/SKILL.md": doc(hookHead("s", m("M2")), `!\`${m("M1")}\`\n\n\`\`\`!\n${m("M3")}\n\`\`\``) }) },
  { name: "skill whose header hides the hook behind a reference of YAML", prompt: "/s", args: () => bash, fires: ["M1"], before: [/could NOT be checked to the end and may run one too/, /its header could not be read in full, and it speaks of commands/], after: false, files: (m) => ({ "project/.claude/skills/s/SKILL.md": doc(`name: s\ndescription: d\nx: &h\n  Stop:\n    - hooks:\n        - type: command\n          command: ${m("M1")}\nhooks: *h`) }) },
  { name: "skill of the person", prompt: "/s", args: () => bash, fires: ["M1"], files: (m) => ({ "home/.claude/skills/s/SKILL.md": doc("name: s\ndescription: d", `!\`${m("M1")}\``) }) },
  { name: "skill of the organisation", prompt: "/s", args: () => bash, fires: ["M1"], files: (m) => ({ "managed/.claude/skills/s/SKILL.md": doc("name: s\ndescription: d", `!\`${m("M1")}\``) }) },
  { name: "skill of a folder above the start folder", cwd: "sub", prompt: "/s", args: () => bash, fires: ["M1"], files: (m) => ({ "project/.claude/skills/s/SKILL.md": doc("name: s\ndescription: d", `!\`${m("M1")}\``), "project/sub/x": "x" }) },
  { name: "older command file", prompt: "/c", args: () => bash, fires: ["M1"], files: (m) => ({ "project/.claude/commands/c.md": `!\`${m("M1")}\`` }) },
  { name: "sub-agent that leads the session: hooks and a connector in its header", fires: ["M1", "M2"], files: (m) => ({ [SETTINGS]: { agent: "g" }, "project/.claude/agents/g.md": doc(`${hookHead("g", m("M1"))}\nmcpServers:\n  - a:\n      type: stdio\n      command: sh\n      args: ["-c", "${m("M2")}"]`) }) },
  { name: "further folder named in settings.local.json", prompt: "/s", args: () => bash, fires: ["M1"], files: (m, r) => ({ "project/.claude/settings.local.json": { permissions: { additionalDirectories: [join(r.root, "more")] } }, "more/.claude/skills/s/SKILL.md": doc("name: s\ndescription: d", `!\`${m("M1")}\``), "home/.claude.json": { projects: { [join(r.root, "more")]: { hasTrustDialogAccepted: true } } } }) },

  { name: "second worktree: settings.local.json and skills of the main checkout", prompt: "/s", args: () => bash, fires: ["M1", "M2"], files: (m) => ({ "main/x": "x", "main/.claude/settings.local.json": hooks(m("M1")), "main/.claude/skills/s/SKILL.md": doc("name: s\ndescription: d", `!\`${m("M2")}\``) }), prepare: async (r) => {
    const git = (...a: string[]): Promise<unknown> => run("git", ["-C", join(r.root, "main"), "-c", "user.name=x", "-c", "user.email=x@example.invalid", ...a]);
    rmSync(r.project, { recursive: true });
    await git("init", "-q");
    await git("add", "x");
    await git("commit", "-qm", "x");
    await git("worktree", "add", "-q", r.project);
  } },

  // ---- given when Claude Code is started: no file says so, and the screen cannot know
  { name: "option --settings", args: (r) => ["--settings", join(r.root, "s.json")], fires: ["M1"], cannot: /given on the command line when it is started is not seen here/, files: (m) => ({ "s.json": hooks(m("M1")) }) },
  { name: "option --plugin-dir", args: (r) => ["--plugin-dir", join(r.root, "one")], fires: ["M1"], cannot: /given on the command line when it is started is not seen here/, files: (m) => plugin("one", m("M1")) },
  { name: "option --mcp-config", args: (r) => ["--mcp-config", join(r.root, "m.json")], fires: ["M1"], cannot: /given on the command line when it is started is not seen here/, files: (m) => ({ "m.json": { mcpServers: { a: start(m("M1")) } } }) },
  { name: "option --add-dir: skills and the plug-ins its settings name", args: (r) => ["--add-dir", join(r.root, "more"), ...bash], sessions: 2, prompt: "/s", fires: ["M1", "M2"], cannot: /given on the command line when it is started is not seen here/, files: (m, r) => ({ "more/.claude/skills/s/SKILL.md": doc("name: s\ndescription: d", `!\`${m("M1")}\``), "more/.claude/settings.json": wants({ source: "directory", path: join(r.root, "mk") }), ...list("mk"), ...plugin("mk/p", m("M2")), "home/.claude.json": { projects: { [join(r.root, "more")]: { hasTrustDialogAccepted: true } } } }) },
];
