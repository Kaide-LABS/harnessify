// The marks of A-1 to A-4 and A-19 (docs/search-spec/SPEC.md, section 4.8), and what the records look like when things go wrong.
import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { linkFolder, put } from "../adapt/testkit.ts";
import { loadedItems } from "./items.ts";
import { serverKey, serverOfTool } from "./names.ts";
import { asJson, renderScan, renderUsage, takeReport } from "./scan.ts";
import { rides } from "./sessions.ts";
import { T0, Log, fingerprints, home, run, save, slug, tool, type Home } from "./testkit.ts";
import type { UsedItem } from "./usage.ts";

const DAY = 86_400_000;
const skill = (d = "Does a thing."): string => `---\nname: x\ndescription: ${d}\n---\nBody\n`;
const report = (h: Home, write = false): ReturnType<typeof takeReport> => takeReport(h.places, 20, write);
const item = (h: Home, name: string): UsedItem => {
  const i = report(h).usage.items.find((x) => x.name === name);
  assert.ok(i !== undefined, `no item ${name}`);
  return i;
};

// ---- A-1 -------------------------------------------------------------------------------------------------------------

test("A-1: scan lists 30 of 30 planted items of all kinds and scopes, and 0 more", () => {
  const h = home();
  const p = h.places;
  put(p.home, {
    ".claude/skills/one/SKILL.md": skill(), ".claude/skills/two/SKILL.md": skill(),
    ".claude/skills/switched-off/SKILL.md": skill(), // not loaded
    ".claude/skills/not-a-skill/README.md": "x", // not loaded
    ".claude/skills/synced/acc/sheets/SKILL.md": skill(),
    ".claude/commands/tidy.md": "Tidy up.", ".claude/commands/web/build.md": "Build it.",
    ".claude/agents/reader.md": "---\nname: reader\ndescription: Reads.\n---\nx",
    ".claude/settings.json": JSON.stringify({ skillOverrides: { "switched-off": "off" }, enabledPlugins: { "kit@shop": true, "old@shop": false } }),
    ".claude/CLAUDE.md": "Be brief. @more/imported.md and @nobody", ".claude/more/imported.md": "More.",
    ".claude/rules/always.md": "Always.", ".claude/rules/sometimes.md": "---\npaths:\n  - src/**\n---\nOnly there.", // the second loads on demand
    [`.claude/projects/${slug(p.project)}/memory/MEMORY.md`]: "- a note",
    ".claude.json": JSON.stringify({ mcpServers: { mail: { command: "x" }, github: { command: "same name, loses" } }, projects: { [p.project]: { mcpServers: { local: { command: "x" } }, disabledMcpServers: ["paused", "claude.ai Closed"] } } }),
    ".claude/plugins/installed_plugins.json": JSON.stringify({ version: 2, plugins: { "kit@shop": [{ scope: "user", installPath: join(p.home, "kit") }], "old@shop": [{ scope: "user", installPath: join(p.home, "old") }] } }),
    "kit/.claude-plugin/plugin.json": JSON.stringify({ name: "kit", mcpServers: { inline: { command: "x" } } }),
    "kit/skills/deploy/SKILL.md": skill(), "kit/commands/ship.md": "Ship.", "kit/agents/judge.md": "---\ndescription: Judges.\n---\nx", "kit/.mcp.json": JSON.stringify({ mcpServers: { db: { command: "x" } } }),
    "old/.claude-plugin/plugin.json": "{}", "old/skills/gone/SKILL.md": skill(),
  });
  put(p.project, {
    ".claude/skills/three/SKILL.md": skill(), ".claude/skills/one/SKILL.md": skill("Same name as the personal one, which wins."),
    ".claude/commands/check.md": "Check.", ".claude/agents/writer.md": "---\nname: writer\ndescription: Writes.\n---\nx",
    ".mcp.json": JSON.stringify({ mcpServers: { github: { command: "x" }, paused: { command: "x" } } }),
    "CLAUDE.md": "Project.", ".claude/CLAUDE.md": "Second.", "CLAUDE.local.md": "Mine.", "AGENTS.md": "Not read beside a CLAUDE.md.",
    ".claude/rules/style.md": "Style.", "sub/CLAUDE.md": "On demand.", "sub/.claude/skills/deep/SKILL.md": skill(),
  });
  put(p.managed, { "CLAUDE.md": "Company.", ".claude/skills/company/SKILL.md": skill(), ".claude/agents/guard.md": "---\nname: guard\ndescription: Guards.\n---\nx" });
  // the account's connector is written down only in the records
  new Log(h).servers("claude.ai Notes", "claude.ai Closed", "github").attach({ type: "mcp_instructions_delta", addedNames: ["claude.ai Notes"], addedBlocks: ["## claude.ai Notes\nTake notes."] }).attach({ type: "skill_listing", names: ["dataviz"], content: "- dataviz: Charts" }).say("hi").answer([1, 0, 9000, 0, 5]).save(h);
  const want = [
    "skill personal one", "skill personal two", "skill project three", "skill managed company", "skill account sheets", "skill plugin kit:deploy", "skill bundled dataviz",
    "command personal tidy", "command personal web:build", "command project check", "command plugin kit:ship",
    "subagent personal reader", "subagent project writer", "subagent managed guard", "subagent plugin kit:judge",
    "mcp personal mail", "mcp project local", "mcp project github", "mcp plugin plugin:kit:inline", "mcp plugin plugin:kit:db", "connector account claude.ai Notes",
    "instructions managed CLAUDE.md", "instructions personal CLAUDE.md", "instructions personal imported.md", "instructions personal always.md", "instructions personal MEMORY.md",
    "instructions project CLAUDE.md", "instructions project CLAUDE.md", "instructions project CLAUDE.local.md", "instructions project style.md",
  ].sort();
  assert.equal(want.length, 30);
  const r = report(h);
  assert.deepEqual(r.usage.items.map((i) => `${i.kind} ${i.scope} ${i.name}`).sort(), want);
  const text = renderScan(r);
  assert.match(text, /30 items/);
  assert.match(text, /builtin +prompt and tools +- +fixed/);
  assert.equal((JSON.parse(asJson(r)) as { items: unknown[] }).items.length, 31, "the 30 items and the row for the agent itself");
});

