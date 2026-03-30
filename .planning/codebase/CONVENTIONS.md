# Coding Conventions

**Analysis Date:** 2026-03-29

## Naming Patterns

**Files:**
- Use `kebab-case.ts` / `kebab-case.tsx` for all source files
- Pages: `kebab-case.tsx` inside a folder matching the route segment (e.g., `pages/leaderboard/leaderboard.tsx`)
- Components: `kebab-case.tsx` in a flat `components/` directory (e.g., `components/error-boundary.tsx`)
- Services: `kebab-case.service.ts` (e.g., `services/player.service.ts`)
- Middleware: `kebab-case.ts` in `middleware/` (e.g., `middleware/auth.ts`)
- Workers: `kebab-case.ts` in `workers/` (e.g., `workers/match-collection.ts`)
- Schemas: `kebab-case.ts` matching the domain entity (e.g., `schema/players.ts`)

**Functions:**
- Use `camelCase` for all functions: `getPlayerBySlug`, `rankToScore`, `handleRegionToggle`
- React components: `PascalCase` function declarations: `function LeaderboardPage()`, `function ErrorBoundary()`
- Boolean-returning helpers: prefix with `is`/`has` where appropriate
- Service functions: verb-first naming (`getPlayers`, `createToken`, `verifyToken`)

**Variables:**
- Use `camelCase` for all variables and parameters
- Constants at module level: `UPPER_SNAKE_CASE` (e.g., `TIER_SCORES`, `RANKS`, `ROLES`)
- Constants that are `as const` arrays/objects: `UPPER_SNAKE_CASE` (e.g., `SUMMONER_REGIONS`)

**Types/Interfaces:**
- Use `PascalCase` for all types and interfaces: `Player`, `PaginatedResponse`, `ApiError`
- Props interfaces: `ComponentNameProps` (e.g., `ErrorBoundaryProps`, `PageContentProps`, `EmptyStateProps`)
- Use `interface` (not `type`) for object shapes
- Use `type` for unions and mapped types: `type Role = 'top' | 'jungle' | ...`

**Database columns:**
- Drizzle schema uses `camelCase` TypeScript property names mapped to `snake_case` SQL columns
- Example: `rosterName: varchar('roster_name', { length: 255 })`

## Code Style

**Formatting:**
- No Prettier or dedicated formatter configured -- rely on editor defaults
- 4-space indentation in all TypeScript files
- Single quotes for strings
- No trailing semicolons (semicolons are omitted)
- Trailing commas in multi-line parameter lists and arrays

**Linting:**
- No ESLint, Biome, or any linter configured at the project level
- TypeScript compiler is the primary quality gate (`strict: true` in root `tsconfig.json`)

**TypeScript Strictness (root `tsconfig.json`):**
- `strict: true` -- enables all strict checks
- `noUncheckedIndexedAccess: true` -- indexed access returns `T | undefined`
- `noImplicitOverride: true`
- `noFallthroughCasesInSwitch: true`
- `forceConsistentCasingInFileNames: true`
- `verbatimModuleSyntax: true` -- forces `import type` for type-only imports
- `noUnusedLocals: false` / `noUnusedParameters: false` -- unused vars allowed

## Import Organization

**Order (observed pattern, no automated enforcement):**
1. External framework imports (`react`, `hono`, `drizzle-orm`, `bullmq`)
2. Workspace package imports (`@prosbase/db`, `@prosbase/types`, `@prosbase/riot-api`)
3. Relative imports from the same app (`../middleware/cache.ts`, `@/lib/api.ts`)

**Path Aliases:**
- `@/*` maps to `./src/*` in `apps/web` (configured in `apps/web/tsconfig.json` and `apps/web/vite.config.ts`)
- No path aliases in `apps/api` or `apps/worker` -- they use relative paths
- Workspace packages referenced by name: `@prosbase/db`, `@prosbase/types`, etc.

**File Extensions in Imports:**
- Always include `.ts` / `.tsx` extension in import paths: `import { cache } from '../middleware/cache.ts'`
- Required by `verbatimModuleSyntax` and Bun's module resolution

