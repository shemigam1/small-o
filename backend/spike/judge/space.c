// Space workloads: O(1) vs O(n) heap. Usage: space <mode> <n>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
int main(int argc, char **argv) {
    if (argc < 3) return 2;
    const char *mode = argv[1];
    long n = atol(argv[2]);
    unsigned long acc = 0;
    if (!strcmp(mode, "const")) {            // O(1) heap
        long *buf = malloc(64 * sizeof(long));
        for (long i = 0; i < n; i++) buf[i % 64] += i;
        for (int k = 0; k < 64; k++) acc += buf[k];
        free(buf);
    } else if (!strcmp(mode, "linear")) {    // O(n) heap
        long *buf = malloc(n * sizeof(long));
        for (long i = 0; i < n; i++) buf[i] = i * 3;
        for (long i = 0; i < n; i++) acc += buf[i];
        free(buf);
    } else return 2;
    printf("%lu\n", acc);
    return 0;
}
