import { sql, type SQL } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'
import { chunk } from 'es-toolkit'
import type { Logger } from '@prosbase/shared/logger'

interface InsertChunkedOptions<T> {
    log: Logger
    // Names the rows in the log lines.
    what: string
    rows: T[]
    insert: (batch: T[]) => Promise<unknown>
    chunkSize?: number
}

// One bad row must not cost the whole chunk, or the same rows would fail every run, so a
// failed chunk is retried row by row. Returns the rows that were saved.
export async function insertChunked<T>({ log, what, rows, insert, chunkSize = 500 }: InsertChunkedOptions<T>): Promise<T[]> {
    const saved: T[] = []

    for (const batch of chunk(rows, chunkSize)) {
        try {
            await insert(batch)
            saved.push(...batch)
        } catch (chunkError) {
            log.warn({ err: chunkError, rows: batch.length }, `${what}: chunk of ${batch.length} failed, saving row by row`)

            for (const row of batch) {
                try {
                    await insert([row])
                    saved.push(row)
                } catch (error) {
                    log.error({ err: error, row }, `${what}: ${JSON.stringify(row)} failed`)
                }
            }
        }
    }

    return saved
}

// A multi-row upsert must update each row from its own incoming values, not from one shared object.
export function fromExcluded<K extends string>(columns: Record<K, PgColumn>): Record<K, SQL> {
    const entries = Object.entries<PgColumn>(columns).map(([key, column]) => [key, sql`excluded.${sql.identifier(column.name)}`])
    return Object.fromEntries(entries) as Record<K, SQL>
}
