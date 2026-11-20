import { Readable } from 'node:stream'
import { mock, type Mock } from 'bun:test'
import { getTableName, is, sql, Subquery, Table, type SQL } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import type { createLogger } from '../logger.ts'

// `bun test` loads the repo's .env before this file runs. Everything a test could use to
// reach a real service is overwritten here, with closed ports so that a test which forgets
// to stub something fails fast instead of talking to it.
process.env.ADMIN_PASSWORD = 'correct horse battery staple'
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters'
process.env.OVERLAY_KEY = 'overlay-key'
process.env.RIOT_API_KEY = 'RGAPI-test'
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:1/test'
process.env.MONGODB_URL = 'mongodb://127.0.0.1:1/test'
process.env.REDIS_URL = 'redis://127.0.0.1:1'
process.env.CACHE_REDIS_URL = 'redis://127.0.0.1:1'
delete process.env.PROFILE_DISCORD_WEBHOOK_URL
delete process.env.ESPORTS_DISCORD_WEBHOOK_URL
delete process.env.ADMIN_TOTP_SECRET
// Tests that check logging spy on the module's logger; everything else stays off the output.
process.env.LOG_LEVEL = 'silent'

// The rate limiter's RedisStore runs three Lua scripts. Loading returns the source as its
// "sha", and evalsha tells them apart by the command each one is built around.
function runRateLimitScript(entries: Map<string, string>, expiresAt: Map<string, number>, script: string, key: string, args: string[]) {
    const now = Date.now()
    if (!entries.has(key) || (expiresAt.get(key) ?? Infinity) <= now) {
        entries.delete(key)
        expiresAt.delete(key)
    }
    if (script.includes('INCR')) {
        const [resetExpiryOnChange, windowMs] = args
        const hits = Number(entries.get(key) ?? 0) + 1
        entries.set(key, String(hits))
        if (!expiresAt.has(key) || resetExpiryOnChange === '1') expiresAt.set(key, now + Number(windowMs))
        return [hits, expiresAt.get(key)! - now]
    }
    if (script.includes('DECR')) {
        const current = Number(entries.get(key) ?? 0)
        if (current > 0) entries.set(key, String(current - 1))
        return null
    }
    const expiry = expiresAt.get(key)
    return [entries.get(key) ?? null, expiry === undefined ? -2 : expiry - now]
}

// What spyOn(logger, level) returns; pino gives every level method the same signature.
export type LogSpy = Mock<ReturnType<typeof createLogger>['error']>

export function memoryRedis() {
    const entries = new Map<string, string>()
    const expiresAt = new Map<string, number>()
    return {
        entries,
        script: (_subcommand: 'LOAD', source: string) => Promise.resolve(source),
        evalsha: (sha: string, _numKeys: number, key: string, ...args: string[]) =>
            Promise.resolve(runRateLimitScript(entries, expiresAt, sha, key, args)),
        del: (...keys: string[]) => Promise.resolve(keys.filter((key) => entries.delete(key)).length),
        get: (key: string) => Promise.resolve(entries.get(key) ?? null),
        set: (key: string, value: string, ...options: unknown[]) => {
            if (options.includes('NX') && entries.has(key)) return Promise.resolve(null)
            entries.set(key, value)
            return Promise.resolve('OK' as const)
        },
        incr: (key: string) => {
            const next = Number(entries.get(key) ?? 0) + 1
            entries.set(key, String(next))
            return Promise.resolve(next)
        },
        decr: (key: string) => {
            const next = Number(entries.get(key) ?? 0) - 1
            entries.set(key, String(next))
            return Promise.resolve(next)
        },
        expire: (..._args: unknown[]) => Promise.resolve(1),
        unlink: (...keys: string[]) => Promise.resolve(keys.filter((key) => entries.delete(key)).length),
        // Like ioredis' scan stream: a Readable that emits batches of matching keys.
        scanStream: ({ match }: { match: string }): Readable => {
            // Redis' `*` crosses `/`, which path-style globs (Bun.Glob) do not.
            const pattern = new RegExp(
                `^${match
                    .split('*')
                    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
                    .join('.*')}$`,
            )
            return Readable.from([[...entries.keys()].filter((key) => pattern.test(key))])
        },
    }
}

// The URL a fetch fake was called with, whichever form the caller passed it in.
export function requestUrl(input: RequestInfo | URL): string {
    return input instanceof Request ? input.url : input.toString()
}

export const redis = memoryRedis()
export const cacheRedis = memoryRedis()

function unstubbedQuery(): Promise<unknown[]> {
    return Promise.reject(new Error('This test reached the database without stubbing database.query'))
}

export interface RecordedQuery {
    // Every builder property read, in order: ['select', 'from', 'where'] or
    // ['query', 'players', 'findFirst'].
    path: PropertyKey[]
    // Every builder call with its arguments, so a test can tell queries apart by their
    // table and render the SQL a service built.
    calls: Array<{ method: PropertyKey; args: unknown[] }>
    // The db.transaction() the query ran in, numbered from 1 per test, or null outside one.
    // Postgres rolls a transaction's writes back together when its callback throws, so a test
    // checks that a multi-step write keeps every step inside the same one.
    transaction: number | null
}

// Stands in for drizzle. Each query gets its own builder chain, and awaiting the chain
// hands what was built to `query`, so a test decides what the database answers, can tell
// concurrent queries apart and can count how often it was asked. Left alone it rejects: a
// test must not pass because of an accidental [].
export const database = {
    query: unstubbedQuery as (query: RecordedQuery) => Promise<unknown>,
    queries: 0,
    transactions: 0,
    reset() {
        database.query = unstubbedQuery
        database.queries = 0
        database.transactions = 0
    },
}

