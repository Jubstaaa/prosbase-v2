FROM oven/bun:1 AS base
WORKDIR /app

FROM base AS install
COPY package.json bun.lock ./
COPY apps/worker/package.json ./apps/worker/
COPY packages/db/package.json ./packages/db/
COPY packages/match-db/package.json ./packages/match-db/
COPY packages/riot-api/package.json ./packages/riot-api/
COPY packages/types/package.json ./packages/types/
RUN bun install --frozen-lockfile --production

FROM base AS build
COPY --from=install /app/node_modules ./node_modules
COPY --from=install /app/apps/worker/node_modules ./apps/worker/node_modules
COPY --from=install /app/packages/db/node_modules ./packages/db/node_modules
COPY --from=install /app/packages/match-db/node_modules ./packages/match-db/node_modules
COPY --from=install /app/packages/riot-api/node_modules ./packages/riot-api/node_modules
COPY --from=install /app/packages/types/node_modules ./packages/types/node_modules
COPY . .

FROM base
COPY --from=build /app ./
CMD ["bun", "run", "apps/worker/src/index.ts"]
