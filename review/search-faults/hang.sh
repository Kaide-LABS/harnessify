#!/bin/bash
# A file of 121 bytes stops hfy: every index, update and pack. bash hang.sh <checkout>
D=$(mktemp -d); echo 'def ok(): return 1' > $D/ok.py; node -e 'process.stdout.write("`${".repeat(40)+"\n")' > $D/note.js
timeout 20 node --no-warnings $1/src/cli.ts index --repo $D; echo "exit $? (124: stopped after 20 s)"
