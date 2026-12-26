#!/bin/sh
# after each repeat: read the records again, look for personal details and sign-in values, commit, push
set -e
cd "$(dirname "$0")"; python3 run.py recount; cd ../..
if grep -rnIlE '[A-Za-z0-9._%+-]+@(gmail|outlook|hotmail)|sk-ant-[a-z]|session_id|"cse_' docs/effort-test docs/results/EFFORT_TEST*.md; then echo "personal or sign-in values found: not saved"; exit 1; fi
git add docs/effort-test bench/effort
git commit -q -m "Effort test: $1

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
git push -q origin test/effort; git log --oneline -1
