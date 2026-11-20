import { drizzle } from 'drizzle-orm/postgres-js'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema/index.ts'

let _db: PostgresJsDatabase<typeof schema> | null = null

function getDb() {
    if (!_db) {
        const connectionString = process.env.DATABASE_URL
        if (!connectionString) throw new Error('DATABASE_URL is not set')
        const client = postgres(connectionString)
        _db = drizzle(client, { schema })
    }
    return _db
}

export const db = new Proxy({} as PostgresJsDatabase<typeof schema>, {
    get(_, prop) {
        return Reflect.get(getDb(), prop) as unknown
    },
})

export type Database = PostgresJsDatabase<typeof schema>
