import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { insertChunked } from './insert-chunked.ts'
import { createLogger } from './logger.ts'

const log = createLogger('insert-chunked-test')
const identify = (row: number | string) => ({ rowId: row })

afterEach(() => mock.restore())

function quietLog() {
    return { warn: spyOn(log, 'warn').mockImplementation(() => undefined), error: spyOn(log, 'error').mockImplementation(() => undefined) }
}

const sqlError = (message: string, code: string) => Object.assign(new Error(message), { code })

describe('insertChunked', () => {
    // Regression: team social links and team-league rows were written inside an empty
    // catch, so a failed write left no trace and the "synced" total still counted it.
    test('logs the identity of the row that failed and returns only the rows that were saved', async () => {
        const { error } = quietLog()
        const written: number[] = []

        const saved = await insertChunked({
            log,
            what: 'Team leagues',
            rows: [1, 2, 3],
            identify,
            insert: (chunk) => {
                if (chunk.includes(2)) return Promise.reject(sqlError('violates foreign key constraint', '23503'))
                written.push(...chunk)
                return Promise.resolve()
            },
        })

        const calls = error.mock.calls as unknown as [{ err: Error; rowId: unknown }, string][]
        expect(written).toEqual([1, 3])
        expect(saved).toEqual([1, 3])
        expect(calls).toHaveLength(1)
        expect(calls[0]![0].rowId).toBe(2)
        expect(calls[0]![0].err.message).toBe('violates foreign key constraint')
        expect(calls[0]![1]).toBe('Team leagues: a row failed')
    })

    test('says why a chunk had to be retried row by row, even when every row then saves', async () => {
        const { warn, error } = quietLog()
        let calls = 0

        const saved = await insertChunked({
            log,
            what: 'Team social links',
            rows: ['a', 'b'],
            identify,
            insert: () => (calls++ === 0 ? Promise.reject(sqlError('deadlock detected', '40P01')) : Promise.resolve()),
        })

        const warned = warn.mock.calls as unknown as [{ err: Error }, string][]
        expect(saved).toEqual(['a', 'b'])
        expect(error.mock.calls).toHaveLength(0)
        expect(warned).toHaveLength(1)
        expect(warned[0]![0].err.message).toBe('deadlock detected')
        expect(warned[0]![1]).toBe('Team social links: chunk of 2 failed, saving row by row')
    })

    // A database that is down fails every row too; reporting that as N bad rows and
    // returning normally would hide the outage from the job.
    test('throws the chunk error when every row of the chunk fails on its own as well', async () => {
        quietLog()
        const chunkError = sqlError('could not serialize access', '40001')

        const run = insertChunked({ log, what: 'Summoners', rows: [1, 2], identify, insert: () => Promise.reject(chunkError) })

        await expect(run).rejects.toBe(chunkError)
    })

    test('throws at once on a connection error instead of retrying row by row', async () => {
        quietLog()
        const attempts: number[][] = []
        const down = sqlError('terminating connection due to administrator command', '57P01')

        const run = insertChunked({
            log,
            what: 'Summoners',
            rows: [1, 2, 3],
            identify,
            insert: (chunk) => {
                attempts.push(chunk)
                return Promise.reject(down)
            },
        })

        await expect(run).rejects.toBe(down)
        expect(attempts).toEqual([[1, 2, 3]])
    })

    test('recognises a connection error wrapped by the query builder', async () => {
        quietLog()
        const wrapped = Object.assign(new Error('Failed query'), { cause: sqlError('connection failure', '08006') })

        await expect(insertChunked({ log, what: 'Summoners', rows: [1, 2], identify, insert: () => Promise.reject(wrapped) })).rejects.toBe(
            wrapped,
        )
    })

    test('a single-row chunk that fails is logged, not thrown', async () => {
        const { error } = quietLog()

        const saved = await insertChunked({
            log,
            what: 'Team leagues',
            rows: [1],
            identify,
            insert: () => Promise.reject(sqlError('violates foreign key constraint', '23503')),
        })

        expect(saved).toEqual([])
        expect(error.mock.calls).toHaveLength(1)
    })

    test('returns every row of a chunk that saved in one statement', async () => {
        expect(await insertChunked({ log, what: 'Team leagues', rows: [1, 2, 3], identify, insert: async () => {} })).toEqual([1, 2, 3])
    })

    test('writes in chunks of the given size', async () => {
        const chunks: number[][] = []

        await insertChunked({
            log,
            what: 'Summoners',
            rows: [1, 2, 3, 4, 5],
            identify,
            chunkSize: 2,
            insert: (chunk) => {
                chunks.push(chunk)
                return Promise.resolve()
            },
        })

        expect(chunks).toEqual([[1, 2], [3, 4], [5]])
    })
})
