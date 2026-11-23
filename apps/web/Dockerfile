FROM oven/bun:1.4.4 AS build
WORKDIR /app
ARG VITE_API_URL=/api
ARG VITE_GA_MEASUREMENT_ID
ARG DATABASE_URL
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_GA_MEASUREMENT_ID=$VITE_GA_MEASUREMENT_ID
ENV DATABASE_URL=$DATABASE_URL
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
RUN cd apps/web && bun run build
# sharp loads its native binary at runtime, so it stays out of the bundle and ships as files.
RUN cd apps/web && bun build server/index.ts --target bun --outfile server.js --external sharp
# Bun's isolated install keeps each package's dependencies as symlinks next to it, so sharp's
# folder holds exactly what it needs at runtime (its JS deps and this platform's @img binaries).
# Dereferencing them gives the slim stage a self-contained node_modules with nothing else in it.
# The runtime image is Debian (glibc), so sharp never loads the musl builds installed alongside.
# The glob must match exactly one install: two would mean copying an arbitrary one.
RUN set -- node_modules/.bun/sharp@*/node_modules \
    && if [ "$#" -ne 1 ] || [ ! -d "$1" ]; then echo "expected exactly one sharp install, found: $*" >&2; exit 1; fi \
    && mkdir /sharp && cp -RL "$1" /sharp/node_modules \
    && rm -rf /sharp/node_modules/.bin /sharp/node_modules/@img/*linuxmusl*

FROM oven/bun:1.4.4-slim
WORKDIR /app
COPY --from=build /app/apps/web/dist ./dist
COPY --from=build /app/apps/web/server.js ./server.js
COPY --from=build /sharp/node_modules ./node_modules
# The server loads sharp only on the first splash; fail the build here, not that request.
RUN bun -e "const sharp = (await import('sharp')).default; await sharp({ create: { width: 1, height: 1, channels: 3, background: '#000' } }).webp().toBuffer()"
# Port 80 as the unprivileged user: compose sets ip_unprivileged_port_start=0 for this container.
# glibc gives each thread its own malloc arena; sharp's threads would multiply the resident
# memory of a container that has 192 MiB.
ENV MALLOC_ARENA_MAX=2
ENV PORT=80
ENV API_ORIGIN=http://api:3001
USER bun
EXPOSE 80
CMD ["bun", "server.js"]
