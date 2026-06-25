#!/usr/bin/env bash
# Spike (1): interpreted-language time-class via callgrind, and space-class via massif.
set -euo pipefail
apt-get update -qq >/dev/null 2>&1
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq gcc valgrind python3 >/dev/null 2>&1
cd /work
echo "python: $(python3 --version)"; valgrind --version; echo

# determinism knobs for interpreted runtimes
export PYTHONHASHSEED=0

irpy() { valgrind --tool=callgrind --callgrind-out-file=cg.out --quiet python3 work.py "$1" "$2" >/dev/null 2>&1; grep '^summary:' cg.out | awk '{print $2}'; }

echo "=== PYTHON determinism (callgrind Ir, same input twice) ==="
for mode in linear quad; do
  a=$(irpy "$mode" 200); b=$(irpy "$mode" 200)
  printf "  %-6s n=200  run1=%-14s run2=%-14s -> %s\n" "$mode" "$a" "$b" "$([ "$a" = "$b" ] && echo IDENTICAL || echo DIFFERENT)"
done

echo
echo "=== PYTHON time-class growth (baseline-subtracted) ==="
base=$(irpy linear 0); echo "  interpreter baseline Ir = $base"
for mode in linear nlogn; do
  printf "  %-6s:" "$mode"; prev=""
  for n in 2000 4000 8000 16000; do
    c=$(( $(irpy "$mode" "$n") - base )); r=""
    [ -n "$prev" ] && r=$(awk -v a="$c" -v b="$prev" 'BEGIN{printf "x%.3f", a/b}')
    printf "  n=%-6d Ir'=%-12s %s" "$n" "$c" "$r"; prev="$c"
  done; echo
done
printf "  quad  :"; prev=""
for n in 200 400 800; do
  c=$(( $(irpy quad "$n") - base )); r=""
  [ -n "$prev" ] && r=$(awk -v a="$c" -v b="$prev" 'BEGIN{printf "x%.3f", a/b}')
  printf "  n=%-5d Ir'=%-12s %s" "$n" "$c" "$r"; prev="$c"
done; echo
echo "  (O(n)->x2.0, O(n log n)->x2.0+, O(n^2)->x4.0 per doubling)"

echo
echo "=== MASSIF space-class (peak heap, C) ==="
gcc -O2 -o space space.c
peak() { # mode n -> peak heap bytes (deterministic)
  valgrind --tool=massif --massif-out-file=ms.out --quiet ./space "$1" "$2" >/dev/null 2>&1
  grep '^mem_heap_B=' ms.out | awk -F= '{print $2}' | sort -n | tail -1
}
for mode in const linear; do
  printf "  %-6s:" "$mode"; prev=""
  for n in 100000 200000 400000 800000; do
    p=$(peak "$mode" "$n"); r=""
    [ -n "$prev" ] && r=$(awk -v a="$p" -v b="$prev" 'BEGIN{printf "x%.2f", a/b}')
    printf "  n=%-7d peak=%-10s %s" "$n" "$p" "$r"; prev="$p"
  done; echo
done
echo "  determinism: $([ "$(peak linear 200000)" = "$(peak linear 200000)" ] && echo IDENTICAL || echo DIFFERENT)"
echo "  (O(1) space -> flat; O(n) space -> x2.0 per doubling)"
