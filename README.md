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
│   ├── api/          # Hono API server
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

Requires Bun 1.3.6 (see `packageManager`) and Docker. The desktop app also needs Rust and `cargo install tauri-cli`.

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
- **Desktop**: a `desktop-v*` tag runs the checks, verifies the tag is on `main` and matches `tauri.conf.json`, and creates a draft GitHub release (`.github/workflows/desktop-release.yml`). See [`apps/desktop/README.md`](apps/desktop/README.md).

### Deploy, rollback and restore

**What a deploy does.** Checks that each datastore matches the compose file, and that at least 8 GB is free under Docker's data root; if not, it stops before building and asks for `docker builder prune`. Builds the four images on the droplet, tagged with the commit SHA. Takes a pre-migration dump when the schema changed, and always when there is no `.release` on the droplet (a failed dump then stops the deploy). The last two dumps are kept. Runs `migrate`. Swaps the API and workers, then `web`. Waits for healthchecks, checks that no worker restarted within 20 seconds of the last swap, and requests `/api/health` through the web container. If any step fails, the previous release is restored automatically. The last five releases are kept on the droplet in `/opt/prosbase/.releases`.

**Datastores are never touched by a deploy.** Postgres, Mongo, Redis and cache-redis are not recreated, started or changed by `deploy.yml`. Before any build, the deploy compares each running datastore container with `docker-compose.yml`. If one differs, the deploy stops and nothing changes. Recreating a datastore is a deliberate step:

`up` recreates only a service whose configuration changed. Against the commit that is live now (`25dd8845a3b15e7d55d44d6d31c0767f80bf41c3`), all four datastore services change in this release: logging and healthchecks everywhere, and a 60-second stop grace period on Postgres and Mongo. So all four are recreated by the steps below.

1. Take a dump: `sudo install -d -m 700 /var/backups/prosbase`, then `scripts/backup.sh`, or by hand `docker compose exec -T postgres pg_dump -U prosbase -Fc prosbase > /var/backups/prosbase/pre-maintenance.dump`.
2. `cd /opt/prosbase && git checkout --force --detach <commit of the failed run>`. The compose files must be the ones the run deploys.
3. In a quiet window, one at a time: `docker compose up -d --no-deps --wait cache-redis`, then `mongo`, then `postgres` (a few seconds of database downtime; the app reconnects).
4. Save Redis state, since the queues live only in memory: `docker compose exec redis redis-cli BGSAVE`, and wait until `docker compose exec redis redis-cli INFO persistence` shows `rdb_bgsave_in_progress:0`. Then `docker compose up -d --no-deps --wait redis`. The snapshot stays in the `redis_data` volume and is loaded at start.
5. Re-run the failed deploy from the Actions page. The guard now passes.

**First deploy of this change (one time, owner).** Do these in order. Production runs the old release until the application is swapped in step 4.

1. Seed the rollback target on the droplet, before merging. Use the commit that is running now, `25dd8845a3b15e7d55d44d6d31c0767f80bf41c3`, not `git rev-parse HEAD`: step 2 above moves HEAD.
    ```bash
    cd /opt/prosbase
    OLD=25dd8845a3b15e7d55d44d6d31c0767f80bf41c3
    docker tag prosbase-api:latest prosbase/api:$OLD
    docker tag prosbase-worker:latest prosbase/worker:$OLD
    docker tag prosbase-web:latest prosbase/web:$OLD
    docker tag prosbase-migrate:latest prosbase/migrate:$OLD
    echo $OLD > .release && echo $OLD > .releases
    ```
    The `prosbase/*:$OLD` tags are what the deploy and `rollback.yml` check for. The old compose file does not name images by release: it runs `prosbase-*:latest`, so rolling back to `$OLD` runs those. Keep the `prosbase-*:latest` images until `$OLD` has left `.releases`, which is after five later releases. Deleting them earlier leaves the default rollback target unable to start.
2. Merge to `main`. The deploy stops at the datastore guard, before any build. Nothing running changes.
3. Run the datastore maintenance steps above, using the commit of that failed run.
4. Re-run the failed deploy. Afterwards `/opt/prosbase/.releases` lists `$OLD` and the new commit.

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

