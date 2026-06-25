import sys
mode, n = sys.argv[1], int(sys.argv[2])
acc = 0
if mode == "linear":
    for i in range(n):
        acc += (i * 2654435761) ^ (i >> 3)
elif mode == "nlogn":
    for i in range(1, n + 1):
        j = i
        while j >= 1:
            acc += j ^ i
            j >>= 1
elif mode == "quad":
    for i in range(n):
        for j in range(n):
            acc += (i ^ j) + (i & j)
print(acc)
