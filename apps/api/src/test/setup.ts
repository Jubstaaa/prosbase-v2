import { mock, type Mock } from 'bun:test'
import { getTableName, is, sql, type SQL, Subquery, Table } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import { Readable } from 'node:stream'

import type { createLogger } from '../logger.ts'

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

process.env.LOG_LEVEL = 'silent'

export type LogSpy = Mock<ReturnType<typeof createLogger>['error']>

export function memoryRedis() {
    const entries = new Map<string, string>()
    const expiresAt = new Map<string, number>()
    return {
        decr: (key: string) => {
            const next = Number(entries.get(key) ?? 0) - 1
            entries.set(key, String(next))
            return Promise.resolve(next)
        },
        del: (...keys: string[]) =>
            Promise.resolve(keys.filter(key => entries.delete(key)).length),
        entries,
        evalsha: (
            sha: string,
            _numKeys: number,
            key: string,
            ...args: string[]
        ) =>
            Promise.resolve(
                runRateLimitScript(entries, expiresAt, sha, key, args)
            ),
        expire: (..._args: unknown[]) => Promise.resolve(1),
        get: (key: string) => Promise.resolve(entries.get(key) ?? null),
        incr: (key: string) => {
            const next = Number(entries.get(key) ?? 0) + 1
            entries.set(key, String(next))
            return Promise.resolve(next)
        },

        scanStream: ({ match }: { match: string }): Readable => {
            const pattern = new RegExp(
                `^${match
                    .split('*')
                    .map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
                    .join('.*')}$`
            )
            return Readable.from([
                [...entries.keys()].filter(key => pattern.test(key)),
            ])
        },
        script: (_subcommand: 'LOAD', source: string) =>
            Promise.resolve(source),
        set: (key: string, value: string, ...options: unknown[]) => {
            if (options.includes('NX') && entries.has(key))
                return Promise.resolve(null)
            entries.set(key, value)
            return Promise.resolve('OK' as const)
        },
        unlink: (...keys: string[]) =>
            Promise.resolve(keys.filter(key => entries.delete(key)).length),
    }
}

export function requestUrl(input: RequestInfo | URL): string {
    return input instanceof Request ? input.url : input.toString()
}

function runRateLimitScript(
    entries: Map<string, string>,
    expiresAt: Map<string, number>,
    script: string,
    key: string,
    args: string[]
) {
    const now = Date.now()
    if (!entries.has(key) || (expiresAt.get(key) ?? Infinity) <= now) {
        entries.delete(key)
        expiresAt.delete(key)
    }
    if (script.includes('INCR')) {
        const [resetExpiryOnChange, windowMs] = args
        const hits = Number(entries.get(key) ?? 0) + 1
        entries.set(key, String(hits))
        if (!expiresAt.has(key) || resetExpiryOnChange === '1')
            expiresAt.set(key, now + Number(windowMs))
        return [hits, (expiresAt.get(key) ?? now) - now]
    }
    if (script.includes('DECR')) {
        const current = Number(entries.get(key) ?? 0)
        if (current > 0) entries.set(key, String(current - 1))
        return null
    }
    const expiry = expiresAt.get(key)
    return [entries.get(key) ?? null, expiry === undefined ? -2 : expiry - now]
}

export const redis = memoryRedis()
export const cacheRedis = memoryRedis()

export interface RecordedQuery {
    calls: { args: unknown[]; method: PropertyKey }[]

    path: PropertyKey[]

    transaction: null | number
}

function unstubbedQuery(): Promise<unknown[]> {
    return Promise.reject(
        new Error(
            'This test reached the database without stubbing database.query'
        )
    )
}

export const database = {
    queries: 0,
    query: unstubbedQuery as (query: RecordedQuery) => Promise<unknown>,
    reset() {
        database.query = unstubbedQuery
        database.queries = 0
        database.transactions = 0
    },
    transactions: 0,
}

export function answerByStatement(
    answers: Record<string, (query: RecordedQuery) => unknown>
) {
    const asked: RecordedQuery[] = []
    database.query = async query => {
        asked.push(query)
        const answer = answers[statementOf(query)]
        if (!answer) throw new Error(`Unexpected "${statementOf(query)}"`)
        return await answer(query)
    }
    return asked
}

