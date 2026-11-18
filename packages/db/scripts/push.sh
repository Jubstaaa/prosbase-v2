#!/bin/sh
# drizzle-kit push (0.31) runs its statements one by one outside a transaction, and when one
# fails it only logs the error and exits 0. A deploy then carries on against a half-applied
# schema: on 2026-11-18 a failed unique index left every trigram index dropped and the
# worker's inserts rejected. Treat anything but its own success line as a failure.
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
