// Throw-away checks for docs/ADAPT_SAFETY_DESIGN.md (Part B). Not product code.
// Every "secret" below is made up and is built from pieces, so that no whole
// token-shaped string sits in this file.
//
// Usage: node filter-checks.mjs /path/to/kstack
//   1. what KStack's existing filter (src/util/redact.ts) catches of the
//      categories the data filter must cover, and what it does not;
//   2. how long it takes on a large request body;
//   3. what happens to a placeholder that a streamed reply cuts in two,
//      with a naive restorer and with one that holds back a possible prefix;
//   4. whether placeholders keep a request prefix byte-identical from one
//      turn to the next (the condition for provider prompt caching).
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { createHmac } from "node:crypto";

const kstack = process.argv[2];
if (!kstack) { console.error("usage: node filter-checks.mjs /path/to/kstack"); process.exit(2); }
const { redactSecrets, redactText } = await import(pathToFileURL(resolve(kstack, "src/util/redact.ts")).href);

// ---- 1. coverage of the categories -----------------------------------------------------------
const j = (...p) => p.join("");
const cases = [
  ["API key (vendor prefix)",        j("deploy with gh", "p_", "aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789")],
  ["password assignment",            j("DB_PASS", "WORD=", "Tr0ub4dor-made-up")],
  ["bearer token",                   j("Authorization: Bea", "rer ", "abcdEFGH1234ijklMNOP5678qrstUVWX")],
  ["URL with credentials",           j("postgres://", "appuser:", "Made-Up-9x", "@db.example.invalid:5432/app")],
  ["private key block",              j("-----BEGIN RSA PRIV", "ATE KEY-----\nMIIBOgIBAAJBAKj34GkxFhD90vcNLYLInFEX6Ppy1tPf9Cnzj4p4WGeKLs1Pt8Qu\n-----END RSA PRIV", "ATE KEY-----")],
  ["password in plain words",        "the admin password is correct horse battery staple"],
  ["e-mail address",                 "write to pat.example@mail.example.invalid about it"],
  ["phone number",                   "call +44 20 7946 0958 after lunch"],
  ["payment card number (test)",     "card 4242 4242 4242 4242 exp 12/30"],
  ["national ID (US SSN shape)",     "SSN 078-05-1120 on the form"],
  ["IBAN (documentation example)",   "pay to GB82 WEST 1234 5698 7654 32"],
  ["home path with a user name",     "/home/patexample/projects/acme-billing/src/main.ts"],
  ["Windows path with a user name",  "C:\\Users\\patexample\\Documents\\acme\\notes.txt"],
  ["a person's name",                "Ask Pat Example whether the Acme Billing rollout is done"],
  ["IPv4 address",                   "the box is 203.0.113.42 on the office network"],
  ["short numeric PIN",              "door code 4921"],
];
console.log("1. KStack filter (log profile, redactText) on each category\n");
let caught = 0;
for (const [name, text] of cases) {
  const out = redactText(text);
  const hit = out !== text;
  if (hit) caught++;
  console.log(`   ${hit ? "CAUGHT" : "passed"}  ${name}`);
}
console.log(`\n   caught ${caught} of ${cases.length}\n`);

// ---- 2. speed --------------------------------------------------------------------------------
const para = "The build step reads src/cli/main.ts and writes dist/main.js; tokens: 4096/8192; run 84ef52b0-6fd5-4f60-8d52-5a7f0b3c1e22 passed.\n";
for (const kb of [50, 200, 1000]) {
  const body = para.repeat(Math.ceil((kb * 1024) / para.length));
  const t0 = performance.now();
  for (let i = 0; i < 3; i++) redactSecrets(body, { keepIdentifiers: true });
  const ms = (performance.now() - t0) / 3;
  console.log(`2. redactSecrets on ${kb} KB of ordinary text: ${ms.toFixed(1)} ms (mean of 3)`);
}
console.log("");

