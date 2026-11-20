# Prosbase

A League of Legends pro player tracking platform: leaderboards, probuilds, live games and esports data.

## Tech Stack

| Layer                     | Technology                           |
| ------------------------- | ------------------------------------ |
| Runtime / package manager | Bun                                  |
| Monorepo                  | Bun workspaces + Turborepo           |
| API                       | Hono                                 |
| Web                       | React + Vite + Tailwind CSS + HeroUI |
| Database                  | PostgreSQL (Drizzle ORM)             |
| Match data                | MongoDB                              |
| Cache / queues            | Redis + BullMQ                       |
| Riot API                  | twisted                              |
| Esports data              | lolesports.com feeds, Fandom wiki    |
| Media                     | DigitalOcean Spaces (S3)             |
| Desktop                   | Tauri (Rust + React)                 |

## Project Structure

```
prosbase-v2/
├── apps/
│   ├── api/          # Hono API server, one folder per feature (see apps/api/README.md)
│   ├── web/          # React SPA (Vite); also serves the OBS overlay at /stream-overlay
│   ├── worker/       # BullMQ workers, run as three processes (see below)
│   └── desktop/      # PROSBASE Stream Manager (Tauri, Windows)
├── packages/
│   ├── db/           # Drizzle schema and Postgres connection
│   ├── match-db/     # MongoDB match storage
│   ├── riot-api/     # Riot API client wrapper
│   ├── lolesports/   # lolesports.com client, live-frame parsing, win model
│   ├── types/        # Shared TypeScript types
│   └── ui/           # Shared constants and helpers
├── scripts/          # Backup and restore, desktop version bump, k6 load test
├── docker-compose.dev.yml        # Local Postgres, Mongo, Redis
├── docker-compose.yml            # Production stack
└── docker-compose.preview.yml    # Review environment for a preview/* branch
```

The worker runs as three processes, each with its own entry point in `apps/worker/src`:

| Entry        | Production service | Does                                                                                                                                            |
| ------------ | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`   | `worker`           | Schedulers, leaderboard, match collection, ghost discovery, summoner refresh, season archive, stream status, Leaguepedia esports and stats sync |
| `match.ts`   | `match-worker`     | Turns collected match ids into probuilds                                                                                                        |
| `esports.ts` | `esports-worker`   | Polls lolesports.com for schedule and live games, records games                                                                                 |

## Getting Started

Requires the Bun version in `packageManager` (1.4.4; the Docker images use the same one) and Docker. The desktop app also needs Rust and `cargo install tauri-cli`.

```bash
bun install

# Environment: copy the example, then link it into the apps that read it
cp .env.example .env
ln -s ../../.env apps/api/.env
ln -s ../../.env apps/web/.env
ln -s ../../.env apps/worker/.env

# Postgres, Mongo and Redis (requires Docker)
bun run dev:db

# Create the schema. pg_trgm comes first: the trigram indexes need it, and push cannot install extensions.
cd packages/db
export DATABASE_URL=postgresql://prosbase:prosbase@localhost:5432/prosbase
bun run scripts/ensure-extensions.ts && bun run db:push
cd ../..

