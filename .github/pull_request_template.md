## What

<!-- One or two sentences: what changes for users, admins or operators. -->

## Why

<!-- The problem or the goal. Link the issue or discussion if there is one. -->

## How it was verified

<!-- Commands run, tests added, preview URL, screenshots for UI changes. -->

## Checklist

- [ ] PR title is a conventional commit (`type(scope): summary`); it becomes the squash commit on `main`
- [ ] `bun run check` passes locally
- [ ] Behaviour changes have tests that fail without the change
- [ ] Schema change: none, or additive only (new table, nullable column, index); drops and renames wait one release
- [ ] New environment variables are in the zod schema, `.env.example` and, for production, `docker-compose.yml`
- [ ] New dependencies or versions are at least 14 days old
- [ ] Desktop affected: no, or tested with `bun run dev:desktop` and noted for the next release
- [ ] Docs updated (README, workspace README, `docs/`) where behaviour or setup changed
