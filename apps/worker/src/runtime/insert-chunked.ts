import type { Logger } from '@prosbase/shared/logger'
import type { PgColumn } from 'drizzle-orm/pg-core'

import { sql, type SQL } from 'drizzle-orm'
import { chunk } from 'es-toolkit'

interface InsertChunkedOptions<T> {
    chunkSize?: number

    identify: (row: T) => Record<string, unknown>
    insert: (batch: T[]) => Promise<unknown>
    log: Logger
    rows: T[]

    what: string
}

export function fromExcluded<K extends string>(
    columns: Record<K, PgColumn>
): Record<K, SQL> {
    const entries = Object.entries<PgColumn>(columns).map(([key, column]) => [
        key,
        sql`excluded.${sql.identifier(column.name)}`,
    ])
    return Object.fromEntries(entries) as Record<K, SQL>
}

export async function insertChunked<T>(
    options: InsertChunkedOptions<T>
): Promise<T[]> {
    const { chunkSize = 500, insert, log, rows, what } = options
    const saved: T[] = []

    for (const batch of chunk(rows, chunkSize)) {
        try {
            await insert(batch)
            saved.push(...batch)
        } catch (chunkError) {
            if (isConnectionError(chunkError)) throw chunkError
            log.warn(
                { err: chunkError, rows: batch.length },
                `${what}: chunk of ${batch.length} failed, saving row by row`
            )

            const savedRows = await saveRowByRow(options, batch)
            if (batch.length > 1 && savedRows.length === 0) throw chunkError
            saved.push(...savedRows)
        }
    }

    return saved
}

function isConnectionError(error: unknown): boolean {
    for (
        let current = error;
        current instanceof Error;
        current = current.cause
    ) {
        const code = (current as { code?: unknown }).code
        if (
            typeof code === 'string' &&
            (code.startsWith('08') || code.startsWith('57P0'))
        )
            return true
    }
    return false
}

async function saveRowByRow<T>(
    { identify, insert, log, what }: InsertChunkedOptions<T>,
    batch: T[]
) {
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
