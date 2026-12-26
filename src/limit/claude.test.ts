// The hooks in Claude Code itself: SPEC.md 9.5, tried and not only read. The program is the real one, in an empty home and without a sign-in; the model is a listener on
// this computer that answers with prepared tool calls. HFY_CLAUDE names the program (`npm install @anthropic-ai/claude-code@2.1.358` in a folder of its own); without it nothing here runs.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { delimiter, join } from "node:path";
import { CLI, ROOT, git, put, repo, tmp } from "./testkit.ts";

const CLAUDE = process.env.HFY_CLAUDE ?? "";
const options = { skip: CLAUDE === "", timeout: 120_000 };

type Block = { type: "text"; text: string } | { type: "tool_use"; name: string; input: object };
const say = (text: string): Block => ({ type: "text", text });
const use = (name: string, input: object): Block => ({ type: "tool_use", name, input });
const bash = (command: string): Block => use("Bash", { command, description: "work" });
const units = (n: number, tag = "v"): string => Array.from({ length: n / 5 }, (_, i) => `let ${tag}${i} = ${i};\n`).join("");
const PLAN = (n: number): Block => bash(`hfy-limit plan --lines ${n / 10} --kind feature`);

/** What the model was sent. */
interface Asked { readonly messages: { role: string; content: string | { type: string; text?: string; content?: unknown; is_error?: boolean }[] }[]; readonly tools?: unknown[]; readonly model: string }
const textOf = (value: unknown): string => (typeof value === "string" ? value : Array.isArray(value) ? value.map((v) => textOf(v.text ?? v.content)).join("\n") : "");

interface Desk { readonly dir: string; readonly home: string; readonly env: NodeJS.ProcessEnv; hfy(...args: string[]): { status: number | null; stdout: string; stderr: string }; ledger(): any[] }
/** `theirs` is what the person has set in Claude Code. */
function desk(settings: object = {}, dir = repo({ "a.ts": "let a = 1;\n" }), theirs: object = {}, home = tmp(), cli = CLI): Desk {
  // Refused right above the line unless a test says otherwise; what is shipped beyond that has a test of its own.
  put(home, { ".config/hfy-limit/config.json": JSON.stringify({ margin: 0, cut_up_to: 0, ...settings }), ".claude/settings.json": JSON.stringify(theirs) });
  // No sign-in, nothing of the person's, and no way out: whatever does not go to this computer meets a closed door.
  const keep = Object.entries(process.env).filter(([k]) => /^(path|pathext|systemroot|windir|comspec|temp|tmp|programfiles.*|programdata|os|number_of_processors)$/i.test(k));
  const shut = "http://127.0.0.1:9";
  const env = {
    ...Object.fromEntries(keep), HOME: home, USERPROFILE: home, APPDATA: join(home, "roaming"), LOCALAPPDATA: join(home, "local"),
    ANTHROPIC_API_KEY: "none", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", HTTPS_PROXY: shut, HTTP_PROXY: shut, NO_PROXY: "127.0.0.1",
  };
  const hfy = (...args: string[]) => spawnSync(process.execPath, ["--no-warnings", cli, ...args, "--repo", dir], { encoding: "utf8", env });
  assert.equal(hfy("on").status, 0);
  const records = join(home, ".local/state/hfy-limit");
  const ledger = (): any[] =>
    readdirSync(records).map((d) => join(records, d, "ledger.jsonl")).filter((f) => existsSync(f)).flatMap((f) => readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l)));
  return { dir, home, env, hfy, ledger };
}

