#!/bin/sh
set -eu

log=$(mktemp)
trap 'rm -f "$log"' EXIT

status=0
bunx drizzle-kit push >"$log" 2>&1 || status=$?
cat "$log"

if [ "$status" -ne 0 ]; then
    echo "[push] drizzle-kit exited with $status" >&2
    exit "$status"
fi
if grep -q -E 'All changes were aborted|PostgresError|DrizzleQueryError' "$log"; then
    echo "[push] drizzle-kit reported an error; the schema may be partly applied" >&2
    exit 1
fi
if ! grep -q -E 'Changes applied|No changes detected' "$log"; then
    echo "[push] drizzle-kit did not report success" >&2
    exit 1
fi
