import { chunk } from 'es-toolkit'
import type { Logger } from '@prosbase/types/logger'

const UPSERT_CHUNK = 500

// One bad row must not cost the whole chunk, so a failed chunk is retried row by row.
// Returns how many rows were saved. `what` names the rows in the log lines.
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
