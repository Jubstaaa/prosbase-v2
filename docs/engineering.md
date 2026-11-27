# Engineering rules

The rules that are specific to this repository. The general contribution
process — branching, commit format, running the checks before a pull request —
is in [CONTRIBUTING.md](https://github.com/Jubstaaa/.github/blob/main/CONTRIBUTING.md),
shared across the account.

Everything below exists because of something that broke, or would break, in this
system in particular. Read it before changing the schema, the API shape, the Bun
version or a dependency.

## Branches and pull requests

1. Branch from `main`, named by the kind of change: `feat/...`, `fix/...`, `refactor/...`, `docs/...`, `chore/...`.
2. Open a pull request against `main` and fill in the template. Keep one concern per PR.
3. CI (`.github/workflows/check.yml`) must pass: lint, Prettier check, type-check, tests, the builds (web, desktop and API), knip, duplication (jscpd), the dependency graph (dependency-cruiser), `bun audit`, Trivy and the Bun version check, plus the Windows Rust checks (a required check, skipped unless the PR touches `apps/desktop/src-tauri/`, the command contract fixtures in `apps/desktop/src/tauri/fixtures/`, the `desktop-*` workflows or the `desktop` job in `check.yml`). Run `bun run check` locally first; it runs the same lint, format, type-check, test, build, knip, duplication and dependency-graph steps. Trivy runs only in CI; `bun run security:fs` runs it locally if the `trivy` binary is installed.

The duplication and dependency-graph gates were set at the green state of 2026-11-20 and must not slide back:

- `.jscpd.json` fails above 0.1 % duplicated lines (measured 0.046 % on 2026-11-22, down from 0.27 %) over source code, tests and fixtures excluded. It is a ratchet: remove a clone rather than raise the threshold, and lower the threshold when a clean-up brings the number down.
- `.dependency-cruiser.cjs` forbids import cycles, orphan modules, devDependencies in shipped `src/`/`server/` code, packages missing from the importing workspace's `package.json` and unresolvable imports. It also holds the layers: no app imports another app (the web may import only the API's `AppType` type), packages never import apps, the web and desktop never import `@prosbase/db`, `riot-api` or `match-db`, the web bundle never imports `apps/web/server`, and the API's `lib/` and `middleware/` never import a feature.

