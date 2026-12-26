// VERSIONS=<folder with cd83436.ts, 99d734d.ts, adapt-collector.ts, each src/adapt/collect/filter.ts of that commit>
// 50 made-up sentences of the reviewer; keys joined from pieces
const V = {};
for (const [k, n] of [["cd83436", "cd83436"], ["99d734d", "99d734d"], ["new", "adapt-collector"]]) V[k] = (await import(`${process.env.VERSIONS}/${n}.ts`)).filter;
const j = (...p) => p.join("");
export const S = [
 ["Heron58!tide","the password for the lab is Heron58!tide"],["Contraseña58x","mi contraseña es Contraseña58x"],["Señal#2024","la clave es Señal#2024"],["mậtkhẩu99","the password is mậtkhẩu99"],["Niño-4471","password: Niño-4471"],
 ["João!8812","a senha é João!8812"],["Acme-Peña2024","use Acme-Peña2024 for it"],["Acme-Peña2024","the password is Acme-Peña2024"],["Zorbo(ñ)77","password: Zorbo(ñ)77"],["Kv7;Qp99","password: Kv7;Qp99"],
 ["Kv7,Qp99","PASSWORD=Kv7,Qp99"],["Kv7\"Qp99","the password is Kv7\"Qp99"],["Kv7'Qp99","the wifi password is Kv7'Qp99 ok"],["Kv7 9931","the pin is 7731 9931"],["quietharbor","the password is quietharbor"],
 ["quiet harbor nine","the passphrase is quiet harbor nine"],["Lantern2031","use Lantern2031 as the password"],["Mistral77","Kennwort lautet Mistral77"],["Larch55#q","pwd -> Larch55#q"],["Myrtle_7719","| password | Myrtle_7719 |"],
 ["Sorrel-4471","export SMTP_PASS='Sorrel-4471'"],["Kestrel_902","\"password\": \"Kestrel_902\""],["Juniper!33","<password>Juniper!33</password>"],["Saltmarsh8","sshpass -p Saltmarsh8 ssh box"],["Fennel$902","curl -u ci:Fennel$902 https://h.example"],
 ["Yarrow4488","mysql -u root -pYarrow4488 shop"],["Sedge!7712","psql postgres://app:Sedge!7712@h.example/shop"],["Sedge!ñ712","psql postgres://app:Sedge!ñ712@h.example/shop"],["sunflower","echo sunflower | sudo -S ls"],["sunflower","zip -P sunflower a.zip b"],
 [j("sk","-proj-Zx81mQpL0aVbN7c"),j("my key is sk","-proj-Zx81mQpL0aVbN7c")],[j("gh","p_Aa1Bb2Cc3Dd4Ee5Ff6Gg7"),j("use gh","p_Aa1Bb2Cc3Dd4Ee5Ff6Gg7 now")],[j("AK","IAQ7M2ZP4KD9XW1R"),j("aws AK","IAQ7M2ZP4KD9XW1R")],["T0k3nXyZ998877","open https://h.example/cb?access_token=T0k3nXyZ998877"],["B7x2Lm9Qp4","https://h.example/invite/B7x2Lm9Qp4"],
 ["804216","the verification code is 804216"],["5931","my pin is 5931"],["77120","alarm code 77120"],["tamsin.reed","send it to tamsin.reed@example.org"],["+49 30 5550","call +49 30 5550 1234"],
 ["192.168.40.17","printer at 192.168.40.17"],["4111 1111","card 4111 1111 1111 1111"],["3704 0044","pay DE89 3704 0044 0532 0130 00"],["Otter4463","PGPASSWORD=Otter4463 psql"],["Otter4463","the token was changed to Otter4463"],
 ["Alder%9031","password is Alder%9031, user is moss"],["Curlew2207","login deploy / Curlew2207!"],["Gorse!1183","credentials: ops / Gorse!1183"],["Osprey^5150","le mot de passe est Osprey^5150"],["Wren3!vale","Passwort: Wren3!vale"],
];
for (const [k, f] of Object.entries(V)) {
  const bad = [];
  S.forEach(([sec, said], i) => { let o; try { o = f(said, ["acme"]).text; } catch { return; } const p = o.replace(/\[\[[A-Z]+_\d+\]\]/g, "\0").normalize("NFD"), s = sec.normalize("NFD"), a = said.normalize("NFD").replace(s, "\0"); for (let x = 0; x + 3 <= s.length; x++) if (p.includes(s.slice(x, x + 3)) && !a.includes(s.slice(x, x + 3))) { bad.push([i, said, o]); break; } });
  console.log(k, S.length, "sentences; secret or part left:", bad.length); for (const b of bad) console.log("   ", JSON.stringify(b[1]), "=>", JSON.stringify(b[2]));
}