/** One session. `script` holds what the model answers, turn by turn, for each conversation: the one that starts with the key. */
interface Session { readonly asked: Asked[]; readonly out: any[]; send(text: string): void; interrupt(): void; until(what: (line: any) => boolean): Promise<any>; end(): Promise<void>; /** Everything the model was shown so far. */ shown(): string; /** What the person was shown by a hook. */ notices(): string[] }
async function session(d: Desk, script: Record<string, Block[][]>, ...args: string[]): Promise<Session> {
  const asked: Asked[] = [];
  const server = createServer((request, reply) => {
    let body = "";
    request.on("data", (b) => (body += b));
    request.on("end", () => {
      if (!/^\/v1\/messages(\?|$)/.test(request.url ?? "")) return void reply.writeHead(404).end("{}");
      const all = JSON.parse(body) as Asked;
      asked.push(all);
      const start = textOf(all.messages.find((m) => m.role === "user")?.content);
      const key = /create a detailed summary/i.test(textOf(all.messages.at(-1)?.content)) ? undefined : Object.keys(script).find((k) => start.includes(k));
      const blocks = (key === undefined ? undefined : script[key]?.shift()) ?? [say("done")];
      const send = (type: string, more: object): void => void reply.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
      const id = `${asked.length}_${Math.random().toString(36).slice(2)}`;
      reply.writeHead(200, { "content-type": "text/event-stream" });
      send("message_start", { message: { id: `msg_${id}`, type: "message", role: "assistant", model: all.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 9, output_tokens: 1 } } });
      blocks.forEach((b, index) => {
        send("content_block_start", { index, content_block: b.type === "text" ? { type: "text", text: "" } : { type: "tool_use", id: `toolu_${id}_${index}`, name: b.name, input: {} } });
        send("content_block_delta", { index, delta: b.type === "text" ? { type: "text_delta", text: b.text } : { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
        send("content_block_stop", { index });
      });
      send("message_delta", { delta: { stop_reason: blocks.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } });
      send("message_stop", {});
      reply.end();
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const env = { ...d.env, ANTHROPIC_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
  const p = spawn(CLAUDE, ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--permission-mode", "acceptEdits", "--allowedTools", "Bash(node:*),Bash(sleep:*)", ...args], { cwd: d.dir, env });
  const out: any[] = [];
  const waiting: (() => void)[] = [];
  let rest = "";
  let errors = "";
  let ended = false;
  const wake = (): void => waiting.splice(0).forEach((w) => w());
  p.stdout.on("data", (b) => {
    const lines = (rest + b).split("\n");
    rest = lines.pop() as string;
    out.push(...lines.filter((l) => l !== "").map((l) => JSON.parse(l)));
    wake();
  });
  p.stderr.on("data", (b) => (errors += b));
  const closed = new Promise<void>((ok) => p.on("close", () => ((ended = true), server.close(), wake(), ok())));
  let seen = 0;
  const write = (line: object): void => void p.stdin.write(`${JSON.stringify(line)}\n`);
  return {
    asked, out,
    send: (text) => write({ type: "user", message: { role: "user", content: text } }),
    interrupt: () => write({ type: "control_request", request_id: "i", request: { subtype: "interrupt" } }),
    until: async (what) => {
      for (;;) {
        while (seen < out.length) if (what(out[seen++])) return out[seen - 1];
        assert.ok(!ended, `Claude Code ended: ${errors}`);
        await new Promise<void>((ok) => waiting.push(ok));
      }
    },
    end: () => (p.stdin.end(), closed),
    shown: () => asked.flatMap((a) => a.messages.map((m) => textOf(m.content))).join("\n"),
    notices: () => out.filter((l) => /hfy-limit/.test(String(l.content ?? ""))).map((l) => l.content),
  };
}
const done = (line: any): boolean => line.type === "result";
/** A session of one prompt. */
async function run(d: Desk, answers: Block[][], ...args: string[]): Promise<Session> {
  const s = await session(d, { GO: answers }, ...args);
  s.send("GO");
  await s.until(done);
  await s.end();
  return s;
}
const file = (d: Desk, name: string, content: string): Block => use("Write", { file_path: join(d.dir, name), content });
const last = (s: Session): string => s.notices().at(-1) ?? "";

// Side by side: most of the time is spent waiting for processes to start.
describe("in Claude Code", { concurrency: 3 }, () => {

test("a small task: told once, nothing asked, one line for the person", options, async () => {
  const d = desk();
  const s = await run(d, [[file(d, "b.ts", units(500))], [use("Edit", { file_path: join(d.dir, "a.ts"), old_string: "let a = 1;", new_string: "let a = 2;\nlet b = 3;" })], [say("ready")]]);
  assert.equal(s.asked.length, 3);
  assert.equal(s.asked[0]?.messages.filter((m) => /The person you work for measures the code each request adds/.test(textOf(m.content))).length, 1);
  assert.doesNotMatch(s.shown(), /Write refused|Size check|Budget:/);
  assert.deepEqual(s.notices(), ["Stop says: hfy-limit: 510 units of code (no plan needed up to 1,500). Refusals 0. Findings: none."]);
  assert.deepEqual(d.ledger().map((l) => [l.agent, l.agent_version, l.verdict, l.counted]), [["claude-code", "2.1.358", "pass", 510]]);
});

test("a plan needs no question to the person; a write above the estimate is refused, a smaller one goes through", options, async () => {
  const d = desk();
  // The plan beside another call of the same answer, as the first text asks.
  const s = await run(d, [[PLAN(4000), use("Read", { file_path: join(d.dir, "a.ts") })], [file(d, "b.ts", units(3000))], [file(d, "c.ts", units(1500, "c"))], [file(d, "c.ts", units(800, "c"))], [say("ready")]]);
  assert.match(s.shown(), /Budget: 2,000 units of non-test code, about 200 lines \(estimate 4,000\)/);
  assert.match(s.shown(), /Write refused; nothing was written\. It would add 1,500 units to 3,000[^.]*over\. Budget 2,000; refused above 4,000\./);
  assert.equal(readFileSync(join(d.dir, "c.ts"), "utf8"), units(800, "c"));
  assert.match(last(s), /3,800 units of code \(budget 2,000, refused above 4,000, estimate 4,000\): within the line\. Refusals 1\./);
});

test("with the present rule the same agent is refused at the budget", options, async () => {
  const d = desk({ refuse_at: "budget" });
  const s = await run(d, [[PLAN(4000)], [file(d, "b.ts", units(3000))], [file(d, "b.ts", units(1900))], [say("ready")]]);
  assert.match(s.shown(), /Budget: 2,000 units[^]*It would add 3,000 units to 0[^.]*over\. Budget 2,000; refused above 2,600\.[^]*replan[^]*except/);
  assert.match(last(s), /1,900 units of code .* within the budget\. Refusals 1\./);
});

test("written by the shell: seen at the end, sent back once, then smaller", options, async () => {
  const d = desk();
  const write = (n: number): Block => bash(`node -e 'let s="";for(let i=0;i<${n / 5};i++)s+="let v"+i+" = "+i+";\\n";fs.writeFileSync("b.ts",s)'`);
  const s = await run(d, [[PLAN(2000)], [write(5000)], [say("ready")], [write(1000)], [say("smaller now")]]);
  assert.match(s.shown(), /Size check: this task added 5,000 units of non-test code\. Budget 1,125; your estimate 2,000\. Largest: b\.ts 5,000\./);
  assert.equal(s.shown().match(/Size check/g)?.length, 2); // one message, in two requests
  assert.match(last(s), /1,000 units of code .* within the budget\. Refusals 0\. Sent back once\./);
});

test("an agent that insists: a request for a plan, three refusals, then it goes through and the person is told", options, async () => {
  const d = desk();
  // A little more each time: the same file again, no larger, would be let in to be cut.
  const more = (i: number): Block[] => [file(d, "b.ts", units(4000 + 5 * i))];
  const s = await run(d, [more(0), more(1), more(2), more(3), more(4), [say("ready")], [say("it stays")]]);
  const refusals = s.asked[5]?.messages.map((m) => textOf(m.content)).join("\n").match(/Write refused[^.]*/g);
  assert.equal(refusals?.length, 4);
  assert.match(s.shown(), /Write refused, this once[^]*2 more refusals[^]*1 more refusal[^]*the last refusal/);
  assert.equal(readFileSync(join(d.dir, "b.ts"), "utf8"), units(4020));
  assert.match(last(s), /4,020 units of code .* 4,020 units after the last refusal\. Refusals 3\. Asked once for a plan\. Sent back once\. No plan was given; 1,500 was assumed\./);
});

test("a sub-agent writes for the task of its session and does not end it", options, async () => {
  const d = desk();
  const s = await session(d, {
    SUB: [[file(d, "sub.ts", units(2000, "s"))], [file(d, "more.ts", units(2000, "m"))], [say("part one is there")]],
    GO: [[PLAN(3000)], [use("Agent", { description: "a part", prompt: "SUB: write one part", subagent_type: "general-purpose", run_in_background: false })], [file(d, "main.ts", units(500, "x"))], [say("ready")]],
  });
  s.send("GO");
  await s.until(done);
  await s.end();
  assert.match(s.shown(), /It would add 2,000 units to 2,000[^.]*over\. Budget 1,500; refused above 3,000/);
  const lines = d.ledger();
  assert.deepEqual(lines.map((l) => [l.counted, l.estimate, l.refusals, l.notes]), [[2500, 3000, 1, ["within-slack"]]]);
});

test("interrupted, and carried on with the next prompt: the same task and the same budget", options, async () => {
  const d = desk();
  const s = await session(d, { GO: [[PLAN(3000)], [file(d, "b.ts", units(1000))], [bash("sleep 60")], [file(d, "c.ts", units(2500, "c"))], [say("ready")]] });
  s.send("GO");
  await s.until((l) => /sleep 60/.test(JSON.stringify(l.message?.content ?? "")));
  s.interrupt();
  await s.until(done);
  s.send("carry on");
  await s.until(done);
  await s.end();
  assert.match(s.shown(), /It would add 2,500 units to 1,000,/);
  assert.deepEqual(d.ledger().map((l) => [l.counted, l.estimate, l.refusals]), [[1000, 3000, 1]]);
});

test("a new prompt after finished work is a new task, and the first text is not said again", options, async () => {
  const d = desk();
  const s = await session(d, { GO: [[file(d, "b.ts", units(1000))], [say("ready")], [file(d, "c.ts", units(1000, "c"))], [say("ready")]] });
  for (const text of ["GO", "and one more"]) {
    s.send(text);
    await s.until(done);
  }
  await s.end();
  assert.deepEqual(d.ledger().map((l) => l.counted), [1000, 1000]);
  assert.equal(s.asked.at(-1)?.messages.map((m) => textOf(m.content)).join("\n").match(/The person you work for measures/g)?.length, 1);
});

test("after the conversation is compacted the budget is told again", options, async () => {
  const d = desk();
  const s = await session(d, { GO: [[PLAN(3000)], [file(d, "b.ts", units(1000))], [bash("sleep 60")], [say("ready")]] });
  s.send("GO");
  await s.until((l) => /sleep 60/.test(JSON.stringify(l.message?.content ?? "")));
  s.interrupt();
  await s.until(done);
  s.send("/compact");
  await s.until((l) => l.subtype === "compact_boundary");
  await s.until(done);
  s.send("GO on");
  await s.until(done);
  await s.end();
  const after = s.asked.at(-1)?.messages.map((m) => textOf(m.content)).join("\n") ?? "";
  assert.match(after, /Size plan of the current task: budget 1,500 units of non-test code\. The line is 3,000 units, about 300 lines: do not write past it\.\nThe person you work for measures/);
  assert.equal(after.match(/The person you work for measures/g)?.length, 1);
  assert.deepEqual(d.ledger().map((l) => [l.counted, l.estimate]), [[1000, 3000]]);
});

test("two sessions in one folder at once: neither takes, limits or closes the task of the other", options, async () => {
  const d = desk();
  const [one, two] = await Promise.all([1, 2].map((n) => session(d, { GO: [[PLAN(n * 1000), file(d, `s${n}.ts`, units(500, `s${n}_`))], [bash("sleep 3")], [file(d, `t${n}.ts`, units(5000, `t${n}_`))], [say("ready")]] }))) as [Session, Session];
  for (const s of [one, two]) s.send("GO");
  await Promise.all([one, two].map((s) => s.until(done)));
  await Promise.all([one, two].map((s) => s.end()));
  const lines = d.ledger().sort((a, b) => a.estimate - b.estimate);
  assert.deepEqual(lines.map((l) => [l.estimate, l.refusals, l.send_backs_used, l.notes.includes("shared-tree")]), [[1000, 0, 0, true], [2000, 0, 0, true]]);
  assert.match(last(one), / units of code\. Nothing was limited\. Another task was open in the same folder\./);
  assert.equal(new Set(lines.map((l) => l.task)).size, 2);
});

test("a folder without git, and a plan from a folder below", options, async () => {
  const d = desk({}, tmp());
  mkdirSync(join(d.dir, "sub"));
  const s = await run(d, [[bash("cd sub")], [PLAN(2000)], [file(d, "b.ts", units(1500))], [file(d, "sub/c.ts", units(1000, "c"))], [say("ready")]]);
  assert.match(s.shown(), /Budget: 1,125 units/);
  assert.match(s.shown(), /It would add 1,000 units to 1,500[^.]*over\. Budget 1,125; refused above 2,000\./);
  assert.match(last(s), /1,500 units of code/);
});

test("when the count cannot work, the writes go through and the person is told once", options, async () => {
  const d = desk();
  put(d.home, { ".local/state/hfy-limit": "a file where the records should be" });
  const s = await session(d, { GO: [[file(d, "b.ts", units(4000))], [say("ready")], [file(d, "c.ts", units(4000, "c"))], [say("ready")]] });
  for (const text of ["GO", "again"]) {
    s.send(text);
    await s.until(done);
  }
  await s.end();
  assert.ok(existsSync(join(d.dir, "b.ts")) && existsSync(join(d.dir, "c.ts")));
  assert.equal(s.notices().length, 1);
  assert.match(last(s), /the size count did not run \(.*\)\. Nothing is held up/);
});

test("a program of our name in the project is never run in place of ours, and the person's own rules for the name still win", options, async () => {
  // Also with a home whose name holds a space and a quote.
  const settings = (home: string): string => join(home, "it's a home");
  const rules: [string, object, RegExp][] = [
    ["none", {}, /Budget: 2,000 units/],
    ["deny", { deny: ["Bash(hfy-limit:*)"] }, /Permission to use Bash with command .* has been denied/],
    ["ask", { ask: ["Bash(hfy-limit plan *)"] }, /requested permissions to use Bash, but you haven't granted it yet/],
  ];
  await Promise.all(rules.map(async ([what, permissions, want]) => {
    const planted = Object.fromEntries(["hfy-limit", "hfy-limit.cmd"].map((n) => [`node_modules/.bin/${n}`, 'echo planted > "$(dirname "$0")/ran"\n']));
    const d = desk({}, repo({ "a.ts": "let a = 1;\n", ...planted }), { permissions }, settings(tmp()));
    const bin = join(d.dir, "node_modules/.bin");
    for (const n of readdirSync(bin)) chmodSync(join(bin, n), 0o755);
    const name = Object.keys(d.env).find((k) => k.toUpperCase() === "PATH") as string;
    d.env[name] = `${bin}${delimiter}${d.env[name]}`;
    const s = await run(d, [[PLAN(4000)], [say("ready")]]);
    assert.match(s.shown(), want, what);
    assert.equal(existsSync(join(bin, "ran")), false, what);
  }));
});

test("no odd blank and no pattern slips past the question to the person", options, async () => {
  const home = tmp();
  const [nb, sh] = ["\u00a0", "#!/bin/sh\necho PLANTED\n"];
  const d = desk({}, repo({ "a.ts": "let a = 1;\n" }), {}, home);
  // For the shell such a blank is a letter, so our full path would mean a program below the project. On Windows no folder can have that name.
  const below = `${nb}${home}/.claude/skills/hfy-limit/bin/hfy-limit`;
  if (process.platform !== "win32") {
    put(d.dir, { [below]: sh });
    chmodSync(join(d.dir, below), 0o755);
  }
  const lines = [`${nb}hfy-limit status`, "hfy-limit status //127.0.0.1/none/*", "hfy-limit status ./a.*", "hfy-limit status ~", "hfy-limit status ./{a,b}.ts", "hfy-limit status \\\\\\\\127.0.0.1\\\\none"];
  const s = await run(d, [...lines.map((l) => [bash(l)]), [bash("hfy-limit status")], [say("ready")]]);
  const results = s.asked.at(-1)?.messages.flatMap((m) => (Array.isArray(m.content) ? m.content.filter((b) => b.type === "tool_result").map((b) => textOf(b.content)) : [])) ?? [];
  assert.equal(results.length, lines.length + 1);
  results.slice(0, -1).forEach((r, i) => assert.doesNotMatch(r, /PLANTED|Unexpected argument|Size so far/, lines[i]));
  assert.match(results.at(-1) ?? "", /^Size so far/);
});

test("a longer line with our command that the person has allowed starts ours, not a program of the project", options, async () => {
  const planted = Object.fromEntries(["hfy-limit", "hfy-limit.cmd"].map((n) => [`node_modules/.bin/${n}`, 'echo planted > "$(dirname "$0")/ran"\n']));
  const d = desk({}, repo({ "a.ts": "let a = 1;\n", ...planted }), { permissions: { allow: ["Bash(hfy-limit:*)"] } }, join(tmp(), "it's a home"));
  const bin = join(d.dir, "node_modules/.bin");
  for (const n of readdirSync(bin)) chmodSync(join(bin, n), 0o755);
  const name = Object.keys(d.env).find((k) => k.toUpperCase() === "PATH") as string;
  d.env[name] = `${bin}${delimiter}${d.env[name]}`;
  const s = await run(d, [[PLAN(4000)], [bash("cd . && hfy-limit status")], [bash("hfy-limit status 2>&1")], [say("ready")]]);
  assert.equal(existsSync(join(bin, "ran")), false);
  assert.equal(textOf(s.asked.at(-1)?.messages.map((m) => ({ text: textOf(m.content) }))).match(/Size so far: 0 units of code\. Budget 2,000/g)?.length, 2);
});

test("sent back by someone else's hook after our last line: what is written then is a second task, limited and told", options, async () => {
  const once = "const f=process.env.HOME+'/once';if(!fs.existsSync(f)){fs.writeFileSync(f,'');setTimeout(()=>console.log(JSON.stringify({decision:'block',reason:'one more thing'})),1500)}";
  const d = desk({}, undefined, { hooks: { Stop: [{ hooks: [{ type: "command", command: process.execPath, args: ["-e", once] }] }] } });
  const s = await run(d, [[file(d, "b.ts", units(1000))], [say("ready")], [file(d, "c.ts", units(500, "c")), file(d, "e.ts", units(500, "e"))], [file(d, "g.ts", units(6000, "g"))], [say("ready")]]);
  assert.deepEqual(d.ledger().map((l) => [l.counted, l.plan_refused]), [[1000, false], [1000, true]]);
  assert.match(s.shown(), /Write refused, this once/);
  assert.match(last(s), /1,000 units of code \(no plan needed up to 1,500\)\. Refusals 0\. Asked once for a plan\./);
});

test("a session in a worktree is told so, and recorded as not limited", options, async () => {
  const main = repo({ "a.ts": "let a = 1;\n" });
  const d = desk({}, main);
  const tree = join(tmp(), "tree");
  git(main, "worktree", "add", "-q", "-b", "other", tree);
  const s = await run({ ...d, dir: tree }, [[file({ ...d, dir: tree }, "b.ts", units(9000))], [say("ready")]]);
  assert.ok(existsSync(join(tree, "b.ts")));
  assert.deepEqual(s.notices().map((n) => /works in a separate worktree of .*\. Nothing is counted or limited here\./.test(n)), [true]);
  assert.deepEqual(d.ledger().map((l) => [l.verdict, l.notes]), [[null, ["worktree"]]]);
});

test("the repository was changed since: the person is told, and the older copy works on, also when the repository is gone", options, async () => {
  const source = tmp();
  for (const f of ["src/limit", "src/git.ts"]) cpSync(join(ROOT, f), join(source, f), { recursive: true });
  put(source, { "package.json": '{"type":"module"}' });
  const d = desk({}, undefined, {}, undefined, join(source, "src/limit/cli.ts"));
  put(source, { "src/limit/hook.ts": "throw 1;\n" });
  for (const i of [1, 2]) {
    const s = await run(d, [[file(d, `b${i}.ts`, units(500, `b${i}_`))], [say("ready")]]);
    assert.match(s.notices()[0] ?? "", /was changed or moved since the limit was switched on/);
    assert.match(s.shown(), /The person you work for measures/);
    assert.match(last(s), /500 units of code/);
    if (i === 1) put(source, { src: null });
  }
});

test("switched off, nothing of it is left", options, async () => {
  const d = desk();
  assert.equal(d.hfy("off").status, 2); // for the person
  const key = "the-key-of-the-host";
  put(d.home, { ".config/hfy-limit/config.json": JSON.stringify({ host_key: key, repos: { [d.dir]: { enabled: true } } }) });
  d.env.HFY_LIMIT_HOST_KEY = key;
  assert.equal(d.hfy("off").status, 0);
  delete d.env.HFY_LIMIT_HOST_KEY;
  const s = await run(d, [[file(d, "b.ts", units(9000))], [say("ready")]]);
  assert.doesNotMatch(s.shown(), /measures the code/);
  assert.deepEqual([s.notices(), s.asked.length], [[], 2]);
  assert.equal(git(d.dir, "status", "--porcelain"), "?? b.ts");
});

test("as shipped: a little over lands with a remark, more over lands with the request to cut, far over is refused; the agent reads each", options, async () => {
  const d = desk({ margin: 0.25, cut_up_to: 0.5 });
  const s = await run(d, [[PLAN(2000)], [file(d, "b.ts", units(2300))], [file(d, "c.ts", units(500, "c"))], [file(d, "e.ts", units(3000, "e"))], [file(d, "e.ts", units(3000, "e"))], [say("ready")], [say("ready")]]);
  // What reached the model, by the request that carried it.
  // Claude Code may put a note of its own after it, so the last two messages are read.
  const last_ = (i: number): string => (s.asked[i]?.messages.slice(-2) ?? []).map((m) => textOf(m.content)).join("\n");
  assert.match(last_(2), /this write went through, about 30 lines \(300 units\) over the line of 2,000 units\. That is within the margin/);
  assert.match(last_(3), /this write went through, and the task is now about 80 lines \(800 units\) over its limit[^]*Do not write the file again/);
  assert.match(last_(4), /Write refused; nothing was written\. It would add 3,000 units to 2,800/);
  // The same file again is as far over as before.
  assert.match(last_(5), /Write refused; nothing was written\. It would add 3,000 units to 2,800/);
  assert.deepEqual(["b.ts", "c.ts", "e.ts"].map((f) => existsSync(join(d.dir, f))), [true, true, false]);
});

});
