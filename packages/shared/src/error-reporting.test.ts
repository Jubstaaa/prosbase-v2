import * as Sentry from '@sentry/bun'
import { afterEach, describe, expect, test } from 'vitest'

import { flushErrorReports, initErrorReporting } from './error-reporting.ts'
import { createLoggerFactory } from './logger.ts'

afterEach(async () => {
    await Sentry.close()
})

describe('initErrorReporting', () => {
    test('reports nothing without a DSN, so local runs and tests stay quiet', () => {
        initErrorReporting('api', undefined)

        expect(Sentry.getClient()).toBeUndefined()
    })

    test('turns error logs into reports, without session tracking', () => {
        initErrorReporting('api', 'https://key@glitchtip.example/1')

        const client = Sentry.getClient()
        expect(client?.getIntegrationByName('Pino')).toBeDefined()
        expect(client?.getIntegrationByName('ProcessSession')).toBeUndefined()
        expect(client?.getOptions().environment).toBeTypeOf('string')
    })
})

describe('reported events', () => {
    test('carry no query string of any URL, as the overlay key travels in one', async () => {
        const envelopes: string[] = []
        const sink = Bun.serve({
            fetch: async request => {
                envelopes.push(await request.text())
                return Response.json({})
            },
            port: 0,
        })
        const secret = ['overlay', 'key', String(Date.now())].join('-')
        initErrorReporting('api', `http://key@127.0.0.1:${sink.port}/1`)

        createLoggerFactory('api')('overlay').error(
            {
                err: new Error(
                    `GET https://prosbase.com/api/overlay/state?key=${secret} failed`
                ),
                url: `https://prosbase.com/stream-overlay?key=${secret}`,
            },
            `Overlay poll failed for https://prosbase.com/stream-overlay?key=${secret}#top`
        )
        await flushErrorReports()
        await sink.stop()

        const sent = envelopes.join('\n')
        expect(sent).toContain('https://prosbase.com/api/overlay/state failed')
        expect(sent).not.toContain(secret)
    })
})
