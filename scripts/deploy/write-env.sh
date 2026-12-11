#!/usr/bin/env bash
set -euo pipefail

cd "${1:-/opt/prosbase}"

declare -A env
while IFS= read -r line || [[ -n "$line" ]]; do
    [[ "$line" =~ ^([A-Z_][A-Z0-9_]*)=(.*)$ ]] || continue
    key=${BASH_REMATCH[1]}
    value=${BASH_REMATCH[2]}
    if [[ "$value" =~ [[:space:]\$\"\'\#\\] ]]; then
        echo "write-env: $key holds a space, quote, \$, hash sign or backslash, which Bun and Docker read differently" >&2
        exit 1
    fi
    env[$key]=$value
done < .env

for key in POSTGRES_PASSWORD POSTGRES_APP_PASSWORD MONGO_PASSWORD JWT_SECRET; do
    [[ -n "${env[$key]:-}" ]] || { echo "write-env: $key is empty in .env" >&2; exit 1; }
done
env[PROFILE_DISCORD_WEBHOOK_URL]=${env[PROFILE_DISCORD_WEBHOOK_URL]:-${env[ESPORTS_DISCORD_WEBHOOK_URL]:-}}

datastores() {
    printf 'DATABASE_URL=postgresql://prosbase_app:%s@postgres:5432/prosbase\n' "${env[POSTGRES_APP_PASSWORD]}"
    printf 'MONGODB_URL=mongodb://prosbase:%s@mongo:27017/prosbase?authSource=admin\n' "${env[MONGO_PASSWORD]}"
    printf 'REDIS_URL=redis://redis:6379\nCACHE_REDIS_URL=redis://cache-redis:6379\n'
}

pick() {
    local key
    for key in "$@"; do
        [[ -z "${env[$key]:-}" ]] || printf '%s=%s\n' "$key" "${env[$key]}"
    done
}

write() {
    local file=$1 tmp
    tmp=$(umask 077 && mktemp "$file.XXXXXX")
    cat > "$tmp"
    chmod 400 "$tmp"
    mv -f "$tmp" "$file"
    echo "write-env: wrote $file ($(grep -c . "$file") variables)"
}

{
    datastores
    pick LOG_LEVEL RIOT_API_KEY CORS_ORIGIN ADMIN_PASSWORD ADMIN_TOTP_SECRET JWT_SECRET OVERLAY_KEY \
        DO_SPACES_BUCKET DO_SPACES_REGION DO_SPACES_ENDPOINT DO_SPACES_PUBLIC_URL DO_SPACES_KEY DO_SPACES_SECRET \
        PROFILE_DISCORD_WEBHOOK_URL LOLESPORTS_API_KEY GLITCHTIP_DSN
} | write .env.api

{
    datastores
    pick LOG_LEVEL RIOT_API_KEY TWITCH_CLIENT_ID TWITCH_OAUTH_TOKEN ESPORTS_DISCORD_WEBHOOK_URL ESPORTS_RECORD \
        LOLESPORTS_API_KEY GLITCHTIP_DSN
} | write .env.worker

printf 'DATABASE_URL=postgresql://prosbase:%s@postgres:5432/prosbase\n' "${env[POSTGRES_PASSWORD]}" | write .env.migrate
