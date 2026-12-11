import { afterAll, describe, expect, test } from 'bun:test'

import { createDb } from './connection.ts'

describe('the database client', () => {
    const { $client: client } = createDb(
        'postgres://drizzle:drizzle@127.0.0.1:1/drizzle'
    )

    afterAll(async () => {
        await client.end()
    })

    test.each([
        ['timestamp', 1114, '2026-03-04 05:06:07.123'],
        ['timestamptz', 1184, '2026-03-04 05:06:07.123+00'],
        ['date', 1082, '2026-03-04'],
    ])(
        'hands %s columns to Drizzle as the text the server sent',
        (_type, oid, text) => {
            expect(client.options.parsers[oid]!(text)).toBe(text)
        }
    )

    test('gives up connecting after 10 s and closes idle connections', () => {
        expect(client.options.connect_timeout).toBe(10)
        expect(client.options.idle_timeout).toBe(60)
    })

    test('sends the jsonb text Drizzle built without encoding it again', () => {
        const json = JSON.stringify({ kills: 3 })

        expect(client.options.serializers[3802]!(json)).toBe(json)
    })
})
