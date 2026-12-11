import * as Sentry from '@sentry/bun'
import { afterEach, describe, expect, test } from 'bun:test'

import { initErrorReporting } from './error-reporting.ts'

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
        expect(client?.getOptions().environment).toBeString()
    })
})
