FROM oven/bun:1.4.4 AS deps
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

FROM oven/bun:1.4.4
WORKDIR /app
COPY --from=deps /app ./
COPY packages/db ./packages/db
COPY packages/shared ./packages/shared
WORKDIR /app/packages/db
USER bun
CMD ["sh", "-c", "bun run scripts/ensure-extensions.ts && sh scripts/push.sh"]
