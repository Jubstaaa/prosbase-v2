import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import {
    ConflictError,
    InternalError,
    NotFoundError,
    TooManyRequestsError,
    UnauthorizedError,
    UnavailableError,
    UpstreamError,
    ValidationError,
    failsAs,
} from '../lib/errors.ts'
import { createLogger } from '../logger.ts'
import { errorHandler } from './error.ts'
import type { LogSpy } from '../test/setup.ts'

const log = createLogger('api-error')
let errorLog: LogSpy
let warnLog: LogSpy

beforeEach(() => {
    errorLog = spyOn(log, 'error')
    warnLog = spyOn(log, 'warn')
})
afterEach(() => {
    errorLog.mockRestore()
    warnLog.mockRestore()
})

function failWith(error: unknown) {
    const app = new Hono().get('/', () => {
        throw error
    })
    app.onError(errorHandler)
    return app.request('/')
}

async function answer(error: unknown) {
    const res = await failWith(error)
    return { status: res.status, body: await res.text() }
}

describe('errorHandler', () => {
    test.each([
        [new ValidationError('name: Required'), 400],
        [new UnauthorizedError('Invalid password'), 401],
        [new NotFoundError('Player not found'), 404],
        [new ConflictError('Already added'), 409],
        [new TooManyRequestsError('Too many login attempts'), 429],
        [new InternalError('Failed to fetch pentakills'), 500],
        [new UpstreamError('Riot API error, try again'), 502],
        [new UnavailableError('Esports schedule is not available yet'), 503],
    ])('%s answers its status with its message', async (error, status) => {
        expect(await answer(error)).toEqual({ status, body: JSON.stringify({ error: error.message }) })
    })

    test('details are sent after the message', async () => {
        const summoner = { id: 'p', gameName: 'Faker' }

        expect(await answer(new ConflictError('Already added', { details: { summoner } }))).toEqual({
            status: 409,
            body: JSON.stringify({ error: 'Already added', summoner }),
        })
    })

    test('client errors are not logged as failures', async () => {
        await failWith(new NotFoundError('Player not found'))

        expect(errorLog).not.toHaveBeenCalled()
    })

    test('a server-side domain error is logged with its cause', async () => {
        const cause = new Error('connection refused')

        await failWith(new InternalError('Failed to fetch pentakills', { cause }))

        expect(errorLog).toHaveBeenCalledTimes(1)
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- bun-types types asymmetric matchers as any
        expect(errorLog.mock.calls[0]![0]).toMatchObject({ err: expect.objectContaining({ cause }) })
    })

    // Error level is for faults someone should look at; a known state of the system is not one.
    test.each([
        ['a client error', new NotFoundError('Player not found'), null],
        ['a named server failure', new InternalError('Failed to fetch pentakills'), 'error'],
        ['an upstream failure', new UpstreamError('Riot API error, try again'), 'error'],
        ['a known unavailable state', new UnavailableError('Esports schedule is not available yet'), 'warn'],
        ['an expected state marked silent', new UnavailableError('Overlay not configured', { log: false }), null],
        ['a known state that is a fault here', new UnavailableError('Session could not be revoked', { log: 'error' }), 'error'],
    ] as const)('%s is logged at %p', async (_name, error, level) => {
        await failWith(error)

        expect(errorLog).toHaveBeenCalledTimes(level === 'error' ? 1 : 0)
        expect(warnLog).toHaveBeenCalledTimes(level === 'warn' ? 1 : 0)
    })

    // Log searches look for the old route-level lines, which named what failed and for whom.
    test('a server failure logs its context under its own log message', async () => {
        const context = { region: 'KR', gameName: 'Faker', tagLine: 'KR1' }

        await failWith(new UpstreamError('Failed to check game status', { context, logMessage: 'Status check failed' }))

        expect(errorLog).toHaveBeenCalledTimes(1)
        expect(errorLog.mock.calls[0]).toEqual([expect.objectContaining({ ...context, method: 'GET', path: '/' }), 'Status check failed'])
    })

    test('failsAs carries the context onto the error it throws', () => {
        const fail = failsAs('Failed to check live game', { context: { region: 'KR' }, logMessage: 'Check failed' })

        expect(() => fail(new Error('timeout'))).toThrow(
            expect.objectContaining({ status: 500, context: { region: 'KR' }, logMessage: 'Check failed' }),
        )
    })

    test('an HTTPException keeps its status and message', async () => {
        expect(await answer(new HTTPException(413, { message: 'Payload too large' }))).toEqual({
            status: 413,
            body: '{"error":"Payload too large"}',
        })
    })

    test('anything else is a 500 that does not leak its message', async () => {
        expect(await answer(new Error('password=hunter2'))).toEqual({ status: 500, body: '{"error":"Internal server error"}' })
        expect(errorLog).toHaveBeenCalledTimes(1)
    })
})
