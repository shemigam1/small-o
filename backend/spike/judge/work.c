// Workload with selectable complexity class. Prints a checksum so the optimizer
// can't elide the work. Usage: work <mode> <n>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static volatile unsigned long sink;

int main(int argc, char **argv) {
    if (argc < 3) return 2;
    const char *mode = argv[1];
    long n = atol(argv[2]);
    unsigned long acc = 0;

    if (!strcmp(mode, "linear")) {
        for (long i = 0; i < n; i++) acc += (i * 2654435761u) ^ (i >> 3);
    } else if (!strcmp(mode, "nlogn")) {
        for (long i = 1; i <= n; i++) {
            for (long j = i; j >= 1; j >>= 1) acc += j ^ i; // ~log2(i) inner iters
        }
    } else if (!strcmp(mode, "quad")) {
        for (long i = 0; i < n; i++)
            for (long j = 0; j < n; j++) acc += (i ^ j) + (i & j);
    } else {
        return 2;
    }
    sink = acc;
    printf("%lu\n", acc);
    return 0;
}
