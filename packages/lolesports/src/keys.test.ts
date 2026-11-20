import { describe, expect, test } from 'bun:test'
import { liveGameRefSchema, readValidJson, type JsonStore } from './keys.ts'
import { z } from 'zod'

function store(value: string | null): JsonStore {
    return { get: () => Promise.resolve(value), set: () => Promise.resolve('OK') }
}

const refs = z.array(liveGameRefSchema)

describe('readValidJson', () => {
    test('returns a stored value that matches its schema', async () => {
        const stored = [{ gameId: 'g1', matchId: 'm1', teamCodes: { t1: 'T1' } }]
        expect(await readValidJson(store(JSON.stringify(stored)), 'k', refs)).toEqual(stored)
    })

    test('reads a missing key as null', async () => {
        expect(await readValidJson(store(null), 'k', refs)).toBeNull()
    })

    test('reads a value that does not match its schema as missing', async () => {
        expect(await readValidJson(store(JSON.stringify([{ gameId: 1 }])), 'k', refs)).toBeNull()
    })

    test('reads a value that is not JSON as missing', async () => {
        expect(await readValidJson(store('{oops'), 'k', refs)).toBeNull()
    })
})
