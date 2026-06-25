# The complexity-measurement sandbox image. Correctness runs use the lean
# per-language images (python:3.12-slim, gcc:13, node:24-slim); the complexity
# pass needs valgrind (callgrind for instruction counts, massif for peak heap),
# so it runs in this image. Built on the HOST and referenced by name
# `smallo-judge` — the worker spawns it via the host Docker daemon (DooD).
#
# Build:  docker build -t smallo-judge backend/judge-image
FROM ubuntu:24.04
RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      python3 gcc g++ valgrind ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /sandbox
