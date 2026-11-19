FROM oven/bun:1.4.4 AS manifests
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

FROM manifests AS build
RUN bun install --frozen-lockfile
COPY . .
RUN cd apps/api && bun build src/index.ts --outdir dist --target bun

# The bundle still loads native and dynamically required modules (sharp's binaries) from
# node_modules at runtime, so the runtime gets the API's production dependencies only.
FROM manifests AS deps
RUN bun install --frozen-lockfile --production --filter @prosbase/api

FROM oven/bun:1.4.4
WORKDIR /app/apps/api
COPY --from=deps /app/node_modules/.bun /app/node_modules/.bun
COPY --from=deps /app/apps/api/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./dist
# The oven/bun images ship an unprivileged "bun" user (uid 1000).
USER bun
EXPOSE 3001
CMD ["bun", "--smol", "run", "dist/index.js"]