# API + web + main worker
bun run dev
```

| Service            | URL                   |
| ------------------ | --------------------- |
| Web                | http://localhost:3000 |
| API                | http://localhost:3001 |
| Desktop dev server | http://localhost:3003 |

The local database starts empty and nothing is seeded. Data appears only after the main worker has run with a valid `RIOT_API_KEY` and players have been created in `/dashboard`.

`bun run dev` starts only the main worker. Run the other two when you need them:

```bash
cd apps/worker
bun run src/match.ts
bun run src/esports.ts
```

### Commands

| Command                   | Does                                                     |
| ------------------------- | -------------------------------------------------------- |
| `bun run dev`             | API, web and main worker in watch mode                   |
| `bun run dev:db`          | Start the local databases                                |
| `bun run dev:all`         | `dev:db` then `dev`                                      |
| `bun run dev:desktop`     | Desktop app in dev mode (needs Rust and the Tauri CLI)   |
| `bun run test`            | Run the test suite (`bun test`)                          |
| `bun run type-check`      | Type-check every workspace                               |
| `bun run lint`            | ESLint every workspace and `scripts/`                    |
| `bun run format`          | Prettier (`format:check` only reports, as CI does)       |
| `bun run release:desktop` | Bump, tag and release the desktop app (from `main` only) |

### Environment Variables

Every variable the code and the compose files read is listed, with comments, in [`.env.example`](.env.example). The API refuses to start without `ADMIN_PASSWORD` and `JWT_SECRET`; `DATABASE_URL`, `MONGODB_URL`, `REDIS_URL` and `RIOT_API_KEY` are needed for anything useful. The review environment has its own list in [`.env.preview.example`](.env.preview.example).

### Admin Panel

Go to `/dashboard/login` and enter `ADMIN_PASSWORD`.

## Deployment

- **Checks**: `.github/workflows/check.yml` runs on every pull request and before every deploy: lint, format, type-check, tests, `bun audit`, and a check that the Dockerfiles use the `packageManager` Bun. Desktop changes add `cargo fmt`, `clippy`, `cargo test` and `cargo audit` on Windows. Dependabot (`.github/dependabot.yml`) opens grouped weekly PRs for Bun packages, Cargo crates, GitHub Actions and the Bun and `cloudflared` images; datastore images are upgraded by hand.
- **Production**: a push to `main` runs the checks. If they pass, `.github/workflows/deploy.yml` deploys that exact commit to the droplet (`docker-compose.yml`). A push that changes only Markdown or desktop files does not deploy.
- **Schema**: there are no migration files. The `migrate` service runs `packages/db/scripts/ensure-extensions.ts` and then `drizzle-kit push` on every deploy, diffing `packages/db/src/schema` against the live database. Consequences: SQL written anywhere else is never applied (extensions go in `ensure-extensions.ts`); a renamed column is a drop plus an add unless it is done in two deploys; a unique index over existing duplicates fails the deploy, so data fixes such as `packages/db/scripts/dedupe-match-info.ts` must be run by hand first.
- **Preview**: a push to a `preview/*` branch deploys that branch to the single review slot (`.github/workflows/preview.yml`, `docker-compose.preview.yml`); the latest push to any `preview/*` branch owns it. Deleting the branch, or running the workflow manually with `action: teardown`, frees it. The preview reads production data through read-only roles and runs no schema push, so writes fail and a branch that changes the schema cannot be previewed until that schema is live. Preview and production have separate deploy queues and share the droplet lock.
- **Desktop**: a `desktop-v*` tag runs the checks, verifies the tag is on `main` and matches `tauri.conf.json`, and creates a draft GitHub release (`.github/workflows/desktop-release.yml`); the signed installers wait, private, in the `prosbase-desktop-updates` Spaces bucket. Publishing the draft runs `.github/workflows/desktop-publish.yml`, which makes that version public and points `desktop/latest.json` at it, so installed apps offer the update. See [`apps/desktop/README.md`](apps/desktop/README.md).

### Deploy, rollback and restore

**What a deploy does.** Checks that each datastore matches the compose file, and that at least 8 GB is free under Docker's data root; if not, it stops before building and asks for `docker builder prune`. Builds the four images on the droplet, tagged with the commit SHA. Takes a pre-migration dump when the schema changed, and always when there is no `.release` on the droplet (a failed dump then stops the deploy). The last two dumps are kept. Runs `migrate`. Swaps the API and workers, then `web`. Waits for healthchecks, checks that no worker restarted within 20 seconds of the last swap, and requests `/api/health` through the web container. If any step fails, the previous release is restored automatically. The last five releases are kept on the droplet in `/opt/prosbase/.releases`.

**Datastores are never touched by a deploy.** Postgres, Mongo, Redis and cache-redis are not recreated, started or changed by `deploy.yml`. Before any build, the deploy compares each running datastore container with `docker-compose.yml`. If one differs, the deploy stops and nothing changes. Recreating a datastore is a deliberate step:

`up` recreates only a service whose configuration changed, so the steps below leave unchanged datastores running.

1. Take a dump: `sudo install -d -m 700 /var/backups/prosbase`, then `scripts/backup.sh`, or by hand `docker compose exec -T postgres pg_dump -U prosbase -Fc prosbase > /var/backups/prosbase/pre-maintenance.dump`.
2. `cd /opt/prosbase && git checkout --force --detach <commit of the failed run>`. The compose files must be the ones the run deploys.
3. In a quiet window, one at a time: `docker compose up -d --no-deps --wait cache-redis`, then `mongo`, then `postgres` (a few seconds of database downtime; the app reconnects).
4. Save Redis state, since the queues live only in memory: `docker compose exec redis redis-cli BGSAVE`, and wait until `docker compose exec redis redis-cli INFO persistence` shows `rdb_bgsave_in_progress:0`. Then `docker compose up -d --no-deps --wait redis`. The snapshot stays in the `redis_data` volume and is loaded at start.
5. Re-run the failed deploy from the Actions page. The guard now passes.

**Rollback (application code).** Run the `Rollback Production` workflow (`.github/workflows/rollback.yml`) with an empty `sha` to go to the previous release, or with a kept commit SHA. Then revert the bad commit on `main`. Otherwise the next push deploys it again. Rollback changes no schema. If the rolled-back release's compose datastore section differs from the running datastores, the next deploy refuses to run. That is intended.

**Schema rule that makes rollback safe.** A release may only change the schema in ways the previous release can run against: a new nullable column, a new table, a new index. Drops and renames ship one release later. Reverting a change that added columns leaves them in place, which is harmless. Reverting a change that dropped or renamed something is a manual database job.

**Backups.** `scripts/backup.sh` dumps Postgres in custom format and archives the droplet's own configuration (`/opt/prosbase/.env`, the preview `.env.preview`, the firewall script and its systemd unit, `/etc/prosbase`, the preview tunnel credentials, `authorized_keys` and root's crontab). It encrypts both with `BACKUP_ENCRYPTION_KEY`, checks that each decrypts and lists, uploads them to `BACKUP_BUCKET`, and keeps the newest 14 uploads and the newest 2 local copies, counted separately for config, Postgres and Mongo. DigitalOcean's own droplet backups are off, so the config archive is what rebuilds the server state this repo does not hold. Local copies are few on purpose: the database is about 11 GB and the droplet's disk is small. Mongo is included only with `BACKUP_MONGO=1`. Setup, owner, once:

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

### Server prerequisites (not in this repo)

The compose files assume the following already exists. Recreate it when the droplet is rebuilt.

- **GitHub secrets**: `DO_HOST`, `DO_SSH_KEY`. `DO_HOST_FINGERPRINT`: the SHA256 fingerprint of the droplet's **ECDSA** host key (`ssh-keygen -l -E sha256 -f /etc/ssh/ssh_host_ecdsa_key.pub`, the `SHA256:...` part), which is the key the action's Go SSH client negotiates; the ED25519 fingerprint fails with "host key fingerprint mismatch". A failed deploy is reported by GitHub's own failed-workflow email. **Repository variable** `DEPLOY_SSH_USER` = `deploy` (unset means `root`). The `deploy` user has `docker` group membership and ownership of `/opt/prosbase`, `/opt/prosbase-preview`, `/var/lock/prosbase-droplet.lock` and `/var/backups/prosbase`. It reads the repository with a copy of root's GitHub deploy key (`~/.ssh/id_ed25519` and `known_hosts`); root has both checkouts in `safe.directory` because the nightly backup cron still runs as root.
- **Checkouts**: `/opt/prosbase` with `.env` (from `.env.example`), and `/opt/prosbase-preview` with `.env.preview` (from `.env.preview.example`). The deploy's `git clean` keeps only those files.
- **Cloudflare**: `prosbase.com`, `www` and `beta` are proxied CNAMEs to the `prosbase-production` tunnel (since 2026-11-19), served by the `cloudflared` service in the `tunnel` profile with `TUNNEL_TOKEN` from `.env`. The tunnel was created from the CLI with the origin certificate in `/root/.cloudflared-preview`. Minimum TLS is 1.2. The SSL/TLS mode is still `flexible` on purpose: no record reaches the origin directly any more, and `flexible` keeps the emergency rollback (A records back to the droplet's port 80) working. `beta.` and `www.` redirects are done in `apps/web/serve.ts`, not at the edge.
- **Origin firewall**: `web` publishes no host port, so the API's rate limits can trust `CF-Connecting-IP`: every request arrives through the tunnel. `/usr/local/bin/prosbase-firewall.sh` and `prosbase-firewall.service` (rules in the `DOCKER-USER` chain that limit port 80 to Cloudflare's ranges, since Docker-published ports bypass `ufw`) are still installed and have nothing to filter. They matter again only if the emergency rollback below publishes port 80; reinstall them if the droplet is rebuilt.
- **Database roles**: the API, workers and the web build connect as `prosbase_app` (`POSTGRES_APP_PASSWORD` in `.env`), which can read and write rows but not create, alter, drop or truncate tables; only `migrate` connects as the owner. To recreate it, as the owner: `CREATE ROLE prosbase_app LOGIN PASSWORD '...'`, then `GRANT CONNECT ON DATABASE prosbase`, `GRANT USAGE ON SCHEMA public`, `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public`, `GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public`, and the same two grants as `ALTER DEFAULT PRIVILEGES FOR ROLE prosbase IN SCHEMA public` so new tables are covered.
- **Preview**: read-only roles `prosbase_ro` in Postgres (SELECT only, read-only transactions) and Mongo (`read` on `prosbase`), reached over the `prosbase_readonly` network that only Postgres and Mongo share with it (created by the production compose file, so production must be deployed first); a Cloudflare tunnel whose token is `TUNNEL_TOKEN` in `.env.preview`; the `noindex` header for the preview host is a Cloudflare rule, not application code.

### Cloudflare Tunnel (production)

Since 2026-11-19 all production traffic arrives through the `prosbase-production` tunnel: `cloudflared` (compose profile `tunnel`, started once with `docker compose --profile tunnel up -d --no-deps cloudflared`, never by a deploy) connects out to Cloudflare and forwards to `http://web:80` on the compose network. The tunnel was created from the CLI on the droplet with the origin certificate in `/root/.cloudflared-preview` (`docker run --rm -v /root/.cloudflared-preview:/home/nonroot/.cloudflared cloudflare/cloudflared:<version> tunnel ...`), so its credentials never left the server. Check it with `docker compose logs --tail 20 cloudflared` ("Registered tunnel connection").

**Emergency rollback (tunnel down).** Put `'80:80'` back on `web` and redeploy, then recreate the `prosbase.com`, `www` and `beta` records as proxied A records to the droplet's IP. This is why the SSL/TLS mode stays `flexible`. Remove both again once the tunnel is healthy.

**Still open.** Switching the SSL/TLS mode to `Full` would end that fallback, so it waits until the fallback is no longer wanted.

Preview has its own tunnel (`TUNNEL_TOKEN` in `.env.preview`) pointing at `web-preview:80`.
