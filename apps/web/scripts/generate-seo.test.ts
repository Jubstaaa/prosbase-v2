import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { createSitemapClient } from './generate-seo.ts'

// generate-seo.ts turns the `timestamp` (without time zone) columns of players, teams and
// leagues into sitemap <lastmod> values. The app writes those columns as UTC (Drizzle sends
// toISOString()), so the script's client has to read them back as UTC too, whatever time zone
// the build machine is in. postgres 3 parsed them in the local zone, which shifted every
// lastmod by the machine's offset outside UTC.
describe('the sitemap client reads timestamp columns', () => {
    // bun test runs in UTC without setting TZ, so the zone in effect is what has to come back:
    // assigning the unset variable stores "undefined", and deleting it keeps Istanbul.
    const originalTimeZone = process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone
    // Never connects: building the client only sets up its parsers.
    const sql = createSitemapClient('postgres://sitemap:sitemap@127.0.0.1:1/sitemap')
    const TIMESTAMP_OID = 1114

    beforeAll(() => {
        process.env.TZ = 'Europe/Istanbul'
    })

    afterAll(async () => {
        process.env.TZ = originalTimeZone
        await sql.end()
    })

    test('as UTC on a machine outside UTC', () => {
        const parsed: unknown = sql.options.parsers[TIMESTAMP_OID]!('2026-03-04 05:06:07.123')

        expect(parsed).toBeInstanceOf(Date)
        expect((parsed as Date).toISOString()).toBe('2026-03-04T05:06:07.123Z')
    })
})
