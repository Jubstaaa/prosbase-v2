# hadolint ignore=DL3057
FROM oven/bun:1.4.4@sha256:1d22548f177f4ff38e0c15baa3c2c46c6c2060ba2d1bc573bb4720b407548f1d AS deps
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
RUN bun install --frozen-lockfile --production --filter @prosbase/worker

FROM oven/bun:1.4.4-slim@sha256:1846adf22496bd711036aae8be147e57bdebbaea2e5264e3e0b5af1db187d9a4
RUN apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=deps /app ./
COPY tsconfig.json ./
COPY apps/worker ./apps/worker
COPY packages/db ./packages/db
COPY packages/lolesports ./packages/lolesports
COPY packages/match-db ./packages/match-db
COPY packages/riot-api ./packages/riot-api
COPY packages/shared ./packages/shared
LABEL service=prosbase-worker
USER bun
HEALTHCHECK --interval=10s --timeout=10s --start-period=60s --retries=3 \
    CMD ["bun", "-e", "const t = Number(await Bun.file('/tmp/worker-heartbeat').text().catch(() => 0)); process.exit(Date.now() - t < 90000 ? 0 : 1)"]
CMD ["bun", "--env-file=/run/secrets/app.env", "--smol", "run", "apps/worker/src/index.ts"]
