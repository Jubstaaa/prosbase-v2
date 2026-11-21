import { sql, type SQL } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'
import { chunk } from 'es-toolkit'
import type { Logger } from '@prosbase/shared/logger'

interface InsertChunkedOptions<T> {
    log: Logger
    // Names the rows in the log lines.
    what: string
    rows: T[]
    // The fields that identify a row in a failure line; whole rows are too big to log.
    identify: (row: T) => Record<string, unknown>
    insert: (batch: T[]) => Promise<unknown>
    chunkSize?: number
}

// SQLSTATE classes 08 (connection exception) and 57P0x (server shutting down or gone).
function isConnectionError(error: unknown): boolean {
    for (let current = error; current instanceof Error; current = current.cause) {
        const code = (current as { code?: unknown }).code
        if (typeof code === 'string' && (code.startsWith('08') || code.startsWith('57P0'))) return true
    }
    return false
}

async function saveRowByRow<T>({ log, what, identify, insert }: InsertChunkedOptions<T>, batch: T[]) {
    const saved: T[] = []
    for (const row of batch) {
        try {
            await insert([row])
            saved.push(row)
        } catch (error) {
            if (isConnectionError(error)) throw error
            log.error({ err: error, ...identify(row) }, `${what}: a row failed`)
        }
    }
    return saved
}

// One bad row must not cost the whole chunk, or the same rows would fail every run, so a
// failed chunk is retried row by row. A failure that is not about the rows (the database is
// down) is thrown instead, so the caller's job fails rather than reporting N bad rows.
// Returns the rows that were saved.
export async function insertChunked<T>(options: InsertChunkedOptions<T>): Promise<T[]> {
    const { log, what, rows, insert, chunkSize = 500 } = options
    const saved: T[] = []

    for (const batch of chunk(rows, chunkSize)) {
        try {
            await insert(batch)
            saved.push(...batch)
        } catch (chunkError) {
            if (isConnectionError(chunkError)) throw chunkError
            log.warn({ err: chunkError, rows: batch.length }, `${what}: chunk of ${batch.length} failed, saving row by row`)

            const savedRows = await saveRowByRow(options, batch)
            if (batch.length > 1 && savedRows.length === 0) throw chunkError
            saved.push(...savedRows)
        }
    }

    return saved
}

// A multi-row upsert must update each row from its own incoming values, not from one shared object.
export function fromExcluded<K extends string>(columns: Record<K, PgColumn>): Record<K, SQL> {
    const entries = Object.entries<PgColumn>(columns).map(([key, column]) => [key, sql`excluded.${sql.identifier(column.name)}`])
    return Object.fromEntries(entries) as Record<K, SQL>
}
