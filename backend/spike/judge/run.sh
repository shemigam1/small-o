#!/usr/bin/env bash
# Runs inside an arm64 Linux container. Validates:
#   1) native arch (no emulation)
#   2) cgroup v2 CPU accounting available for timing-based measurement
#   3) callgrind instruction counts: deterministic + clean growth (the key test)
set -euo pipefail

echo "=== arch / emulation check ==="
uname -m
echo "qemu present (would indicate emulation): $(ls /proc/sys/fs/binfmt_misc/ 2>/dev/null | grep -i qemu || echo none)"

echo "=== cgroup version ==="
[ -f /sys/fs/cgroup/cgroup.controllers ] && echo "cgroup v2 (usage_usec accounting available)" || echo "cgroup v1"

echo "=== installing toolchain (one-time) ==="
apt-get update -qq >/dev/null 2>&1
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq gcc valgrind >/dev/null 2>&1
gcc --version | head -1
valgrind --version

cd /work
gcc -O2 -o work work.c

# extract total instruction reads (Ir) from a callgrind run
ir() { # mode n -> prints Ir
  valgrind --tool=callgrind --callgrind-out-file=cg.out --quiet ./work "$1" "$2" >/dev/null 2>&1
  grep '^summary:' cg.out | awk '{print $2}'
}

echo
echo "=== determinism: same input twice, compare instruction counts ==="
for mode in linear nlogn quad; do
  a=$(ir "$mode" 2000)
  b=$(ir "$mode" 2000)
  same=$([ "$a" = "$b" ] && echo IDENTICAL || echo DIFFERENT)
  printf "  %-6s n=2000  run1=%-12s run2=%-12s  -> %s\n" "$mode" "$a" "$b" "$same"
done

echo
echo "=== growth: Ir vs n (feeds the curve-fit / 2-bucket classifier) ==="
for mode in linear nlogn quad; do
  printf "  %-6s:" "$mode"
  prev=""; prevn=""
  for n in 1000 2000 4000 8000; do
    c=$(ir "$mode" "$n")
    ratio=""
    [ -n "$prev" ] && ratio=$(awk -v a="$c" -v b="$prev" 'BEGIN{printf "x%.2f", a/b}')
    printf "  n=%-5d Ir=%-12s %s" "$n" "$c" "$ratio"
    prev="$c"; prevn="$n"
  done
  echo
done
echo
echo "(expected per doubling: linear ~x2.0, nlogn ~x2.1-2.2, quad ~x4.0)"
