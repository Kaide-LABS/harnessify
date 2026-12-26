// What the sessions of the hand check did, as numbers only: no text of a session is printed but the names of the files written.
//   node --no-warnings sessions.mjs REPO_OF_THE_TOOL FOLDER_OF_THE_SESSIONS
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const [tool, hand] = process.argv.slice(2);
const at = (f) => import(pathToFileURL(join(tool, "src/limit", f)).href);
const { units } = await at("units.ts"), { commentLines } = await at("classify.ts");

export function read(name) {
  const calls = [], results = new Map();
  let total, chars = 0;
  for (const l of readFileSync(join(hand, `${name}.jsonl`), "utf8").split("\n").filter(Boolean)) {
    const o = JSON.parse(l);
    if (o.type === "result") total = o.usage;
    if (o.type === "assistant") for (const c of o.message.content) {
      if (c.type === "tool_use") (calls.push(c), (chars += JSON.stringify(c.input).length));
      if (c.type === "text") chars += c.text.length;
    }
    if (o.type === "user" && Array.isArray(o.message.content)) for (const c of o.message.content) if (c.type === "tool_result") results.set(c.tool_use_id, { error: c.is_error === true, text: JSON.stringify(c.content) });
  }
  const thinking = total.output_tokens_details.thinking_tokens;
  // Characters of what the model wrote for one output token in this session, thinking left out.
  return { calls, results, perToken: chars / (total.output_tokens - thinking), output: total.output_tokens };
}

if (process.argv[1].endsWith("sessions.mjs"))
  for (const name of ["small", "under", "big", "bigbudget"]) {
    const s = read(name);
    console.log(`\n${name}: ${s.output} output tokens, ${s.perToken.toFixed(1)} characters a token`);
    let thrown = 0;
    s.calls.forEach((c, i) => {
      if (c.name !== "Write") return;
      const path = c.input.file_path.split("/").slice(-2).join("/");
      const lines = c.input.content.replace(/\n$/, "").split("\n");
      const comment = commentLines(path, lines);
      const code = lines.filter((x, k) => x.trim() && !comment[k]);
      const u = units(code.join("\n"));
      const r = s.results.get(c.id);
      const refused = r?.error && /Write refused/.test(r.text);
      const tokens = Math.round(JSON.stringify(c.input).length / s.perToken);
      if (refused) thrown += tokens;
      const next = s.calls.slice(i + 1).find((d) => ["Write", "Edit"].includes(d.name) || /hfy-limit|cat >/.test(d.input.command ?? ""));
      const did = next === undefined ? "nothing more" : next.name === "Bash" ? (/hfy-limit/.test(next.input.command) ? "gave a plan" : "wrote by the shell") : `${next.name} of ${next.input.file_path.split("/").slice(-2).join("/")}`;
      console.log(`  ${path.padEnd(20)} ${String(units(c.input.content)).padStart(5)} units, ${String(code.length).padStart(3)} code lines, ${(u / code.length).toFixed(1)} a line${refused ? `; REFUSED, about ${tokens} output tokens thrown away; next: ${did}` : r?.error ? "; not allowed by permissions" : ""}`);
    });
    if (thrown) console.log(`  thrown away: about ${thrown} tokens, ${Math.round((100 * thrown) / s.output)} percent of the output`);
  }
