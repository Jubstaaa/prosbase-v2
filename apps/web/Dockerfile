FROM oven/bun:1.3.6 AS build
WORKDIR /app
ARG VITE_API_URL=/api
ARG VITE_GA_MEASUREMENT_ID
ARG DATABASE_URL
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_GA_MEASUREMENT_ID=$VITE_GA_MEASUREMENT_ID
ENV DATABASE_URL=$DATABASE_URL
COPY package.json bun.lock ./
COPY apps/web/package.json ./apps/web/
COPY packages/types/package.json ./packages/types/
COPY packages/ui/package.json ./packages/ui/
COPY packages/db/package.json ./packages/db/
COPY packages/lolesports/package.json ./packages/lolesports/
COPY packages/match-db/package.json ./packages/match-db/
COPY packages/riot-api/package.json ./packages/riot-api/
COPY apps/api/package.json ./apps/api/
COPY apps/desktop/package.json ./apps/desktop/
COPY apps/worker/package.json ./apps/worker/
RUN bun install --frozen-lockfile
COPY . .
RUN cd apps/web && bun run build
RUN cd apps/web && bun build serve.ts --target bun --outfile server.js

FROM oven/bun:1.3.6-slim
WORKDIR /app
COPY --from=build /app/apps/web/dist ./dist
COPY --from=build /app/apps/web/server.js ./server.js
# Port 80 as the unprivileged user: compose sets ip_unprivileged_port_start=0 for this container.
ENV PORT=80
ENV API_ORIGIN=http://api:3001
USER bun
EXPOSE 80
CMD ["bun", "server.js"]