- **GitHub secrets**: `DO_HOST`, `DO_SSH_KEY`. Recommended: `DO_HOST_FINGERPRINT` (from `ssh-keygen -l -f /etc/ssh/ssh_host_ed25519_key.pub` on the droplet; without it the SSH host key is not verified). Optional: `DEPLOY_DISCORD_WEBHOOK_URL` for failure notices. **Repository variable** `DEPLOY_SSH_USER`: unset means `root`. Set it to `deploy` after the user exists, with `docker` group membership and ownership of `/opt/prosbase`, `/opt/prosbase-preview`, `/var/lock/prosbase-droplet.lock` and `/var/backups/prosbase`.
- **Checkouts**: `/opt/prosbase` with `.env` (from `.env.example`), and `/opt/prosbase-preview` with `.env.preview` (from `.env.preview.example`). The deploy's `git clean` keeps only those files.
- **Cloudflare**: `prosbase.com`, `www` and `beta` are proxied CNAMEs to the `prosbase-production` tunnel (since 2026-11-19), served by the `cloudflared` service in the `tunnel` profile with `TUNNEL_TOKEN` from `.env`. The tunnel was created from the CLI with the origin certificate in `/root/.cloudflared-preview`. Minimum TLS is 1.2. The SSL/TLS mode is still `flexible` on purpose: no record reaches the origin directly any more, and `flexible` keeps the emergency rollback (A records back to the droplet's port 80) working. `beta.` and `www.` redirects are done in `apps/web/serve.ts`, not at the edge.
- **Origin firewall**: port 80 is restricted to Cloudflare's IP ranges by rules in the `DOCKER-USER` iptables chain (Docker-published ports bypass `ufw`, so the filter has to live there). `/usr/local/bin/prosbase-firewall.sh` fetches Cloudflare's ranges and installs the rules; `prosbase-firewall.service` (systemd, after `docker.service`) reapplies them on boot. Both exist only on the droplet and must be reinstalled if it is rebuilt. Verified on 2026-11-18: a direct request to the origin IP times out. The API's rate limits key on `CF-Connecting-IP`, which is only trustworthy while this filter (or the tunnel below) is in place.
- **Database roles**: the API, workers and the web build connect as `prosbase_app` (`POSTGRES_APP_PASSWORD` in `.env`), which can read and write rows but not create, alter, drop or truncate tables; only `migrate` connects as the owner. To recreate it, as the owner: `CREATE ROLE prosbase_app LOGIN PASSWORD '...'`, then `GRANT CONNECT ON DATABASE prosbase`, `GRANT USAGE ON SCHEMA public`, `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public`, `GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public`, and the same two grants as `ALTER DEFAULT PRIVILEGES FOR ROLE prosbase IN SCHEMA public` so new tables are covered.
- **Preview**: read-only roles `prosbase_ro` in Postgres (SELECT only, read-only transactions) and Mongo (`read` on `prosbase`), reached over the `prosbase_readonly` network that only Postgres and Mongo share with it (created by the production compose file, so production must be deployed first); a Cloudflare tunnel whose token is `TUNNEL_TOKEN` in `.env.preview`; the `noindex` header for the preview host is a Cloudflare rule, not application code.

### Cutover to the Cloudflare Tunnel (production)

Goal: remove the public origin. The tunnel's connection to Cloudflare is encrypted, so once traffic uses it, the `flexible` plaintext hop no longer exists. The compose file already has the `cloudflared` service behind the `tunnel` profile. A normal deploy never starts it. The steps are ordered, and each one can be reversed.

The tunnel's origin is `http://web:80`, the container port, not the host port. Port 80 on the host stays published until step 5, so nothing changes for visitors until step 4.

1. **Create the tunnel** from the CLI on the droplet, with the origin certificate the preview tunnel already uses, so its credentials never leave the server: `docker run --rm -v /root/.cloudflared-preview:/home/nonroot/.cloudflared cloudflare/cloudflared:2026.10.3 tunnel create prosbase-production`. Then write its token into `/opt/prosbase/.env` as `TUNNEL_TOKEN=` (`... tunnel token prosbase-production`). The origin comes from the compose command (`--url http://web:80`), not from a dashboard config. _Reverse:_ `... tunnel delete prosbase-production`. Done on 2026-11-19.
2. **Start the connector** on the droplet. Run `cd /opt/prosbase && docker compose --profile tunnel up -d --no-deps cloudflared`. Check `docker compose logs --tail 20 cloudflared` for "Registered tunnel connection", and check the tunnel shows healthy in the dashboard. _Reverse:_ `docker compose stop cloudflared`. Traffic is unaffected because DNS still points at the droplet.
3. **Test the path before DNS moves.** Route a temporary name to the tunnel (`... tunnel route dns prosbase-production origin-test.prosbase.com`), then run `curl -sS https://origin-test.prosbase.com/api/health` and load `/` in a browser. Then delete its CNAME. _Reverse:_ delete the CNAME.
4. **Switch DNS.** `... tunnel route dns --overwrite-dns prosbase-production <name>` for `prosbase.com`, `www.prosbase.com` and `beta.prosbase.com` replaces each A record with a proxied CNAME to the tunnel. Keep the orange cloud on. _Reverse:_ recreate the three A records as proxied records to the droplet's IP. Do this quickly if visitors report errors. Expect a short window of errors while the records change.
5. **Verify, then wait about an hour.** `curl -sI https://prosbase.com/` shows the expected response, and the web container logs show requests. Check the Cloudflare analytics for the three names. _Reverse:_ step 4's reverse.
6. **Close the public port.** Done on 2026-11-19, about an hour after the DNS switch: `web` publishes no port, and the deploy and rollback health checks run inside the web container. The `DOCKER-USER` rules for port 80 have nothing left to filter. _Reverse:_ put `'80:80'` back on `web` and redeploy, which is also what the emergency A-record rollback needs.
7. **Set Cloudflare TLS settings** only after steps 4 and 5 are stable. Set the SSL/TLS mode to `Full`. Under Edge Certificates, set the minimum TLS version to 1.2. Enable HSTS with a short `max-age` first, and raise it later, since HSTS is slow to undo. _Reverse:_ each setting is reversible in the same panel.

Preview is unaffected: `docker-compose.preview.yml` has its own tunnel (`TUNNEL_TOKEN` in `.env.preview`), now pointing at `web-preview:80`, which the next preview deploy applies.