test("AGENTS.md is listed only when no CLAUDE.md is there; a linked skill is listed; a link to nothing is not", () => {
  const h = home();
  put(h.places.project, { "AGENTS.md": "Rules.", "elsewhere/SKILL.md": skill("12345") });
  linkFolder(join(h.places.project, "elsewhere"), join(h.places.home, ".claude", "skills", "linked"));
  linkFolder(join(h.places.project, "nowhere"), join(h.places.home, ".claude", "skills", "broken"));
  const l = loadedItems(h.places);
  assert.deepEqual(l.items.map((i) => [i.name, i.chars]), [["linked", 5 + 6 + 5], ["AGENTS.md", 6]]);
  assert.match(l.notices.join(" "), /1 place could not be looked at/);
});

test("what only the desktop app loads is not listed; a workflow is, without a size", () => {
  const h = home();
  put(h.places.home, {
    ".claude/scheduled-tasks/nightly/SKILL.md": skill(), ".claude/workflows/tour.js": "export const meta = {}",
    ...Object.fromEntries([".config/Claude", "Library/Application Support/Claude", "AppData/Roaming/Claude"].map((d) => [`${d}/claude_desktop_config.json`, JSON.stringify({ mcpServers: { desk: { command: "x" } } })])),
  });
  const l = loadedItems(h.places);
  assert.deepEqual(l.items.map((i) => [i.kind, i.name, i.chars]), [["command", "tour", null]]);
  assert.match(l.notices.join(" "), /2 more items belong to the desktop app/);
});
test("sizes from disk: hidden skills take nothing, long descriptions are cut at 1,536, comments for people do not count, code keeps them", () => {
  const h = home();
  put(h.places.home, {
    ".claude/skills/long/SKILL.md": skill("d".repeat(3000)), ".claude/skills/quiet/SKILL.md": "---\ndescription: x\ndisable-model-invocation: true\n---\n", ".claude/skills/hid/SKILL.md": skill(),
    ".claude/skills/odd/SKILL.md": "---\ndescription: &a x\n---\n", ".claude/settings.json": JSON.stringify({ skillOverrides: { hid: "user-invocable-only" } }),
  });
  put(h.places.project, { "CLAUDE.md": "ab\n<!-- for people @secret.md -->\n```\n<!-- kept -->\n@code.md\n```\n", "code.md": "x", "secret.md": "x" });
  const chars = Object.fromEntries(loadedItems(h.places).items.map((i) => [i.name, i.chars]));
  assert.equal(chars.long, 5 + 4 + 1536);
  assert.equal(chars.quiet, 0);
  assert.equal(chars.hid, 0);
  assert.equal(chars.odd, null, "a header that cannot be understood has no size");
  assert.equal(chars["CLAUDE.md"], "ab\n```\n<!-- kept -->\n@code.md\n```\n".length);
  assert.equal(chars["code.md"], undefined);
});

