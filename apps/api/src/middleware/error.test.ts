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
} from '../lib/errors.ts'
import { createLogger } from '../logger.ts'
import { errorHandler } from './error.ts'

const log = createLogger('api-error')
let errorLog: ReturnType<typeof spyOn>

beforeEach(() => {
    errorLog = spyOn(log, 'error')
})
afterEach(() => {
    errorLog.mockRestore()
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
        expect(errorLog.mock.calls[0]![0]).toMatchObject({ err: expect.objectContaining({ cause }) })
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
