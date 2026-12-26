// VERSIONS=<folder with cd83436.ts, 99d734d.ts, adapt-collector.ts, each src/adapt/collect/filter.ts of that commit>
// three versions of the filter side by side; all made up, keys joined from pieces
const dir = process.env.VERSIONS;
const F = {};
for (const n of ["cd83436", "99d734d", "adapt-collector"]) F[n === "adapt-collector" ? "new" : n] = (await import(`${dir}/${n}.ts`)).filter;
const NAMES = ["acme", "zorbo"];
let s = Number(process.argv[2] ?? 1);
const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const sk = "sk" + "-qbvnmrtkwplz", gh = "gh" + "p_Zz9Yy8Xx7Ww6Vv5Uu4Tt3", aws = "AK" + "IAQWERTYUIOPAS", jwt = "eyJ" + "xbGciOiJIUzI1NiJ9." + "eyJzdWIiOiIxIn0".repeat(10);
const PIECES = ["Acme", "zorbo", sk, gh, aws, "sig=qq81kdmm", "?auth=Vb72nq", "moss@pond.example", "+4930555077", "10.11.12.13", "~/drafts", "/home/moss/y", "5500005555555559", "Heron5120", "Qx7", "3391", "Jk!m", "walrus", "Peña", "São", "mật", "nữa", "Õsel", "Ḏar", "x̅y", "col·la", "oʼneil", "a˗b", "Жук7", "Ωmega", "naïve", "Zoë", "ß9", "İz", "ｗide", "🦊", "가나다", "密7x", "ไก่9", "D:\\Data\\moss", "s3://bkt/k9", "ftp://u:wq8z@h", "DE89370400440532013000", "born", "token"];
const JOINS = ["", "", "", "!", "#", "-", "_", ".", "@", "=", ":", "/", "?", "&", ",", ";", "$", "%", "'", "\"", "(", ")", "~", "^", "*", "+", "|", "<", ">", "`", "\\", " ", "{", "}", "[", "]"];
const PLACES = ["the password is {}", "password: {}", "the password is now {} ok", "PASSWORD={}", "pw {} for the vault", "use {} as the password", "api key: {}", "the secret is {}, thanks", "mot de passe : {}", "la contraseña es {}", "Kennwort: {}",
  "mysql -u root -p{} shop", "curl -u ci:{} localhost", "sshpass -p {} ssh box", "zip -P {} a.zip b", "redis-cli -a {} ping", "echo {} | sudo -S ls", "<password>{}</password>", "| password | {} |", "password -> {}",
  "login deploy / {}", "the pin is {}", "the backup codes are {}", "{}", "please try {} again", "I pasted {} into the box", "key {} fails", "open https://h.example/reset/{} now",
  `curl -H "Authorization: Bearer ${jwt}" -u ci:{} https://h.example`, `mysql -h h --ssl-ca=/home/moss/very/long/folder/name/for/the/certificates/of/the/server/ca.pem -p{} shop`,
  `sshpass -i ${jwt} -p {} ssh box`, "password for /home/moss/My Very Big Folder/sub/x is {}", "the token for moss@pond.example on 10.11.12.13 is {}", "PGPASSWORD={} psql -h db", "git clone https://moss:{}@h.example/r.git"];
export const made = () => {
  let secret = pick(PIECES);
  for (let m = Math.floor(rnd() * 4); m > 0; m--) secret += pick(JOINS) + pick(PIECES);
  const place = pick(PLACES);
  return { said: place.replace("{}", () => secret), secret, place, around: place.replace("{}", "\0") };
};
const LAB = /\[\[[A-Z]+_\d+\]\]/g;
const N = (t) => t.normalize("NFD");
const run = (f, said) => { try { return f(said, NAMES).text; } catch (e) { return null; } };
const left = (out, m) => {
  if (out === null) return new Set();
  const plain = N(out.replace(LAB, "\0")), sec = N(m.secret), around = N(m.around), r = new Set();
  for (let i = 0; i + 3 <= sec.length; i++) { const p = sec.slice(i, i + 3); if (!around.includes(p) && plain.includes(p)) r.add(i); }
  return r;
};
const count = Number(process.argv[3] ?? 4000);
const tally = { total: 0, labelledPartial: {}, refused: {}, worse: { cd83436: 0, "99d734d": 0 } };
const ex = { partial: [], cd83436: [], "99d734d": [] };
for (let i = 0; i < count; i++) {
  const m = made();
  if (m.said.length > 4000) continue;
  tally.total++;
  const out = {}, l = {};
  for (const [k, f] of Object.entries(F)) {
    out[k] = run(f, m.said); l[k] = left(out[k], m);
    if (out[k] === null) tally.refused[k] = (tally.refused[k] ?? 0) + 1;
    else if (out[k].search(LAB) >= 0 && l[k].size > 0) tally.labelledPartial[k] = (tally.labelledPartial[k] ?? 0) + 1;
  }
  if (out.new !== null && out.new.search(LAB) >= 0 && l.new.size > 0) ex.partial.push({ m, out: out.new });
  for (const k of ["cd83436", "99d734d"]) if (out[k] !== null && out.new !== null && [...l.new].some((x) => !l[k].has(x))) { tally.worse[k]++; ex[k].push({ m, out: out.new, then: out[k] }); }
}
console.log(JSON.stringify(tally));
const short = (t) => t.replaceAll(jwt, "<JWT>");
for (const [k, list] of Object.entries(ex)) {
  const byPlace = new Map();
  for (const e of list) { const g = byPlace.get(e.m.place); if (!g || e.m.said.length < g.m.said.length) byPlace.set(e.m.place, e); }
  console.log(`== ${k}: ${list.length} in ${byPlace.size} places`);
  for (const e of [...byPlace.values()].slice(0, 40)) console.log(short(JSON.stringify(e.m.said)), "=>", short(JSON.stringify(e.out)), e.then === undefined ? "" : "| then " + short(JSON.stringify(e.then)));
}
