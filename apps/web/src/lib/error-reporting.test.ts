import { describe, expect, test } from 'bun:test'

import { startErrorReporting } from './error-reporting.ts'

describe('startErrorReporting', () => {
    test('loads no reporting code without a DSN', async () => {
        expect(await startErrorReporting(undefined)).toBeNull()
    })
})
