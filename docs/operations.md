# Operations handbook

How production is deployed, rolled back, backed up and rebuilt. This is for whoever operates the droplet; a contributor only needs the summary in the [README](../README.md#deployment-and-operations).

Every command below runs on the production server unless it says otherwise. Read the whole step before running it: several of them stop the site or replace data.

## Pipeline

- **Checks**: `.github/workflows/check.yml` runs on every pull request and before every deploy: lint, format, type-check, tests, the web, desktop and API builds, knip, jscpd, dependency-cruiser, `bun audit`, Trivy, and a check that the Dockerfiles use the `packageManager` Bun. Changes to the Rust crate (`apps/desktop/src-tauri/`) or to the command contract fixtures (`apps/desktop/src/tauri/fixtures/`) add `cargo fmt`, `clippy`, `cargo test` and `cargo audit` on Windows; the desktop front end is built on Linux every time. Renovate (`renovate.json`, rules shared from `Jubstaaa/configs`) opens grouped weekly PRs for Bun packages, Cargo crates, GitHub Actions and the Bun and `cloudflared` images; datastore images are upgraded by hand and switched off in `renovate.json`.
- **Production**: a push to `main` runs the checks. If they pass, `.github/workflows/deploy.yml` deploys that exact commit to the droplet (`docker-compose.yml`). A push that changes only Markdown or desktop files does not deploy.
- **Schema**: there are no migration files. The `migrate` service runs `packages/db/scripts/ensure-extensions.ts` and then `drizzle-kit push` on every deploy, diffing `packages/db/src/schema` against the live database. `ensure-extensions.ts` also sets `summoners_match_info` to analyze after 0.5% of its rows change; on an empty database that table does not exist before push, so the setting is skipped and applied on the next deploy. Consequences: SQL written anywhere else is never applied (extensions and table settings go in `ensure-extensions.ts`); a renamed column is a drop plus an add unless it is done in two deploys; a unique index over existing duplicates fails the deploy, so data fixes such as `packages/db/scripts/dedupe-match-info.ts` must be run by hand first.
- **Postgres client**: the apps use postgres.js 4 through Drizzle. Drizzle overrides the client's parsers for `timestamp`, `timestamptz` and `date` and its `jsonb` serializer so it converts those itself; `packages/db/src/connection.test.ts` fails if a postgres.js upgrade stops honouring those overrides. postgres.js 4 lets the server type every parameter, and the Drizzle overrides pass values to it as they are, so in raw SQL (`` sql`...` ``, `db.execute`) pass a timestamp as an ISO string (`date.toISOString()`), never a `Date`: a `Date` there fails the query.
- **Desktop**: a `desktop-v*` tag runs the checks, verifies the tag is on `main` and matches `tauri.conf.json`, and creates a draft GitHub release (`.github/workflows/desktop-release.yml`); the installers, with their updater signatures, wait, private, in the `prosbase-desktop-updates` Spaces bucket. Publishing the draft runs `.github/workflows/desktop-publish.yml`, which makes that version public and points `desktop/latest.json` at it, so installed apps offer the update. The release steps are in [CONTRIBUTING.md](../CONTRIBUTING.md#releasing-the-desktop-app).

## Deploy, rollback and restore

**What a deploy does.** Builds the four images (`migrate`, `api`, `worker`, `web`) on GitHub's runners and pushes them to GHCR as `ghcr.io/jubstaaa/prosbase-v2/<image>:<commit SHA>`; the droplet never builds. Then, on the droplet: checks that each datastore matches the compose file, and that at least 4 GB is free under Docker's data root (if not, it stops before pulling and asks for `docker builder prune -af` and `docker image prune`; not `prune -a`, which also deletes the kept releases' images, including the `prosbase/*` releases built on the droplet before the move to GHCR, which exist nowhere else). Logs in to GHCR with the job's own token, which expires with the job, and pulls the images. Takes a pre-migration dump when the schema changed, and always when there is no `.release` on the droplet (a failed dump then stops the deploy). The last two dumps are kept. Runs `migrate`. Swaps the API and workers, then `web`. Waits for healthchecks, checks that no worker restarted within 20 seconds of the last swap, and requests `/api/health` through the web container. If the swap or any check after it fails, the previous release is restored automatically; a failure before the swap (pull, dump, migrate) leaves the running release untouched, though a failed migrate may have applied part of the schema. The droplet keeps the images of the last five releases (listed in `/opt/prosbase/.releases`); every release stays in GHCR. The web image is built with the repository variable `VITE_GA_MEASUREMENT_ID`, and the deploy fails when it is empty.

**Datastores are never touched by a deploy.** Postgres, Mongo, Redis and cache-redis are not recreated, started or changed by `deploy.yml`. Before pulling anything, the deploy compares each running datastore container with `docker-compose.yml`. If one differs, the deploy stops and nothing changes. Recreating a datastore is a deliberate step:

`up` recreates only a service whose configuration changed, so the steps below leave unchanged datastores running.

1. Take a dump: `sudo install -d -m 700 /var/backups/prosbase`, then `scripts/backup.sh`, or by hand `docker compose exec -T postgres pg_dump -U prosbase -Fc prosbase > /var/backups/prosbase/pre-maintenance.dump`.
2. `cd /opt/prosbase && git checkout --force --detach <commit of the failed run>`. The compose files must be the ones the run deploys.
3. In a quiet window, one at a time: `docker compose up -d --no-deps --wait cache-redis`, then `mongo`, then `postgres` (a few seconds of database downtime; the app reconnects).
4. Save Redis state, since the queues live only in memory: `docker compose exec redis redis-cli BGSAVE`, and wait until `docker compose exec redis redis-cli INFO persistence` shows `rdb_bgsave_in_progress:0`. Then `docker compose up -d --no-deps --wait redis`. The snapshot stays in the `redis_data` volume and is loaded at start.
5. Re-run the failed deploy from the Actions page. The guard now passes.

**Rollback (application code).** Run the `Rollback Production` workflow (`.github/workflows/rollback.yml`) with an empty `sha` to go to the release deployed before the live one in `/opt/prosbase/.releases`, or with the full SHA of an earlier commit on `main` that has images: any commit deployed since images moved to GHCR (pushes that changed only Markdown or desktop files build none), or an older release `.releases` still lists, whose images exist only on the droplet. Images the droplet no longer keeps are pulled from GHCR, which has no retention policy yet, so the horizon is the oldest release there. A rollback does not add its target to `.releases`, so after rolling back to a release pulled from GHCR, an empty `sha` refuses and asks for one. Then revert the bad commit on `main`. Otherwise the next push deploys it again. Rollback changes no schema. If the rolled-back release's compose datastore section differs from the running datastores, the next deploy refuses to run. That is intended.

**Schema rule that makes rollback safe.** A release may only change the schema in ways the previous release can run against: a new nullable column, a new table, a new index. Drops and renames ship one release later. Reverting a change that added columns leaves them in place, which is harmless. Reverting a change that dropped or renamed something is a manual database job.

**Building on the droplet (GHCR or Actions down).** The compose file has no `build:` sections, so a hotfix is built by hand under the names the compose file expects. In `/opt/prosbase`:

1. `exec 9>/var/lock/prosbase-droplet.lock && flock 9`, then `git fetch origin main && git checkout --force --detach <sha>`.
2. Stop `worker` and `match-worker` if memory is short (a build needs about 1 GB). `docker build -f packages/db/Dockerfile -t ghcr.io/jubstaaa/prosbase-v2/migrate:<sha> .`, the same for `apps/api` (`api`) and `apps/worker` (`worker`), and `apps/web` (`web`) with `--build-arg VITE_GA_MEASUREMENT_ID=<the repository variable>`.
3. If the schema changed, take a dump first (Backups below), then `RELEASE=<sha> docker compose run --rm --no-deps -T migrate`.
4. `RELEASE=<sha> docker compose up -d --no-deps --no-build --wait api worker match-worker esports-worker`, then the same for `web`.
5. Tag each image `:current`, then `echo <sha> > .release && echo <sha> >> .releases`, so the next deploy treats it as the previous release.

## Backups

`scripts/backup.sh` dumps Postgres in custom format and archives the droplet's own configuration (`/opt/prosbase/.env`, the firewall script and its systemd unit, `/etc/prosbase`, the tunnel origin certificate (`/root/.cloudflared-preview`), `authorized_keys` and root's crontab). It encrypts both with `BACKUP_ENCRYPTION_KEY`, checks that each decrypts and lists, uploads them to `BACKUP_BUCKET`, and keeps the newest 14 uploads and the newest 2 local copies, counted separately for config, Postgres and Mongo. DigitalOcean's own droplet backups are off, so the config archive is what rebuilds the server state this repo does not hold. Local copies are few on purpose: the database is about 11 GB and the droplet's disk is small. Mongo is included only with `BACKUP_MONGO=1`. Setup, owner, once:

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

- **GitHub secrets** (environment `production`, which only `main` can deploy to; never repository-level, where any branch's workflow could read them): `DO_HOST`, `DO_SSH_KEY` (an ed25519 key installed with `restrict` in the `deploy` user's `authorized_keys`, rotated 2026-11-26). `DO_HOST_FINGERPRINT`: the SHA256 fingerprint of the droplet's **ECDSA** host key (`ssh-keygen -l -E sha256 -f /etc/ssh/ssh_host_ecdsa_key.pub`, the `SHA256:...` part), which is the key the action's Go SSH client negotiates; the ED25519 fingerprint fails with "host key fingerprint mismatch". A failed deploy is reported by GitHub's own failed-workflow email. **Repository variables** `DEPLOY_SSH_USER` = `deploy` (unset means `root`), and `VITE_GA_MEASUREMENT_ID`, the Google Analytics ID built into the web image (the deploy fails when it is empty). The GHCR packages `migrate`, `api`, `worker` and `web` are created by the first deploy and linked to this repository, which is what lets the jobs' own `GITHUB_TOKEN` push and pull them; a package recreated by hand needs this repository given Actions access in its settings. The `deploy` user has `docker` group membership and ownership of `/opt/prosbase`, `/var/lock/prosbase-droplet.lock` and `/var/backups/prosbase`. It reads the repository with a copy of root's GitHub deploy key (`~/.ssh/id_ed25519` and `known_hosts`); root has the checkout in `safe.directory` because the nightly backup cron still runs as root.
- **Desktop release secrets**: `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` sign the updater artefacts; `DESKTOP_SPACES_KEY` and `DESKTOP_SPACES_SECRET` upload them to the `prosbase-desktop-updates` bucket. The matching public key is `plugins.updater.pubkey` in `apps/desktop/src-tauri/tauri.conf.json`. See [CONTRIBUTING.md](../CONTRIBUTING.md#the-updater-signing-key) before touching the key.
- **Checkout**: `/opt/prosbase` with `.env` (from `.env.example`). The deploy's `git clean` keeps it.
- **Cloudflare**: `prosbase.com`, `www` and `beta` are proxied CNAMEs to the `prosbase-production` tunnel (since 2026-11-19), served by the `cloudflared` service in the `tunnel` profile with `TUNNEL_TOKEN` from `.env`. The tunnel was created from the CLI with the origin certificate in `/root/.cloudflared-preview`. Minimum TLS is 1.2. The SSL/TLS mode is still `flexible` on purpose: no record reaches the origin directly any more, and `flexible` keeps the emergency rollback (A records back to the droplet's port 80) working. `beta.` and `www.` redirects are done in `apps/web/server`, not at the edge.
- **Origin firewall**: `web` publishes no host port, so the API's rate limits can trust `CF-Connecting-IP`: every request arrives through the tunnel. `/usr/local/bin/prosbase-firewall.sh` and `prosbase-firewall.service` (rules in the `DOCKER-USER` chain that limit port 80 to Cloudflare's ranges, since Docker-published ports bypass `ufw`) are still installed and have nothing to filter. They matter again only if the emergency rollback below publishes port 80; reinstall them if the droplet is rebuilt.
- **Database roles**: the API and workers connect as `prosbase_app` (`POSTGRES_APP_PASSWORD` in `.env`), which can read and write rows but not create, alter, drop or truncate tables; only `migrate` connects as the owner. To recreate it, as the owner: `CREATE ROLE prosbase_app LOGIN PASSWORD '...'`, then `GRANT CONNECT ON DATABASE prosbase`, `GRANT USAGE ON SCHEMA public`, `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public`, `GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public`, and the same two grants as `ALTER DEFAULT PRIVILEGES FOR ROLE prosbase IN SCHEMA public` so new tables are covered.

## Cloudflare Tunnel (production)

Since 2026-11-19 all production traffic arrives through the `prosbase-production` tunnel: `cloudflared` (compose profile `tunnel`, started once with `docker compose --profile tunnel up -d --no-deps cloudflared`, never by a deploy) connects out to Cloudflare and forwards to `http://web:80` on the compose network. The tunnel was created from the CLI on the droplet with the origin certificate in `/root/.cloudflared-preview` (`docker run --rm -v /root/.cloudflared-preview:/home/nonroot/.cloudflared cloudflare/cloudflared:<version> tunnel ...`), so its credentials never left the server. Check it with `docker compose logs --tail 20 cloudflared` ("Registered tunnel connection"). The directory name is historical: it was first made for the preview tunnel, which is gone, and it now holds the production tunnel's certificate. Never delete it with preview leftovers; it is in the config backup.

**Emergency rollback (tunnel down).** Put `'80:80'` back on `web` and redeploy, then recreate the `prosbase.com`, `www` and `beta` records as proxied A records to the droplet's IP. This is why the SSL/TLS mode stays `flexible`. Remove both again once the tunnel is healthy.

**Still open.** Switching the SSL/TLS mode to `Full` would end that fallback, so it waits until the fallback is no longer wanted.

## Worker diagnostics

- `LOG_LEVEL=debug` in `/opt/prosbase/.env` adds a line per BullMQ job and per skipped loop tick. Restart the service to apply it.
- `docker compose kill -s SIGUSR2 <service>` asks a worker process for a heap snapshot (`apps/worker`, heap-snapshot module). Two snapshots taken some time apart, compared in Chrome DevTools, show what is piling up. Writing one pauses the process for a few seconds.
- Worker healthchecks read a heartbeat file the process writes every 30 seconds while Redis answers and its consumers run; the container turns unhealthy once the file is older than 90 seconds. Docker does not restart an unhealthy container by itself: the status gates the deploy's `--wait` and shows in `docker ps`.

## Database connections

Each service that connects to Postgres sets `PGAPPNAME` to its compose service name (`migrate`, `api`, `worker`, `match-worker`, and `esports-worker`), which postgres.js and drizzle-kit send as `application_name`. To see who holds connections or runs a slow query:

```bash
docker compose exec postgres psql -U prosbase -c "SELECT application_name, state, count(*) FROM pg_stat_activity WHERE datname = 'prosbase' GROUP BY 1, 2 ORDER BY 3 DESC"
```