function queryChain(first: PropertyKey, transaction: number | null) {
    const recorded: RecordedQuery = { path: [first], calls: [], transaction }
    const chain: () => unknown = new Proxy(() => chain, {
        get: (_target, prop) => {
            // A query nested in another one's condition (inArray(col, db.select()...)) renders
            // as a placeholder carrying its own WHERE, so what it asks for shows up in the outer
            // query's parameters, instead of recursing through the chain forever.
            if (prop === 'getSQL') {
                return () => {
                    const where = recorded.calls.find((call) => call.method === 'where')?.args[0] as SQL | undefined
                    const label = sql.raw(`(subquery ${recorded.path.join('.')}`)
                    return where ? sql`${label} where ${where})` : sql`${label})`
                }
            }
            if (prop !== 'then') {
                recorded.path.push(prop)
                return chain
            }
            return (resolve: (rows: unknown) => void, reject: (reason: unknown) => void) => {
                database.queries++
                return database.query(recorded).then(resolve, reject)
            }
        },
        // A property read is always followed synchronously by its call.
        apply: (_target, _this, args) => {
            recorded.calls.push({ method: recorded.path.at(-1)!, args })
            return chain
        },
    })
    return chain
}

// The table a recorded query reads or writes: the SQL name for db.select().from(table) and
// db.insert/update/delete(table), the alias for a subquery, and the schema key for
// db.query.<key>.findFirst().
export function queriedTable(query: RecordedQuery): string {
    if (query.path[0] === 'query') return String(query.path[1])
    const isWrite = query.path[0] === 'insert' || query.path[0] === 'update' || query.path[0] === 'delete'
    const source = isWrite ? query.calls[0]?.args[0] : query.calls.find((call) => call.method === 'from')?.args[0]
    if (is(source, Table)) return getTableName(source)
    if (is(source, Subquery)) return source._.alias
    return ''
}

// The values a recorded query filters on, as the bound parameters of its WHERE condition:
// what a service asked the database for. Service tests assert these and what the service
// makes of the rows it gets back, never the SQL text, so a rewritten query that asks for the
// same thing still passes. The SQL builders in lib/ are tested on their own output.
export function whereParams(query: RecordedQuery): unknown[] {
    return renderWhere(query)?.params ?? []
}

// Whether a recorded query's WHERE applies a condition the service shares with others, such
// as visiblePlayerCondition(). The condition is rendered too, so the test names the rule a
// query must keep, not its SQL text; the condition's own SQL is tested where it is defined.
export function whereIncludes(query: RecordedQuery, condition: SQL): boolean {
    const where = renderWhere(query)?.sql
    return where !== undefined && where.includes(new PgDialect().sqlToQuery(condition).sql)
}

function renderWhere(query: RecordedQuery) {
    const where =
        query.path[0] === 'query'
            ? (query.calls.at(-1)?.args[0] as { where?: SQL })?.where
            : query.calls.find((call) => call.method === 'where')?.args[0]
    return where ? new PgDialect().sqlToQuery(where as SQL) : null
}

// Answers each query by the table it reads (or by the builder method, e.g. `execute`, for
// raw SQL). A query the test did not expect fails loudly. Returns every query asked.
export function answerByTable(answers: Record<string, (query: RecordedQuery) => unknown>) {
    const asked: RecordedQuery[] = []
    database.query = async (query) => {
        asked.push(query)
        const table = queriedTable(query) || String(query.path[0])
        const answer = answers[table]
        if (!answer) throw new Error(`Unexpected query on "${table}"`)
        return await answer(query)
    }
    return asked
}

// The statement a recorded query is, with the table it touches: 'select players',
// 'update summoners', 'query players' for db.query.players, or 'execute' for raw SQL.
export function statementOf(query: RecordedQuery): string {
    if (query.path[0] === 'execute') return 'execute'
    return `${String(query.path[0])} ${queriedTable(query)}`
}

// Like answerByTable, keyed by statementOf, for services that read and write the same table.
export function answerByStatement(answers: Record<string, (query: RecordedQuery) => unknown>) {
    const asked: RecordedQuery[] = []
    database.query = async (query) => {
        asked.push(query)
        const answer = answers[statementOf(query)]
        if (!answer) throw new Error(`Unexpected "${statementOf(query)}"`)
        return await answer(query)
    }
    return asked
}

// The first argument a builder method was called with: the rows of insert().values(), the
// changes of update().set().
export function argumentOf(query: RecordedQuery, method: string): unknown {
    return query.calls.find((call) => call.method === method)?.args[0]
}

// The bound parameters of a raw db.execute(sql`...`), the values it was run for.
export function executedParams(query: RecordedQuery): unknown[] {
    return new PgDialect().sqlToQuery(argumentOf(query, 'execute') as SQL).params
}

// Not thenable itself, so importing or returning `db` (or a `tx`) never runs a query.
// transaction(run) hands `run` a tx whose queries carry the transaction's number, and
// rejects with whatever `run` throws, as drizzle does after rolling back.
function queryRoot(transaction: number | null): object {
    return new Proxy(
        {},
        {
            get: (_target, prop) => {
                if (prop === 'then') return undefined
                if (prop === 'transaction') return (run: (tx: object) => Promise<unknown>) => run(queryRoot(++database.transactions))
                return queryChain(prop, transaction)
            },
        },
    )
}

const db = queryRoot(null)

// mock.module is process-wide in `bun test`, which is why these live in the preload and not
// in individual test files.
// Rate-limit counters share the main Redis in production, so they share its fake here too.
await mock.module('../redis.ts', () => ({ redis, cacheRedis, rateLimitRedis: redis }))
await mock.module('../../../../packages/db/src/connection.ts', () => ({ db, getDb: () => db }))
