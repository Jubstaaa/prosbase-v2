import { afterEach, describe, expect, test } from 'bun:test'

import { fetchDetails, fetchEventDetails, fetchWindow } from './endpoints.ts'

const realFetch = globalThis.fetch

function respondWith(body: string, status = 200) {
    globalThis.fetch = (() =>
        Promise.resolve(
            new Response(body, { status })
        )) as unknown as typeof fetch
}

afterEach(() => {
    globalThis.fetch = realFetch
})

describe('feed payload validation', () => {
    test('passes a well-formed payload through, unknown fields included', async () => {
        respondWith(
            JSON.stringify({
                esportsGameId: 'g1',
                frames: [{ extra: 1, gameState: 'in_game' }],
            })
        )
        const result = await fetchWindow('g1')
        expect(result).toEqual({
            data: {
                esportsGameId: 'g1',
                frames: [{ extra: 1, gameState: 'in_game' }],
            },
            status: 'ok',
        })
    })

    test('reads a field of the wrong type as absent and keeps the rest', async () => {
        respondWith(
            JSON.stringify({
                esportsGameId: 42,
                frames: [
                    {
                        blueTeam: { totalGold: 'lots', towers: 3 },
                        gameState: 'paused',
                    },
                ],
            })
        )
        const result = await fetchWindow('g1')
        expect(result.status).toBe('ok')
        if (result.status !== 'ok') return
        expect(result.data.esportsGameId).toBeUndefined()
        expect(result.data.frames?.[0]?.blueTeam?.totalGold).toBeUndefined()
        expect(result.data.frames?.[0]?.blueTeam?.towers).toBe(3)
    })

    test('drops only the malformed elements of a list and keeps the valid ones', async () => {
        respondWith(
            JSON.stringify({
                data: {
                    event: {
                        match: {
                            games: [
                                { id: 'g1', number: 1 },
                                null,
                                { id: 'g2', number: 2 },
                            ],
                        },
                        streams: [
                            null,
                            { parameter: 'lck', provider: 'twitch' },
                            'oops',
                        ],
                    },
                },
            })
        )
        const result = await fetchEventDetails('m1')
        expect(result.status).toBe('ok')
        if (result.status !== 'ok') return
        expect(result.data.data?.event?.streams).toEqual([
            { parameter: 'lck', provider: 'twitch' },
        ])
        expect(
            result.data.data?.event?.match?.games?.map(game => game.id)
        ).toEqual(['g1', 'g2'])
    })

    test('drops a wrong-typed entry inside a number list', async () => {
        respondWith(
            JSON.stringify({
                frames: [
                    {
                        participants: [
                            {
                                items: [3031, null, '3006', 1055],
                                participantId: 1,
                            },
                        ],
                    },
                ],
            })
        )
        const result = await fetchDetails('g1', '2026-11-20T10:00:00.000Z')
        if (result.status !== 'ok') throw new Error(result.status)
        expect(result.data.frames?.[0]?.participants?.[0]?.items).toEqual([
            3031, 1055,
        ])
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
