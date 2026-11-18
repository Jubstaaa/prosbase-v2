FROM oven/bun:1.3.6 AS build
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
RUN bun install --frozen-lockfile
COPY . .
RUN cd apps/api && bun build src/index.ts --outdir dist --target bun

FROM oven/bun:1.3.6
WORKDIR /app/apps/api
COPY --from=build /app/node_modules/.bun /app/node_modules/.bun
COPY --from=build /app/apps/api/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./dist
# The oven/bun images ship an unprivileged "bun" user (uid 1000).
USER bun
EXPOSE 3001
CMD ["bun", "--smol", "run", "dist/index.js"]
