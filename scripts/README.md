# Operations

Scripts and steps run by hand on the production droplet (`/opt/prosbase`). How a release ships is under [Deployment](#deployment), the rollback in the [root README](../README.md#rollback). Read a whole step before running it: several stop the site or replace data.

## Deployment

What `.github/workflows/deploy.yml` does on a push to `main`; the [root README](../README.md#deployment) has the summary and the rollback.

- **Images.** `docker-bake.hcl` builds the four images (`migrate`, `api`, `worker`, `web`). Every pull request builds them, runs them as the Kamal configs do (`scripts/deploy/smoke.sh`: datastores from `compose.prod.yaml`, `migrate`, then all five processes until healthy), pushes them to `ghcr.io/jubstaaa/prosbase-v2/<image>` under the git tree hash and attests their provenance. On `main` the deploy reuses the images of the pull request with the same tree and tags them with the commit SHA; it builds them again only when none exist. The web image takes the repository variable `VITE_GA_MEASUREMENT_ID`, and the build fails when it is empty.
- **What a deploy does.** It checks that all four images are attested from the commit's tree, then over SSH as `deploy` runs `scripts/deploy/prepare.sh`: a lock, a checkout of the commit in `/opt/prosbase`, the datastore guard below, a 4 GB free-space check, a pre-migration dump when `packages/db/src/schema` changed since the live release (the last two dumps are kept in `/var/backups/prosbase`), a read-only plan of the schema changes in the log, then `migrate` by its verified digest. Then Kamal deploys `config/deploy.api.yml`, `config/deploy.worker.yml` and `config/deploy.web.yml` in that order: each new container boots beside the old one, the old one stops only when the new one is healthy (the proxy health check for `api` and `web`, the image `HEALTHCHECK` heartbeat for the workers), and a failed boot leaves the old one running. The run ends with a request to `https://prosbase.com`. A failure opens a `deploy-failure` issue naming the release before it; since each service switches on its own, production can then run a mix of the two releases until you roll back or fix forward. The next successful deploy closes the issue.
- **Secrets.** Kamal passes no secrets. `/opt/prosbase/.env` stays the single source; `scripts/deploy/write-env.sh` writes `.env.api`, `.env.worker` and `.env.migrate` next to it (mode 0400, owned by `deploy`, uid 1000 like the images' `bun` user), each with only what that process needs and the datastore URLs built in. The API and worker containers mount theirs at `/run/secrets/app.env` and read it with `bun --env-file`; `web` gets no secrets. After editing `.env`, as `deploy`: `scripts/deploy/write-env.sh`, then `docker restart $(docker ps -q --filter label=service=prosbase-api --filter label=service=prosbase-worker)`.
- **Datastore guard.** Postgres, Mongo, Redis and cache-redis are not recreated, started or changed by a deploy. If a running datastore container differs from `compose.prod.yaml`, the deploy stops and nothing changes. Recreating a datastore is a deliberate step: see [Recreating a datastore](#recreating-a-datastore).

## Server prerequisites

`compose.prod.yaml` and the Kamal configs assume the following exists outside this repository. Recreate it when the droplet is rebuilt.

- **GitHub secrets** (environment `production`, which only `main` can deploy to; never repository-level, where any branch's workflow could read them): `DO_HOST`, `DO_SSH_KEY` (an ed25519 key installed with `restrict` in the `deploy` user's `authorized_keys`; Kamal needs no forwarding or terminal) and `DO_KNOWN_HOSTS`, the droplet's `known_hosts` lines taken from a trusted connection (`ssh-keygen -F <host>`), never from a fresh `ssh-keyscan` in CI. **Repository variable**: `VITE_GA_MEASUREMENT_ID`. The GHCR packages `migrate`, `api`, `worker` and `web` are linked to this repository, which lets the jobs' own `GITHUB_TOKEN` push and pull them; a package recreated by hand needs this repository given Actions access in its settings. The `deploy` user (uid 1000, the images' `bun` user) is in the `docker` group, owns `/opt/prosbase`, `/var/lock/prosbase-droplet.lock` and `/var/backups/prosbase`, and reads the repository with a copy of root's GitHub deploy key; root has the checkout in `safe.directory` because the nightly backup cron still runs as root. Kamal keeps its own state in `~deploy/.kamal`.
- **Checkout**: `/opt/prosbase` with `.env` (from `.env.example`) and the per-process files `scripts/deploy/write-env.sh` writes from it (`.env.api`, `.env.worker`, `.env.migrate`). The deploy's `git clean` keeps all of them.
- **Database roles**: the API and workers connect as `prosbase_app` (`POSTGRES_APP_PASSWORD` in `.env`), which can read and write rows but not create, alter, drop or truncate tables; only `migrate` connects as the owner. To recreate it, as the owner: `CREATE ROLE prosbase_app LOGIN PASSWORD '...'`, then `GRANT CONNECT ON DATABASE prosbase`, `GRANT USAGE ON SCHEMA public`, `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public`, `GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public`, and the same two grants as `ALTER DEFAULT PRIVILEGES FOR ROLE prosbase IN SCHEMA public` so new tables are covered.
- **Origin firewall**: no container publishes a public port (`kamal-proxy` binds `127.0.0.1:3100` only), so the API's rate limits can trust `CF-Connecting-IP`. `/usr/local/bin/prosbase-firewall.sh` and `prosbase-firewall.service` (rules in the `DOCKER-USER` chain limiting port 80 to Cloudflare's ranges, since Docker-published ports bypass `ufw`) are still installed but have nothing to filter; they matter again only if the emergency path below publishes port 80. Reinstall them if the droplet is rebuilt.

## Cloudflare tunnel

`prosbase.com`, `www` and `beta` are proxied CNAMEs to the `prosbase-production` tunnel, served by the `cloudflared` service (compose profile `tunnel`, started once with `docker compose -f compose.prod.yaml --profile tunnel up -d --no-deps cloudflared`, never by a deploy) with `TUNNEL_TOKEN` from `.env`; it joins the `kamal` network and forwards to `http://kamal-proxy:80`, which sends every host to `prosbase-web`. The tunnel was created from the CLI on the droplet with the origin certificate in `/root/.cloudflared-preview` (`docker run --rm -v /root/.cloudflared-preview:/home/nonroot/.cloudflared cloudflare/cloudflared:<version> tunnel ...`), so its credentials never left the server. The directory name is historical (it was first made for a preview tunnel that is gone); never delete it with preview leftovers, it is in the config backup. Check the tunnel with `docker compose -f compose.prod.yaml logs --tail 20 cloudflared` ("Registered tunnel connection"). Minimum TLS is 1.2, and `beta.` and `www.` redirects are done in `apps/web/server`, not at the edge.

The SSL/TLS mode is still `flexible` on purpose, because it keeps the emergency rollback working. **Emergency path (tunnel down):** publish kamal-proxy on port 80 (`proxy.run.http_port: 80` and `bind_ips: [0.0.0.0]` in both `config/deploy.api.yml` and `config/deploy.web.yml`, then `kamal proxy reboot` from a machine with Kamal), recreate the `prosbase.com`, `www` and `beta` records as proxied A records to the droplet's IP; remove both again once the tunnel is healthy. Switching the mode to `Full` would end that fallback, so it waits until the fallback is no longer wanted.

## Recreating a datastore

Postgres, Mongo, Redis and cache-redis are never recreated by a deploy, which stops when a running datastore differs from `compose.prod.yaml`. `up` recreates only a service whose configuration changed:

1. Take a dump: `sudo install -d -m 700 /var/backups/prosbase`, then `scripts/backup.sh`, or `docker compose -f compose.prod.yaml exec -T postgres pg_dump -U prosbase -Fc prosbase > /var/backups/prosbase/pre-maintenance.dump`.
2. `cd /opt/prosbase && git checkout --force --detach <commit of the failed run>`, so `compose.prod.yaml` is the one the run deploys.
3. In a quiet window, one at a time: `docker compose -f compose.prod.yaml up -d --no-deps --wait cache-redis`, then `mongo`, then `postgres` (a few seconds of database downtime; the app reconnects).
4. Save Redis state, since the queues live only in memory: `docker compose -f compose.prod.yaml exec redis redis-cli BGSAVE`, wait until `docker compose -f compose.prod.yaml exec redis redis-cli INFO persistence` shows `rdb_bgsave_in_progress:0`, then `docker compose -f compose.prod.yaml up -d --no-deps --wait redis`.
5. Re-run the failed deploy from the Actions page.

## Building on the droplet

When GitHub Actions is down, build and ship a release by hand. It skips the provenance check, so use it only for a commit on `main` you trust:

1. `exec 9>/var/lock/prosbase-droplet.lock && flock 9`, `cd /opt/prosbase`, `git fetch origin main && git checkout --force --detach <sha>`.
2. Stop the `prosbase-worker` containers if memory is short (a build needs about 1 GB). `TAG=<sha> VITE_GA_MEASUREMENT_ID=<the repository variable> docker buildx bake -f docker-bake.hcl --load --set '*.cache-from='`.
3. If the schema changed, take a dump first, then `docker run --rm --network prosbase_default --env-file .env.migrate --env PGAPPNAME=migrate ghcr.io/jubstaaa/prosbase-v2/migrate:<sha>`.
4. Kamal boots only images the registry holds, so push them first (`docker push ghcr.io/jubstaaa/prosbase-v2/<image>:<sha>` with a token that can write packages), then deploy from a machine with Kamal: `kamal deploy --skip-push --version <sha> -c config/deploy.<api|worker|web>.yml`, with `KAMAL_REGISTRY_PASSWORD` set and `KAMAL_HOOKS_PATH` pointing to an empty directory.

## Backups and restore

`scripts/backup.sh` dumps Postgres in custom format and archives the droplet's own configuration (`/opt/prosbase/.env`, the firewall script and its systemd unit, `/etc/prosbase`, the tunnel origin certificate in `/root/.cloudflared-preview`, `authorized_keys` and root's crontab). It encrypts both with `BACKUP_ENCRYPTION_KEY`, checks that each decrypts and lists, uploads them to `BACKUP_BUCKET`, and keeps the newest 14 uploads and the newest 2 local copies, counted separately for config, Postgres and Mongo. DigitalOcean's own droplet backups are off, so the config archive is what rebuilds the server state this repository does not hold. Mongo is included only with `BACKUP_MONGO=1`. Setup, once:

1. Create a private Spaces bucket. Set `BACKUP_BUCKET`, `BACKUP_ENCRYPTION_KEY` and optionally `BACKUP_KEY` and `BACKUP_SECRET` in `/opt/prosbase/.env`. Keep a copy of `.env` and the encryption key in a password manager; without the key the backups cannot be restored.
2. Run `sudo /opt/prosbase/scripts/backup.sh` by hand and check the upload appears in the bucket.
3. Install the schedule with `sudo crontab -e`: `15 3 * * * cd /opt/prosbase && scripts/backup.sh >> /var/log/prosbase-backup.log 2>&1`.
4. Run the restore test once before relying on the backups, after every backup change and once a quarter:

```bash
cd /opt/prosbase
sudo scripts/restore.sh test <object name from the bucket, e.g. prosbase-postgres-20261118T031500Z.dump.enc>
```

It restores into a throwaway `postgres:17` container and prints `players` and `summoners` counts beside production's; they should match, or the difference should be explained by data written after the dump.

**Restore into production** is destructive: it stops the app containers, replaces the database contents with the dump and starts the app again, losing anything written after the dump. Use it only after a failed release that cannot be rolled back, or after data loss.

```bash
cd /opt/prosbase
sudo CONFIRM_PRODUCTION_RESTORE=prosbase scripts/restore.sh production <object name or local file>
```

Mongo is not restored by this script; restore it by hand with `mongorestore --archive --gzip` from a decrypted archive if `BACKUP_MONGO=1` was used. To restore the server configuration, download a `prosbase-config-*.tar.gz.enc` object and unpack it into an empty directory (paths inside are relative to `/`), then copy back what you need:

```bash
mkdir -p /root/config-restore && cd /root/config-restore
openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in prosbase-config-<stamp>.tar.gz.enc | tar -xzf -
```

## Load test

`load-test.js` is a k6 load test of the landing pages and the API calls they make: `k6 run -e BASE_URL=<site> scripts/load-test.js`, tuned with `MODE`, `PEAK_VUS` and `HOLD`.
