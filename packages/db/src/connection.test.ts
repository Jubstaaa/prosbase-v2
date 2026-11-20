import { afterAll, describe, expect, test } from 'bun:test'
import { createDb } from './connection.ts'

// Drizzle's postgres-js adapter writes pass-through parsers and serializers into the client's
// options so it can convert these types itself: a `timestamp` read as UTC, a `date` kept as a
// string, a jsonb value it has already stringified. postgres 4 turned those objects into views
// over its type registry; if a later version stops honouring writes to them, timestamps would
// silently become Invalid Date and jsonb values would be stored as JSON strings.
// Only the types the schema uses are listed (no interval, time or json columns).
describe('the database client', () => {
    // Never connects: building the client and the Drizzle instance only sets up the types.
    const { $client: client } = createDb('postgres://drizzle:drizzle@127.0.0.1:1/drizzle')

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

    // The date serializers are overridden too, but postgres 4 already passes a string through
    // them unchanged, so only jsonb would go wrong without Drizzle's override.
    test('sends the jsonb text Drizzle built without encoding it again', () => {
        const json = JSON.stringify({ kills: 3 })

        expect(client.options.serializers[3802]!(json)).toBe(json)
    })
})
