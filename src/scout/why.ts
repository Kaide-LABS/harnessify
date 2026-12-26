// Why the scout's program failed, in one sentence. What the program says is foreign text: it is cleaned before it is passed on to a person or an AI.

import { homedir } from "node:os";
import { guardLines, MARKER } from "../guard.ts";
import { typed } from "./redact.ts";
import { scrubUntrusted } from "../untrusted.ts";

const KEYS = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"] as const;
/** Which of the keys Claude Code takes before the sign-in are set here. Only the names leave this function. */
export const keysSet = (): string[] => KEYS.filter((k) => (process.env[k] ?? "") !== "");

/** A home folder, whoever's: it holds the name of a person. */
const HOME = /(?:[A-Za-z]:[\\/]+[Uu]sers|[\\/](?:home|Users))[\\/]+(?:[^\\/"':]{1,60}?(?=[\\/])|[^\\/"':\s]+)/g;
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu;

/** One line of the program's words: no control sign, nothing that looks like a key, no home folder or e-mail address, no sign that ends a quotation, at most 200 signs. "" if there is none, null if it reads like an order to an AI. */
export function cleaned(text: string): string | null {
  let line = scrubUntrusted(text.slice(0, 4000)).text.split(/[\r\n\u2028\u2029]+/).find((l) => l.trim() !== "") ?? "";
  line = line.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim();
  if (guardLines([line]).lines[0]?.startsWith(MARKER) === true) return null;
  // the values of this environment first: a program may repeat one, in any form
  for (const [name, value] of Object.entries(process.env)) if (/key|token|secret|passw/i.test(name) && (value ?? "").length >= 8) line = line.replaceAll(value as string, "[removed]");
  for (const home of [homedir(), process.env.HOME ?? "", process.env.USERPROFILE ?? ""]) if (home.length > 3) line = line.replaceAll(home, "~");
  line = typed(line.replace(HOME, "~")).replace(EMAIL, "[removed]").replace(/["`“”„«»]/g, "'").replace(/\b(?:sk|rk|pk)-[\w*.…-]{4,}/g, "[removed]").replace(/(?=[\w+=-]*\d)[\w+=-]{24,}/g, "[removed]");
  return line.length > 200 ? `${line.slice(0, 199)}…` : line;
}

/** When the usage limit ends, if the program says it. */
function resets(said: string): string {
  const stamp = /limit reached\|(\d{9,11})\b/i.exec(said)?.[1];
  const at = stamp !== undefined ? `${new Date(Number(stamp) * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC` : /\bresets?(?: at)? ([\w ,:()\/+-]{1,40})/i.exec(said)?.[1]?.trim();
  return at === undefined || !/\d/.test(at) ? "" : `; it resets ${at}`;
}

/** Whether 30 signs in a row of the line stand in what was sent: the question and pieces of code. */
function repeats(said: string, sent: string): boolean {
  const flat = (s: string): string => s.replace(/\s+/g, " ").trim();
  const line = flat(said.trim().split("\n")[0]!).slice(0, 400);
  const all = flat(sent);
  for (let i = 0; i + 30 <= line.length; i++) if (all.includes(line.slice(i, i + 30))) return true;
  return false;
}

/** `r`: what the program wrote on stdout, if that is a JSON object, as Claude Code writes it. `sent`: what it was given. */
export function why(code: number | null, r: any, stdout: string, stderr: string, sent = ""): string {
  // an answer that is not marked as an error is the model's text, which is never passed on
  // nor is the beginning of an answer in JSON that was cut off
  const own = r === null ? [stderr, /^\s*[{[]/.test(stdout) ? "" : stdout] : [r.is_error === true ? r.result : "", r.errors?.[0], r.error?.message ?? r.error, stderr];
  const said: string = own.find((t) => typeof t === "string" && t.trim() !== "") ?? "";
  const status = r?.api_error_status;

  if (r?.api_error === "usage_limit_reached" || /hit your [\w -]{0,30}limit|usage limit reached/i.test(said)) return `the usage limit of the account is reached${resets(cleaned(said) ?? "")}`;
  const refused = status === 401 || /invalid api key|invalid x-api-key|external api key/i.test(said);
  const keys = keysSet();
  if (refused && keys.length > 0) {
    const cmd = keys.length === 1 ? `set ${keys[0]}=` : keys.map((k) => `set "${k}="`).join(" & ");
    return `the key in ${keys.join(" or ")} of your environment, which goes before your sign-in, was refused; to try without it, in this window only: \`${cmd}\` in cmd, \`${keys.map((k) => `$env:${k}=$null`).join("; ")}\` in PowerShell, \`unset ${keys.join(" ")}\` in a Unix shell`;
  }
  if (/invalid api key|invalid x-api-key|external api key/i.test(said)) return "the API key that the scout's program uses was refused";
  if (status === 401 || /not logged in|please run \/login|oauth token (?:has )?(?:expired|been revoked|revoked)/i.test(said)) return "the scout's program is not signed in (for Claude Code: run `claude` and type /login)";
  if (/issue with the selected model|model\b.{0,80}\b(?:does not exist|not exist|not available|not found|not have access)/i.test(said) || (status === 404 && /model/i.test(said))) return "the model that the scout asks for is not available to this account or provider";
  if (r?.api_error === "connection_failed" || /\b(?:ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENETUNREACH|EHOSTUNREACH)\b|can't reach the API|^(?:API Error: )?Connection error/i.test(said)) return "no network connection to the model's provider; check the internet, a firewall or a proxy";

  const line = cleaned(said);
  const ended = code === 0 ? "the scout's program reported an error" : `the scout's program ended with code ${code ?? "none"}`;
  if (line === null) return `${ended}; its message reads like an order to an AI and is left out`;
  if (repeats(said, sent)) return `${ended}; its message repeats what was sent to it and is left out`;
  return line === "" ? ended : `${ended} and said: "${line}"`;
}
