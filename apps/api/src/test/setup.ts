import { mock } from 'bun:test'

// `bun test` loads the repo's .env before this file runs. Everything a test could use to
// reach a real service is overwritten here, with closed ports so that a test which forgets
// to stub something fails fast instead of talking to it.
process.env.ADMIN_PASSWORD = 'correct horse battery staple'
process.env.JWT_SECRET = 'test-secret'
process.env.OVERLAY_KEY = 'overlay-key'
process.env.RIOT_API_KEY = 'RGAPI-test'
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:1/test'
process.env.MONGODB_URL = 'mongodb://127.0.0.1:1/test'
process.env.REDIS_URL = 'redis://127.0.0.1:1'
process.env.CACHE_REDIS_URL = 'redis://127.0.0.1:1'
delete process.env.PROFILE_DISCORD_WEBHOOK_URL
delete process.env.ESPORTS_DISCORD_WEBHOOK_URL
delete process.env.ADMIN_TOTP_SECRET

export function memoryRedis() {
    const entries = new Map<string, string>()
    return {
        entries,
        get: async (key: string) => entries.get(key) ?? null,
        set: async (key: string, value: string, ...options: unknown[]) => {
            if (options.includes('NX') && entries.has(key)) return null
            entries.set(key, value)
            return 'OK'
        },
        incr: async (key: string) => {
            const next = Number(entries.get(key) ?? 0) + 1
            entries.set(key, String(next))
            return next
        },
        decr: async (key: string) => {
            const next = Number(entries.get(key) ?? 0) - 1
            entries.set(key, String(next))
            return next
        },
        expire: async (..._args: unknown[]) => 1,
        unlink: async (...keys: string[]) => keys.filter((key) => entries.delete(key)).length,
        scanStream: ({ match }: { match: string }) =>
            (async function* () {
                // Redis' `*` crosses `/`, which path-style globs (Bun.Glob) do not.
                const pattern = new RegExp(
                    `^${match
                        .split('*')
                        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
                        .join('.*')}$`,
                )
                yield [...entries.keys()].filter((key) => pattern.test(key))
            })(),
    }
}

export const redis = memoryRedis()
export const cacheRedis = memoryRedis()

async function unstubbedQuery(): Promise<unknown[]> {
    throw new Error('This test reached the database without stubbing database.query')
}

// Stands in for drizzle. Every builder call returns the same chain and awaiting the chain
// asks `query` for the rows, so a test decides what the database answers and can count how
// often it was asked. Left alone it rejects: a test must not pass because of an accidental [].
export const database = {
    query: unstubbedQuery,
    queries: 0,
    reset() {
        database.query = unstubbedQuery
        database.queries = 0
    },
}

const chain: any = new Proxy(() => chain, {
    get: (_target, prop) => {
        if (prop !== 'then') return chain
        return (resolve: (rows: unknown[]) => void, reject: (reason: unknown) => void) => {
            database.queries++
            return database.query().then(resolve, reject)
        }
    },
    apply: () => chain,
})
// Not thenable itself, so importing or returning `db` never runs a query.
const db = new Proxy({}, { get: (_target, prop) => (prop === 'then' ? undefined : chain) })

// mock.module is process-wide in `bun test`, which is why these live in the preload and not
// in individual test files.
await mock.module('../redis.ts', () => ({ redis, cacheRedis }))
await mock.module('../../../../packages/db/src/connection.ts', () => ({ db, getDb: () => db }))
