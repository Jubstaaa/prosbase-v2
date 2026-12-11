import { afterEach, describe, expect, test, vi } from 'vitest'

import { insertChunked } from './insert-chunked.ts'
import { createLogger } from './logger.ts'

const log = createLogger('insert-chunked-test')
const identify = (row: number | string) => ({ rowId: row })

afterEach(() => vi.restoreAllMocks())

function quietLog() {
    return {
        error: vi.spyOn(log, 'error').mockImplementation(() => undefined),
        warn: vi.spyOn(log, 'warn').mockImplementation(() => undefined),
    }
}

const sqlError = (message: string, code: string) =>
    Object.assign(new Error(message), { code })

describe('insertChunked', () => {
    test('logs the identity of the row that failed and returns only the rows that were saved', async () => {
        const { error } = quietLog()
        const written: number[] = []

        const saved = await insertChunked({
            identify,
            insert: chunk => {
                if (chunk.includes(2))
                    return Promise.reject(
                        sqlError('violates foreign key constraint', '23503')
                    )
                written.push(...chunk)
                return Promise.resolve()
            },
            log,
            rows: [1, 2, 3],
            what: 'Team leagues',
        })

        const calls = error.mock.calls as unknown as [
            { err: Error; rowId: unknown },
            string,
        ][]
        expect(written).toEqual([1, 3])
        expect(saved).toEqual([1, 3])
        expect(calls).toHaveLength(1)
        expect(calls[0]![0].rowId).toBe(2)
        expect(calls[0]![0].err.message).toBe('violates foreign key constraint')
        expect(calls[0]![1]).toBe('Team leagues: a row failed')
    })

    test('says why a chunk had to be retried row by row, even when every row then saves', async () => {
        const { error, warn } = quietLog()
        let calls = 0

        const saved = await insertChunked({
            identify,
            insert: () =>
                calls++ === 0
                    ? Promise.reject(sqlError('deadlock detected', '40P01'))
                    : Promise.resolve(),
            log,
            rows: ['a', 'b'],
            what: 'Team social links',
        })

        const warned = warn.mock.calls as unknown as [{ err: Error }, string][]
        expect(saved).toEqual(['a', 'b'])
        expect(error.mock.calls).toHaveLength(0)
        expect(warned).toHaveLength(1)
        expect(warned[0]![0].err.message).toBe('deadlock detected')
        expect(warned[0]![1]).toBe(
            'Team social links: chunk of 2 failed, saving row by row'
        )
    })

    test('throws the chunk error when every row of the chunk fails on its own as well', async () => {
        quietLog()
        const chunkError = sqlError('could not serialize access', '40001')

        const run = insertChunked({
            identify,
            insert: () => Promise.reject(chunkError),
            log,
            rows: [1, 2],
            what: 'Summoners',
        })

        await expect(run).rejects.toBe(chunkError)
    })

    test('throws at once on a connection error instead of retrying row by row', async () => {
        quietLog()
        const attempts: number[][] = []
        const down = sqlError(
            'terminating connection due to administrator command',
            '57P01'
        )

        const run = insertChunked({
            identify,
            insert: chunk => {
                attempts.push(chunk)
                return Promise.reject(down)
            },
            log,
            rows: [1, 2, 3],
            what: 'Summoners',
        })

        await expect(run).rejects.toBe(down)
        expect(attempts).toEqual([[1, 2, 3]])
    })

    test('recognises a connection error wrapped by the query builder', async () => {
        quietLog()
        const wrapped = Object.assign(new Error('Failed query'), {
            cause: sqlError('connection failure', '08006'),
        })

        await expect(
            insertChunked({
                identify,
                insert: () => Promise.reject(wrapped),
                log,
                rows: [1, 2],
                what: 'Summoners',
            })
        ).rejects.toBe(wrapped)
    })

    test('a single-row chunk that fails is logged, not thrown', async () => {
        const { error } = quietLog()

        const saved = await insertChunked({
            identify,
            insert: () =>
                Promise.reject(
                    sqlError('violates foreign key constraint', '23503')
                ),
            log,
            rows: [1],
            what: 'Team leagues',
        })

        expect(saved).toEqual([])
        expect(error.mock.calls).toHaveLength(1)
    })

    test('returns every row of a chunk that saved in one statement', async () => {
        expect(
            await insertChunked({
                identify,
                insert: async () => {},
                log,
                rows: [1, 2, 3],
                what: 'Team leagues',
            })
        ).toEqual([1, 2, 3])
    })

    test('writes in chunks of the given size', async () => {
        const chunks: number[][] = []

        await insertChunked({
            chunkSize: 2,
            identify,
            insert: chunk => {
                chunks.push(chunk)
                return Promise.resolve()
            },
            log,
            rows: [1, 2, 3, 4, 5],
            what: 'Summoners',
        })

        expect(chunks).toEqual([[1, 2], [3, 4], [5]])
    })
})
