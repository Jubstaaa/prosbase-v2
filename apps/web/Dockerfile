FROM oven/bun:1.4.4 AS build
WORKDIR /app
ARG VITE_API_URL=/api
ARG VITE_GA_MEASUREMENT_ID
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_GA_MEASUREMENT_ID=$VITE_GA_MEASUREMENT_ID
COPY package.json bun.lock ./
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/
COPY packages/db/package.json ./packages/db/
COPY packages/lolesports/package.json ./packages/lolesports/
COPY packages/match-db/package.json ./packages/match-db/
COPY packages/riot-api/package.json ./packages/riot-api/
COPY apps/api/package.json ./apps/api/
COPY apps/desktop/package.json ./apps/desktop/
COPY apps/worker/package.json ./apps/worker/
RUN bun install --frozen-lockfile
COPY . .
WORKDIR /app/apps/web
RUN bun run build
RUN bun build server/index.ts --target bun --outfile server.js

FROM oven/bun:1.4.4-slim
WORKDIR /app
COPY --from=build /app/apps/web/dist ./dist
COPY --from=build /app/apps/web/server.js ./server.js
ENV PORT=80
ENV API_ORIGIN=http://api:3001
USER bun
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=6 \
    CMD ["bun", "-e", "const r = await fetch(`http://127.0.0.1:${process.env.PORT}/robots.txt`); process.exit(r.ok ? 0 : 1)"]
CMD ["bun", "server.js"]
