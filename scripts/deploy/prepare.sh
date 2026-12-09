#!/usr/bin/env bash
set -euo pipefail

SHA=${1:?usage: prepare.sh <commit sha> <migrate image@digest>}
MIGRATE_IMAGE=${2:?usage: prepare.sh <commit sha> <migrate image@digest>}
DATASTORES="postgres mongo redis cache-redis"
BACKUPS=/var/backups/prosbase

cd /opt/prosbase
exec 9>/var/lock/prosbase-droplet.lock
flock -w 900 9 || { echo "::error::droplet busy for 15 minutes"; exit 1; }

live=$(docker ps --filter label=service=prosbase-api --filter label=role=web --format '{{.Names}}' \
    | sed -n 's/^prosbase-api-web-//p' | head -n 1)
previous=${live:-$(cat .release 2>/dev/null || true)}
echo "previous=$previous"

git fetch --quiet origin main
git merge-base --is-ancestor "$SHA" origin/main || { echo "::error::$SHA is not on origin/main"; exit 1; }
if [ -n "$previous" ] && ! git merge-base --is-ancestor "$previous" "$SHA"; then
    echo "::error::$SHA is older than the live release $previous; roll back with the deploy workflow's version input"
    exit 1
fi
git checkout --force --detach "$SHA"
git clean -fd -e .env -e '.env.*' -e .docker -e .release -e .releases

for svc in $DATASTORES; do
    cid=$(docker compose -f compose.prod.yaml ps -aq "$svc" | head -n 1)
    [ -n "$cid" ] || { echo "::error::$svc has no container. Create it by hand (scripts/README.md), then re-run."; exit 1; }
    want=$(docker compose -f compose.prod.yaml config --hash "$svc" | awk '{print $2}')
    have=$(docker inspect -f '{{ index .Config.Labels "com.docker.compose.config-hash" }}' "$cid")
    if [ "$want" != "$have" ]; then
        echo "::error::$svc differs from compose.prod.yaml. Deploys do not recreate datastores: see scripts/README.md, Recreating a datastore."
        exit 1
    fi
done

free_kb=$(df -Pk "$(docker info -f '{{ .DockerRootDir }}')" | awk 'NR == 2 { print $4 }')
if [ "$free_kb" -lt $((4 * 1024 * 1024)) ]; then
    echo "::error::less than 4 GB free for Docker; run 'docker builder prune -af' and 'docker image prune', then re-run"
    exit 1
fi

timeout 10m docker pull --quiet "$MIGRATE_IMAGE" > /dev/null

if [ -z "$previous" ] || ! git diff --quiet "$previous" "$SHA" -- packages/db/src/schema; then
    dump="$BACKUPS/pre-$SHA.dump"
    if (umask 077 && timeout 30m docker compose -f compose.prod.yaml exec -T postgres pg_dump -U prosbase -Fc prosbase > "$dump"); then
        find "$BACKUPS" -maxdepth 1 -name 'pre-*.dump' -printf '%T@ %p\n' | sort -rn \
            | awk 'NR > 2 { sub(/^[^ ]* /, ""); print }' | xargs -r rm --
    else
        rm -f "$dump"
        [ -n "$previous" ] || { echo "::error::pre-migration dump failed with no release to fall back to"; exit 1; }
        echo "::warning::pre-migration dump failed; the migration runs without it"
    fi
fi

migrate() {
    docker run --rm --network prosbase_default --env-file .env.migrate --env PGAPPNAME=migrate \
        --security-opt no-new-privileges:true "$@"
}

echo "Planned schema changes:"
plan=$(timeout 5m migrate --entrypoint sh "$MIGRATE_IMAGE" -c \
    'DATABASE_URL="$DATABASE_URL?default_transaction_read_only=on" bunx drizzle-kit push --verbose' 2>&1 \
    | sed -e 's/\x1b\[[0-9;]*[A-Za-z]//g') || true
grep -E '^(ALTER|CREATE|DROP|TRUNCATE|DELETE)|No changes detected|You.re about to' <<< "$plan" \
    || echo "::warning::the schema plan printed nothing recognisable; the migration runs unreviewed"

timeout 15m migrate "$MIGRATE_IMAGE"
