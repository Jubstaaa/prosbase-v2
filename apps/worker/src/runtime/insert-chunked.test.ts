import { describe, expect, spyOn, test } from 'bun:test'
import { insertChunked } from './insert-chunked.ts'
import { createLogger } from './logger.ts'

describe('insertChunked', () => {
    // Regression: team social links and team-league rows were written inside an empty
    // catch, so a failed write left no trace and the "synced" total still counted it.
    const log = createLogger('insert-chunked-test')

    test('logs the row that failed and returns only the rows that were saved', async () => {
        const errorLog = spyOn(log, 'error')
        const written: number[] = []

        const saved = await insertChunked({
            log,
            what: 'Team leagues',
            rows: [1, 2, 3],
            insert: (chunk) => {
                if (chunk.includes(2)) return Promise.reject(new Error('violates foreign key constraint'))
                written.push(...chunk)
                return Promise.resolve()
            },
        })

        const calls = errorLog.mock.calls as [{ err: Error; row: unknown }, string][]
        errorLog.mockRestore()

        expect(written).toEqual([1, 3])
        expect(saved).toEqual([1, 3])
        expect(calls).toHaveLength(1)
        expect(calls[0]![0].row).toBe(2)
        expect(calls[0]![0].err.message).toBe('violates foreign key constraint')
        expect(calls[0]![1]).toBe('Team leagues: 2 failed')
    })

    test('says why a chunk had to be retried row by row, even when every row then saves', async () => {
        const warnLog = spyOn(log, 'warn')
        const errorLog = spyOn(log, 'error')
        let calls = 0

        const saved = await insertChunked({
            log,
            what: 'Team social links',
            rows: ['a', 'b'],
            insert: () => (calls++ === 0 ? Promise.reject(new Error('connection terminated')) : Promise.resolve()),
        })

        const warned = warnLog.mock.calls as [{ err: Error }, string][]
        const errors = errorLog.mock.calls.length
        warnLog.mockRestore()
        errorLog.mockRestore()

        expect(saved).toEqual(['a', 'b'])
        expect(errors).toBe(0)
        expect(warned).toHaveLength(1)
        expect(warned[0]![0].err.message).toBe('connection terminated')
        expect(warned[0]![1]).toBe('Team social links: chunk of 2 failed, saving row by row')
    })

    test('returns every row of a chunk that saved in one statement', async () => {
        expect(await insertChunked({ log, what: 'Team leagues', rows: [1, 2, 3], insert: async () => {} })).toEqual([1, 2, 3])
    })

    test('writes in chunks of the given size', async () => {
        const chunks: number[][] = []

        await insertChunked({
            log,
            what: 'Summoners',
            rows: [1, 2, 3, 4, 5],
            chunkSize: 2,
            insert: (chunk) => {
                chunks.push(chunk)
                return Promise.resolve()
            },
        })

        expect(chunks).toEqual([[1, 2], [3, 4], [5]])
    })
})