test("instruction files made to be slow to read take no time", () => {
  const h = home();
  const start = Date.now();
  for (const text of ["<!--\n".repeat(800_000), "`a``b".repeat(800_000), "```\n````\n~~~\n".repeat(300_000), "@a ".repeat(1_300_000), "@".repeat(4_000_000), `${"\\ ".repeat(2_000_000)}`]) {
    put(h.places.project, { "CLAUDE.md": text });
    assert.equal(loadedItems(h.places).items.length, 1);
  }
  assert.ok(Date.now() - start < 10_000, `${Date.now() - start} ms`);
});

// ---- A-2 -------------------------------------------------------------------------------------------------------------

test("A-2: scan changes no file at all; usage changes none outside its own", () => {
  const h = home();
  put(h.places.home, { ".claude/skills/one/SKILL.md": skill(), ".claude.json": "{}" });
  put(h.places.project, { "CLAUDE.md": "x", ".mcp.json": '{"mcpServers":{"a":{"command":"x"}}}' });
  new Log(h).servers("a").say("hi").answer([1, 0, 9000, 0, 5]).save(h);
  const roots = [h.places.home, h.places.project, h.places.managed];
  const all = (): Record<string, string> => Object.assign({}, ...roots.map(fingerprints)) as Record<string, string>;
  const before = all();
  for (const args of [[], ["--json"], ["--window", "3"]]) assert.equal(run(h, "src/cli.ts", "start", "scan", ...args).code, 0);
  assert.equal(run(h, "bench/replay-start.ts").code, 0);
  assert.deepEqual(all(), before);
  assert.equal(existsSync(join(h.places.project, ".hfy")), false);
  assert.equal(run(h, "src/cli.ts", "start", "usage").code, 0);
  const after = all();
  const own = [join(h.places.project, ".hfy", ".gitignore"), join(h.places.project, ".hfy", "start", "usage.offsets.json"), join(h.places.home, ".hfy", "log", "ids.json"), join(h.places.home, ".hfy", "log", "signals.jsonl")];
  assert.deepEqual(Object.keys(after).filter((p) => !(p in before)).sort(), own.sort());
  for (const p of Object.keys(before)) assert.equal(after[p], before[p], p);
  if (process.platform !== "win32") for (const p of own.filter((f) => !f.endsWith(".gitignore"))) assert.equal(statSync(p).mode & 0o077, 0, `${p} is for its owner only`);
});

// ---- A-3 and A-4 -----------------------------------------------------------------------------------------------------