4. Merge with **squash**. The PR title becomes the commit on `main`, so it must be a conventional commit (below). GitHub appends the PR number.
5. The merge deploys automatically (`.github/workflows/deploy.yml`) unless the PR changes only Markdown or desktop files. Watch the run; if production misbehaves, use the `Rollback Production` workflow and revert the commit ([docs/operations.md](docs/operations.md#deploy-rollback-and-restore)).

To try a branch on real data before merging, push it as `preview/<name>` ([README, Preview environment](README.md#preview-environment)).

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) are required, not a style preference:

- `apps/desktop/CHANGELOG.md` is generated from the commits that touch `apps/desktop` (release-it with the `conventionalcommits` preset). A `feat` becomes a feature entry, a `fix` a bug fix entry; anything else is left out or grouped.
- Dependabot already writes `build(deps): ...` and `ci(deps): ...`.
- A `commit-msg` hook (lefthook + commitlint) rejects messages that do not parse.

Format: `type(scope): summary in the imperative`. Types in use: `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `style`, `build`, `ci`, `chore`. Scopes in use: `api`, `web`, `worker`, `desktop`, `db`, `logging`, `docker`, `deps`; several scopes are comma-separated (`feat(api,worker): ...`). Breaking changes get `!` after the scope and a `BREAKING CHANGE:` footer.

## Git hooks and editor

`bun install` sets up lefthook. The `pre-commit` hook runs Prettier on the staged files only; `commit-msg` runs commitlint. Both take a second or two; type-check and tests stay in CI. If the hooks are missing (for example after cloning with a different Bun), run `bunx lefthook install`.

For a throwaway checkout (a review, a measurement, a scratch clone or a `git worktree`), install with `CI=1 bunx bun@1.4.4 install --frozen-lockfile`. The `prepare` script (`scripts/install-git-hooks.mjs`) skips `lefthook install` whenever `CI` is set to any non-empty value, as it is on CI runners. Without it, the install rewrites the git hooks, and a worktree shares those with your main checkout.

Formatting is Prettier (4 spaces, no semicolons, single quotes, 140 columns; `.prettierrc.json`) and `.editorconfig`. Linting is ESLint with the flat config in `eslint.config.mjs`: typescript-eslint's type-aware `recommendedTypeChecked` preset on every file, with `no-explicit-any` as an error, and `--max-warnings 0`, so a warning fails the build just like an error. An `eslint-disable` needs a `-- reason` and is only for a wrong third-party type. VS Code users get the recommended extensions offered from `.vscode/extensions.json`.

## Dependencies

- **14-day rule.** A new dependency, or a new version of one, must have been published at least 14 days ago. Dependabot enforces this with `cooldown.default-days: 14` for every ecosystem; apply the same rule when you add or bump something by hand. Hijacked and broken releases are usually found and pulled within that window.
- Dependabot opens grouped weekly PRs (Mondays) for Bun packages, Cargo crates, GitHub Actions, the Bun base images and the `cloudflared` image. Datastore images (Postgres, Mongo, Redis) are upgraded by hand, because a changed datastore makes the deploy's guard stop ([docs/operations.md](docs/operations.md#deploy-rollback-and-restore)).
- TypeScript majors are held back until typescript-eslint supports them (`ignore` in `.github/dependabot.yml`).
- Keep the `@tauri-apps/*` npm packages and the Tauri crates on the same minor version; the Tauri CLI refuses a mismatch.
- **Library first.** Before writing generic code (validation, parsing, dates, retries, timeouts, chunking, rate limiting, query strings, crypto, UI primitives), use, in this order: a dependency the workspace already has (for example zod, es-toolkit, Hono's middleware, HeroUI components), a Bun or platform built-in, then an established, maintained library. Hand-written code is for domain logic; if you write a generic helper anyway, say why in one line.

## Bun version

Bun is pinned to **1.4.4** in `package.json` `packageManager`, and every `FROM oven/bun:` line in the Dockerfiles uses the same version. Bun 1.3.6 leaked native memory in the long-running worker processes and 1.4.4 fixed it, so a Bun upgrade needs a soak test of the workers (memory over a few hours) on the preview environment before it lands.

- If your global Bun differs, run `bunx bun@1.4.4 install` and `bunx bun@1.4.4 run <script>`; a different Bun can rewrite `bun.lock`.
- To upgrade, bump `packageManager` and every Dockerfile in one PR. CI fails if they disagree; Dependabot's base-image PRs therefore need the `packageManager` bump added.

## Database schema

The schema lives in `packages/db/src/schema` and is applied with `drizzle-kit push` on every deploy. There are no migration files. Because rollback must keep working against the newer schema:

- **Additive only per release**: new tables, new nullable columns (or with a default), new indexes. Drops and renames ship one release after the code stopped using the old shape.
- Postgres extensions go in `packages/db/scripts/ensure-extensions.ts`; push cannot install them.
- A new unique index over existing duplicates fails the deploy. Clean the data first with a script run by hand (`packages/db/scripts/dedupe-match-info.ts` is the example).
- A branch that changes the schema cannot be previewed until the schema is live.

Details: [docs/operations.md](docs/operations.md#deploy-rollback-and-restore) and [packages/db/README.md](packages/db/README.md).

## API contract

The API and the web deploy one after the other, open tabs keep running the previous bundle, and a rollback puts an older API in front of a newer client. So the same rule applies to requests:

- **Rename request fields additively.** Accept the old and the new name for one release, then drop the old one. A schema that silently drops an unknown field turns the stale name into "field left out".
- Where a field can only be renamed outright, make the schema strict (`z.strictObject`) so the stale name is a 400, not a silent loss. The admin manual-player body (`summonerIds` became `puuids`) took this route: it is used only by the dashboard, and a reload fixes the 400.
- **Change response shapes additively.** Send the new field next to the old one for a release, so clients on either side of a deploy or rollback can read it. An endpoint used only by the dashboard may change outright, as the admin lists did (`pagination` became `meta`), when the PR says that every open `/dashboard` tab must be reloaded after the deploy and after a rollback.

## Code

- Follow the conventions already in the workspace you change; [docs/architecture.md](docs/architecture.md) lists the shared ones (env validation, error shape, logging, caching).
- **Tests sit next to the code** as `*.test.ts` and run with `bun run test` from the repo root (Turborepo runs each workspace with its own setup) or `bun test` inside a workspace. A plain `bun test` at the root only prints that hint. Behaviour changes come with a test that fails without the change. Tests must not need a running datastore; stub at the module boundary as the existing tests do.
- **Comments explain why, never what.** No comments that restate the code or narrate the change; the commit message carries the history.
- Validate external input with zod at the boundary; never swallow an error (rethrow, return a typed failure, or log it with `err`).
- Group code by feature and keep it next to its only user; move it to a shared package when a second user appears.
- New environment variables go into the zod schema of the process that reads them (`apps/api/src/env.ts`, `apps/worker/src/runtime/env.ts`, `apps/web/server/env.ts`) and into `.env.example` with a comment; production ones also into `docker-compose.yml`.

## Releasing the desktop app

Only the desktop app is versioned. A release takes a pull request and a tag:

1. On a branch from an up-to-date `main`, run `bun run release:desktop`. release-it picks the next version from the conventional commits. Its `before:bump` hook (`apps/desktop/scripts/bump-version.mjs`) writes it to `apps/desktop/src-tauri/tauri.conf.json`, `Cargo.toml` and `Cargo.lock`, release-it writes `apps/desktop/package.json`, and the `after:bump` hook refreshes the root `bun.lock`. It then updates `apps/desktop/CHANGELOG.md` and commits `chore: release desktop vX.Y.Z`.
2. Open a PR with that commit and squash-merge it once CI passes.
3. Tag the merge commit on `main` and push the tag: `git tag desktop-vX.Y.Z <sha> && git push origin desktop-vX.Y.Z`.
4. `.github/workflows/desktop-release.yml` runs the checks, verifies that the tag is on `main` and matches `tauri.conf.json`, builds the NSIS and MSI installers on Windows, signs them for the updater, uploads them privately to the `prosbase-desktop-updates` bucket and creates a **draft** GitHub release.
5. Download the installer from the draft and install it once on a Windows machine. Check login, a scan and the overlay.
6. Publish the draft. `.github/workflows/desktop-publish.yml` makes that version's files public and points `desktop/latest.json` at it.
7. Installed apps check `latest.json` and offer the update.

If the build is bad, do not publish the draft: delete it and the tag, fix, and release a new version. A version number is never reused, because the workflow refuses to overwrite a version that is already in the bucket.

### The updater signing key

The updater refuses an update whose signature does not match the public key compiled into the installed app (`plugins.updater.pubkey` in `tauri.conf.json`). The private key and its password are the repository secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`; keep an offline copy in the password manager. If the private key is lost, installed apps can never update again: every user has to install a build with a new public key by hand. Never rotate the key without shipping the new public key in a release signed with the old one first.

This updater signature is not Windows code signing: the installers have no Authenticode signature, so SmartScreen warns on first install.
