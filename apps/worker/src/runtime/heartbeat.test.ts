import { afterEach, describe, expect, jest, mock, spyOn, test } from 'bun:test'

import type { BeatResult } from './heartbeat.ts'

import { beat, beatReporter, startHeartbeat } from './heartbeat.ts'
import { createLogger } from './logger.ts'

const okRedis = { ping: () => Promise.resolve('PONG') }
const worker = (name: string, running: boolean) => ({
    isRunning: () => running,
    name,
})

async function settle() {
    for (let i = 0; i < 100; i++) await Promise.resolve()
}

describe('beat', () => {
    test('writes the current time when Redis answers and the workers run', async () => {
        const write = mock((_file: string, _contents: string) =>
            Promise.resolve()
        )
        const before = Date.now()

        expect(
            await beat({
                file: '/tmp/hb',
                redis: okRedis,
                workers: [worker('leaderboard-update', true)],
                write,
            })
        ).toEqual({
            written: true,
        })

        const [file, contents] = write.mock.calls[0]!
        expect(file).toBe('/tmp/hb')
        expect(Number(contents)).toBeGreaterThanOrEqual(before)
    })

    test('skips the write and names the workers that have stopped', async () => {
        const write = mock(() => Promise.resolve())
        const workers = [
            worker('leaderboard-update', true),
            worker('summoner-refresh', false),
            worker('stream-status', false),
        ]

        expect(await beat({ redis: okRedis, workers, write })).toEqual({
            reason: 'worker-stopped',
            workers: ['summoner-refresh', 'stream-status'],
            written: false,
        })
        expect(write).not.toHaveBeenCalled()
    })

    test('reports a heartbeat file it could not write', async () => {
        const full = new Error('ENOSPC: no space left on device')

        expect(
            await beat({ redis: okRedis, write: () => Promise.reject(full) })
        ).toEqual({
            err: full,
            reason: 'write-failed',
            written: false,
        })
    })

    test('skips the write when Redis fails', async () => {
        const write = mock(() => Promise.resolve())
        const closed = new Error('Connection is closed.')
        const redis = { ping: () => Promise.reject(closed) }

        expect(await beat({ redis, write })).toEqual({
            err: closed,
            reason: 'redis-unreachable',
            written: false,
        })
        expect(write).not.toHaveBeenCalled()
    })

    test('skips the write when Redis does not answer in time', async () => {
        jest.useFakeTimers()
        try {
            const write = mock(() => Promise.resolve())
            const redis = { ping: () => new Promise(() => {}) }
            let result: BeatResult | undefined
            const beating = beat({ redis, write }).then(
                value => (result = value)
            )

            jest.advanceTimersByTime(4_999)
            await settle()
            expect(result).toBeUndefined()

            jest.advanceTimersByTime(1)
            await beating

            expect(result).toMatchObject({
                reason: 'redis-unreachable',
                written: false,
            })
            expect(write).not.toHaveBeenCalled()
        } finally {
            jest.useRealTimers()
        }
    })
})

describe('beatReporter', () => {
    function fakeLog() {
        const lines: { fields: unknown; level: string }[] = []
        const at = (level: string) => (fields: unknown) =>
            void lines.push({ fields, level })
        return {
            lines,
            log: { error: at('error'), info: at('info'), warn: at('warn') },
        }
    }
    const pingError = new Error('Connection is closed.')

    function clock() {
        let now = 0
        return { advance: (ms: number) => void (now += ms), now: () => now }
    }

    test('says why the heartbeat stopped once per outage and, when it is back, after what and how long', () => {
        const { lines, log } = fakeLog()
        const time = clock()
        const report = beatReporter(log, time.now)

        report({ err: pingError, reason: 'redis-unreachable', written: false })
        time.advance(30_000)
        report({ err: pingError, reason: 'redis-unreachable', written: false })
        time.advance(30_000)
        report({ written: true })
        report({ written: true })

        expect(lines).toEqual([
            {
                fields: { err: pingError, reason: 'redis-unreachable' },
                level: 'warn',
            },
            {
                fields: { after: 'redis-unreachable', outageMs: 60_000 },
                level: 'info',
            },
        ])
    })

    test('reports stopped workers as an error, by name', () => {
        const { lines, log } = fakeLog()

        beatReporter(log)({
            reason: 'worker-stopped',
            workers: ['summoner-refresh'],
            written: false,
        })

        expect(lines).toEqual([
            {
                fields: {
                    reason: 'worker-stopped',
                    workers: ['summoner-refresh'],
                },
                level: 'error',
            },
        ])
    })

    test('reports a change of cause during an outage and names the last one on recovery', () => {
        const { lines, log } = fakeLog()
        const time = clock()
        const report = beatReporter(log, time.now)
        const full = new Error('ENOSPC')

        report({ err: pingError, reason: 'redis-unreachable', written: false })
        time.advance(30_000)
        report({ err: full, reason: 'write-failed', written: false })
        report({ err: full, reason: 'write-failed', written: false })
        time.advance(30_000)
        report({ written: true })

        expect(lines).toEqual([
            {
                fields: { err: pingError, reason: 'redis-unreachable' },
                level: 'warn',
            },
            { fields: { err: full, reason: 'write-failed' }, level: 'warn' },
            {
                fields: { after: 'write-failed', outageMs: 60_000 },
                level: 'info',
            },
        ])
    })
})

describe('startHeartbeat', () => {
    afterEach(() => mock.restore())

    test('sends a heartbeat file it cannot write through the outage reporter', async () => {
        const warn = spyOn(
            createLogger('heartbeat'),
            'warn'
        ).mockImplementation(() => undefined)
        const full = new Error('ENOSPC: no space left on device')

        const stop = startHeartbeat({
            redis: okRedis,
            write: () => Promise.reject(full),
        })
        await settle()
        stop()

        expect(warn.mock.calls.map(([fields]) => fields)).toEqual([
            { err: full, reason: 'write-failed' },
        ])
    })
})
