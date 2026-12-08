# syntax=docker/dockerfile:1
FROM oven/bun:1.4.4@sha256:1d22548f177f4ff38e0c15baa3c2c46c6c2060ba2d1bc573bb4720b407548f1d AS dev
# git comes from the Debian release of the digest-pinned base image; an exact package version
# would break the build at every Debian security update.
# hadolint ignore=DL3008
RUN apt-get update \
    && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/* \
    && git config --system safe.directory /app
WORKDIR /app
RUN install -d -o bun -g bun node_modules \
    apps/api/node_modules apps/desktop/node_modules apps/web/node_modules apps/worker/node_modules \
    packages/db/node_modules packages/lolesports/node_modules packages/match-db/node_modules \
    packages/riot-api/node_modules packages/shared/node_modules
USER bun
ENTRYPOINT ["sh", "-c", "bun install --frozen-lockfile && exec \"$@\"", "--"]
CMD ["bun", "run", "dev", "--env-mode=loose", "--", "--host", "0.0.0.0"]