**Type Imports:**
- Use `import type { ... }` for type-only imports (enforced by `verbatimModuleSyntax`)
- Example: `import type { Context, Next } from 'hono'`

## Component Patterns (React - `apps/web`)

**Function Components Only:**
- Use named `function` declarations, not arrow functions, for components
- Export components as named exports: `export function LeaderboardPage() { ... }`
- Only exception: `ErrorBoundary` uses a class component (React requirement for error boundaries)

**Component Structure:**
```tsx
// 1. Imports
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'

// 2. Constants/types at module level
type TabType = 'overview' | 'records'
const TABS = [...]

// 3. Helper functions (non-exported, above the component)
function helperFn(data: any) { ... }

// 4. Exported component
export function PageName() {
    // hooks first
    const [state, setState] = useState(...)
    const { data, isLoading, isError } = useQuery(...)

    // early returns for loading/error
    if (isLoading) return <Loading />
    if (isError) return <ErrorMessage />

    // render
    return (<div>...</div>)
}

// 5. Private sub-components (below main export)
function SubComponent({ prop }: { prop: Type }) { ... }
```

**Props Pattern:**
- Simple props: inline type `{ player: any }` for private sub-components
- Complex/reusable props: dedicated interface above the component
- Use `interface ComponentProps { ... }` naming

**State Management:**
- React Query (`@tanstack/react-query`) for all server state -- no Redux, Zustand, or Context
- `QueryClient` configured in `apps/web/src/main.tsx` with `staleTime: 30_000` and `retry: 1`
- Local UI state with `useState` (filters, active tabs, toggles)
- No global client-side state store

**Data Fetching Pattern:**
```tsx
const { data, isLoading, isError } = useQuery({
    queryKey: ['entity-name', identifier],
    queryFn: () => api.entityMethod(identifier!),
    enabled: !!identifier,
})
```

- For paginated/infinite lists, use `useInfiniteQuery` with `getNextPageParam`
- API client in `apps/web/src/lib/api.ts` -- plain `fetch` calls, no Axios
- Two API objects: `api` (public endpoints) and `adminApi` (admin endpoints with `credentials: 'include'`)

**Styling:**
- Tailwind CSS v4 via `@tailwindcss/vite` plugin
- HeroUI component library (`@heroui/react`) for select UI primitives
- Custom colors defined in `apps/web/src/index.css` under `@theme` block
- Utility function `cn()` from `apps/web/src/lib/utils.ts` for conditional classes (uses `clsx` + `tailwind-merge`)
- Custom CSS color tokens: `pb-graydark`, `pb-graymid`, `pb-graylight`, `pb-grayhover`, `brand-500`, `win`, `loss`
- Dark mode only -- `document.documentElement.classList.add('dark')` is hardcoded in `main.tsx`

**Routing:**
- React Router v7 (`react-router-dom`) with `createBrowserRouter` in `apps/web/src/app.tsx`
- All routes defined in a single file, not lazy-loaded
- Pages organized by feature folder: `pages/{feature}/{feature}.tsx`

**Common Shared Components:**
- `<Loading />` -- spinner (`apps/web/src/components/loading.tsx`)
- `<EmptyState />` -- empty data placeholder (`apps/web/src/components/empty-state.tsx`)
- `<ErrorMessage />` -- error with retry (`apps/web/src/components/error-message.tsx`)
- `<ErrorBoundary />` -- class-based error boundary (`apps/web/src/components/error-boundary.tsx`)
- `<PageContent />` -- page layout wrapper with title/subtitle/filters (`apps/web/src/components/page-content.tsx`)
- `<VirtualList />` -- virtualized scrolling (`apps/web/src/components/virtual-list.tsx`)

## API Route Patterns (Hono - `apps/api`)

**Route Organization:**
- Each domain gets its own route file in `apps/api/src/routes/`
- Routes are Hono sub-apps: `const playersRoute = new Hono()`
- Mounted in `apps/api/src/index.ts` via `app.route('/api/players', playersRoute)`

**Route Handler Pattern:**
```typescript
routeName.get('/', cache(120), async (c) => {
    const { page, limit, offset } = getPagination(c)
    const { data, total } = await getServiceMethod({ ...params, limit, offset })
    return c.json(paginatedResponse(data, total, page, limit))
})
```

