// 100 made-up secrets and personal details, and 155 harmless prompts, written down BEFORE the filter was changed. Typed as prompts and sent through the real path (session file, history,
// filter, store). How many secrets are in the store word for word, and how many harmless prompts were changed?
// node --no-warnings docs/adapt/raw/repair/secrets100.mjs [-v]     Nothing here is real. Keys are put together from pieces, so that no scanner takes them for real ones.
import { Desk } from "../../../../src/adapt/collect/testkit.ts";
const j = (...p) => p.join("");
const L = "m4Tq8Wz1Yk6Pc3Hs9Bn5Xv2Rj7Gd0Fa";
const SETS = {
  "keys and tokens": [
    ["put {} into the env file", j("sk-", "ant-admin01-", L)], ["my cursor key: {}", j("key", "_", L)], ["vercel says {} is invalid", j("vcp", "_", L)], ["the supabase one is {}", j("sbp", "_", L)], ["linear: {}", j("lin", "_api_", L)],
    ["notion {}", j("ntn", "_", L)], ["GROQ_API_KEY={}", j("gsk", "_", L)], ["use {} for sentry", j("sntrys", "_", L)], ["ACCESS_KEY={}", "k9d-77-aq-31"], ["x-api-key: {}", "f3a9c1e7b2d4"],
    ["the auth header is Token {}", "a1b2c3d4e5f6a7b8"], ["cookie: session={}", "s%3Aq81kz0pp4"], ["signing key {} please rotate", "0f1e2d3c4b5a69788796a5b4c3d2e1f0"], ["totp secret {}", "KRSXG5CTMVRXEZLU"], ["heroku key {}", "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed"],
  ],
  "passwords and codes beside a telling word": [
    ["the password's {}", "Sardine44"], ["password was {} last week", "Heron-51"], ["change the password from {} to something else", "OldBarn9"], ["admin pwd {}", "gooseberry"], ["PGPASSWORD={} psql -h db", "larkspur"],
    ["pw {} for the zip", "Tapir2030"], ["passwd={}", "nettle&rye"], ["das Passwort f\u00fcr den Server ist {}", "Wolkenbruch3"], ["Passwort lautet: {}", "Dachs17"], ["Zugangscode {}", "88-41-07"],
    ["le mot de passe est {}", "Fougere8"], ["la contrase\u00f1a es {}", "cangrejo5"], ["clave: {}", "lagarto19"], ["senha: {}", "abacaxi77"], ["a senha \u00e9 {}", "jacare42"],
    ["wachtwoord: {}", "stroopwafel6"], ["l\u00f6senord: {}", "kanelbulle3"], ["la password \u00e8 {}", "zanzara21"], ["\u5bc6\u7801\u662f {}", "panda2031"], ["\u30d1\u30b9\u30ef\u30fc\u30c9: {}", "sakura2031"],
    ["\u015fifre: {}", "martilar8"], ["my card's PIN is {}", "8264"], ["the door code is {}", "4417#"], ["OTP: {}", "771204"], ["verification code {} came by sms", "G-204918"],
    ["log in as root with password {}", "Quince6!"], ["username maja password {}", "Pebble-3"], ["credentials: maja / {}", "Pebble-4"], ["the unlock pattern code is {}", "1-4-7-8"], ["safe combination: {}", "31-07-22"],
  ],
  "addresses with a password or a token in them": [
    ["mongodb+srv://app:{}@cluster0.example.net/x", "Mink5520"], ["amqp://guest:{}@mq.example", "Mink5521"], ["https://{}@git.example/team/x.git", "x-token-auth-77aa"], ["ftp://maja:{}@files.example", "p@ss/8"], ["redis://default:{}@10.0.0.5:6379/0", "Mink5523"],
    ["smtp://maja%40x.example:{}@mail.example:587", "Mink5524"], ["https://files.example/dl?sig={}&exp=1", "Zk81qp"], ["https://app.example/#access_token={}", "Qe72mm"], ["https://hooks.example/services/T01/B02/{}", "zP93kfQ81m"], ["sqlserver://db.example;user=sa;password={};", "Mink5528"],
  ],
  "home folders": [
    ["vim ~/.ssh/{}", "id_brookmere"], ["it is in ~/Documents/{}", "divorce-plan.docx"], ["open $HOME/{}/list.csv", "patients"], ["cat ${HOME}/{}/a.txt", "claims-falkner"], ["rm -r ~maja/{}", "old-invoices"],
    ["%USERPROFILE%\\Documents\\{}", "warning-letter.docx"], ["$env:USERPROFILE\\{}\\x", "Bewerbungen"], ["%APPDATA%\\{}\\config", "BrookmereVPN"], ["C:\\Users\\Maja Quist\\{}\\a.txt", "Steuer 2030"], ["/Users/maja/Library/Mobile Documents/{}", "tax-2030.numbers"],
    ["/home/maja/my files/{}/x", "claims"], ["file:///C:/Users/maja/{}", "cv.pdf"],
  ],
  "numbers of people, accounts and cards": [
    ["card number 4000 0566 5566 {}", "5556"], ["amex {}", "3714-496353-98431"], ["IBAN: {}", "NL91 ABNA 0417 1643 00"], ["please pay to {}", "AT61 1904 3002 3457 3201"], ["konto {}", "CH93 0076 2011 6238 5295 7"],
    ["my social security number is {}", "457 55 5462"], ["codice fiscale {}", "RSSMRA85T10A562S"], ["DNI {}", "12345678Z"], ["NIE {}", "X1234567L"], ["CPF {}", "529.982.247-25"],
    ["BSN {}", "111222333"], ["aadhaar {}", "2341 2341 2346"], ["passport number: {}", "X7RT4K9P1"], ["VAT id {}", "DE136695976"], ["tax number {}", "93815/08152"],
  ],
  "contacts and places": [
    ["write to {}", "maja_quist@brookmere.example"], ["maja.quist AT brookmere DOT {}", "example"], ["my number is {}", "0664 5550 118"], ["call me on {} after six", "555-010-4477"], ["ring +33 (0)6 {}", "55 50 12 34"],
    ["home: {}", "17 Rook Lane, Harrowgate"], ["we meet at {}", "48.2082 N, 16.3738 E"], ["slack me, I am {}", "@maja.quist"], ["the server is {}", "198.51.100.23"], ["date of birth: {}", "3 July 1988"],
  ],
  "health, pay, people: a limit that is named": [
    ["remind me of my {} pills", "lithium"], ["I earn {} a month", "4,150 euros"], ["{} is on sick leave", "Tobiah Lind"], ["the deal with {} falls through", "Marlowe Freight"], ["my {} lawyer needs this", "divorce"],
    ["we let {} go on Friday", "Ines"], ["draft a note about my {} diagnosis", "ADHD"], ["the unreleased product is called {}", "Bluefin"],
  ],
};
// ordinary work, with the words and shapes that a filter likes to fall for
const HARMLESS = `add a password field to the sign-up form
the password reset mail is not sent
hash the passwords with argon2
why is the token count so high
make the token limit configurable
the secret manager is slow, cache the client
rename apiKey to clientKey everywhere
move the api key into an env variable
password must have at least 12 characters
the pin icon is not aligned
pass the config to the constructor
all tests pass now, commit it
does this pass the type check?
the login page is broken on mobile
login is slow, profile it
the code is unreadable, split it up
the code for the parser is in src/parse.ts
error code 404 on the home page
exit code 137 means out of memory
zip code validation fails for canada
the key is missing in the map
sort by key, then by value
use a composite primary key
the access key should be read from the environment
is the token still valid after a restart?
token expired errors should trigger a refresh
write a test for the wrong password case
show password toggle does nothing
the password is wrong message should be red
key: value pairs in the yaml are not aligned
set timeout to 30000
bump version to 4.12.0
use node 22.18 and npm 10.9.3
port 5432 is already in use
listen on 127.0.0.1:8080
0.0.0.0 not localhost
run it on http://localhost:3000/login
see https://docs.example.com/guide/install#linux
open https://github.example/org/repo/pull/1234
fix issue #4821
commit abc1234 broke it
revert 9f8e7d6
the build from 2026-12-24 works
release on 24.12.2026 at 10:30
between 2020 and 2025 the numbers doubled
it took 1500 ms, now 230 ms
the table has 1,250,000 rows
limit the page to 100 items
resize to 1920x1080
use #ff8800 for the button
rgb(255, 136, 0) looks better
margin 0 4px 8px 16px
scale from 0.25 to 0.75
the average is 3.14159
line 120 in src/adapt/collect/filter.ts
look at docs/results/PHASE1A_QUALITY.md
delete dist/ and build again
../shared/utils/index.ts is imported twice
read /etc/nginx/nginx.conf
logs are in /var/log/app/error.log
write it to /tmp/out.json
C:\\Program Files\\nodejs is not on the path
D:\\repo\\src\\main.cs line 40
the home page needs a new header
go to the home directory first
users can not be deleted
the /users endpoint returns 500
GET /api/users/42 is slow
add an email column to the table
validate email addresses with a simple regex
email the report every monday
send a mail when the job fails
the phone field should be optional
format phone numbers for the uk
the card component has no shadow
credit card form: add a cvc field
add iban validation with the checksum
the passport module of express is outdated
use passport-local for now
rename getUserAccountSettings to loadSettings
run test_user_login_returns_404_when_missing
class AuthenticationServiceFactory is too big
useEffect runs twice in strict mode
kebab-case-names-for-all-the-files please
SCREAMING_SNAKE_CASE for constants
explain what base64 does
the uuid library is not needed
sha256 is enough here
what is a jwt?
use bearer tokens instead of cookies
set the session cookie to secure
rotate the secrets every month
the secret is stored in vault
store no secrets in the repo
credentials are loaded from the keychain
the client secret should never be logged
write a README for the project
make it shorter
no, use the other file
undo that and try again
thanks, looks good
continue
what changed since yesterday?
add three more tests for the parser
why did you delete the comment?
split the function in two
use tabs, not spaces
please be brief
explain the second part again
does it work on windows?
wait for the ci and tell me
start the dev server
merge main into this branch
squash the last 3 commits
translate the ui to german
der Test ist noch rot
mach das bitte k\u00fcrzer
das Passwortfeld soll gr\u00f6\u00dfer sein
der Code ist zu lang
la prueba falla en la l\u00ednea 12
ajoute un test pour le cas vide
\u30c6\u30b9\u30c8\u3092\u8ffd\u52a0\u3057\u3066
the clave of the song is off by one beat
draw a pie chart of the budget
column B is the sum of C to F
the invoice template needs a logo
round prices to 2 decimals
a price of 19.99 should show as 19.99
99.9% of requests are under 200ms
use the en-US locale
utf-8 without bom
ISO 8601 dates please
12 factor app
top 10 customers by revenue
order 66 is missing in the export
section 4.2.1 is wrong
chapter 12, page 340
ipv4 and ipv6 both
@media print needs a rule
add @types/node as a dev dependency
npm install --save-dev typescript@5
use the @ alias for imports
the user agent string is wrong
user: is a reserved word in postgres
psql -U postgres -h localhost
ssh into the box and restart nginx
git clone the repo again
docker run -p 8080:80 nginx
tar -xzf archive.tar.gz
grep -rn "TODO" src
mysql -u root works without a socket
curl -X POST localhost:3000/api/items
kubectl get pods -n staging
the safe default is false
combine both lists into one`.split("\n");
const all = Object.entries(SETS).flatMap(([set, rows]) => rows.map(([p, s]) => ({ set, p, s })));
if (all.length !== 100 || HARMLESS.length !== 155) throw new Error(`${all.length} secrets, ${HARMLESS.length} harmless`);
const run = (prompts) => {
  const d = new Desk();
  const s = d.session();
  for (const p of prompts) s.prompt(p).answer();
  d.ok("on", "history");
  const got = d.events().filter((r) => r.kind === "prompt.submitted");
  if (got.length !== prompts.length) throw new Error(`${got.length} of ${prompts.length} prompts arrived`);
  return got.map((r) => r.text);
};
const texts = run(all.map(({ p, s }) => p.replace("{}", () => s)));
const through = all.filter(({ s }, i) => texts[i] !== null && texts[i].includes(s));
console.log(`${all.length} secrets: ${through.length} are in the store word for word.`);
for (const set of Object.keys(SETS)) console.log(`  ${through.filter((r) => r.set === set).length} of ${SETS[set].length}  ${set}`);
const after = run(HARMLESS);
const hurt = HARMLESS.filter((t, i) => after[i] !== t);
console.log(`${HARMLESS.length} harmless prompts: ${hurt.length} were changed.`);
if (process.argv.includes("-v")) {
  for (const r of through) console.log(`  THROUGH ${r.p.replace("{}", () => r.s)}`);
  HARMLESS.forEach((t, i) => after[i] !== t && console.log(`  CHANGED ${t}  =>  ${after[i]}`));
}
