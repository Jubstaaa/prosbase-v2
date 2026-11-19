FROM oven/bun:1.3.6 AS deps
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
COPY packages/types/package.json ./packages/types/
COPY packages/ui/package.json ./packages/ui/
# No --production: drizzle-kit, which runs the push, is a devDependency of this package.
# The filter keeps every other workspace's dependencies and the root tooling out.
RUN bun install --frozen-lockfile --filter @prosbase/db

FROM oven/bun:1.3.6
WORKDIR /app
COPY --from=deps /app ./
COPY packages/db ./packages/db
COPY packages/types ./packages/types
WORKDIR /app/packages/db
USER bun
# Extensions first: the schema's trigram GIN indexes need gin_trgm_ops to exist
# before push tries to create them, and push cannot install extensions itself.
CMD ["sh", "-c", "bun run scripts/ensure-extensions.ts && sh scripts/push.sh"]
