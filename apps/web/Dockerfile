# hadolint ignore=DL3057
FROM oven/bun:1.4.4@sha256:1d22548f177f4ff38e0c15baa3c2c46c6c2060ba2d1bc573bb4720b407548f1d AS build
WORKDIR /app
ARG VITE_API_URL=/api
ARG VITE_GA_MEASUREMENT_ID
ARG VITE_GLITCHTIP_DSN
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_GA_MEASUREMENT_ID=$VITE_GA_MEASUREMENT_ID
ENV VITE_GLITCHTIP_DSN=$VITE_GLITCHTIP_DSN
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

FROM oven/bun:1.4.4-slim@sha256:1846adf22496bd711036aae8be147e57bdebbaea2e5264e3e0b5af1db187d9a4
RUN apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/apps/web/build ./build
ENV NODE_ENV=production
ENV PORT=3000
ENV API_ORIGIN=http://kamal-proxy
LABEL service=prosbase-web
USER bun
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=6 \
    CMD ["bun", "-e", "const r = await fetch(`http://127.0.0.1:${process.env.PORT}/robots.txt`); process.exit(r.ok ? 0 : 1)"]
CMD ["bun", "build/server/index.js"]
