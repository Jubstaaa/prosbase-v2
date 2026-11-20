import { afterAll, describe, expect, test } from 'bun:test'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'

// Drizzle's postgres-js adapter writes pass-through parsers into client.options.parsers so it
// can decode date columns itself (a `timestamp` as UTC, a `date` as a string). postgres 4 turned
// that object into a view over its type registry; if a later version stops honouring writes to
// it, rows would reach Drizzle as Dates and every timestamp would silently become Invalid Date.
describe('drizzle on a postgres client', () => {
    // Never connects: building the client and the Drizzle instance only sets up parsers.
    const client = postgres('postgres://drizzle:drizzle@127.0.0.1:1/drizzle')
    drizzle(client)

    afterAll(async () => {
        await client.end()
    })

    test.each([
        ['timestamp', 1114, '2026-03-04 05:06:07.123'],
        ['timestamptz', 1184, '2026-03-04 05:06:07.123+00'],
        ['date', 1082, '2026-03-04'],
    ])('hands %s columns to Drizzle as the text the server sent', (_type, oid, text) => {
        expect(client.options.parsers[oid]!(text)).toBe(text)
    })
})
