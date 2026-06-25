# syntax=docker/dockerfile:1
#
# The Go binaries are cross-compiled on the host (make backend-bin) into
# build-out/ and copied in here. We deliberately do NOT build Go inside a
# multi-stage image: this machine's Docker has a corrupted COPY --from cache
# that serves stale build-stage binaries. A plain context COPY reads the fresh
# host-built binaries reliably.
FROM debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates \
 && rm -rf /var/lib/apt/lists/*
# docker CLI for the worker (Docker-out-of-Docker: spawns sandbox containers on
# the host daemon via the mounted socket).
COPY --from=docker:cli /usr/local/bin/docker /usr/local/bin/docker
COPY build-out/api /usr/local/bin/api
COPY build-out/worker /usr/local/bin/worker
COPY build-out/migrate /usr/local/bin/migrate
WORKDIR /app
# default; compose overrides per service (api | worker | migrate)
CMD ["api"]
