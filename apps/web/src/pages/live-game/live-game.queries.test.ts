import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, test } from 'bun:test'

import { searchLiveGame } from './live-game.queries.ts'

const realFetch = globalThis.fetch

afterEach(() => {
    globalThis.fetch = realFetch
})

describe('searchLiveGame', () => {
    test('asks the API again when the same summoner is searched again', async () => {
        let calls = 0
        globalThis.fetch = (() => {
            calls++
            return Promise.resolve(Response.json(null))
        }) as unknown as typeof fetch

        const queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
        })

        await searchLiveGame(queryClient, 'KR', 'Hide on bush', 'KR1')
        await searchLiveGame(queryClient, 'KR', 'Hide on bush', 'KR1')

        expect(calls).toBe(2)
    })
})
