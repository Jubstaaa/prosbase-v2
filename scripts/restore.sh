#!/usr/bin/env bash
set -euo pipefail

COMPOSE_DIR=${COMPOSE_DIR:-/opt/prosbase}
ENV_FILE=${ENV_FILE:-$COMPOSE_DIR/.env}
LOCAL_DIR=${BACKUP_LOCAL_DIR:-/var/backups/prosbase-offsite}
REMOTE_PREFIX=prosbase-backups
AWS_IMAGE=amazon/aws-cli:2.40.4
TEST_IMAGE=postgres:17

usage() {
    sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'
    exit 2
}

load_env() {
    [ -r "$ENV_FILE" ] || { echo "restore: cannot read $ENV_FILE" >&2; exit 1; }
    local line
    while IFS= read -r line || [ -n "$line" ]; do
        case "$line" in
            BACKUP_*=*|DO_SPACES_ENDPOINT=*|DO_SPACES_REGION=*|DO_SPACES_BUCKET=*|DO_SPACES_KEY=*|DO_SPACES_SECRET=*)
                export "${line%%=*}=${line#*=}" ;;
        esac
    done < "$ENV_FILE"
}

[ $# -eq 2 ] || usage
mode=$1
source_arg=$2
case "$mode" in test|production) ;; *) usage ;; esac

if [ -f "$source_arg" ]; then
    source_arg=$(cd "$(dirname "$source_arg")" && pwd)/$(basename "$source_arg")
fi

load_env
: "${BACKUP_ENCRYPTION_KEY:?set BACKUP_ENCRYPTION_KEY in $ENV_FILE}"
cd "$COMPOSE_DIR"
mkdir -p "$LOCAL_DIR"

if [ -f "$source_arg" ]; then
    dump=$source_arg
else
    : "${BACKUP_BUCKET:?set BACKUP_BUCKET to download $source_arg}"
    S3_KEY=${BACKUP_KEY:-${DO_SPACES_KEY:-}}
    S3_SECRET=${BACKUP_SECRET:-${DO_SPACES_SECRET:-}}
    docker run --rm \
        -e AWS_ACCESS_KEY_ID="$S3_KEY" -e AWS_SECRET_ACCESS_KEY="$S3_SECRET" \
        -e AWS_DEFAULT_REGION="$DO_SPACES_REGION" -e AWS_EC2_METADATA_DISABLED=true \
        -e AWS_REQUEST_CHECKSUM_CALCULATION=when_required -e AWS_RESPONSE_CHECKSUM_VALIDATION=when_required \
        -v "$LOCAL_DIR:/backup" "$AWS_IMAGE" \
        --endpoint-url "$DO_SPACES_ENDPOINT" \
        s3 cp "s3://$BACKUP_BUCKET/$REMOTE_PREFIX/$source_arg" "/backup/$source_arg" --only-show-errors
    dump="$LOCAL_DIR/$source_arg"
fi
[ -s "$dump" ] || { echo "restore: $dump is missing or empty" >&2; exit 1; }

decrypt() {
    openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in "$dump"
}

if [ "$mode" = "test" ]; then
    name="prosbase-restore-test-$$"
    trap 'docker rm -fv "$name" >/dev/null 2>&1 || true' EXIT
    docker run -d --name "$name" --memory 768m --cpus 1 -e POSTGRES_PASSWORD=restore-test "$TEST_IMAGE" >/dev/null
    until docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do sleep 2; done
    docker exec "$name" createdb -U postgres prosbase
    decrypt | docker exec -i "$name" pg_restore -U postgres -d prosbase --no-owner --no-privileges --exit-on-error
    echo "restore test: counts in the restored copy (compare with production, below)"
    docker exec "$name" psql -U postgres -d prosbase -Atc \
        "select 'players', count(*) from players union all select 'summoners', count(*) from summoners"
    echo "restore test: production counts for comparison"
    docker compose -f compose.prod.yaml exec -T postgres psql -U prosbase -d prosbase -Atc \
        "select 'players', count(*) from players union all select 'summoners', count(*) from summoners"
    echo "restore test: passed (container removed)"
    exit 0
fi

if [ "${CONFIRM_PRODUCTION_RESTORE:-}" != "prosbase" ]; then
    echo "restore: production mode replaces the live database. Set CONFIRM_PRODUCTION_RESTORE=prosbase to proceed." >&2
    exit 1
fi

mapfile -t apps < <(docker ps -q --filter label=service=prosbase-api \
    --filter label=service=prosbase-worker --filter label=service=prosbase-web)
[ "${#apps[@]}" -eq 0 ] || docker stop "${apps[@]}" > /dev/null
decrypt | docker compose -f compose.prod.yaml exec -T postgres pg_restore -U prosbase -d prosbase \
    --clean --if-exists --no-owner --no-privileges --single-transaction
[ "${#apps[@]}" -eq 0 ] || docker start "${apps[@]}" > /dev/null
echo "restore: production database replaced from $dump; ${#apps[@]} app containers restarted"