export function answerByTable(
    answers: Record<string, (query: RecordedQuery) => unknown>
) {
    const asked: RecordedQuery[] = []
    database.query = async query => {
        asked.push(query)
        const table = queriedTable(query) || String(query.path[0])
        const answer = answers[table]
        if (!answer) throw new Error(`Unexpected query on "${table}"`)
        return await answer(query)
    }
    return asked
}

export function argumentOf(query: RecordedQuery, method: string): unknown {
    return query.calls.find(call => call.method === method)?.args[0]
}

export function executedParams(query: RecordedQuery): unknown[] {
    return new PgDialect().sqlToQuery(argumentOf(query, 'execute') as SQL)
        .params
}

export function ladderRows<T extends { playerId: number }>(rows: T[]) {
    return rows.map((best, index) => ({
        best,
        ranked: {
            placement: index + 1,
            playerId: best.playerId,
            total: rows.length,
        },
    }))
}

export function ladderStatement(query: RecordedQuery) {
    const best = argumentOf(query, 'with') as { _: { sql: SQL } }
    return new PgDialect().sqlToQuery(best._.sql)
}

export function queriedTable(query: RecordedQuery): string {
    if (query.path[0] === 'query') return String(query.path[1])
    const isWrite =
        query.path[0] === 'insert' ||
        query.path[0] === 'update' ||
        query.path[0] === 'delete'
    const source = isWrite
        ? query.calls[0]?.args[0]
        : query.calls.find(call => call.method === 'from')?.args[0]
    if (is(source, Table)) return getTableName(source)
    if (is(source, Subquery)) return source._.alias
    return ''
}

export function statementOf(query: RecordedQuery): string {
    if (query.path[0] === 'execute') return 'execute'
    return `${String(query.path[0])} ${queriedTable(query)}`
}

export function whereIncludes(query: RecordedQuery, condition: SQL): boolean {
    const where = renderWhere(query)?.sql
    return where?.includes(new PgDialect().sqlToQuery(condition).sql) ?? false
}

export function whereParams(query: RecordedQuery): unknown[] {
    return renderWhere(query)?.params ?? []
}

function queryChain(first: PropertyKey, transaction: null | number) {
    const recorded: RecordedQuery = { calls: [], path: [first], transaction }
    const chain: () => unknown = new Proxy(() => chain, {
        apply: (_target, _this, args) => {
            recorded.calls.push({ args, method: recorded.path.at(-1) ?? first })
            return chain
        },
        get: (_target, prop) => {
            if (prop === 'getSQL') {
                return () => {
                    const where = recorded.calls.find(
                        call => call.method === 'where'
                    )?.args[0] as SQL | undefined
                    const label = sql.raw(
                        `(subquery ${recorded.path.join('.')}`
                    )
                    return where
                        ? sql`${label} where ${where})`
                        : sql`${label})`
                }
            }
            if (prop !== 'then') {
                recorded.path.push(prop)
                return chain
            }
            return (
                resolve: (rows: unknown) => void,
                reject: (reason: unknown) => void
            ) => {
                database.queries++
                return database.query(recorded).then(resolve, reject)
            }
        },
    })
    return chain
}

function queryRoot(transaction: null | number): object {
    return new Proxy(
        {},
        {
            get: (_target, prop) => {
                if (prop === 'then') return undefined
                if (prop === 'transaction')
                    return (run: (tx: object) => Promise<unknown>) =>
                        run(queryRoot(++database.transactions))
                return queryChain(prop, transaction)
            },
        }
    )
}

function renderWhere(query: RecordedQuery) {
    const where =
        query.path[0] === 'query'
            ? (query.calls.at(-1)?.args[0] as undefined | { where?: SQL })
                  ?.where
            : (query.calls.find(call => call.method === 'where')?.args[0] as
                  SQL | undefined)
    return where ? new PgDialect().sqlToQuery(where) : null
}

const db = queryRoot(null)

await mock.module('../redis.ts', () => ({
    cacheRedis,
    rateLimitRedis: redis,
    redis,
}))
await mock.module('@prosbase/db/connection', () => ({
    db,
    getDb: () => db,
}))
