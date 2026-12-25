// The made-up home, project and session files of the tests. The files have the shape that Claude Code 2.1.356 gives them: the first `prompt_snapshot` has no tools, a second one after
// the first answer has them, each with its description twice; hooks have their own kinds. Every text, name and number here is invented.
import { existsSync, mkdirSync, readFileSync, readdirSync, utimesSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { git, print, put, tmp } from "../collect/testkit.ts";
import { run } from "./mirror-cli.ts";

export const CLI = fileURLToPath(new URL("../collect/cli.ts", import.meta.url));
export const SETTINGS = join(".claude", "settings.local.json");
export const DAY = 86_400_000;
export const about = (what: string): string => `Invented skill that ${what} in a made-up garden whenever somebody asks for it.`;
/** name -> description; the two last ones say nearly the same. */
export const SKILLS: Record<string, string> = { waters: about("waters ferns"), prunes: "Cuts paper roses on a pretend balcony, one leaf at a time.", "count-a": "Counts invented boats in the harbour of a town that is not there.", "count-b": "Counts invented boats in the harbour of a town that is not here." };
export const BUILT_IN = { builtin: "A tool that came with the program and is described at some length here." };

/** An attachment and the text that the model is shown for it. */
export type Attached = [Record<string, unknown>, string];
export interface Made { usage?: number; prompt?: string; listing?: Record<string, string>; calls?: string[]; callId?: string; command?: string; age?: number; entrypoint?: string; cwd?: string; id?: string; rules?: number; tools?: Tool[]; before?: Attached[]; after?: Attached[]; picture?: boolean }
interface Tool { name: string; description: string; schema: { name: string; description: string; input_schema: object } }
export function tool(name: string, size: number): Tool {
  const description = "t".repeat(size);
  return { name, description, schema: { name, description, input_schema: { type: "object" } } };
}
/** What `SessionStart` hooks add, in both ways a hook can say it. */
export const hooked = (event: string, printed: number, added: number): Attached[] => [
  [{ type: "hook_success", hookEvent: event, content: "" }, ""],
  [{ type: "hook_success", hookEvent: event, content: "h".repeat(printed) }, "h".repeat(printed)],
  [{ type: "hook_additional_context", hookEvent: event, content: ["k".repeat(added)] }, "k".repeat(added)],
];

export class Home {
  /** A home folder with a space, as on many Windows computers. */
  readonly root = join(tmp(), "home of a tester");
  readonly claude = join(this.root, ".claude");
  readonly project = join(this.root, "my project");
  readonly env: NodeJS.ProcessEnv = { ADAPT_HOME: join(this.root, ".adapt"), CLAUDE_CONFIG_DIR: this.claude };
  readonly places = { project: this.project, claude: this.claude };
  private made = 0;

  constructor(inGit = true, skills: Record<string, string> = SKILLS) {
    mkdirSync(this.project, { recursive: true });
    for (const [name, description] of Object.entries(skills)) put(this.claude, { [`skills/${name}/SKILL.md`]: `---\nname: ${name}\ndescription: ${description}\n---\nBody.\n` });
    if (inGit) {
      git(this.project, "init", "-q");
      put(this.project, { ".git/info/exclude": `**/${SETTINGS.replaceAll("\\", "/")}\n` });
    }
  }

  /**
   * One session file. `usage`: tokens of the first request; without it, what a model that counts 4 characters a token would say for everything in the file. `before` and `after`:
   * attachments before the first answer. `picture`: the first message holds one.
   */
  session(o: Made = {}): string {
    const listing = o.listing ?? { ...SKILLS, ...BUILT_IN };
    const prompt = o.prompt ?? "please look at the invented ferns";
    const i = ++this.made;
    const when = new Date(Date.now() - (o.age ?? 1) * DAY);
    const at = new Date(Date.now() - (o.age ?? 1) * DAY - i * 1000).toISOString();
    const base = { sessionId: `s${i}`, cwd: o.cwd ?? this.project, entrypoint: o.entrypoint ?? "cli", timestamp: at, isSidechain: false };
    let n = 0;
    const attach = ([attachment, shown]: Attached): object => ({ ...base, uuid: `a${i}-${++n}`, type: "attachment", attachment, rendered: shown === "" ? [] : [{ content: shown }] });
    const text = Object.entries(listing).map(([name, d]) => (d === "" ? `- ${name}` : `- ${name}: ${d}`)).join("\n");
    const rules = "r".repeat(o.rules ?? 700);
    const system = ["s".repeat(3000)];
    const tools = o.tools ?? [tool("Bash", 5000)];
    const attached: Attached[] = [
      ...(o.before ?? []),
      [{ type: "instructions", files: [{ type: "Project", content: rules }] }, rules],
      [{ type: "skill_listing", content: text, names: Object.keys(listing).map((name) => name.split(" ")[0]), isInitial: true }, text],
      ...(o.after ?? []),
    ];
    const sent = system.join("").length + 60 + tools.reduce((sum, t) => sum + JSON.stringify(t.schema).length, 0) + attached.reduce((sum, [, shown]) => sum + shown.length, 0) + prompt.length;
    const usage = o.usage ?? Math.round(sent / 4);
    const call = (skill: string, k: number): object => ({ ...base, uuid: `c${i}-${k}`, type: "assistant", message: { id: `msg_c${i}`, model: "claude-x", content: [{ type: "tool_use", id: o.callId ?? `toolu_${i}_${k}`, name: "Skill", input: { skill } }] } });
    const lines = [
      { ...base, uuid: `u${i}`, type: "user", promptSource: "typed", message: { role: "user", content: o.picture === true ? [{ type: "text", text: prompt }, { type: "image", source: { data: "xx" } }] : prompt } },
      ...(o.command === undefined ? [] : [{ ...base, uuid: `m${i}`, type: "user", message: { role: "user", content: `<command-message>${o.command}</command-message>\n<command-name>/${o.command}</command-name>` } }]),
      ...attached.map(attach),
      attach([{ type: "prompt_snapshot", systemPrompt: system }, ""]),
      { ...base, uuid: `r${i}`, type: "assistant", message: { id: o.id ?? `msg_${i}`, model: "claude-x", content: [{ type: "text", text: "An invented answer." }], usage: { input_tokens: 10, cache_creation_input_tokens: usage - 10, cache_read_input_tokens: 0 } } },
      attach([{ type: "prompt_snapshot", systemPrompt: system, tools, cliPrefix: "p".repeat(60) }, ""]),
      ...(o.calls ?? []).map(call),
    ];
    const file = join(this.claude, "projects", (o.cwd ?? this.project).replace(/[^A-Za-z0-9]/g, "-"), `s${i}.jsonl`);
    put(dirname(file), { [`s${i}.jsonl`]: lines.map((l) => `${JSON.stringify(l)}\n`).join("") });
    utimesSync(file, when, when);
    return file;
  }
  /** Enough sessions that a skill that was never called counts as unused. */
  used(calls: string[] = ["prunes"]): this {
    this.session({ calls });
    for (let i = 1; i < 20; i++) this.session();
    return this;
  }
  write(text: string): void {
    put(this.project, { [SETTINGS]: text });
  }
  read(): string | null {
    const file = join(this.project, SETTINGS);
    return existsSync(file) ? readFileSync(file, "utf8") : null;
  }
  /** Every file and folder of the project and of the person's Claude folder, with its content. */
  all(): unknown {
    const folders = (d: string): string[] => (existsSync(d) ? readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(e.parentPath, e.name)).filter((f) => !f.includes(`${".git"}`)).sort() : []);
    const files = (d: string): Record<string, string> => Object.fromEntries(Object.entries(print(d)).filter(([f]) => !f.includes(join(d, ".git"))));
    return [this.project, this.claude].map((d) => [folders(d), files(d)]);
  }
  /** A person at the keyboard, or not, who gives these answers. */
  async adapt(argv: string[], answers: string[] = [], keyboard = true): Promise<{ code: number; out: string; asked: number }> {
    let out = "";
    let asked = 0;
    const code = await run([...argv, "--project", this.project], { env: this.env, keyboard, say: (t = "") => void (out += `${t}\n`), ask: async () => answers[asked++] ?? null });
    return { code, out, asked };
  }
}
