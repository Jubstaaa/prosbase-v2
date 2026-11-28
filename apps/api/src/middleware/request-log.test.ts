import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { Hono } from 'hono'

import type { LogSpy } from '../test/setup.ts'

import { createLogger } from '../logger.ts'
import { requestLog } from './request-log.ts'

const log = createLogger('http')

function app() {
    return new Hono()
        .use('*', requestLog())
        .get('/api/health', c => c.json({ status: 'ok' }))
        .get('/api/players', c => c.json([]))
        .get('/api/boom', () => {
            throw new Error('boom')
        })
        .onError((_error, c) => c.json({ error: 'Internal server error' }, 500))
}

describe('requestLog', () => {
    let info: LogSpy
    beforeEach(() => {
        info = spyOn(log, 'info')
    })
    afterEach(() => info.mockRestore())

    test('logs one line with method, path, status and duration', async () => {
        await app().request('/api/players?region=euw')

        expect(info).toHaveBeenCalledTimes(1)
        const [fields] = info.mock.calls[0] as [Record<string, unknown>]
        expect(fields).toMatchObject({
            method: 'GET',
            path: '/api/players',
            status: 200,
        })
        expect(typeof fields.durationMs).toBe('number')
    })

    test('logs the status of a request the error handler answered', async () => {
        await app().request('/api/boom')

        expect(info).toHaveBeenCalledWith(
            expect.objectContaining({ path: '/api/boom', status: 500 }),
            'request'
        )
    })

    test('skips the health check', async () => {
        const res = await app().request('/api/health')

        expect(res.status).toBe(200)
        expect(info).not.toHaveBeenCalled()
    })
})
