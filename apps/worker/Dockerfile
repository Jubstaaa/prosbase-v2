FROM oven/bun:1.4.4 AS deps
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
COPY packages/types/package.json ./packages/types/
COPY packages/ui/package.json ./packages/ui/
# The filter limits the install to the worker and the workspace packages it imports;
# --production leaves out every devDependency, the root's lint and release tooling included.
RUN bun install --frozen-lockfile --production --filter @prosbase/worker

# Runs from TypeScript source, so the workspace packages ship as source next to their
# node_modules links into the store.
FROM oven/bun:1.4.4
WORKDIR /app
COPY --from=deps /app ./
COPY tsconfig.json ./
COPY apps/worker ./apps/worker
COPY packages/db ./packages/db
COPY packages/lolesports ./packages/lolesports
COPY packages/match-db ./packages/match-db
COPY packages/riot-api ./packages/riot-api
COPY packages/types ./packages/types
USER bun
CMD ["bun", "--smol", "run", "apps/worker/src/index.ts"]
