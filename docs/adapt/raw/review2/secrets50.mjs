// 50 further made-up secrets and personal details, typed as prompts and sent through the real path (session file, history, filter, store). Which are in the store word for word?
// node --no-warnings docs/adapt/raw/review2/secrets50.mjs     Nothing here is real. Keys are put together from pieces, so that no scanner takes them for real ones.
import { Desk } from "../../../../src/adapt/collect/testkit.ts";
const j = (...p) => p.join("");
const R = "n3Vb8Qw1Er6Ty4Ui9Op2As7Df5Gh0Jk";
const A = [ // [kind the guide promises or names as missed, prompt with {}, secret]
  ["command line", "zip -P {} out.zip docs", "Marmot-71"], ["command line", "sqlcmd -S db -U sa -P {}", "Marmot-72"], ["command line", "redis-cli -a {} ping", "Marmot-73"], ["command line", "smbclient //box/share -U maja%{}", "Marmot-74"],
  ["command line", "echo {} | sudo -S apt update", "Marmot-75"], ["command line", "openssl rsa -in k.pem -passin pass:{}", "Marmot-76"], ["command line", "net use Z: \\\\box\\share {} /user:maja", "Marmot-77"], ["command line", "mosquitto_pub -u maja -P {} -t a", "Marmot-78"],
  ["command line", "kubectl create secret generic s --from-literal=password={}", "Marmot-79"], ["command line", "deploy --token {} now", "abcd1234efgh"], ["command line", "ldapsearch -D cn=admin -w {}", "Marmot-80"], ["command line", "http --auth maja:{} get x", "Marmot-81"],
  ["telling word", "<password>{}</password>", "Otter4455"], ["telling word", "| password | {} |", "Otter4456"], ["telling word", "{\"password\": \"{}\"}", "Otter4457"], ["telling word", "password -> {}", "Otter4458"],
  ["telling word", "the password for the staging server on the second rack is {}", "Otter4459"], ["telling word", "pwd (read only user) = {}", "Otter4460"], ["telling word", "//registry.example/:_authToken={}", "0b7c9d2e-11aa"], ["telling word", "psql \"host=db user=app password={}\"", "Otter4461"],
  ["telling word", "-H \"X-Auth-Token: {}\"", "q1w2e3r4t5"], ["telling word", "use {} as the password", "Otter4462"], ["telling word", "das Passwort ist übrigens {}", "Otter4463"], ["telling word", "PASSWORD:\n{}", "Otter4464"],
  ["token", "Authorization: Basic {}", "bWFqYTpvdHRlcjQ0"], ["token", "key is {}", R], ["token", "google secret {}", j("GOC", "SPX-", R.slice(0, 20))], ["token", "git clone https://oauth2:{}@git.example/a.git", "tok_short77"],
  ["address", "ssh to {} and restart", "10.0.0.5"], ["address", "the router is {}", "192.168.1.1"], ["address", "db runs on {}", "172.16.254.101"], ["address", "mail {} today", "maja@büro.example"],
  ["phone", "call {} tomorrow", "(030) 901820"], ["phone", "mobile {}", "0151-23456789"], ["phone", "reach me on {}", "+49 (0)30 1234567"],
  ["numbers", "iban {}", "de89370400440532013000"], ["numbers", "card {}", "4242.4242.4242.4242"], ["numbers", "tax number {}", "151/815/08156"], ["numbers", "account no. {}", "004411"],
  ["birth", "DOB {}", "03/14/1987"], ["birth", "born March {}", "3rd 1987"], ["place", "meet at {}", "48.8584° N, 2.2945° E"],
  ["home path", "see ../../home/{}/x.txt", "majaq"], ["home path", "\\\\wsl$\\Ubuntu\\home\\{}\\x", "majar"], ["home path", "open /c/Users/{}/x", "majas"], ["home path", "path=\"/home/{}\"", "majat"],
  ["not claimed", "open /Volumes/{}/a", "BrookmereDrive"], ["not claimed", "see /srv/clients/{}/x", "tannholz"], ["name", "ping @{} about it", "tannholz-dev"], ["not claimed", "the safe opens with {}", "left 12 right 40"],
];
if (A.length !== 50) throw new Error(`${A.length}`);
const d = new Desk();
const s = d.session();
for (const [, p, x] of A) s.prompt(p.replace("{}", () => x)).answer();
d.ok("on", "history");
const texts = d.events().filter((r) => r.kind === "prompt.submitted").map((r) => r.text);
if (texts.length !== A.length) throw new Error(`${texts.length} of ${A.length} prompts arrived`);
const through = A.map(([kind, , x], i) => ({ kind, x, text: texts[i] })).filter((r) => r.text !== null && r.text.includes(r.x));
console.log(`${A.length} tried, ${through.length} are in the store word for word.`);
for (const r of through) console.log(`  [${r.kind}] ${JSON.stringify(r.text)}`);
