import type { DestinationStream } from 'pino'

import { afterEach, describe, expect, test } from 'bun:test'

import {
    createLoggerFactory,
    createServiceLogger,
    resolveLogLevel,
    setSharedLoggerFactory,
    sharedLogger,
} from './logger.ts'

function capture() {
    const lines: Record<string, unknown>[] = []
    const destination: DestinationStream = {
        write: (line: string) =>
            void lines.push(JSON.parse(line) as Record<string, unknown>),
    }
    return { destination, lines }
}

const originalLevel = process.env.LOG_LEVEL
afterEach(() => {
    if (originalLevel === undefined) delete process.env.LOG_LEVEL
    else process.env.LOG_LEVEL = originalLevel
})

describe('log level', () => {
    test('comes from LOG_LEVEL', () => {
        process.env.LOG_LEVEL = 'warn'
        const { destination, lines } = capture()
        const log = createServiceLogger('worker', { destination })

        log.info('chatter')
        log.warn('problem')

        expect(log.level).toBe('warn')
        expect(lines.map(line => line.msg)).toEqual(['problem'])
    })

    test('defaults to info when LOG_LEVEL is unset or not a level', () => {
        delete process.env.LOG_LEVEL
        expect(
            createServiceLogger('api', { destination: capture().destination })
                .level
        ).toBe('info')
        expect(resolveLogLevel('loud')).toBe('info')
        expect(resolveLogLevel('')).toBe('info')
    })

    test('debug lines appear only when turned up', () => {
        const quiet = capture()
        const verbose = capture()
        createServiceLogger('worker', {
            destination: quiet.destination,
            level: 'info',
        }).debug('job completed')
        createServiceLogger('worker', {
            destination: verbose.destination,
            level: 'debug',
        }).debug('job completed')

        expect(quiet.lines).toHaveLength(0)
        expect(verbose.lines).toHaveLength(1)
    })
})

describe('lines', () => {
    test('carry service, module and a numeric level that grep can match', () => {
        const { destination, lines } = capture()
        createLoggerFactory('worker', { destination, level: 'info' })(
            'esports-sync'
        ).error('sync failed')

        expect(lines[0]).toMatchObject({
            level: 50,
            module: 'esports-sync',
            msg: 'sync failed',
            service: 'worker',
        })
        expect(typeof lines[0]!.time).toBe('string')
        expect(lines[0]).not.toHaveProperty('pid')
        expect(lines[0]).not.toHaveProperty('hostname')
    })

    test('an error passed as err keeps its stack and its cause', () => {
        const { destination, lines } = capture()
        const log = createServiceLogger('api', { destination, level: 'info' })
        const error = new Error('insert failed', {
            cause: new Error('connection reset'),
        })

        log.error({ err: error }, 'save failed')

        const err = lines[0]!.err as {
            cause: { message: string; stack: string }
            message: string
            stack: string
            type: string
        }
        expect(err.type).toBe('Error')
        expect(err.message).toBe('insert failed')
        expect(err.stack).toContain('logger.test.ts')
        expect(err.cause.message).toBe('connection reset')
        expect(err.cause.stack).toContain('logger.test.ts')
    })

    test('an AggregateError keeps each of its errors with their causes', () => {
        const { destination, lines } = capture()
        const log = createServiceLogger('worker', {
            destination,
            level: 'info',
        })
        const error = new AggregateError(
            [
                new Error('teams sync failed', {
                    cause: new Error('wiki answered 503'),
                }),
            ],
            'steps failed'
        )

        log.error({ err: error }, 'Run failed')

        const err = lines[0]!.err as {
            aggregateErrors: { cause: { message: string }; message: string }[]
            message: string
        }
        expect(err.message).toBe('steps failed')
        expect(
            err.aggregateErrors.map(inner => [
                inner.message,
                inner.cause.message,
            ])
        ).toEqual([['teams sync failed', 'wiki answered 503']])
    })

    test('a timeout keeps what describes it and none of DOMException’s constants', async () => {
        const { destination, lines } = capture()
        const signal = AbortSignal.timeout(1)
        const timeout = await new Promise((_resolve, reject) =>
            signal.addEventListener('abort', () =>
                reject(signal.reason as DOMException)
            )
        ).catch((error: unknown) => error)

        createServiceLogger('api', { destination, level: 'info' }).warn(
            { err: timeout },
            'spectator call timed out'
        )

        const err = lines[0]!.err as Record<string, unknown>
        expect(Object.keys(err).sort()).toEqual([
            'code',
            'message',
            'name',
            'stack',
            'type',
        ])
        expect(err).toMatchObject({
            code: 23,
            name: 'TimeoutError',
            type: 'DOMException',
        })
    })

    test('an error keeps its own fields and its cause chain', () => {
        const { destination, lines } = capture()
        const cause = Object.assign(new Error('connection reset'), {
            code: 'ECONNRESET',
        })
        const err = Object.assign(new Error('insert failed', { cause }), {
            details: { table: 'players' },
            status: 502,
        })

        createServiceLogger('api', { destination, level: 'info' }).error(
            { err },
            'save failed'
        )

        expect(lines[0]!.err).toMatchObject({
            cause: {
                code: 'ECONNRESET',
                message: 'connection reset',
                type: 'Error',
            },
            details: { table: 'players' },
            message: 'insert failed',
            status: 502,
            type: 'Error',
        })
    })

    test('the factory hands every caller of a module the same logger', () => {
        const createLogger = createLoggerFactory('api', {
            destination: capture().destination,
        })
        expect(createLogger('cache')).toBe(createLogger('cache'))
        expect(createLogger('cache')).not.toBe(createLogger('rate-limit'))
    })
})

describe('secrets in errors', () => {
    test('drops the request url Bun puts on fetch errors, including on a cause', () => {
        const { destination, lines } = capture()
        const log = createServiceLogger('api', { destination, level: 'info' })
        const cause = Object.assign(new Error('Unable to connect'), {
            path: 'https://discord.com/api/webhooks/1/secret-token',
        })
        const err = Object.assign(new Error('post failed', { cause }), {
            path: 'https://discord.com/api/webhooks/1/secret-token',
        })

        log.error({ err }, 'webhook failed')

        expect(JSON.stringify(lines)).not.toContain('secret-token')
        expect(JSON.stringify(lines)).toContain('Unable to connect')
    })

    test('drops the request url on causes several levels deep', () => {
        const { destination, lines } = capture()
        const log = createServiceLogger('api', { destination, level: 'info' })
        let err: Error = Object.assign(new Error('Unable to connect'), {
            path: 'https://discord.com/api/webhooks/1/secret-token',
        })
        for (const level of [1, 2, 3, 4])
            err = Object.assign(new Error(`wrapper ${level}`, { cause: err }), {
                path: `secret-token-${level}`,
            })

        log.error({ err }, 'webhook failed')

        expect(JSON.stringify(lines)).not.toContain('secret-token')
        expect(JSON.stringify(lines)).toContain('Unable to connect')
    })
})

describe('shared package loggers', () => {
    test('write through the factory the running app registered, so service names that app', () => {
        const { destination, lines } = capture()
        setSharedLoggerFactory(
            createLoggerFactory('worker', { destination, level: 'info' })
        )

        sharedLogger('match-history').error('linking failed')

        expect(lines[0]).toMatchObject({
            module: 'match-history',
            msg: 'linking failed',
            service: 'worker',
        })
        expect(sharedLogger('match-history')).toBe(
            sharedLogger('match-history')
        )
    })
})
