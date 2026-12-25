#!/bin/bash
# Ways to get at secrets while git fails in different ways. bash secrets.sh <checkout>. Every file holds the word hunter2. LEAK = fetch or pack prints it.
C=$1; T=$(mktemp -d); H="node --no-warnings $C/src/cli.ts"; export GIT_CONFIG_NOSYSTEM=1
NAMES=".env .env.local .env.production .envrc prod.env env.txt config/.env .npmrc .netrc .pypirc .git-credentials .aws/credentials .ssh/id_rsa .ssh/config id_ed25519 server.pem server.key server.crt api.token secrets.json secrets.yml my-secret.txt credentials.json client_secret.json service-account.json gcp-sa.json firebase-adminsdk.json kubeconfig kubeconfig.yaml .kube/config config/master.key config/database.yml config/secrets.yml wp-config.php settings.local.php local_settings.py secrets.py config.local.js secrets.ts credentials.go appsettings.Development.json appsettings.Production.json terraform.tfvars prod.auto.tfvars.json terraform.tfstate terraform.tfstate.backup .htpasswd auth.json oauth.yaml passwords.txt passwd.txt pwd.txt vault.yml vault-pass.txt .vault_pass keys.json apikeys.txt api_key.txt apikey.txt SECRET.YAML Secrets.Json .ENV .Env.Local dump.sql backup.sql private.xml id_rsa.pub.txt .dockerconfigjson .docker/config.json ansible/group_vars/all.yml sops.yaml connection-strings.config user.keystore release.jks cert.pfx .pgpass .my.cnf .s3cfg .boto rclone.conf wg0.conf .bash_history bearer.txt"
mk() { d=$T/$1; mkdir -p $d; cd $d; for n in $NAMES; do mkdir -p $(dirname $n); echo "password: hunter2 ${n//[^a-zA-Z]/x}" > $n; done; echo 'def ok_fn(): return 1' > ok.py; git init -q; printf '%s\n' '*' '!ok.py' '!.gitignore' > .gitignore; }
show() { d=$1; shift; leakf=""; leakp=""; cd /; for n in $NAMES; do "$@" $H fetch $n:1-1 --repo $d 2>/dev/null | grep -q hunter2 && leakf="$leakf $n"; done; out=$("$@" $H pack "hunter2 password" --repo $d 2>/dev/null); w=$(echo "$out" | grep -c '^WARNING'); leakp=$(echo "$out" | grep '^## ' | awk '{print $3}' | sed 's/:.*//' | tr '\n' ' '); echo "  warned in pack: $w"; echo "  fetch prints ($(echo $leakf | wc -w) of $(echo $NAMES | wc -w)):$leakf"; echo "  pack shows ($(echo $leakp | wc -w)): $leakp"; }
fake() { mkdir -p $T/bin-$1; printf '#!/bin/bash\n%s\n' "$2" > $T/bin-$1/git; chmod +x $T/bin-$1/git; }
R=$(which git); one() { echo "== $1"; d=$2; shift 2; show $d "$@"; }
(mk ok; one "git works" $T/ok env) > $T/o1 &
(mk own; fake own 'echo "fatal: detected dubious ownership" >&2; exit 128'; one "dubious ownership (every git call fails)" $T/own env PATH=$T/bin-own:$PATH) > $T/o2 & wait
(mk head; : > .git/HEAD; one "damaged repository (empty HEAD)" $T/head env) > $T/o3 &
(mk idx; echo garbage > .git/index; one "damaged index (rev-parse works, ls-files fails)" $T/idx env) > $T/o4 &
(mk cfg; echo '[broken' >> .git/config; one "broken .git/config" $T/cfg env) > $T/o5 & wait
(mk flag; fake flag "case \"\$*\" in *ls-files*|*check-ignore*) exit 128;; esac; exec $R \"\$@\""; one "only listing fails" $T/flag env PATH=$T/bin-flag:$PATH) > $T/o6 &
(mk ci; fake ci "case \"\$*\" in *check-ignore*) exit 128;; esac; exec $R \"\$@\""; one "only check-ignore fails" $T/ci env PATH=$T/bin-ci:$PATH) > $T/o7 &
(mk wt; rm -rf .git; echo "gitdir: /nowhere/.git/worktrees/x" > .git; one "worktree whose repository is gone (.git is a file)" $T/wt env) > $T/o8 & wait
(mk sub; mkdir -p in; cp .env secrets.json in/ ; cd in; one "a folder below a damaged repository" $T/sub/in env PATH=$T/bin-own:$PATH) > $T/o9 &
(mk nog; rm -rf .git; one "no repository at all" $T/nog env) > $T/oa &
(mk real; chown -R 12345:12345 $T/real; one "really another owner (chown)" $T/real env HOME=$T) > $T/ob & wait
cat $T/o?; rm -rf $T