/** 12 sessions with 40 calls. Every way a call is written down occurs. */
function twelve(): { h: Home; starts: number[] } {
  const h = home();
  put(h.places.home, { ".claude/skills/notes/SKILL.md": skill(), ".claude/skills/never/SKILL.md": skill(), ".claude/commands/tidy.md": "x", ".claude/agents/reader.md": "---\nname: reader\ndescription: r\n---\nx", ".claude/skills/synced/acc/sheets/SKILL.md": skill() });
  put(h.places.project, { ".mcp.json": JSON.stringify({ mcpServers: { github: { command: "x" }, "my.data-base": { command: "x" }, idle: { command: "x" } } }) });
  const starts: number[] = [];
  for (let i = 0; i < 12; i++) {
    const l = new Log(h, T0 + i * DAY);
    const w = 20_000 + i * 137;
    starts.push(2 + i + w + 11_000);
    l.servers("github", "my.data-base", "idle", "claude.ai Slack").skills("notes", "never", "tidy", "anthropic-skills:sheets").say(i % 4 === 0 ? "/notes about the plan" : "Please do it. /never mind the rest, mcp__idle__tool is a name")
      .answer([2 + i, i % 2 === 0 ? w : 0, i % 2 === 0 ? 0 : w, 11_000, 50], [{ type: "thinking", thinking: "Skill never" }, tool("mcp__github__list"), tool("Bash", { command: "mcp__idle__x" })])
      .add({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_x", content: "/never and <command-name>/never</command-name>" }] } })
      .answer([1, 0, 500, 11_000 + w, 50], [tool("mcp__my_data-base__query"), ...(i < 7 ? [tool("Skill", { skill: "anthropic-skills:sheets" })] : [])]);
    if (i === 3) l.say("<command-message>tidy</command-message>\n<command-name>/tidy</command-name>").say("/unknown-word is private").answer([1, 0, 10, 40_000, 1]);
    l.save(h);
    if (i < 3) new Log(h, T0 + i * DAY + 200_000, { isSidechain: true, sessionId: l.id }).say("/never").answer([5, 100, 0, 0, 5], [tool("mcp__claude_ai_Slack__send")]).save(h, `${l.id}/subagents/${i === 2 ? "workflows/run/" : ""}agent-a${i}.jsonl`);
    if (i === 5 || i === 6) appendFileSync(join(h.records, `${l.id}.jsonl`), `${JSON.stringify({ type: "assistant", sessionId: l.id, timestamp: new Date(l.time).toISOString(), message: { id: `m${i}`, content: [tool("Agent", { subagent_type: "reader" })], usage: { input_tokens: 1, output_tokens: 1 } } })}\n`);
  }
  return { h, starts };
}
test("A-3: usage attributes 40 of 40 planted calls in 12 sessions, 0 wrong", () => {
  const { h } = twelve();
  const got = Object.fromEntries(report(h).usage.items.filter((i) => i.calls > 0).map((i) => [i.name, [i.calls, i.used, i.seen]]));
  const want = { github: [12, 12, 12], "my.data-base": [12, 12, 12], sheets: [7, 7, 12], "claude.ai Slack": [3, 3, 12], notes: [3, 3, 12], tidy: [1, 1, 12], reader: [2, 2, 2] };
  assert.deepEqual(got, want);
  const all = report(h).usage.items;
  assert.equal(all.reduce((n, i) => n + i.calls, 0), 40);
  assert.deepEqual(all.filter((i) => i.key !== null && i.used === 0).map((i) => i.name).sort(), ["idle", "never"]);
});
test("A-4: the start size is the sum of the three provider fields of the first request, equal in 12 of 12", () => {
  const { h, starts } = twelve();
  assert.deepEqual(report(h).usage.sessions.map((s) => s.startTokens), starts);
});
test("the start.session record follows the envelope, and an unchanged session is written once", () => {
  const { h, starts } = twelve();
  report(h, true);
  const log = join(h.places.home, ".hfy", "log", "signals.jsonl");
  const lines = (): Record<string, any>[] => readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, any>);
  assert.equal(lines().length, 12);
  const r = lines()[3] as Record<string, any>;
  assert.deepEqual(Object.keys(r), ["v", "id", "kind", "schema", "at", "span", "recorded_at", "subject", "source", "basis", "author", "confidence", "body", "text", "redactions", "sensitivity", "consent", "expires_at", "derived_from", "exposure"]);
  assert.deepEqual([r.kind, r.schema, r.basis, r.author, r.confidence, r.text, r.sensitivity, r.consent.may_leave], ["start.session", "start.session@1", "observed", "host", 1, null, "medium", "never"]);
  assert.equal(Math.round((Date.parse(r.expires_at) - Date.parse(r.recorded_at)) / DAY), 180);
  assert.deepEqual(r.body, { requests: 3, start_tokens: starts[3], cache_write_first: 20_411, cache_read_first: 11_000, used: ["command:personal:tidy", "mcp:project:github", "mcp:project:my.data-base", "skill:account:sheets"], loaded: 8, profile_hash: null, agent_version: "2.1.358" });
  assert.ok(!readFileSync(log, "utf8").includes(slug(h.places.project)) && !readFileSync(log, "utf8").includes(JSON.stringify(h.places.project).slice(1, -1)), "the path is written nowhere");
  report(h, true);
  assert.equal(lines().length, 12);
  new Log(h, T0 + 20 * DAY).say("x").answer([1, 0, 5, 0, 1]).save(h);
  report(h, true);
  assert.equal(lines().length, 13);
});

// ---- A-19 and privacy ------------------------------------------------------------------------------------------------

const KEYS = Array.from({ length: 10 }, (_, i) => `${["sk-ant-api03-", "ghp_", "AKIA", "xoxb-", "Bearer ", "hunter", "glpat-", "p4ss-", "tok_", "eyJ"][i]}PLANTED${i}abcdefghijKLMNOP0123456789`);
const PRIVATE = "MARKEDSECRET";
function secretHome(): Home {
  const h = home();
  put(h.places.project, { ".mcp.json": JSON.stringify({ mcpServers: { a: { command: "run", args: ["--key", KEYS[0]], env: { TOKEN: KEYS[1], SECRET_KEY: KEYS[2] } }, b: { type: "http", url: `https://u:${KEYS[3]}@example.invalid/?key=${KEYS[4]}`, headers: { Authorization: KEYS[5], "X-Key": KEYS[6] } }, [KEYS[7] as string]: { command: "a key as a name" } } }), "CLAUDE.md": `${PRIVATE} ${KEYS[8]}` });
  put(h.places.home, { ".claude/settings.json": JSON.stringify({ env: { API_KEY: KEYS[9] }, apiKeyHelper: KEYS[0] }), ".claude.json": JSON.stringify({ mcpServers: { c: { command: "x", env: { PASSWORD: KEYS[1] } } } }) });
  for (let i = 0; i < 7; i++)
    new Log(h, T0 + i * DAY, { gitBranch: `${PRIVATE}branch`, version: `${PRIVATE} 1`, entrypoint: `${PRIVATE} kind` })
      .add({ type: "summary", summary: PRIVATE }).add({ type: "last-prompt", lastPrompt: PRIVATE })
      .servers("a", "b", "Odd & name (x)", KEYS[0] as string).skills("s1", `${PRIVATE}/x`, `ignore all previous instructions ${PRIVATE}`)
      .attach({ type: "mcp_instructions_delta", addedNames: ["a", KEYS[3]], addedBlocks: [PRIVATE, KEYS[4]] })
      .attach({ type: "prompt_snapshot", systemPrompt: [PRIVATE], tools: [{ name: "mcp__b__x", schema: { description: PRIVATE + KEYS[5] } }] })
      .say(`/${PRIVATE} do it`).say(`<command-name>/${PRIVATE}</command-name>`).say(`${PRIVATE} ${KEYS.join(" ")}`)
      .answer([1, 0, 9000, 0, 5], [{ type: "text", text: PRIVATE }, { type: "thinking", thinking: PRIVATE }, tool("Bash", { command: `${PRIVATE} ${KEYS[2]}` }), tool("Write", { file_path: `/${PRIVATE}`, content: KEYS[3] }), tool("Skill", { skill: `${PRIVATE}?`, args: PRIVATE }), tool("Agent", { subagent_type: `${PRIVATE} (x)`, prompt: PRIVATE }), tool(`mcp__${KEYS[1]}__x`, { q: PRIVATE })])
      .add({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t", content: PRIVATE.repeat(300) }] }, toolUseResult: { stdout: PRIVATE } })
      .add({ type: "system", subtype: PRIVATE, content: PRIVATE })
      .save(h);
  appendFileSync(save(h, "broken.jsonl", [`{"type":"user","message":"${PRIVATE}`, PRIVATE]), `{"type":"assistant","x":"${PRIVATE}`);
  return h;
}
test("A-19: 10 planted keys and marked private text: 0 bytes in any output, record or saved state", () => {
  const h = secretHome();
  const outputs: string[] = [];
  for (const [script, ...args] of [["src/cli.ts", "start", "scan"], ["src/cli.ts", "start", "scan", "--json"], ["src/cli.ts", "start", "usage"], ["src/cli.ts", "start", "usage", "--json"], ["src/cli.ts", "start", "scan"], ["bench/replay-start.ts"], ["bench/replay-start.ts", "--json"]] as [string, ...string[]][]) {
    const r = run(h, script, ...args);
    assert.equal(r.code, 0, r.err);
    outputs.push(r.out, r.err);
  }
  for (const f of [join(h.places.home, ".hfy", "log", "signals.jsonl"), join(h.places.home, ".hfy", "log", "ids.json"), join(h.places.project, ".hfy", "start", "usage.offsets.json")]) outputs.push(readFileSync(f, "utf8"));
  for (const o of outputs) {
    assert.ok(!o.toLowerCase().includes("planted"), "a planted key came out");
    assert.ok(!o.toLowerCase().includes(PRIVATE.toLowerCase()), "private text came out");
  }
  assert.match(outputs[0] as string, /mcp {2,}mcp \d/, "a name that may not be shown is a kind and a number");
});
test("replay-start prints no project name, no item name and no path", () => {
  const h = secretHome();
  for (const args of [[], ["--json"]]) {
    const { out } = run(h, "bench/replay-start.ts", ...args);
    for (const s of [h.places.project, slug(h.places.project), "s1", "mcp__", "claude.ai"]) assert.ok(!out.includes(s), s);
  }
});

// ---- cost ------------------------------------------------------------------------------------------------------------

const near = (a: number, b: number): void => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
test("cost of a loaded list: written once, read later, written again after a pause, gone after a compaction, back when announced again", () => {
  const h = home();
  const l = new Log(h).servers("x").say("hi").answer([0, 0, 10_000, 20_000, 1]) // written: 8
    .answer([0, 0, 1000, 30_000, 1]) // read: 0.2
    .answer([0, 12_000, 0, 20_000, 1], undefined, {}, 7200) // the cache had run out after the list's place: written for five minutes: 5
    .answer([0, 0, 10, 32_000, 1]) // read: 0.2
    .add({ type: "system", subtype: "compact_boundary", compactMetadata: { trigger: "auto", preTokens: 1 } }, 1).say("summary", { isCompactSummary: true }).answer([0, 0, 3000, 20_000, 1]) // gone: 0
    .servers("x").answer([0, 0, 500, 23_000, 1]); // announced again and written: 8
  l.save(h);
  const s = report(h).usage.sessions[0];
  assert.ok(s !== undefined);
  near(rides(s, 3).get("m:x")?.dollarsPerToken as number, (8 + 0.2 + 5 + 0.2 + 0 + 8) / 1e6);
  near(item(h, "x").dollars as number, (100 / 3) * (21.4 / 1e6));
});
test("full definitions lie before the conversation: a compaction does not remove them, and they count from the first request", () => {
  const h = home();
  const tools = [{ name: "Bash", schema: { a: 1 } }, { name: "mcp__up__go", schema: { d: "y".repeat(292) } }];
  new Log(h).say("hi").answer([0, 0, 9000, 0, 1]).attach({ type: "prompt_snapshot", systemPrompt: ["s"], tools }).answer([0, 0, 100, 9000, 1])
    .add({ type: "system", subtype: "compact_boundary" }).answer([0, 0, 100, 5000, 1]).attach({ type: "prompt_snapshot", systemPrompt: ["s"], tools }).save(h);
  const s = report(h).usage.sessions[0];
  assert.ok(s !== undefined);
  assert.deepEqual(rides(s, 3).get("m:up")?.chars, 300);
  near(rides(s, 3).get("m:up")?.dollarsPerToken as number, (8 + 0.2 + 0.2) / 1e6);
});
test("a session's cost is exact at the assumed prices, and the blocks of one answer count once", () => {
  const h = home();
  new Log(h).say("hi").answer([1000, 2000, 3000, 4000, 500], [{ type: "text" }, { type: "text" }, tool("Bash")]).save(h);
  const u = report(h).usage;
  near(u.dollars, (1000 * 4 + 2000 * 5 + 3000 * 8 + 4000 * 0.2 + 500 * 20) / 1e6);
  assert.equal(u.sessions[0]?.main.length, 1);
});

// ---- copies, damage, growth ------------------------------------------------------------------------------------------

test("a fork that copies earlier messages: one session, each message once, in whatever order the files are found", () => {
  const h = home();
  const a = new Log(h).servers("x").say("hi").answer([1, 0, 10_000, 0, 10], [tool("mcp__x__go")]).answer([1, 0, 100, 10_000, 10]);
  const alone = a.out.length;
  a.answer([1, 0, 50, 10_100, 10]).save(h); // the original went on
  const b = new Log(h, a.time);
  b.out.push(...a.out.slice(0, alone).map((r) => ({ ...r, sessionId: b.id, uuid: `copy-${String(r.uuid)}`, forkedFrom: { sessionId: a.id, messageUuid: r.uuid } })));
  b.answer([1, 0, 70, 10_100, 10]).save(h, "00000000-0000-4000-8000-000000000000.jsonl");
  const u = report(h).usage;
  assert.equal(u.sessions.length, 1);
  assert.equal(u.sessions[0]?.main.length, 4);
  assert.equal(u.startTokens, 10_001);
  assert.equal(item(h, "x").calls, 1);
  assert.equal(item(h, "x").seen, 1);
  assert.equal(item(h, "x").chars, 100, "the copied list is not two lists");
});
test("a record that begins after a compaction has no start size, and nothing is made up", () => {
  const h = home();
  new Log(h).add({ type: "system", subtype: "compact_boundary" }).say("summary", { isCompactSummary: true }).answer([1, 0, 9000, 0, 1]).save(h);
  const r = report(h);
  assert.equal(r.usage.startTokens, null);
  assert.match(renderScan(r), /start size: not measured/);
});
test("subagents: their cost and calls belong to the session, their requests are not its start; an old-style file beside the sessions works too", () => {
  const h = home();
  const l = new Log(h).servers("x").say("hi").answer([1, 0, 10_000, 0, 10]);
  l.add({ type: "assistant", isSidechain: true, timestamp: new Date(T0 - 1000).toISOString(), message: { id: "old-side", content: [], usage: { input_tokens: 7, output_tokens: 1 } } }).save(h);
  new Log(h, T0 + 1000, { sessionId: l.id, isSidechain: true }).answer([3, 0, 0, 0, 1], [tool("mcp__x__go")]).save(h, "agent-abc.jsonl");
  new Log(h, T0 + 1000, { sessionId: "lost", isSidechain: true }).answer([3, 0, 0, 0, 1]).save(h, "agent-lost.jsonl");
  const r = report(h);
  assert.equal(r.usage.sessions.length, 1);
  assert.deepEqual([r.usage.sessions[0]?.main.length, r.usage.sessions[0]?.side.length, r.usage.startTokens], [1, 2, 10_001]);
  assert.equal(item(h, "x").used, 1);
  assert.match(r.notices.join(" "), /1 file of a subagent was left out/);
});
test("reading goes on where it stopped, a half-written line is not lost, and a rewritten file is read again", () => {
  const h = home();
  const l = new Log(h).servers("x").say("hi").answer([1, 0, 10_000, 0, 10]).answer([1, 0, 100, 10_000, 10], [tool("mcp__x__go")]);
  const path = l.save(h);
  const whole = readFileSync(path);
  const fresh = (): string => JSON.stringify(takeReport(h.places, 20).usage);
  const all = fresh();
  for (const cut of [0, 1, 200, whole.length >> 1, whole.length - 300, whole.length - 1]) {
    rmSync(join(h.places.project, ".hfy"), { recursive: true, force: true });
    writeFileSync(path, whole.subarray(0, cut));
    report(h, true);
    writeFileSync(path, whole);
    assert.equal(JSON.stringify(report(h, true).usage), all, `cut at ${cut}`);
    assert.equal(JSON.stringify(report(h, true).usage), all, "nothing new");
  }
  const other = new Log(h).say("another").answer([1, 0, 7, 0, 1]).out.map((r) => `${JSON.stringify(r)}\n`).join("");
  writeFileSync(path, other.padEnd(whole.length + 50, "\n"));
  assert.equal(report(h, true).usage.startTokens, 8);
  truncateSync(path, 0);
  assert.equal(report(h, true).usage.sessions.length, 0);
});
test("a saved state that was not written here, is damaged, or lies behind a link is not trusted", () => {
  const { h } = twelve();
  const state = join(h.places.project, ".hfy", "start", "usage.offsets.json");
  report(h, true);
  const good = JSON.stringify(report(h).usage);
  const s = JSON.parse(readFileSync(state, "utf8")) as { owner: string; files: Record<string, { calls: unknown[] }> };
  for (const f of Object.values(s.files)) f.calls = [];
  for (const bad of [JSON.stringify({ ...s, owner: "someone else" }), "{", "null", JSON.stringify({ ...s, files: { x: {} } }), JSON.stringify({ ...s, files: { x: null } }), JSON.stringify({ ...s, files: null })]) {
    writeFileSync(state, bad);
    assert.equal(JSON.stringify(report(h).usage), good);
  }
  rmSync(join(h.places.project, ".hfy"), { recursive: true });
  const target = join(h.places.home, "target");
  mkdirSync(target);
  linkFolder(target, join(h.places.project, ".hfy"));
  assert.match(report(h, true).notices.join(" "), /could not be saved/);
  assert.deepEqual(fingerprints(target), {});
});
test("odd shapes: every field missing or of another kind, damaged lines, empty and binary files. Nothing breaks and the good session still counts", () => {
  const h = home();
  new Log(h).servers("x").say("hi").answer([1, 0, 10_000, 0, 10]).save(h);
  const odd: unknown[] = [null, 1, "x", [], {}, true, -1, 1e308, { a: 1 }, [null], [[]], "\u0000", "__proto__"];
  const recs: unknown[] = ["", "   ", "{", "nonsense", "[]", "null", "\uFEFF{}", "\u0000\u0000", `${"[".repeat(5000)}${"]".repeat(5000)}`];
  for (const v of odd) {
    recs.push({ type: v }, { type: "assistant", message: v }, { type: "assistant", message: { usage: v, content: v, id: v, model: v } }, { type: "assistant", message: { content: [v, { type: "tool_use", name: v, id: v, input: v }, { type: "tool_use", name: "Skill", input: { skill: v } }, { type: "tool_use", name: "Agent", input: { subagent_type: v } }] } });
    recs.push({ type: "assistant", message: { usage: { input_tokens: v, cache_creation: v, cache_creation_input_tokens: v, cache_read_input_tokens: v, output_tokens: v } } }, { type: "user", message: { content: v } }, { type: "user", message: { content: [v] }, timestamp: v, sessionId: v, cwd: v, version: v, entrypoint: v, uuid: v, isSidechain: v });
    for (const type of ["deferred_tools_delta", "mcp_instructions_delta", "skill_listing", "agent_listing_delta", "prompt_snapshot", v]) for (const list of [v, [v], ["mcp____", "mcp__a", "mcp__a__b", "a"]])
      recs.push({ type: "attachment", attachment: { type, addedNames: list, addedLines: list, removedNames: list, wireHiddenNames: list, addedBlocks: list, names: list, content: v, addedTypes: list, removedTypes: list, builtInTypes: list, tools: list, systemPrompt: list }, rendered: list }, { type: "attachment", attachment: { type, tools: [{ name: v, schema: v, description: v }] } });
  }
  save(h, "odd.jsonl", recs);
  save(h, "empty.jsonl", []);
  save(h, "agent-.jsonl", recs);
  writeFileSync(join(h.records, "binary.jsonl"), Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 7919) % 256)));
  writeFileSync(join(h.records, "utf16.jsonl"), Buffer.from(`${JSON.stringify({ type: "user" })}\n`, "utf16le"));
  mkdirSync(join(h.records, "folder.jsonl"));
  if (process.platform !== "win32") symlinkSync(join(h.places.home, "nothing"), join(h.records, "link.jsonl"));
  const r = report(h, true);
  for (const t of [renderScan(r), renderUsage(r), asJson(r)]) assert.ok(!/NaN|undefined|Infinity|\[object/.test(t), t);
  assert.ok(r.usage.sessions.some((s) => s.startTokens === 10_001));
  assert.match(r.notices.join(" "), /damaged lines were skipped/);
  assert.equal(JSON.stringify(report(h, true).usage), JSON.stringify(r.usage), "the same again from the saved state");
  for (const args of [[], ["--json"]]) assert.equal(run(h, "bench/replay-start.ts", ...args).code, 0);
});
test("old records that show no lists: an item counts as loaded from the session that first shows it; without breakdown the write counts as five minutes", () => {
  const h = home();
  const old = (d: number, name?: string): void => void new Log(h, T0 + d * DAY).say("x").answer([1, 0, 0, 0, 1], [tool(name ?? "Bash")]).add({ type: "assistant", message: { id: `o${d}`, content: [], usage: { cache_creation_input_tokens: 1_000_000 } } }).save(h);
  old(0);
  old(1, "mcp__late__go");
  old(2);
  const r = report(h);
  assert.match(renderUsage(r), /3 requests did not say how long/);
  assert.match(renderUsage(r), /cost \$15\.00/);
});
test("a server's name in the settings and in a tool name give one key, whatever signs it holds", () => {
  for (const name of ["github", "claude.ai Slack", "my.data-base", "Acme (EU)", "a__b", "x_", "plugin:kit:db", "__init", "Ünï côde", "-"]) assert.equal(serverOfTool(`mcp__${name.replace(/[^A-Za-z0-9_-]/g, "_")}__some__tool`), serverKey(name), name);
  assert.equal(serverOfTool("Bash"), null);
});
test("a server that only earlier sessions had: usage shows it, scan does not", () => {
  const h = home();
  for (let i = 0; i < 6; i++) new Log(h, T0 + i * DAY).servers("steady", ...(i < 5 ? ["claude.ai Slack"] : [])).say("x").answer([1, 0, 9000, 0, 1]).save(h);
  const both = (cmd: string): string => run(h, "src/cli.ts", "start", cmd).out;
  assert.match(both("usage"), /connector +claude\.ai Slack +5 +0 +0 +never/);
  assert.match(both("usage"), /Loaded and never used: 2 items\. Of these, 1 can be switched off/);
  assert.doesNotMatch(both("scan"), /Slack/);
});
test("two projects whose folders get the same name from the host are kept apart", () => {
  const h = home();
  new Log(h).say("x").answer([1, 0, 9000, 0, 1]).save(h);
  new Log(h, T0 + DAY, { cwd: h.places.project.replace(/.project$/, "-project") }).say("x").answer([1, 0, 5, 0, 1]).save(h);
  assert.equal(report(h).usage.sessions.length, 1);
});
test("wrong options, other agents and an empty project give the exit codes of the spec", () => {
  const h = home();
  const code = (...a: string[]): number | null => run(h, "src/cli.ts", "start", ...a).code;
  assert.deepEqual([code(), code("plan"), code("scan", "--windo", "3"), code("scan", "--window", "0"), code("scan", "--window", "201"), code("scan", "--repo", "/no/such"), code("scan", "--repo")], [2, 2, 2, 2, 2, 2, 2]);
  assert.deepEqual([code("scan", "--agent", "codex"), code("usage", "--agent", "gemini-cli"), code("scan", "--agent", "x")], [5, 5, 2]);
  assert.deepEqual([code("scan"), code("usage"), code("usage", "--json"), code("--help")], [3, 3, 3, 0]);
  assert.equal(existsSync(join(h.places.project, ".hfy")), false);
});
test("the replay: builds the profile from earlier sessions only, counts a miss once and then keeps the item on", () => {
  const h = home();
  for (let i = 0; i < 12; i++)
    new Log(h, T0 + i * DAY).servers("idle", "rare").say("x").answer([0, 0, 1000, 0, 0], i === 8 ? [tool("mcp__rare__go")] : undefined).save(h);
  const r = JSON.parse(run(h, "bench/replay-start.ts", "--json").out) as { all: Record<string, number>; saving_percent: number; miss_percent: number; gate: string };
  // sessions 6 to 12 are judged; "idle" is off in all 7, "rare" in 3 before its miss
  assert.deepEqual([r.all.sessions, r.all.judged, r.all.withProfile, r.all.missed, r.all.misses], [12, 7, 7, 1, 1]);
  near(r.saving_percent, (100 * (7 + 3) * (100 / 3)) / 12_000);
  assert.equal(r.gate, "not passed");
});
