#!/usr/bin/env bash
set -euo pipefail

want=$(jq -r '.packageManager | ltrimstr("bun@")' package.json)
stale=$(grep -H '^FROM oven/bun:' Dockerfile apps/*/Dockerfile packages/*/Dockerfile \
    | grep -Ev "oven/bun:${want//./\\.}(-[a-z]+)?@sha256:[0-9a-f]{64}( |$)" || true)
if [ -n "$stale" ]; then
    echo "Dockerfiles not on oven/bun:$want pinned by digest:" >&2
    echo "$stale" >&2
    exit 1
fi
