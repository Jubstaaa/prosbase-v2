import { afterEach, describe, expect, test } from 'bun:test'
import { fetchEventDetails, fetchWindow } from './endpoints.ts'

const realFetch = globalThis.fetch

function respondWith(body: string, status = 200) {
    globalThis.fetch = (async () => new Response(body, { status })) as unknown as typeof fetch
}

afterEach(() => {
    globalThis.fetch = realFetch
})

describe('feed payload validation', () => {
    test('passes a well-formed payload through, unknown fields included', async () => {
        respondWith(JSON.stringify({ esportsGameId: 'g1', frames: [{ gameState: 'in_game', extra: 1 }] }))
        const result = await fetchWindow('g1')
        expect(result).toEqual({ status: 'ok', data: { esportsGameId: 'g1', frames: [{ gameState: 'in_game', extra: 1 }] } })
    })

    // The feed is unofficial: a reshaped field must degrade to "absent", not drop the game.
    test('reads a field of the wrong type as absent and keeps the rest', async () => {
        respondWith(JSON.stringify({ esportsGameId: 42, frames: [{ gameState: 'paused', blueTeam: { totalGold: 'lots', towers: 3 } }] }))
        const result = await fetchWindow('g1')
        expect(result.status).toBe('ok')
        if (result.status !== 'ok') return
        expect(result.data.esportsGameId).toBeUndefined()
        expect(result.data.frames?.[0]?.blueTeam?.totalGold).toBeUndefined()
        expect(result.data.frames?.[0]?.blueTeam?.towers).toBe(3)
    })

    test('reports a payload that is not an object as an error', async () => {
        respondWith(JSON.stringify(['not', 'an', 'object']))
        const result = await fetchEventDetails('m1')
        expect(result.status).toBe('error')
    })

    test('reports a body that is not JSON as an error', async () => {
        respondWith('<html>maintenance</html>')
        const result = await fetchEventDetails('m1')
        expect(result.status).toBe('error')
    })
})
