import { sql, type SQL } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'
import { chunk } from 'es-toolkit'
import type { Logger } from '@prosbase/shared/logger'

const UPSERT_CHUNK = 500

// One bad row must not cost the whole chunk, so a failed chunk is retried row by row.
// `what` names the rows in the log lines.
export async function insertChunked<T>(log: Logger, what: string, rows: T[], insert: (batch: T[]) => Promise<unknown>) {
    let saved = 0

    for (const batch of chunk(rows, UPSERT_CHUNK)) {
        try {
            await insert(batch)
            saved += batch.length
        } catch (chunkError) {
            log.warn({ err: chunkError, rows: batch.length }, `${what}: chunk of ${batch.length} failed, saving row by row`)

            for (const row of batch) {
                try {
                    await insert([row])
                    saved++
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
