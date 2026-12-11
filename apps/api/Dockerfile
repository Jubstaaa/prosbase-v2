# hadolint ignore=DL3057
FROM oven/bun:1.4.4@sha256:1d22548f177f4ff38e0c15baa3c2c46c6c2060ba2d1bc573bb4720b407548f1d AS manifests
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/api/package.json ./apps/api/
COPY apps/desktop/package.json ./apps/desktop/
COPY apps/web/package.json ./apps/web/
COPY apps/worker/package.json ./apps/worker/
COPY packages/db/package.json ./packages/db/
COPY packages/lolesports/package.json ./packages/lolesports/
COPY packages/match-db/package.json ./packages/match-db/
COPY packages/riot-api/package.json ./packages/riot-api/
COPY packages/shared/package.json ./packages/shared/

# hadolint ignore=DL3057
FROM manifests AS build
RUN bun install --frozen-lockfile
COPY . .
WORKDIR /app/apps/api
RUN bun build src/index.ts --outdir dist --target bun

# hadolint ignore=DL3057
FROM manifests AS deps
RUN bun install --frozen-lockfile --production --filter @prosbase/api

FROM oven/bun:1.4.4-slim@sha256:1846adf22496bd711036aae8be147e57bdebbaea2e5264e3e0b5af1db187d9a4
RUN apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/*
WORKDIR /app/apps/api
COPY --from=deps /app/node_modules/.bun /app/node_modules/.bun
COPY --from=deps /app/apps/api/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./dist
LABEL service=prosbase-api
USER bun
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=6 \
    CMD ["bun", "-e", "const r = await fetch(`http://127.0.0.1:${process.env.PORT ?? 3001}/api/health`); process.exit(r.ok ? 0 : 1)"]
CMD ["bun", "--env-file=/run/secrets/app.env", "--smol", "run", "dist/index.js"]
