#!/usr/bin/env bash
# Focused: does O(n) vs O(n log n) separate once fixed startup overhead is
# subtracted? Deterministic counts make baseline subtraction exact.
set -euo pipefail
apt-get update -qq >/dev/null 2>&1
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq gcc valgrind >/dev/null 2>&1
cd /work
gcc -O2 -o work work.c

ir() { valgrind --tool=callgrind --callgrind-out-file=cg.out --quiet ./work "$1" "$2" >/dev/null 2>&1; grep '^summary:' cg.out | awk '{print $2}'; }

# Measure fixed baseline once (n=0 => loops don't execute) and subtract it.
base=$(ir linear 0)
echo "fixed startup/libc baseline Ir = $base  (subtracted below)"
echo
for mode in linear nlogn; do
  printf "%-6s (baseline-subtracted Ir, ratio per doubling):\n  " "$mode"
  prev=""
  for n in 50000 100000 200000 400000; do
    raw=$(ir "$mode" "$n"); c=$((raw - base))
    r=""; [ -n "$prev" ] && r=$(awk -v a="$c" -v b="$prev" 'BEGIN{printf "x%.3f", a/b}')
    printf "n=%-7d Ir'=%-12s %s   " "$n" "$c" "$r"; prev="$c"
  done; echo; echo
done
echo "O(n) should hold ~x2.000; O(n log n) should creep above 2 (x2.0+log term)."
