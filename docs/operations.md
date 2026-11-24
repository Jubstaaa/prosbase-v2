# Operations handbook

How production and the preview environment are deployed, rolled back, backed up and rebuilt. This is for whoever operates the droplet; a contributor only needs the summary in the [README](../README.md#deployment-and-operations).

Every command below runs on the production server unless it says otherwise. Read the whole step before running it: several of them stop the site or replace data.

## Pipeline

- **Checks**: `.github/workflows/check.yml` runs on every pull request and before every deploy: lint, format, type-check, tests, the web, desktop and API builds, knip, jscpd, dependency-cruiser, `bun audit`, Trivy, a check that the Dockerfiles use the `packageManager` Bun, and a build of the web image, which loads sharp's native files. On a pull request the image is built only when a Dockerfile, a `package.json`, `bun.lock`, `bunfig.toml`, `.dockerignore`, a compose file `check.yml` or the web server (`apps/web/server/`) changes, and always outside pull requests. It is a gate, not the artifact: the droplet builds its own image from the same commit. Changes to the Rust crate (`apps/desktop/src-tauri/`) or to the command contract fixtures (`apps/desktop/src/tauri/fixtures/`) add `cargo fmt`, `clippy`, `cargo test` and `cargo audit` on Windows; the desktop front end is built on Linux every time. Dependabot (`.github/dependabot.yml`) opens grouped weekly PRs for Bun packages, Cargo crates, GitHub Actions and the Bun and `cloudflared` images; datastore images are upgraded by hand.
- **Production**: a push to `main` runs the checks. If they pass, `.github/workflows/deploy.yml` deploys that exact commit to the droplet (`docker-compose.yml`). A push that changes only Markdown or desktop files does not deploy.
- **Schema**: there are no migration files. The `migrate` service runs `packages/db/scripts/ensure-extensions.ts` and then `drizzle-kit push` on every deploy, diffing `packages/db/src/schema` against the live database. `ensure-extensions.ts` also sets `summoners_match_info` to analyze after 0.5% of its rows change; on an empty database that table does not exist before push, so the setting is skipped and applied on the next deploy. Consequences: SQL written anywhere else is never applied (extensions and table settings go in `ensure-extensions.ts`); a renamed column is a drop plus an add unless it is done in two deploys; a unique index over existing duplicates fails the deploy, so data fixes such as `packages/db/scripts/dedupe-match-info.ts` must be run by hand first.
- **Postgres client**: the apps use postgres.js 4 through Drizzle. Drizzle overrides the client's parsers for `timestamp`, `timestamptz` and `date` and its `jsonb` serializer so it converts those itself; `packages/db/src/connection.test.ts` fails if a postgres.js upgrade stops honouring those overrides. A plain postgres.js client, as in `apps/web/scripts/generate-seo.ts`, reads `timestamp` (without time zone) columns as UTC. postgres.js 4 lets the server type every parameter, and the Drizzle overrides pass values to it as they are, so in raw SQL (`` sql`...` ``, `db.execute`) pass a timestamp as an ISO string (`date.toISOString()`), never a `Date`: a `Date` there fails the query.
- **Preview**: a push to a `preview/*` branch deploys that branch to the single review slot (`.github/workflows/preview.yml`, `docker-compose.preview.yml`); the latest push to any `preview/*` branch owns it. Deleting the branch, or running the workflow manually with `action: teardown`, frees it. The preview reads production data through read-only roles and runs no schema push, so writes fail and a branch that changes the schema cannot be previewed until that schema is live. Preview and production have separate deploy queues and share the droplet lock.
- **Desktop**: a `desktop-v*` tag runs the checks, verifies the tag is on `main` and matches `tauri.conf.json`, and creates a draft GitHub release (`.github/workflows/desktop-release.yml`); the installers, with their updater signatures, wait, private, in the `prosbase-desktop-updates` Spaces bucket. Publishing the draft runs `.github/workflows/desktop-publish.yml`, which makes that version public and points `desktop/latest.json` at it, so installed apps offer the update. The release steps are in [CONTRIBUTING.md](../CONTRIBUTING.md#releasing-the-desktop-app).

## Deploy, rollback and restore

**What a deploy does.** Checks that each datastore matches the compose file, and that at least 8 GB is free under Docker's data root; if not, it stops before building and asks for `docker builder prune`. First it reads the live `web` container (read-only; this never fails the deploy) and writes a table to the run's summary (see "Reading the deploy summary"). Builds the four images on the droplet, tagged with the commit SHA. Takes a pre-migration dump when the schema changed, and always when there is no `.release` on the droplet (a failed dump then stops the deploy). The last two dumps are kept. Runs `migrate`. Swaps the API and workers, then `web`. Waits for healthchecks, checks that no worker restarted within 20 seconds of the last swap, requests `/api/health` through the web container, and requests `/img/health-probe.webp`, which must be the image proxy's own 404 with `Content-Security-Policy: default-src 'none'`, not the page shell. Each probe times out after 10 s and gets five attempts. The `/img` probe reaches neither Fandom nor Data Dragon, so an upstream outage cannot fail a deploy. If any step fails, the previous release is restored automatically. The last five releases are kept on the droplet in `/opt/prosbase/.releases`.

**Reading the deploy summary.** The "Live web container before this deploy" table describes the container the deploy is about to replace, from its creation (the previous deploy) to now:

- **Restarts** is the column to trust for memory. `web` restarts `unless-stopped` and has no swap (`memswap_limit` equals `mem_limit`, 192 MiB), so an OOM kill shows up as a restart.
- **OOM kills (recent only)** counts Docker `oom` events. Docker keeps only its last 256 events for all containers, in memory, and healthchecks fill that history within minutes, so this catches a recent kill only, and reads 0 after a daemon restart.
- **Memory now** is `docker stats` at the time of the deploy.
- **Failed (502 or kept copy)** counts `[web] image proxy failed` lines: 502s, and 200s served from a copy the proxy kept because a refetch failed or its lane was full. **Lane full (503)** counts requests turned away with no copy to serve. **Upstream missing (404)** counts images Fandom or Data Dragon answered as missing; a rise in it for splashes means Data Dragon is refusing the proxy, since only listed champions are asked for. All are lower bounds: the proxy logs at most one line a minute per image and outcome (per lane for 503s), and Docker keeps the container's last 30 MB of logs. A count that could not be measured reads `unknown` and raises a warning.
- "Could not read the droplet" means the SSH step failed. "No web container was running" means there was nothing to read.

On a restart or OOM warning:

1. Look at `docker compose ps web`, `docker compose logs --tail 200 web` and `sudo journalctl -k --since "<Created>" | grep -i 'out of memory'`.
2. If the release that just shipped caused it, run `Rollback Production`.
3. Otherwise lower what the proxy holds (`MEMORY_CACHE_BYTES` or the hero lane's `slots` in `apps/web/server/image-loader.ts`), or raise `mem_limit` and `memswap_limit` together in `docker-compose.yml` and `docker-compose.preview.yml`.

A high failed count without restarts means Fandom or Data Dragon is failing. Pages still load: images fall back to a kept copy for five minutes, or answer 502.

**Datastores are never touched by a deploy.** Postgres, Mongo, Redis and cache-redis are not recreated, started or changed by `deploy.yml`. Before any build, the deploy compares each running datastore container with `docker-compose.yml`. If one differs, the deploy stops and nothing changes. Recreating a datastore is a deliberate step:

`up` recreates only a service whose configuration changed, so the steps below leave unchanged datastores running.

1. Take a dump: `sudo install -d -m 700 /var/backups/prosbase`, then `scripts/backup.sh`, or by hand `docker compose exec -T postgres pg_dump -U prosbase -Fc prosbase > /var/backups/prosbase/pre-maintenance.dump`.
2. `cd /opt/prosbase && git checkout --force --detach <commit of the failed run>`. The compose files must be the ones the run deploys.
3. In a quiet window, one at a time: `docker compose up -d --no-deps --wait cache-redis`, then `mongo`, then `postgres` (a few seconds of database downtime; the app reconnects).
4. Save Redis state, since the queues live only in memory: `docker compose exec redis redis-cli BGSAVE`, and wait until `docker compose exec redis redis-cli INFO persistence` shows `rdb_bgsave_in_progress:0`. Then `docker compose up -d --no-deps --wait redis`. The snapshot stays in the `redis_data` volume and is loaded at start.
5. Re-run the failed deploy from the Actions page. The guard now passes.

**Rollback (application code).** Run the `Rollback Production` workflow (`.github/workflows/rollback.yml`) with an empty `sha` to go to the previous release, or with a kept commit SHA. Then revert the bad commit on `main`. Otherwise the next push deploys it again. Rollback changes no schema. If the rolled-back release's compose datastore section differs from the running datastores, the next deploy refuses to run. That is intended. The rollback runs the same `/api/health` and `/img` probes; for a target from before the image proxy (no `apps/web/server/image-proxy.ts`) it skips the `/img` one with a notice. The proxy has no switch of its own: rolling it back means rolling back to a release from before it, whose pages link Fandom and Data Dragon directly, so the `/img` entries left at the edge are simply no longer requested. When the target serves different bytes under the same `/img` URLs (another transcode), purge the `/img/` prefix afterwards, and again when rolling forward.

**Schema rule that makes rollback safe.** A release may only change the schema in ways the previous release can run against: a new nullable column, a new table, a new index. Drops and renames ship one release later. Reverting a change that added columns leaves them in place, which is harmless. Reverting a change that dropped or renamed something is a manual database job.

## Backups

`scripts/backup.sh` dumps Postgres in custom format and archives the droplet's own configuration (`/opt/prosbase/.env`, the preview `.env.preview`, the firewall script and its systemd unit, `/etc/prosbase`, the preview tunnel credentials, `authorized_keys` and root's crontab). It encrypts both with `BACKUP_ENCRYPTION_KEY`, checks that each decrypts and lists, uploads them to `BACKUP_BUCKET`, and keeps the newest 14 uploads and the newest 2 local copies, counted separately for config, Postgres and Mongo. DigitalOcean's own droplet backups are off, so the config archive is what rebuilds the server state this repo does not hold. Local copies are few on purpose: the database is about 11 GB and the droplet's disk is small. Mongo is included only with `BACKUP_MONGO=1`. Setup, owner, once:

1. Create a private Spaces bucket. Set `BACKUP_BUCKET`, `BACKUP_ENCRYPTION_KEY`, and optionally `BACKUP_KEY` and `BACKUP_SECRET` in `/opt/prosbase/.env`. Store a copy of `.env` and the encryption key in a password manager. Without the key, the backups cannot be restored.
2. Run `sudo /opt/prosbase/scripts/backup.sh` by hand and check the upload appears in the bucket.
3. Install the schedule: `sudo crontab -e`, then add `15 3 * * * cd /opt/prosbase && scripts/backup.sh >> /var/log/prosbase-backup.log 2>&1`.
4. Run the restore test (below) once before relying on the backups.

**Restore test.** Run this after every backup change and once a quarter:

```bash
cd /opt/prosbase
sudo scripts/restore.sh test <object name from the bucket, e.g. prosbase-postgres-20261118T031500Z.dump.enc>
```

It restores into a throwaway `postgres:17` container and prints `players` and `summoners` counts beside production's. The two should match, or the difference should be explained by data written after the dump.

**Restore into production.** Destructive. It stops the app containers, replaces the database contents with the dump, and starts the app again. Anything written after the dump is lost. Use it only after a failed release that cannot be rolled back, or after data loss.

```bash
cd /opt/prosbase
sudo CONFIRM_PRODUCTION_RESTORE=prosbase scripts/restore.sh production <object name or local file>
```

Mongo is not restored by this script. Restore it by hand with `mongorestore --archive --gzip` from a decrypted archive if `BACKUP_MONGO=1` was used.

**Restore the server configuration.** Download a `prosbase-config-*.tar.gz.enc` object, then unpack it into an empty directory and copy back what you need; paths inside are relative to `/`:

```bash
mkdir -p /root/config-restore && cd /root/config-restore
openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in prosbase-config-<stamp>.tar.gz.enc | tar -xzf -
```

## Server prerequisites (not in this repo)

The compose files assume the following already exists. Recreate it when the droplet is rebuilt.

- **GitHub secrets**: `DO_HOST`, `DO_SSH_KEY`. `DO_HOST_FINGERPRINT`: the SHA256 fingerprint of the droplet's **ECDSA** host key (`ssh-keygen -l -E sha256 -f /etc/ssh/ssh_host_ecdsa_key.pub`, the `SHA256:...` part), which is the key the action's Go SSH client negotiates; the ED25519 fingerprint fails with "host key fingerprint mismatch". A failed deploy is reported by GitHub's own failed-workflow email. **Repository variable** `DEPLOY_SSH_USER` = `deploy` (unset means `root`). The `deploy` user has `docker` group membership and ownership of `/opt/prosbase`, `/opt/prosbase-preview`, `/var/lock/prosbase-droplet.lock` and `/var/backups/prosbase`. It reads the repository with a copy of root's GitHub deploy key (`~/.ssh/id_ed25519` and `known_hosts`); root has both checkouts in `safe.directory` because the nightly backup cron still runs as root.
- **Desktop release secrets**: `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` sign the updater artefacts; `DESKTOP_SPACES_KEY` and `DESKTOP_SPACES_SECRET` upload them to the `prosbase-desktop-updates` bucket. The matching public key is `plugins.updater.pubkey` in `apps/desktop/src-tauri/tauri.conf.json`. See [CONTRIBUTING.md](../CONTRIBUTING.md#the-updater-signing-key) before touching the key.
- **Checkouts**: `/opt/prosbase` with `.env` (from `.env.example`), and `/opt/prosbase-preview` with `.env.preview` (from `.env.preview.example`). The deploy's `git clean` keeps only those files.
- **Cloudflare**: `prosbase.com`, `www` and `beta` are proxied CNAMEs to the `prosbase-production` tunnel (since 2026-11-19), served by the `cloudflared` service in the `tunnel` profile with `TUNNEL_TOKEN` from `.env`. The tunnel was created from the CLI with the origin certificate in `/root/.cloudflared-preview`. Minimum TLS is 1.2. The SSL/TLS mode is still `flexible` on purpose: no record reaches the origin directly any more, and `flexible` keeps the emergency rollback (A records back to the droplet's port 80) working. `beta.` and `www.` redirects are done in `apps/web/server`, not at the edge. The `/img` image proxy depends on three zone settings that exist only in the dashboard: the "Cache HTML documents (respect origin Cache-Control)" cache rule must keep matching `/img/*`; the "Strip query string from HTML documents" transform must keep excluding `/img/`, or `cb` never reaches the proxy or the edge cache key; and Smart Tiered Cache stays on. To purge images, purge the prefix `prosbase.com/img/` (Caching → Configuration → Custom Purge → Prefix); single-URL purges do not reliably clear them. Purge after any change to what an `/img` URL returns (see [apps/web/README.md](../apps/web/README.md)).
- **Origin firewall**: `web` publishes no host port, so the API's rate limits can trust `CF-Connecting-IP`: every request arrives through the tunnel. `/usr/local/bin/prosbase-firewall.sh` and `prosbase-firewall.service` (rules in the `DOCKER-USER` chain that limit port 80 to Cloudflare's ranges, since Docker-published ports bypass `ufw`) are still installed and have nothing to filter. They matter again only if the emergency rollback below publishes port 80; reinstall them if the droplet is rebuilt.
- **Database roles**: the API, workers and the web build connect as `prosbase_app` (`POSTGRES_APP_PASSWORD` in `.env`), which can read and write rows but not create, alter, drop or truncate tables; only `migrate` connects as the owner. To recreate it, as the owner: `CREATE ROLE prosbase_app LOGIN PASSWORD '...'`, then `GRANT CONNECT ON DATABASE prosbase`, `GRANT USAGE ON SCHEMA public`, `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public`, `GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public`, and the same two grants as `ALTER DEFAULT PRIVILEGES FOR ROLE prosbase IN SCHEMA public` so new tables are covered.
- **Preview**: read-only roles `prosbase_ro` in Postgres (SELECT only, read-only transactions) and Mongo (`read` on `prosbase`), reached over the `prosbase_readonly` network that only Postgres and Mongo share with it (created by the production compose file, so production must be deployed first); a Cloudflare tunnel whose token is `TUNNEL_TOKEN` in `.env.preview`; the `noindex` header for the preview host is a Cloudflare rule, not application code.

## Cloudflare Tunnel (production)

Since 2026-11-19 all production traffic arrives through the `prosbase-production` tunnel: `cloudflared` (compose profile `tunnel`, started once with `docker compose --profile tunnel up -d --no-deps cloudflared`, never by a deploy) connects out to Cloudflare and forwards to `http://web:80` on the compose network. The tunnel was created from the CLI on the droplet with the origin certificate in `/root/.cloudflared-preview` (`docker run --rm -v /root/.cloudflared-preview:/home/nonroot/.cloudflared cloudflare/cloudflared:<version> tunnel ...`), so its credentials never left the server. Check it with `docker compose logs --tail 20 cloudflared` ("Registered tunnel connection").

**Emergency rollback (tunnel down).** Put `'80:80'` back on `web` and redeploy, then recreate the `prosbase.com`, `www` and `beta` records as proxied A records to the droplet's IP. This is why the SSL/TLS mode stays `flexible`. Remove both again once the tunnel is healthy.

**Still open.** Switching the SSL/TLS mode to `Full` would end that fallback, so it waits until the fallback is no longer wanted.

Preview has its own tunnel (`TUNNEL_TOKEN` in `.env.preview`) pointing at `web-preview:80`.

## Worker diagnostics

- `LOG_LEVEL=debug` in `/opt/prosbase/.env` adds a line per BullMQ job and per skipped loop tick. Restart the service to apply it.
- `docker compose kill -s SIGUSR2 <service>` asks a worker process for a heap snapshot (`apps/worker`, heap-snapshot module). Two snapshots taken some time apart, compared in Chrome DevTools, show what is piling up. Writing one pauses the process for a few seconds.
- Worker healthchecks read a heartbeat file the process writes every 30 seconds while Redis answers and its consumers run; the container turns unhealthy once the file is older than 90 seconds. Docker does not restart an unhealthy container by itself: the status gates the deploy's `--wait` and shows in `docker ps`.

## Database connections

Each service that connects to Postgres sets `PGAPPNAME` to its compose service name (`migrate`, `api`, `worker`, `match-worker`, `esports-worker`, and `api-preview` in the preview stack), which postgres.js and drizzle-kit send as `application_name`. To see who holds connections or runs a slow query:

```bash
docker compose exec postgres psql -U prosbase -c "SELECT application_name, state, count(*) FROM pg_stat_activity WHERE datname = 'prosbase' GROUP BY 1, 2 ORDER BY 3 DESC"
```

The web build's sitemap step connects at build time without a name and shows as `postgres.js`.
