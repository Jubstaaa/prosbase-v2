import { afterEach, describe, expect, test } from 'bun:test'
import { QueryClient } from '@tanstack/react-query'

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
        // The app's client keeps results fresh for 30 seconds by default.
        const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } })

        await searchLiveGame(queryClient, 'KR', 'Hide on bush', 'KR1')
        await searchLiveGame(queryClient, 'KR', 'Hide on bush', 'KR1')

        expect(calls).toBe(2)
    })
})
