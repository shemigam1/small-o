# syntax=docker/dockerfile:1

# ── build (Monaco is staged into public/ by the prebuild step) ──────────────
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# skip lifecycle scripts here (postinstall stages Monaco, but scripts/ isn't
# copied yet); the prebuild step below stages Monaco anyway.
RUN npm ci --ignore-scripts
COPY . .
# The browser talks only to this frontend origin; Next proxies /api to the API.
# Baked here because rewrites resolve at build. In compose the API is at api:8080.
ARG API_PROXY_TARGET=http://api:8080
ENV API_PROXY_TARGET=$API_PROXY_TARGET
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ── runtime ─────────────────────────────────────────────────────────────────
FROM node:24-slim AS run
WORKDIR /app
ENV NODE_ENV=production
ENV API_PROXY_TARGET=http://api:8080
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/next.config.ts ./next.config.ts
EXPOSE 3000
CMD ["npm", "run", "start"]
