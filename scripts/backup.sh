#!/usr/bin/env bash
# Encrypted logical backup of the production Postgres database, plus the droplet's own
# configuration that is not in the repo (env files, firewall, tunnel credentials, crontab),
# uploaded off the droplet.
# Run on the droplet, as root, from anywhere: scripts/backup.sh
#
# Settings come from $ENV_FILE (default /opt/prosbase/.env) as unquoted KEY=VALUE lines:
#   BACKUP_BUCKET          required. A private bucket. Must not be DO_SPACES_BUCKET (public CDN).
#   BACKUP_ENCRYPTION_KEY  required. Passphrase for openssl AES-256. Keep a copy offline.
#   BACKUP_KEY/_SECRET     optional. Spaces key for the backup bucket; falls back to DO_SPACES_KEY/_SECRET.
#   BACKUP_MONGO=1         optional. Also dump Mongo. Off by default: mongodump runs inside
#                          the 512 MB Mongo container and could be OOM-killed with mongod.
#   BACKUP_KEEP_LOCAL      optional, default 2. BACKUP_KEEP_REMOTE: optional, default 14.
#                          Both count per kind (config, postgres, mongo), so one cannot evict another.
#
# Exit status is non-zero on any failure, and nothing is uploaded unless the dump decrypts
# and its table of contents reads back.
set -euo pipefail
umask 077

COMPOSE_DIR=${COMPOSE_DIR:-/opt/prosbase}
ENV_FILE=${ENV_FILE:-$COMPOSE_DIR/.env}
LOCAL_DIR=${BACKUP_LOCAL_DIR:-/var/backups/prosbase-offsite}
KEEP_LOCAL=${BACKUP_KEEP_LOCAL:-2}
KEEP_REMOTE=${BACKUP_KEEP_REMOTE:-14}
REMOTE_PREFIX=prosbase-backups
# Pinned: the image is only used as a client; update it deliberately.
AWS_IMAGE=amazon/aws-cli:2.40.4

load_env() {
    [ -r "$ENV_FILE" ] || { echo "backup: cannot read $ENV_FILE" >&2; exit 1; }
    local line
    while IFS= read -r line || [ -n "$line" ]; do
        case "$line" in
            BACKUP_*=*|DO_SPACES_ENDPOINT=*|DO_SPACES_REGION=*|DO_SPACES_BUCKET=*|DO_SPACES_KEY=*|DO_SPACES_SECRET=*)
                export "${line%%=*}=${line#*=}" ;;
        esac
    done < "$ENV_FILE"
}

require() {
    local name=$1 hint=$2
    if [ -z "${!name:-}" ]; then
        echo "backup: $name is not set ($hint)" >&2
        exit 1
    fi
}

load_env
require BACKUP_BUCKET "a private bucket for dumps"
require BACKUP_ENCRYPTION_KEY "openssl rand -base64 32"
require DO_SPACES_ENDPOINT "the Spaces endpoint, e.g. https://fra1.digitaloceanspaces.com"
require DO_SPACES_REGION "the Spaces region, e.g. fra1"
if [ "$BACKUP_BUCKET" = "${DO_SPACES_BUCKET:-}" ]; then
    echo "backup: BACKUP_BUCKET must not be the public DO_SPACES_BUCKET" >&2
    exit 1
fi
S3_KEY=${BACKUP_KEY:-${DO_SPACES_KEY:-}}
S3_SECRET=${BACKUP_SECRET:-${DO_SPACES_SECRET:-}}
require S3_KEY "BACKUP_KEY or DO_SPACES_KEY"
require S3_SECRET "BACKUP_SECRET or DO_SPACES_SECRET"

cd "$COMPOSE_DIR"
mkdir -p "$LOCAL_DIR"
chmod 700 "$LOCAL_DIR"
stamp=$(date -u +%Y%m%dT%H%M%SZ)

encrypt() {
    openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_ENCRYPTION_KEY
}

decrypt() {
    openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in "$1"
}

s3cli() {
    # Recent AWS CLI releases send CRC checksums by default, which some S3-compatible stores
    # reject. "when_required" sends them only where the API asks for them.
    docker run --rm \
        -e AWS_ACCESS_KEY_ID="$S3_KEY" \
        -e AWS_SECRET_ACCESS_KEY="$S3_SECRET" \
        -e AWS_DEFAULT_REGION="$DO_SPACES_REGION" \
        -e AWS_EC2_METADATA_DISABLED=true \
        -e AWS_REQUEST_CHECKSUM_CALCULATION=when_required \
        -e AWS_RESPONSE_CHECKSUM_VALIDATION=when_required \
        -v "$LOCAL_DIR:/backup" \
        "$AWS_IMAGE" --endpoint-url "$DO_SPACES_ENDPOINT" "$@"
}

