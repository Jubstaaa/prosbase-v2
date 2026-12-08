#!/usr/bin/env bash
set -euo pipefail

TAG=${1:?usage: smoke.sh <image tag>}
REGISTRY=${REGISTRY:-ghcr.io/jubstaaa/prosbase-v2}
APPS="smoke-api smoke-worker smoke-match smoke-esports smoke-web"
root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)

compose() {
    docker compose -f "$root/compose.prod.yaml" --project-name prosbase --project-directory "$root" --env-file "$work/.env" "$@"
}

cleanup() {
    status=$?
    if [ "$status" -ne 0 ]; then
        for app in $APPS; do
            echo "::group::$app logs"
            docker logs --tail 60 "$app" 2>&1 || true
            echo "::endgroup::"
        done
    fi
    docker rm -f $APPS > /dev/null 2>&1 || true
    compose down --volumes > /dev/null 2>&1 || true
    rm -rf "$work"
    exit "$status"
}
trap cleanup EXIT

secret() { openssl rand -hex 24; }
app_password=$(secret)
cat > "$work/.env" <<EOF
POSTGRES_PASSWORD=$(secret)
POSTGRES_APP_PASSWORD=$app_password
MONGO_PASSWORD=$(secret)
JWT_SECRET=$(secret)
ADMIN_PASSWORD=$(secret)
RIOT_API_KEY=RGAPI-smoke
CORS_ORIGIN=https://prosbase.com
EOF
"$root/scripts/deploy/write-env.sh" "$work"
chmod a+r "$work"/.env.*

docker network inspect kamal > /dev/null 2>&1 || docker network create kamal > /dev/null
compose up --detach --wait --quiet-pull postgres mongo redis cache-redis

docker run --rm --network prosbase_default --env-file "$work/.env.migrate" --env PGAPPNAME=migrate \
    "$REGISTRY/migrate:$TAG"
compose exec -T postgres psql -U prosbase -d prosbase -v ON_ERROR_STOP=1 -v pw="$app_password" <<'SQL'
CREATE ROLE prosbase_app LOGIN PASSWORD :'pw';
GRANT CONNECT ON DATABASE prosbase TO prosbase_app;
GRANT USAGE ON SCHEMA public TO prosbase_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO prosbase_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO prosbase_app;
SQL

app() {
    local name=$1
    shift
    docker run --detach --name "$name" --network kamal --network prosbase_default --init \
        --security-opt no-new-privileges:true --env NODE_ENV=production --env SITE_URL=https://prosbase.com "$@" > /dev/null
}

app smoke-api --memory 384m --env PORT=3001 --env PGAPPNAME=api --publish 127.0.0.1:3001:3001 \
    --volume "$work/.env.api:/run/secrets/app.env:ro" "$REGISTRY/api:$TAG"
worker_secrets=(--volume "$work/.env.worker:/run/secrets/app.env:ro")
app smoke-worker --memory 640m --env PGAPPNAME=worker "${worker_secrets[@]}" "$REGISTRY/worker:$TAG"
app smoke-match --memory 256m --env PGAPPNAME=match-worker "${worker_secrets[@]}" "$REGISTRY/worker:$TAG" \
    bun --env-file=/run/secrets/app.env --smol run apps/worker/src/match.ts
app smoke-esports --memory 192m --env PGAPPNAME=esports-worker "${worker_secrets[@]}" "$REGISTRY/worker:$TAG" \
    bun --env-file=/run/secrets/app.env --smol run apps/worker/src/esports.ts
app smoke-web --memory 256m --env API_ORIGIN=http://smoke-api:3001 --publish 127.0.0.1:3000:3000 "$REGISTRY/web:$TAG"

wait_healthy() {
    local name=$1 state
    for _ in $(seq 60); do
        state=$(docker inspect -f '{{.State.Health.Status}}' "$name")
        [ "$state" = healthy ] && return 0
        [ "$(docker inspect -f '{{.State.Running}}' "$name")" = true ] || break
        sleep 2
    done
    echo "::error::$name is not healthy (${state:-stopped})"
    return 1
}

for name in $APPS; do
    wait_healthy "$name"
done

get() {
    curl --fail --silent --show-error --max-time 10 --output /dev/null --write-out "%{http_code} $1\n" "$1"
}
get http://127.0.0.1:3001/api/health
get http://127.0.0.1:3000/robots.txt
get http://127.0.0.1:3000/api/health
get http://127.0.0.1:3000/
echo "smoke: all five containers healthy and serving"