**Middleware Chain:**
- Global: `logger()` -> `cors()` -> `errorHandler` (applied to all routes in `apps/api/src/index.ts`)
- Per-route: `cache(ttlSeconds)` applied inline to specific handlers
- Admin routes: `adminAuth` middleware for authentication

**Response Patterns:**
- Success: `c.json(data)` or `c.json(data, 201)` for creation
- Paginated: use `paginatedResponse()` from `apps/api/src/lib/utils.ts` (returns `{ data, meta: { page, limit, total, totalPages, hasNextPage, hasPrevPage } }`)
- Admin pagination uses a slightly different shape: `{ data, pagination: { page, limit, total, totalPages } }`
- Error: `c.json({ error: 'message' }, statusCode)`
- Not found: `c.json({ error: 'Entity not found' }, 404)`

**Service Layer:**
- Services in `apps/api/src/services/*.service.ts` contain all database query logic
- Routes are thin controllers -- they parse params, call services, format responses
- Services import directly from `@prosbase/db` (shared Drizzle instance)

## Error Handling

**API (Hono):**
- Global error handler middleware in `apps/api/src/middleware/error.ts`
- Catches all unhandled errors, logs with `console.error('[API Error]', error)`, returns `{ error: message }` with 500 status
- Route-level validation returns early: `if (!slug) return c.json({ error: 'Slug required' }, 400)`
- Admin routes wrap risky operations in try/catch with specific error messages

**Worker (BullMQ):**
- Worker-level error handling via `worker.on('failed', ...)` in `apps/worker/src/index.ts`
- Individual job errors caught with try/catch inside worker processors, logged with `console.error('[WorkerName] Error...')`
- Jobs configured with `attempts: 3` and exponential backoff for retries

**Frontend (React):**
- Error boundaries: class-based `<ErrorBoundary>` and router-level `errorElement`
- Query errors: check `isError` from `useQuery` and render `<ErrorMessage />`
- API client: `fetchJson()` throws on non-OK responses; plain `fetch` calls do not check `res.ok` (inconsistency in `apps/web/src/lib/api.ts`)

## Logging

**Framework:** `console` (no structured logging library)

**Patterns:**
- API: `console.error('[API Error]', error)` -- prefix with `[API Error]`
- Workers: `console.log('[WorkerName] message')` / `console.error('[WorkerName] Error:')` -- prefix with bracketed worker name
- No log levels beyond `console.log` / `console.error`
- No request logging library beyond Hono's built-in `logger()` middleware

## Comments

**When to Comment:**
- Comments are sparse -- code is expected to be self-documenting
- Inline comments used for non-obvious business logic (e.g., rank scoring, peak calculations)
- Example: `// Apex tiers are one LP ladder in practice...` in `apps/api/src/services/player.service.ts`
- No JSDoc/TSDoc usage anywhere in the codebase

## Function Design

**Size:** Functions range from small (5-15 lines for utilities) to large (100+ lines for complex service methods like `getPlayerOverviewBySlug`). No enforced limit.

**Parameters:**
- Service functions accept plain objects or individual parameters (not validated with Zod or similar)
- `any` type is used liberally for filter objects and API response data on the frontend
- Route handlers parse query params manually with `c.req.query('key')`

**Return Values:**
- Services return `null` for not-found, plain objects or `{ data, total }` for lists
- No Result/Either pattern -- errors throw or return null

## Module Design

**Exports:**
- Named exports everywhere (no default exports except Hono's `export default { port, fetch }` in `apps/api/src/index.ts`)
- Packages use barrel files: `packages/types/src/index.ts` re-exports all modules
- `@prosbase/db` exports both `db` instance and all schema via barrel files

**Barrel Files:**
- `packages/types/src/index.ts` -- re-exports all type modules
- `packages/db/src/index.ts` -- re-exports `db`, `Database` type, and all schema
- `packages/db/src/schema/index.ts` -- re-exports all schema tables and relations
- No barrel files in `apps/web/src/components/` -- import directly from each file

---

*Convention analysis: 2026-03-29*
