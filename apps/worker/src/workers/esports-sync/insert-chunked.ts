import { chunk } from 'es-toolkit'

const UPSERT_CHUNK = 500

// One bad row must not cost the whole chunk, so a failed chunk is retried row by row.
// Returns how many rows were saved.
export async function insertChunked<T>(label: string, rows: T[], insert: (batch: T[]) => Promise<unknown>) {
    let saved = 0

    for (const batch of chunk(rows, UPSERT_CHUNK)) {
        try {
            await insert(batch)
            saved += batch.length
        } catch (chunkError) {
            console.error(`[${label}] Chunk of ${batch.length} failed, saving row by row:`, (chunkError as Error).message)

            for (const row of batch) {
                try {
                    await insert([row])
                    saved++
                } catch (error) {
                    console.error(`[${label}] ${JSON.stringify(row)} failed:`, (error as Error).message)
                }
            }
        }
    }

    return saved
}
