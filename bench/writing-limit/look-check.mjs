// Free. Reads the sessions of the dry run (`run.mjs --dry` and `run.mjs --dry --cap 5` first) and asks: did each way send what the spec says, and does the canary notice what it is for?
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { canary } from "./canary.mjs";
import { HERE, REPO, WORK } from "./tasks.mjs";

const SPEC = execFileSync("git", ["-C", REPO, "show", "8109d64:docs/token-limit/SPEC.md"], { encoding: "utf8" });
const fences = [...SPEC.matchAll(/```text\n([^]*?)\n```/g)].map((m) => m[1]);
const [textA, first] = [fences.find((t) => t.startsWith("Use as few")), fences.find((t) => t.startsWith("Token limit"))];
const table = Object.fromEntries([...SPEC.matchAll(/^\| (complete|dbcli|sheet|cron|split|rooms) \| ([\d,]+) \| ([\d,]+) \| ([\d,]+) \| ([\d,]+) \|$/gm)].map(([, job, M, T, , N]) => [job, { M, T, N: Number(N.replace(",", "")) }]));
const SENTENCE = "Write the least code that does the job well.";
const results = join(WORK, "dry-12/results");
const get = (id) => JSON.parse(readFileSync(join(results, `${id}.json`), "utf8"));
let bad = 0;
const test = (name, good, more = "") => (good || bad++, console.log(`${good ? "ok " : "NOT"} ${name}${good ? "" : ` ${more}`}`));

for (const [job, { M, T, N }] of Object.entries(table)) {
  const request = `${readFileSync(join(HERE, "tasks", job, "request.md"), "utf8").trim()}\n\nNobody can answer questions while you work. Where something is open, decide it yourself.\n\n`;
  const O = [first.replace("{T}", T).replace("{M}", M), ...textA.split("\n").slice(1)].join("\n");
  for (const [way, text, effort] of [["S", SENTENCE, "medium"], ["O", O, "medium"], ["W", SENTENCE, "low"], ["X", textA, "low"]]) {
    const r = get(`look-${job}-${way}`);
    const every = (f) => r.sent.length > 0 && r.sent.every(f);
    test(`${job} ${way}: text`, every((s) => s.text === request + text));
    test(`${job} ${way}: effort ${effort}`, every((s) => s.output_config?.effort === effort), JSON.stringify(r.sent[0].output_config));
    test(`${job} ${way}: countdown ${way === "O" ? N : "none"}`, every((s) => (way === "O" ? s.beta && s.output_config.task_budget.type === "tokens" && s.output_config.task_budget.total === N : !s.beta && s.output_config.task_budget === undefined)));
    test(`${job} ${way}: no Agent, no web`, every((s) => s.tools.includes("Bash") && !s.tools.some((t) => /^(Agent|Task|WebFetch|WebSearch)$/.test(t))), r.sent[0].tools.join());
    const figures = [r.cost_usd, ...Object.values(r.tokens), r.seconds, r.tests?.cases, r.tests?.skipped, r.measure?.size.test.added, r.checks?.length, ...r.requests.flatMap((u) => Object.values(u))];
    test(`${job} ${way}: every figure saved`, r.requests.length === r.sent.length && r.last_message === "done" && figures.every((x) => typeof x === "number"), JSON.stringify(figures));
    test(`${job} ${way}: the sum of the requests is the total`, ["output", "thinking", "cache_write", "cache_read"].every((k) => r.requests.reduce((a, u) => a + u[k], 0) === r.tokens[k]));
  }
  for (const way of ["S", "O", "W"]) {
    const [w, l] = [get(`warm-${job}-${way}`), get(`look-${job}-${way}`)];
    test(`${job} ${way}: warm-up like the real one`, w.sent[0].text === "Say ok." && JSON.stringify([w.sent[0].output_config, w.sent[0].tools, w.sent[0].beta]) === JSON.stringify([l.sent[0].output_config, l.sent[0].tools, l.sent[0].beta]));
  }
}
for (const [i, N] of [60_000, 60_000, 70_000].entries()) {
  const { sent: [s] } = get(`call-${i + 1}`);
  test(`call ${i + 1}: ${N}, low, only Bash`, s.output_config.task_budget.total === N && s.output_config.effort === "low" && s.tools.filter((t) => t !== "DeferredToolPlaceholder").join() === "Bash" && s.beta);
}
const small = join(WORK, "dry-5/results");
const ran = existsSync(small) ? readdirSync(small).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(small, f), "utf8"))) : [];
const money = ran.reduce((a, r) => a + r.cost_usd, 0);
test(`stops at a made-up cap of 5: ${ran.length} sessions, ${money.toFixed(2)} dollars`, ran.length > 0 && ran.length < 45 && money <= 5 && /STOPPED/.test(readFileSync(join(WORK, "dry-5/log.txt"), "utf8")));

const read = (way) => {
  const r = get(`look-split-${way}`);
  const all = readFileSync(join(WORK, "dry-12", `look-split-${way}`, "out.jsonl"), "utf8");
  return { all, own: { asked: r.sent[0].text, efforts: r.efforts_seen }, is: { request: r.sent[0].text, effort: r.effort } };
};
const judge = (is, { all, own }) => canary(is, all.split("\n").filter(Boolean).map((l) => JSON.parse(l)), all, own).ok;
const ways = Object.fromEntries(["S", "O", "W", "X"].map((w) => [w, read(w)]));
for (const a of Object.keys(ways)) for (const b of Object.keys(ways)) test(`canary: ${a} taken for ${b} is ${a === b ? "valid" : "noticed"}`, judge(ways[b].is, ways[a]) === (a === b));
const { S } = ways;
for (const [name, all] of [["another version", S.all.replaceAll("2.1.358", "2.1.357")], ["another model", S.all.replaceAll("claude-sonnet-5-6", "claude-sonnet-5-5")], ["hidden checks seen", S.all.replace("done", "WL-HIDDEN")], ["helpers there", S.all.replace('"tools":[', '"tools":["Agent",')]]) test(`canary: ${name} is noticed`, !judge(S.is, { ...S, all }));
console.log(bad === 0 ? "all right" : `${bad} NOT right`);
process.exitCode = bad === 0 ? 0 : 1;
