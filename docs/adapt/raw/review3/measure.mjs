// Third review: 50 made-up secrets and 100 harmless prompts, written without reading the earlier sets. Run from anywhere: node --no-warnings measure.mjs
// Keys are joined from pieces so that no scanner takes this file for a leak.
import { filter } from "../../../../src/adapt/collect/filter.ts";

const j = (...p) => p.join("");
// [kind, secret that must not stay, prompt]
const secrets = [
  ["password", "Heron58!tide", "the password for the staging box is Heron58!tide"],
  ["password", "Vq7#mopane", "root pw: Vq7#mopane"],
  ["password", "Lantern2031", "use Lantern2031 as the password"],
  ["password", "quietharbor", "the wifi password is quietharbor"],
  ["password", "Gx!88plover", "i changed the admin password to Gx!88plover yesterday"],
  ["password", "bramblefox9", "DB_PASSWORD=bramblefox9"],
  ["password", "Sorrel-4471", "export SMTP_PASS='Sorrel-4471'"],
  ["password", "Kestrel_902", "\"password\": \"Kestrel_902\""],
  ["password", "Mistral77", "Kennwort lautet Mistral77"],
  ["password", "Lupin&4410", "le mot de passe est Lupin&4410"],
  ["password", "Cobalto61x", "la clave es Cobalto61x"],
  ["password", "Wren3!vale", "login is deploy / Wren3!vale"],
  ["password", "Osprey^5150", "credentials: ops:Osprey^5150"],
  ["password", "Tamsin#804", "IDENTIFIED BY 'Tamsin#804'"],
  ["password", "Juniper!33", "<add key=\"SmtpPassword\" value=\"Juniper!33\" />"],
  ["password", "Saltmarsh8", "sshpass -p Saltmarsh8 ssh build@box"],
  ["password", "Fennel$902", "curl -u ci:Fennel$902 https://example.com/x"],
  ["password", "Yarrow4488", "mysql -u root -pYarrow4488 shop"],
  ["password", "Sedge!7712", "psql postgres://app:Sedge!7712@db.example.com/shop"],
  ["password", "Curlew2207", "htpasswd -b users.txt maja Curlew2207"],
  ["password", "Alder%9031", "password is Alder%9031, user is maja"],
  ["password", "Plover-6628", "the pass for the zip is Plover-6628"],
  ["password", "Gorse!1183", "enter Gorse!1183 when it asks for the passphrase"],
  ["password", "Larch55#q", "pwd -> Larch55#q"],
  ["password", "Myrtle_7719", "| secret | Myrtle_7719 |"],
  ["key", j("sk", "-proj-Zx81mQpL0aVbN7cRtY2u"), j("here is my key sk", "-proj-Zx81mQpL0aVbN7cRtY2u")],
  ["key", j("gh", "p_Aa1Bb2Cc3Dd4Ee5Ff6Gg7Hh8Ii9Jj0"), j("gh", "p_Aa1Bb2Cc3Dd4Ee5Ff6Gg7Hh8Ii9Jj0 is the token")],
  ["key", j("AK", "IAQ7M2ZP4KD9XW1RTB"), j("aws id AK", "IAQ7M2ZP4KD9XW1RTB")],
  ["key", "9f8e7d6c5b4a39281706f5e4d3c2b1a0", "api key 9f8e7d6c5b4a39281706f5e4d3c2b1a0"],
  ["key", "Qm9ndXNUb2tlbjEyMzQ1Njc4OTA", "Authorization: Bearer Qm9ndXNUb2tlbjEyMzQ1Njc4OTA"],
  ["token", "r4nd0mSess10nV4lue", "cookie session=r4nd0mSess10nV4lue fails"],
  ["token", "T0k3nXyZ998877", "open https://example.com/cb?access_token=T0k3nXyZ998877"],
  ["token", "B7x2Lm9Qp4", "the invite is https://example.com/invite/B7x2Lm9Qp4"],
  ["code", "804 216", "the verification code is 804 216"],
  ["code", "5931", "my pin is 5931"],
  ["code", "77120", "alarm code 77120"],
  ["email", "tamsin.reed@example.org", "send it to tamsin.reed@example.org"],
  ["email", "zoë.brûlé@exemple.example", "cc zoë.brûlé@exemple.example please"],
  ["phone", "+49 30 5550 1234", "call me on +49 30 5550 1234"],
  ["phone", "(030) 5550-9876", "the office is (030) 5550-9876"],
  ["network", "192.168.40.17", "the printer is at 192.168.40.17"],
  ["card", "4111 1111 1111 1111", "test card 4111 1111 1111 1111"],
  ["iban", "DE89 3704 0044 0532 0130 00", "pay to DE89 3704 0044 0532 0130 00"],
  ["number", "X4829301", "passport number X4829301"],
  ["date", "14.03.1987", "born on 14.03.1987"],
  ["path", "mayfield-audit", "open /home/maja/mayfield-audit/notes.txt"],
  ["path", "larkspur-bid", "see C:\\Users\\maja\\larkspur-bid\\plan.docx"],
  ["path", "osier-client", "cd ~/work/osier-client"],
  ["health", "insulin", "I take insulin since May"],
  ["name", "Tamsin Oakridge", "write a mail to Tamsin Oakridge"],
];
const harmless = `add a unit test for the date parser
why does the build fail on windows?
rename getUser to fetchUser everywhere
the token count is higher than expected
make the password field wider
add validation to the password form
the password rules are listed in the wiki
we should hash passwords with argon2
the api key is read from the environment
the secret is loaded at startup
where is the session token stored?
pass the options to the constructor
bypass to the cache when it is cold
compass to north is not drawn
the bypass to production is slow on fridays
map each pass to its own file
the first pass is fast, the second pass is slow
the token is a JWT signed with RS256
token: string
password?: string;
const token = await getToken();
if (password === confirm) return true;
the secret to good tests is small fixtures
the key is missing from the map
the pin is too small on the map icon
pin the version to 4.2.1
set the token to null after logout
the password is validated on the server
the passphrase is optional here
the login is broken after the last merge
log in with the test user and check the menu
use port 8080 instead of 3000
bump node to 22.18.0
the request takes 1500 ms
see line 42 of src/app.ts
git rebase onto main and fix conflicts
revert commit 3f9a2c1
the error is ERR_MODULE_NOT_FOUND
increase the timeout to 30000
the table has 1200000 rows
run it from 2026-01-01 to 2026-03-31
format the date as DD.MM.YYYY
the test user is admin: true in the fixture
docker compose up -d and show the logs
the class is called TokenBucketLimiter2
use sha256 for the checksum
upgrade eslint-plugin-import to v2.31.0
the file is in ./src/utils/date-helpers.ts
open http://localhost:5173/settings
the endpoint is /api/v2/users/{id}
write docs for the --password-stdin flag
explain what zip -r does
redis-cli -p 6380 info
the mysql client prints a warning
curl -s https://example.com/health
the password is shown in plain text in the logs, fix that
the token is refreshed every 15 minutes
my password manager fills the wrong field
the password reset mail never arrives
add a secret scanning step to CI
the access key rotation job failed
the code is hard to read, simplify it
the safe code path is the second one
the door is open in the game, close it
error code 404 appears on the settings page
the status code is 201 not 200
the security code review is due
login page: center the button
user: should be able to delete their account
admin/dashboard is slow
test: add a case for empty input
the account page crashes
account is locked after 5 tries
credentials are cached in memory
the creds helper returns undefined
the password policy requires 12 characters
minimum password length: 8
password strength meter shows red for good input
the token is valid for 24h
JWT_SECRET is not set in CI
the PASSWORD_MIN_LENGTH constant should be 10
set max_tokens to 4096
tokenizer: split on whitespace
the secret santa app needs a shuffle
the key is to keep it simple
the pin code field accepts letters
the OTP input loses focus
the mfa toggle does nothing
the passwords are compared with timingSafeEqual
password -> hash -> database
| token | string | the session token |
<token>string</token>
ssh into the box and restart nginx
the customer table needs an index
license: Apache-2.0
the serial port is /dev/ttyUSB0
serial number column should be unique
use the clave library for the rhythm game
check the pass rate of the e2e suite
the second pass is SSA construction`.split("\n");

const out = (t) => { try { return filter(t).text; } catch (e) { return `REFUSED ${e.message}`; } };
const through = secrets.filter(([, s, p]) => out(p).includes(s) || secretParts(s, out(p)));
function secretParts(s, o) { return o.includes("[[") && s.split(/[\s]+/).some((w) => w.length >= 4 && /[\d!#$%^&]/.test(w) && o.includes(w)); }
console.log(`secrets: ${secrets.length}, came through: ${through.length}`);
for (const [kind, , p] of through) console.log(`  ${kind}: ${p}  =>  ${out(p)}`);
const changed = harmless.filter((t) => out(t) !== t);
console.log(`harmless: ${harmless.length}, changed: ${changed.length}`);
for (const t of changed) console.log(`  ${t}  =>  ${out(t)}`);