# A dump is written under a .partial name and renamed only after it verifies, so an
# interrupted run never leaves a file that looks like a finished backup.
partial_files=()
cleanup() {
    local status=$?
    if [ -n "${staging:-}" ]; then rm -rf "$staging"; fi
    if [ "$status" -ne 0 ] && [ "${#partial_files[@]}" -gt 0 ]; then
        rm -f -- "${partial_files[@]}"
    fi
}
trap cleanup EXIT

# Server state a rebuilt droplet needs and the repo does not hold. Paths that do not exist are
# skipped, so the list can name optional pieces.
CONFIG_PATHS=(
    opt/prosbase/.env
    usr/local/bin/prosbase-firewall.sh
    etc/systemd/system/prosbase-firewall.service
    etc/prosbase
    # The production tunnel's origin certificate; the -preview name is historical.
    root/.cloudflared-preview
    root/.ssh/authorized_keys
)
config_file="$LOCAL_DIR/prosbase-config-$stamp.tar.gz.enc"
config_partial="$config_file.partial"
partial_files+=("$config_partial")
staging=$(mktemp -d)
crontab -l > "$staging/root-crontab.txt" 2>/dev/null || true
present=()
for path in "${CONFIG_PATHS[@]}"; do
    if [ -e "/$path" ]; then present+=("$path"); else echo "backup: /$path not found, skipped" >&2; fi
done
tar -czf - -C / "${present[@]}" -C "$staging" root-crontab.txt | encrypt > "$config_partial"
decrypt "$config_partial" | tar -tzf - > /dev/null
mv -- "$config_partial" "$config_file"

pg_file="$LOCAL_DIR/prosbase-postgres-$stamp.dump.enc"
pg_partial="$pg_file.partial"
partial_files+=("$pg_partial")
docker compose exec -T postgres pg_dump -U prosbase -Fc prosbase | encrypt > "$pg_partial"
# Proves the file decrypts and is a readable custom-format archive, not only that it was written.
# pg_restore --list stops after the table of contents. The cat drains the rest of the stream, so
# the writer does not get EPIPE on a good dump.
decrypt "$pg_partial" | docker compose exec -T postgres sh -c 'pg_restore --list >/dev/null && cat >/dev/null'
mv -- "$pg_partial" "$pg_file"
files=("$config_file" "$pg_file")

if [ "${BACKUP_MONGO:-0}" = "1" ]; then
    mongo_file="$LOCAL_DIR/prosbase-mongo-$stamp.archive.enc"
    mongo_partial="$mongo_file.partial"
    partial_files+=("$mongo_partial")
    docker compose exec -T mongo sh -c \
        'mongodump --quiet --archive --gzip --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' \
        | encrypt > "$mongo_partial"
    mv -- "$mongo_partial" "$mongo_file"
    files+=("$mongo_file")
fi

for file in "${files[@]}"; do
    name=$(basename "$file")
    s3cli s3 cp "/backup/$name" "s3://$BACKUP_BUCKET/$REMOTE_PREFIX/$name" --only-show-errors
done

# Object names start with prosbase-<kind>-<UTC timestamp>, so a sort is chronological.
# Reads names on stdin and prints all but the newest $1.
all_but_newest() {
    sort | awk -v keep="$1" '{ name[NR] = $0 } END { for (i = 1; i <= NR - keep; i++) print name[i] }'
}

remote_names=$(s3cli s3 ls "s3://$BACKUP_BUCKET/$REMOTE_PREFIX/" | awk '{print $4}')
for kind in config postgres mongo; do
    printf '%s\n' "$remote_names" | awk -v p="prosbase-$kind-" 'index($0, p) == 1' \
        | all_but_newest "$KEEP_REMOTE" | while read -r old; do
        s3cli s3 rm "s3://$BACKUP_BUCKET/$REMOTE_PREFIX/$old" --only-show-errors
    done
done

for kind in config postgres mongo; do
    find "$LOCAL_DIR" -maxdepth 1 -name "prosbase-$kind-*.enc" -printf '%f\n' \
        | all_but_newest "$KEEP_LOCAL" | while read -r old; do
        rm -f -- "$LOCAL_DIR/$old"
    done
done

echo "backup: uploaded ${#files[@]} object(s) at $stamp; remote keeps $KEEP_REMOTE, local keeps $KEEP_LOCAL per kind"
