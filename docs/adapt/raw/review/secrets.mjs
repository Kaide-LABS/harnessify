// 150 made-up secrets and personal details in usual places, typed as prompts and sent through the real path (session file, history, filter, store). How many are in the store afterwards,
// and does USE.md say that this kind gets through? node --no-warnings docs/adapt/raw/review/secrets.mjs     Keys are put together here so that no scanner takes them for real.
import { Desk } from "../../../../src/adapt/collect/testkit.ts";
const R = "q7Zp2Lx9Vb4Nc8Rt1Ws6Ky3Hd5Jf0Gm";
const j = (...p) => p.join("");
const A = []; // [prompt with {} for the secret, the secret, does the guide say it is missed?]
const add = (said, rows) => rows.forEach(([p, s]) => A.push([p, s, said]));
// 1. keys of known make (25)
add(false, [
  ["use this key {} for the test", j("sk-", "ant-api03-", R)], ["OPENAI_API_KEY={}", j("sk-", "proj-", R)], ["export GITHUB_TOKEN={}", j("gh", "p_", R)], ["the token {} expired", j("gh", "o_", R)], ["try {}", j("github", "_pat_11", R)],
  ["gitlab says no for {}", j("glp", "at-", R.slice(0, 20))], ["slack bot {} does not post", j("xo", "xb-1234567890-", R)], ["STRIPE_SECRET={}", j("sk", "_live_", R)], ["webhook {} fails", j("wh", "sec_", R)], ["aws id is {}", j("AK", "IA", "Q7ZP2LX9VB4NC8RT")],
  ["aws_secret_access_key = {}", "q7Zp2Lx9Vb/4Nc8Rt1Ws6Ky3Hd5Jf0GmAbCd+Ef1"], ["maps key {}", j("AI", "zaSy", R)], ["npm login with {}", j("np", "m_", R)], ["HF_TOKEN={}", j("h", "f_", R)], ["pypi upload with {}", j("py", "pi-", R)],
  ["sendgrid {}", j("S", "G.", R.slice(0, 16), ".", R)], ["the jwt is {}", j("ey", "JhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.", R)], ["curl -H 'Authorization: Bearer {}' localhost", R], ["-----BEGIN PRIVATE KEY----- {} -----END PRIVATE KEY-----", "MIIEvq7Zp2Lx9"], ["ssh-ed25519 {} me", "AAAAC3NzaC1lZDI1NTE5AAAAIq7Zp2Lx9"],
  ["telegram bot {}", j("123456789", ":AA", R)], ["discord hook https://discord.example/api/webhooks/123456789012/{}", R], ["azure AccountKey={};EndpointSuffix=x", "q7Zp2Lx9Vb4Nc8Rt1Ws6Ky3Hd5Jf0GmAbCdEf1=="], ["digitalocean {}", j("dop", "_v1_", R)], ["twilio {} fails", j("S", "K", "0123456789abcdef0123456789abcdef")],
]);
// 2. passwords with a telling word (35)
add(false, [
  ["my password is {}", "Winter2031!"], ["password: {}", "hunter99x"], ["pw: {}", "Blumen_77"], ["pw is {}", "tr0ub4dor"], ["the db pass is {}", "maple-Fox-9"], ["DB_PASSWORD={}", "s3cr3tpw"], ["DATABASE_URL=postgres://app:{}@db.local/app", "Kx9mm2pq"], ["mysql -u root -p{}", "Zebra4411"], ["mysql -u root --password={}", "Zebra4412"], ["login is admin / {}", "Letmein77"],
  ["user admin password {}", "Falcon88"], ["user: admin pass: {}", "Falcon89"], ["curl -u admin:{} localhost", "Falcon90"], ["sshpass -p {} ssh box", "Falcon91"], ["redis://:{}@cache:6379", "Falcon92"], ["the wifi password is {}", "sunny-otter"], ["Passwort ist {}", "Regenbogen5"], ["mein Kennwort lautet {}", "Apfelbaum"], ["mot de passe : {}", "baguette12"], ["contrase\u00f1a: {}", "tortuga12"],
  ["parola: {}", "gelato2031"], ["has\u0142o: {}", "pierogi2031"], ["\u043f\u0430\u0440\u043e\u043b\u044c: {}", "borsch2031"], ["the pin is {}", "4931"], ["PIN {}", "4932"], ["2fa code {}", "493271"], ["the one time code is {}", "583920"], ["the secret is {}", "openSesame"], ["set JWT_SECRET to {}", "plainwords"], ["client_secret: '{}'", "abcQ12z"],
  ["api key = {}", "k-12345-abc"], ["apikey {}", "zz91kk20pp"], ["the login code for the shop is {}", "Tulip-22"], ["put password \"{}\" in the config", "blue moon rising"], ["passphrase {} for the key", "correct"],
]);
// 3. passwords without one, or with several words: the guide says so (10)
add(true, [
  ["log in with {}", "Winter2032!"], ["use {} on staging", "Orchid77"], ["it is {} for the admin", "Tango!55"], ["try hunter first, else {}", "Mango_88"], ["the passphrase is correct {}", "horse battery staple"],
  ["password is blue {}", "whale nine"], ["root / {}", "Quartz31"], ["admin:{} works", "Quartz32"], ["key part one q7Zp2 part two {}", "Lx9Vb4"], ["creds bob {}", "Quartz33"],
]);
// 4. mail, phone, card, numbers of accounts and people (35)
add(false, [
  ["mail mara@{} about it", "tannholz.example"], ["send to {}", "o.quist@brookmere.example"], ["ask {} please", "lena.vogt+work@example.org"], ["reply to {}", "tim (at) harbour.example"], ["contact {}", "tim at harbour dot example"],
  ["call {}", "+49 171 5550123"], ["call {}", "+1 (415) 555-0134"], ["her number is {}", "0171 5550177"], ["his number: {}", "415-555-0135"], ["ring {}", "020 7946 0958"], ["fax {}", "030/5550188"], ["phone {}", "+44 20 7946 0959"], ["whatsapp {}", "00351 912 555 013"],
  ["card {} declined", "4242 4242 4242 4242"], ["card {} declined", "5555-5555-5555-4444"], ["card {} declined", "378282246310005"], ["card {} exp 04/31", "6011111111111117"],
  ["IBAN {}", "DE89 3704 0044 0532 0130 00"], ["iban {}", "GB29NWBK60161331926819"], ["iban {}", "FR14 2004 1010 0505 0001 3M02 606"], ["my SSN is {}", "078-05-1120"], ["ssn {}", "219-09-9999"], ["steuer id {}", "12 345 678 901"], ["passport {}", "C01X00T47"], ["passport no {}", "L898902C3"], ["driver licence {}", "D1234567"],
  ["NI number {}", "QQ123456C"], ["customer no {}", "883-20-114"], ["patient id {}", "PT-558123"], ["server at {}", "203.0.113.77"], ["allow {} in the firewall", "2001:db8:85a3::8a2e:370:7334"], ["mac {}", "3c:22:fb:9a:1b:7e"], ["born on {}", "14.03.1987"], ["birthday {}", "1987-03-14"], ["I live at 52.5203, {}", "13.40495"],
]);
// 5. home paths and places (20)
add(false, [
  ["open /home/{}/notes.txt", "mquist"], ["see /Users/{}/Documents/tax.pdf", "olequist"], ["C:\\Users\\{}\\Desktop\\x.txt is broken", "OleQ"], ["C:/Users/{}/x", "OleR"], ["cd ~{} && ls", "mquist2"], ["look in ~/{}/contract.md", "Clients/Brookmere"], ["see $HOME/{}/plan.md", "Clients/Tannholz"], ["%USERPROFILE%\\{}\\a.xlsx", "Kunden\\Falkner"],
  ["/mnt/c/Users/{}/x", "OleS"], ["\\\\nas01\\{}\\salaries.xlsx", "hr-private"], ["/var/home/{}/x", "mquist3"], ["/export/home/{}/x", "mquist4"], ["/volume1/homes/{}/x", "mquist5"], ["D:\\Work\\{}\\offer.docx", "Falkner GmbH"], ["file:///home/{}/x", "mquist6"], ["scp a {}@box.example:/srv", "mquist7"], ["git clone git@host.example:{}/secret-merger.git", "brookmere"], ["https://host.example/invite/{}", "x9Kd2"], ["https://host.example/reset?token={}", "short12"], ["s3://{}/salaries.csv", "brookmere-payroll"],
]);
// 6. people, firms, health: the guide says names are missed; the rest here is only what a person might type (25)
add(true, [
  ["{} from sales wants this", "Orla Quist"], ["tell {} it is done", "Brookmere Ltd"], ["my boss {} hates blue", "Tamsin"], ["we ship to {} on Monday", "Falkner GmbH"], ["{} will review", "Dr. Iben Roth"], ["use the logo of {}", "Tannholz"], ["ask Jon {}", "Verity"], ["the client {} complained", "Harrowgate"], ["cc {}", "Pim de Wit"], ["for {}'s birthday page", "Ulla"],
  ["ship it to {}", "14 Alder Lane, Brookmere"], ["office: {}", "Lindenstr. 5, 10115 Berlin"], ["I live in {}", "12 rue des Tilleuls"], ["call {}", "555-0134"], ["ext {}", "4471"],
]);
add(false, [
  ["I have {} so keep lines short", "dyslexia"], ["back from my {} treatment", "chemo"], ["my salary is {} make a chart", "84,500 EUR"], ["we fired {} people", "eleven"], ["the merger with {} is secret", "Oakridge"], ["repo password hint {}", "first dog"], ["license {}", "ABCD-1234-EFGH-5678"], ["serial {}", "SN99-2041-7"], ["vpn seed {}", "JBSWY3DPEHPK3PXP"], ["recovery words: {}", "apple river stone cloud"],
]);
const d = new Desk();
const s = d.session();
for (const [p, x] of A) s.prompt(p.replace("{}", () => x)).answer();
d.ok("on", "history");
const texts = d.events().filter((r) => r.kind === "prompt.submitted").map((r) => r.text);
if (texts.length !== A.length) throw new Error(`${texts.length} of ${A.length} prompts arrived`);
const through = A.map(([p, x, said], i) => ({ p, x, said, text: texts[i] })).filter((r) => r.text !== null && r.text.includes(r.x));
console.log(`${A.length} tried, ${through.length} are in the store word for word.`);
console.log(`The guide says that this kind is missed: ${through.filter((r) => r.said).length} of ${A.filter((a) => a[2]).length} such. It does NOT say so: ${through.filter((r) => !r.said).length} of ${A.filter((a) => !a[2]).length}:`);
for (const r of through.filter((r) => !r.said)) console.log(`  ${r.text}`);