// ---- 3. a placeholder cut in two by streaming -------------------------------------------------
// Placeholder shape used in the design: [[KEY_1]]; made-up value.
const map = new Map([["[[KEY_1]]", j("s3cr", "et-made-up-value")]]);
const reply = "Set the header to [[KEY_1]] and retry.";
const chunks = ["Set the header to [[KE", "Y_1]] and retry."];           // the provider cut it here
const restoreAll = (t) => t.replace(/\[\[[A-Z]+_\d+\]\]/g, (m) => map.get(m) ?? m);
const naive = chunks.map(restoreAll).join("");
// Hold-back restorer: never emit a tail that could still become a placeholder.
function makeRestorer() {
  let held = "";
  const MAX = 24; // longest placeholder
  return {
    push(chunk) {
      const text = restoreAll(held + chunk);
      const cut = text.lastIndexOf("[");
      // hold back from the last "[" if what follows could be an unfinished placeholder
      if (cut !== -1 && text.length - cut < MAX && /^\[\[?[A-Z]*_?\d*\]?$/.test(text.slice(cut === 0 || text[cut - 1] !== "[" ? cut : cut - 1))) {
        const from = cut === 0 || text[cut - 1] !== "[" ? cut : cut - 1;
        held = text.slice(from);
        return text.slice(0, from);
      }
      held = "";
      return text;
    },
    end() { const t = held; held = ""; return restoreAll(t); },
  };
}
const r = makeRestorer();
const careful = chunks.map((c) => r.push(c)).join("") + r.end();
console.log(`3. streamed reply cut inside the placeholder`);
console.log(`   naive restore, chunk by chunk : ${naive === restoreAll(reply) ? "correct" : "WRONG -> " + JSON.stringify(naive)}`);
console.log(`   restore with hold-back        : ${careful === restoreAll(reply) ? "correct" : "WRONG -> " + JSON.stringify(careful)}`);
// every possible cut point, and one-character chunks
let bad = 0;
for (let i = 1; i < reply.length; i++) {
  const rr = makeRestorer();
  if (rr.push(reply.slice(0, i)) + rr.push(reply.slice(i)) + rr.end() !== restoreAll(reply)) bad++;
}
const rr = makeRestorer();
const oneByOne = [...reply].map((c) => rr.push(c)).join("") + rr.end();
console.log(`   hold-back over every cut point: ${bad} wrong of ${reply.length - 1}; one character at a time: ${oneByOne === restoreAll(reply) ? "correct" : "WRONG"}`);
// the same value inside a JSON string (a tool call argument): restoring must escape
const secretWithQuote = 'pa"ss\\word-made-up';
const toolArgs = '{"command":"export PW=[[PASS_1]]"}';
const rawRestore = toolArgs.replace("[[PASS_1]]", secretWithQuote);
const escRestore = toolArgs.replace("[[PASS_1]]", JSON.stringify(secretWithQuote).slice(1, -1));
const parses = (s) => { try { JSON.parse(s); return true; } catch { return false; } };
console.log(`   value with a quote restored into tool-call JSON: raw ${parses(rawRestore) ? "parses" : "BREAKS the JSON"}, JSON-escaped ${parses(escRestore) ? "parses" : "BREAKS"}\n`);

// ---- 4. prompt cache: is the prefix the same on the next turn? ---------------------------------
const secretA = j("gh", "p_", "aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789");
const secretB = j("xo", "xb-", "123456789012-AbCdEfGhIjKlMnOpQrSt");
const turn1 = [`system rules`, `user: my key is ${secretA}`];
const turn2 = [...turn1, `assistant: noted`, `user: and the other one is ${secretB}, use ${secretA} first`];
// (a) counter in order of first appearance, kept for the session
function counterSession() { const m = new Map(); return (v) => m.get(v) ?? (m.set(v, `[[KEY_${m.size + 1}]]`), m.get(v)); }
// (b) random label, new for every request
const randomPerRequest = () => { const m = new Map(); return (v) => m.get(v) ?? (m.set(v, `[[KEY_${Math.random().toString(36).slice(2, 8)}]]`), m.get(v)); };
// (c) keyed hash of the value (stable across sessions while the key is kept)
const hmacLabel = (v) => `[[KEY_${createHmac("sha256", "made-up-local-key").update(v).digest("hex").slice(0, 8)}]]`;
const apply = (msgs, label) => msgs.map((m) => m.replaceAll(secretA, () => label(secretA)).replaceAll(secretB, () => label(secretB)));
const samePrefix = (a, b) => a.every((m, i) => m === b[i]);
const s = counterSession();
console.log("4. is the already-sent part of the conversation byte-identical on the next request?");
console.log(`   counter kept for the session : ${samePrefix(apply(turn1, s), apply(turn2, s)) ? "yes (cache can hit)" : "NO"}`);
console.log(`   random label per request     : ${samePrefix(apply(turn1, randomPerRequest()), apply(turn2, randomPerRequest())) ? "yes" : "NO (cache is lost on every request)"}`);
console.log(`   keyed hash of the value      : ${samePrefix(apply(turn1, hmacLabel), apply(turn2, hmacLabel)) ? "yes (cache can hit, also across restarts)" : "NO"}`);
