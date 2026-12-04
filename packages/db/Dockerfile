FROM oven/bun:1.4.4@sha256:1d22548f177f4ff38e0c15baa3c2c46c6c2060ba2d1bc573bb4720b407548f1d AS deps
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/api/package.json ./apps/api/
COPY apps/desktop/package.json ./apps/desktop/
COPY apps/web/package.json ./apps/web/
COPY apps/worker/package.json ./apps/worker/
COPY packages/db/package.json ./packages/db/
COPY packages/match-db/package.json ./packages/match-db/
COPY packages/lolesports/package.json ./packages/lolesports/
COPY packages/riot-api/package.json ./packages/riot-api/
COPY packages/shared/package.json ./packages/shared/
RUN bun install --frozen-lockfile --filter @prosbase/db

FROM oven/bun:1.4.4-slim@sha256:1846adf22496bd711036aae8be147e57bdebbaea2e5264e3e0b5af1db187d9a4
# Base images lag behind Debian security fixes; the image scan fails on any that has a fix.
RUN apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=deps /app ./
COPY packages/db ./packages/db
COPY packages/shared ./packages/shared
WORKDIR /app/packages/db
USER bun
CMD ["sh", "-c", "bun run scripts/ensure-extensions.ts && sh scripts/push.sh"]
