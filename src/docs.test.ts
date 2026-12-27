// What the documents for a new person say. Reads text only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string): string => readFileSync(join(ROOT, path), "utf8").replace(/\r\n/g, "\n");
const [README, INSTALL, MCP, WORKFLOW, START] = ["README.md", "docs/INSTALL.md", "docs/MCP.md", ".github/workflows/test.yml", "docs/START_SEARCH.md"].map(read) as [string, string, string, string, string];
const DOCS = { "README.md": README, "docs/INSTALL.md": INSTALL, "docs/MCP.md": MCP, "docs/START_SEARCH.md": START };
const COMMAND = "npm install -g --allow-remote=root https://github.com/Kaide-LABS/harnessify/archive/refs/heads/main.tar.gz";

test("the README says what is not proven and links the guides", () => {
  for (const old of ["Nothing is built here yet", "Works with any provider", "After an update of this repository `on` is typed again"]) assert.ok(!README.includes(old), old);
  for (const said of [
    "**The pass marks of the search were not met**",
    "found 36.1 percent of the wanted places where the mark is 55, with a precision of 9.4 percent where the mark is 25, at a budget of 8,000 tokens",
    "8 of 9 against 5 of 27",
    "The writing limit has **not been shown to save anything**",
    "**A saving on larger or longer jobs has not been measured**, and none is promised",
  ]) assert.ok(README.includes(said), said);
  for (const link of ["docs/INSTALL.md", "docs/MCP.md", "docs/START_SEARCH.md", "docs/COST.md", "docs/CHECK_SKILLS.md", "docs/writing-limit/USE.md", "docs/results/EARLY_SAVINGS.md"]) assert.ok(README.includes(`](${link})`), link);
});

test("every relative link leads to a file", () => {
  for (const [path, text] of Object.entries(DOCS))
    for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g))
      if (!/^[a-z]+:|^#/i.test(link as string)) assert.ok(existsSync(join(ROOT, dirname(path), (link as string).split("#")[0] as string)), `${path}: ${link}`);
});

test("every percentage in the README stands in a results file", () => {
  const results = ["docs/results", "docs/writing-limit"]
    .flatMap((folder) => readdirSync(join(ROOT, folder), { recursive: true, withFileTypes: true }))
    .filter((e) => e.isFile() && e.name.endsWith(".md"))
    .map((e) => readFileSync(join(e.parentPath, e.name), "utf8"))
    .join("\n");
  const found = [...README.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|percent)/g)].map((m) => m[1] as string);
  assert.ok(found.length > 0);
  for (const number of found) assert.match(results, new RegExp(`(?<![\\d.])${number.replace(".", "\\.")}(?![\\d]|\\.\\d)`), number);
});

test("the install command is the same everywhere, and INSTALL.md holds what a person needs", () => {
  for (const [path, text] of Object.entries(DOCS))
    for (const line of text.split("\n").filter((l) => /npm(?:\.cmd)? (?:install|i) /.test(l))) assert.ok(line.includes(COMMAND), `${path}: ${line}`);
  assert.ok(README.includes(COMMAND));
  for (const part of [
    COMMAND, "22.18", "23.0 to 23.4", "nodejs.org", "nvm", "npm.cmd", "## Windows".slice(3), "macOS", "Linux",
    "hfy features", "hfy on limit", "hfy on search", "hfy off limit", "--yes", "host key", "hfy remove\n", "hfy remove --data", ".hfy",
    "npm uninstall", "skills/hfy-limit", "skills/hfy-search", "~/.claude", "CLAUDE_CONFIG_DIR", "nobody has tried it there by hand",
  ]) assert.ok(INSTALL.includes(part), part);
  assert.doesNotMatch(INSTALL, /^\W*sudo\b/m);
});

test("MCP.md: the Cursor block, marked as not tried, and the size of the tool list", () => {
  const block = /\*\*This was not tried\.\*\*[^\n]*\n\n```json\n([\s\S]*?)```/.exec(MCP);
  assert.ok(block);
  assert.deepEqual(JSON.parse(block[1] as string), { mcpServers: { hfy: { command: "hfy", args: ["mcp", "--repo", "${workspaceFolder}"] } } });
  for (const part of ["295 tokens in Claude Code 2.1.358", "at most about 2,500 tokens", "no question was asked there", "did **not** meet its pass marks", "after 50 seconds at the latest", "harnessify/log", "harnessify/index", "hfy remove --data", "batch", "home folder and the root of a disk", "secrets.py"]) assert.ok(MCP.includes(part), part);
});

test("START_SEARCH.md: at most fifteen lines, every command it names exists, and no saving is claimed", () => {
  assert.ok(START.trimEnd().split("\n").length <= 15);
  for (const command of ["hfy on search", "hfy scout on", "hfy log", "hfy log off", "hfy scout off", "hfy off search", "hfy remove --data"]) assert.ok(START.includes(`\`${command}\``), command);
  assert.doesNotMatch(`${START}${README}`, /\bsaves? (?:you|up to|about|\d)/i);
});

test("one CI job runs the setup and MCP tests on Windows and macOS", () => {
  const jobs = WORKFLOW.slice(WORKFLOW.indexOf("\njobs:\n")).split(/\n(?=  [\w-]+:\n)/).slice(1);
  const names = jobs.map((j) => (/^  ([\w-]+):/.exec(j) as RegExpExecArray)[1]);
  for (const name of ["search-windows", "test", "limit-windows", "limit-types", "check-skills", "check-skills-live", "check-skills-host", "limit-claude-code"]) assert.ok(names.includes(name), name);
  const ours = jobs.filter((j) => j.includes("src/setup/") || j.includes("src/mcp/"));
  assert.equal(ours.length, 1);
  for (const part of ["os: [windows-latest, macos-latest]", "fail-fast: false", "timeout-minutes: 15", "contents: read", "actions/checkout@v4", "actions/setup-node@v4", "node-version: 22", 'node --no-warnings --test "src/setup/*.test.ts" "src/mcp/*.test.ts"'])
    assert.ok(ours[0]?.includes(part), part);
});

test("no private path, plan folder or key in the documents and new files", () => {
  const files = [...Object.keys(DOCS), "src/docs.test.ts", "src/strict.test.ts", "src/mcp/server.ts", "src/mcp/server.test.ts", "src/mcp/worker.ts", "src/mcp/daily.test.ts", "src/scout/log.ts"];
  for (const path of files) {
    const text = read(path);
    assert.ok(!text.includes([".", "plan"].join("") + "/"), path);
    assert.doesNotMatch(text, /(?:\/home\/|\/Users\/|[A-Za-z]:\\Users\\)[A-Za-z0-9]/, path);
    assert.doesNotMatch(text, /\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})|-----BEGIN [A-Z ]*PRIVATE KEY/, path);
  }
});
