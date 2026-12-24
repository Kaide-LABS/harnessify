#!/bin/sh
# Throw-away check for docs/ADAPT_SAFETY_DESIGN.md (Part A).
# Scans every folder under skill-samples/ with SkillSpector, static checks only.
# It never executes a sample, makes no AI call (--no-llm), and runs with an empty
# environment (no credentials, no proxy), so the scanner has no network either.
#
# Usage: run-skill-scans.sh /path/to/skillspector /path/to/empty-output-dir
set -u
BIN="$1"; OUT="$2"
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$OUT/home"
for d in "$HERE"/skill-samples/*/; do
  n=$(basename "$d")
  start=$(date +%s.%N)
  env -i PATH=/usr/bin:/bin HOME="$OUT/home" "$BIN" scan --no-llm --format json -- "$d" > "$OUT/$n.json" 2> "$OUT/$n.err"
  code=$?
  end=$(date +%s.%N)
  printf '%s exit=%s seconds=%.1f\n' "$n" "$code" "$(echo "$end - $start" | bc)"
done
python3 -I "$HERE/summarise_scans.py" "$OUT"
