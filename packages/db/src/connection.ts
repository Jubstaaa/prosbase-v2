import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'

import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'

import * as schema from './schema/index.ts'

const CONNECT_TIMEOUT_SECONDS = 10
const IDLE_TIMEOUT_SECONDS = 60

export function createDb(
    connectionString: string
): PostgresJsDatabase<typeof schema> & { $client: postgres.Sql } {
    return drizzle(
        postgres(connectionString, {
            connect_timeout: CONNECT_TIMEOUT_SECONDS,
            idle_timeout: IDLE_TIMEOUT_SECONDS,
        }),
        { schema }
    )
}

let _db: null | PostgresJsDatabase<typeof schema> = null

function getDb(): PostgresJsDatabase<typeof schema> {
    if (!_db) {
        const connectionString = process.env.DATABASE_URL
        if (!connectionString) throw new Error('DATABASE_URL is not set')
        _db = createDb(connectionString)
    }
    return _db
}

const proxyTarget: object = {}

export const db = new Proxy(proxyTarget as PostgresJsDatabase<typeof schema>, {
    get(_, prop) {
        return Reflect.get(getDb(), prop) as unknown
    },
})

export type Database = PostgresJsDatabase<typeof schema>
