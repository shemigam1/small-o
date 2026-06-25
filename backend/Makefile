DB_URL ?= postgres://smallo:smallo@localhost:5433/smallo?sslmode=disable
# LAN IP the frontend/participants use to reach the API (macOS en0).
HOST_IP := $(shell ipconfig getifaddr en0 2>/dev/null || echo 127.0.0.1)
COMPOSE := docker compose -f ../docker-compose.yml

.PHONY: infra-up infra-down migrate-up migrate-down sqlc build run-api run-worker tidy ip up down

# ── host-dev: just the infra; run api/worker/frontend on the host ───────────
infra-up: ## start postgres + redis only (host-dev)
	$(COMPOSE) up -d postgres redis

infra-down:
	$(COMPOSE) down

# ── full stack in containers (one command) ──────────────────────────────────
# Go binaries are cross-compiled on the host (Docker's multi-stage COPY proved
# unreliable on the dev Mac), then copied into the image. BIN_ARCH defaults to
# the host's arch, so `make up` works unchanged on an arm64 Mac or amd64 Linux.
BIN_ARCH ?= $(shell go env GOARCH)

setup: ## one-time host bootstrap: pull language images + build the judge image
	docker pull python:3.12-slim gcc:13 node:24-slim
	docker build -t smallo-judge judge-image

backend-bin: ## cross-compile api/worker/migrate for the container
	CGO_ENABLED=0 GOOS=linux GOARCH=$(BIN_ARCH) go build -trimpath -o build-out/api ./cmd/api
	CGO_ENABLED=0 GOOS=linux GOARCH=$(BIN_ARCH) go build -trimpath -o build-out/worker ./cmd/worker
	CGO_ENABLED=0 GOOS=linux GOARCH=$(BIN_ARCH) go build -trimpath -o build-out/migrate ./cmd/migrate

up: backend-bin ## build binaries + run the entire stack in docker
	$(COMPOSE) up --build -d

down: ## stop the full stack
	$(COMPOSE) down

migrate-up: ## apply migrations
	goose -dir sql/schema postgres "$(DB_URL)" up

migrate-down:
	goose -dir sql/schema postgres "$(DB_URL)" down

sqlc: ## regenerate the store from SQL
	sqlc generate

tidy:
	go mod tidy

build:
	go build ./...

run-api: ## run the API bound to all interfaces (LAN)
	go run ./cmd/api

run-worker: ## run the grading worker
	go run ./cmd/worker

ip: ## print the URL participants should open
	@echo "Participants open:  http://$(HOST_IP):3000"
