# Testing Patterns

**Analysis Date:** 2026-03-29

## Test Framework

**Runner:**
- None configured. No test framework (Jest, Vitest, Bun test, Playwright, Cypress) is installed or configured anywhere in the monorepo.

**Assertion Library:**
- None.

**Run Commands:**
```bash
# No test scripts exist in any package.json across the monorepo.
# The root package.json has no "test" script.
# No individual app or package has a "test" script.
```

## Test File Organization

**Location:**
- No test files exist anywhere in the codebase. Zero `.test.ts`, `.test.tsx`, `.spec.ts`, `.spec.tsx`, or `__tests__/` directories were found.

**Naming:**
- No convention established.

**Structure:**
- Not applicable.

## Test Structure

**Suite Organization:**
- Not applicable -- no tests exist.

**Patterns:**
- Not applicable.

## Mocking

**Framework:** None.

**Patterns:**
- Not applicable.

**What Would Need Mocking (for future test implementation):**
- `@prosbase/db` -- Drizzle database queries (services make direct DB calls)
- `@prosbase/riot-api` -- External Riot Games API calls
- `@prosbase/match-db` -- MongoDB client
- `ioredis` -- Redis connections used in API caching and worker queues
- `bullmq` -- Job queue system in workers
- `fetch` -- Frontend API client uses native `fetch`

## Fixtures and Factories

**Test Data:**
- No fixtures or factories exist.
- The worker has seed scripts (`apps/worker/src/scripts/seed.ts`, `apps/worker/src/scripts/seed-check.ts`) that populate initial data, but these are operational, not test fixtures.

**Location:**
- Not applicable.

## Coverage

**Requirements:** None enforced. No coverage tooling configured.

**View Coverage:**
```bash
# Not available -- no test runner configured
```

## Test Types

**Unit Tests:**
- None exist. High-value targets for unit tests:
  - `apps/api/src/services/*.service.ts` -- Business logic (rank scoring, player data aggregation, pagination)
  - `apps/api/src/lib/utils.ts` -- Utility functions (`getPagination`, `paginatedResponse`, `parseArrayParam`)
  - `apps/web/src/lib/utils.ts` -- Frontend utilities (`cn`, `formatRank`, `timeAgo`, `winRate`, `kdaRatio`)
  - `packages/types/src/constants.ts` -- Constants and type definitions (validation)
  - `apps/api/src/middleware/auth.ts` -- Token creation/verification logic

**Integration Tests:**
- None exist. High-value targets:
  - API route handlers (`apps/api/src/routes/*.ts`) -- test request/response cycles
  - Worker processors (`apps/worker/src/workers/*.ts`) -- test job execution with mock DB/API
  - Cache middleware (`apps/api/src/middleware/cache.ts`) -- test Redis caching behavior

**E2E Tests:**
- Not used. No Playwright or Cypress configured.
- The `apps/web` frontend has no automated browser testing.

## CI/CD Test Pipeline

- No CI/CD configuration files detected (no `.github/workflows/`, no `Jenkinsfile`, no `.gitlab-ci.yml`).
- The `turbo.json` defines `lint` and `type-check` tasks, but no `test` task.
- No apps or packages define `lint`, `type-check`, or `test` scripts in their `package.json` files.

## Recommendations for Test Setup

**Suggested Framework:**
- Bun's built-in test runner (`bun test`) -- aligns with the existing Bun runtime, zero additional dependencies
- Alternative: Vitest -- already has Vite in the stack for `apps/web`

**Priority Test Targets (highest value, lowest effort):**

1. **Pure utility functions** (no mocking needed):
   - `apps/api/src/lib/utils.ts` -- `getPagination()`, `paginatedResponse()`, `parseArrayParam()`, `fixRole()`
   - `apps/web/src/lib/utils.ts` -- `formatRank()`, `timeAgo()`, `winRate()`, `kdaRatio()`, `csPerMin()`

2. **Business logic in services** (requires DB mocking):
   - `apps/api/src/services/player.service.ts` -- `rankToScore()`, `pickBestAccount()`, `pickBetterPeak()` (these are pure functions, testable without mocking)
   - `apps/api/src/services/leaderboard.service.ts`

3. **Auth middleware** (requires minimal mocking):
   - `apps/api/src/middleware/auth.ts` -- `createToken()`, `verifyToken()`

**Suggested Test File Convention:**
- Co-locate tests: `src/lib/utils.test.ts` next to `src/lib/utils.ts`
- Or use `__tests__/` directories within each app

**Suggested turbo.json addition:**
```json
{
    "test": {
        "dependsOn": ["^build"],
        "cache": false
    }
}
```

---

*Testing analysis: 2026-03-29*
