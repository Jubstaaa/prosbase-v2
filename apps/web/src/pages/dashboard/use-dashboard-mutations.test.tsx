import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider, type QueryKey } from '@tanstack/react-query'
import { act, cleanup, renderHook } from '@testing-library/react'

import { usePentakillVideoMutations, usePlayerMutations, useSeasonMutations, useSummonerMutations } from './use-dashboard-mutations.ts'

const realFetch = globalThis.fetch

// What a dashboard session may have cached, keyed by a short name for the assertions.
const CACHED = {
    summoners: ['admin', 'summoners', { page: 2, limit: 20 }],
    manualPlayers: ['admin', 'manual-players', { page: 1, limit: 20, source: 'manual' }],
    playerPicker: ['admin', 'options', 'assign-player-select', 'faker'],
    summonerPicker: ['admin', 'options', 'manual-player-summoners', ''],
    adminVideos: ['admin', 'pentakill-videos', { page: 2, limit: 20 }],
    seasons: ['admin', 'seasons'],
    publicPlayer: ['players', 'detail', 'faker'],
    publicPlayerPentakills: ['players', 'detail', 'faker', 'pentakills'],
    publicPlayerSearch: ['options', 'players', 'fak'],
    publicVideos: ['pentakill-videos', 'list', null],
    homeVideos: ['pentakill-videos', 'latest', 4],
    schedule: ['esports', 'schedule'],
    champions: ['ddragon', 'champions'],
} satisfies Record<string, QueryKey>

type CachedName = keyof typeof CACHED

let queryClient: QueryClient

function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

function invalidated(): CachedName[] {
    return (Object.keys(CACHED) as CachedName[]).filter((name) => queryClient.getQueryState(CACHED[name])?.isInvalidated)
}

beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    for (const key of Object.values(CACHED)) queryClient.setQueryData(key, { data: [] })
    globalThis.fetch = (() => Promise.resolve(Response.json({ success: true }))) as unknown as typeof fetch
})

afterEach(() => {
    globalThis.fetch = realFetch
    cleanup()
    queryClient.clear()
})

// A player's accounts are summoner rows, so both sides share one set of views.
const PLAYER_VIEWS: CachedName[] = [
    'summoners',
    'manualPlayers',
    'playerPicker',
    'summonerPicker',
    'publicPlayer',
    'publicPlayerPentakills',
    'publicPlayerSearch',
]

describe('useSummonerMutations', () => {
    type Mutations = ReturnType<typeof useSummonerMutations>
    test.each([
        ['assign', (m: Mutations) => m.assign.mutateAsync({ summonerId: 'puuid-1', playerId: 7 })],
        ['remove', (m: Mutations) => m.remove.mutateAsync('puuid-1')],
        ['create', (m: Mutations) => m.create.mutateAsync({ id: 'puuid-1', gameName: 'Faker', tagLine: 'KR1', region: 'KR' } as never)],
    ])('%s refreshes every list and picker that shows summoners or players', async (_name, run) => {
        const { result } = renderHook(() => useSummonerMutations(), { wrapper })

        await act(async () => {
            await run(result.current)
        })

        expect(invalidated()).toEqual(PLAYER_VIEWS)
    })
})

describe('usePlayerMutations', () => {
    type Mutations = ReturnType<typeof usePlayerMutations>
    const payload = { rosterName: 'Faker', nationalities: [], summonerIds: [], socialLinks: [] }

    test.each([
        ['create', (m: Mutations) => m.save.mutateAsync({ id: null, payload })],
        ['update', (m: Mutations) => m.save.mutateAsync({ id: 7, payload })],
        ['remove', (m: Mutations) => m.remove.mutateAsync(7)],
        ['merge', (m: Mutations) => m.merge.mutateAsync({ id: 7, targetPlayerId: 9 })],
        ['women league', (m: Mutations) => m.setWomenLeague.mutateAsync({ id: 7, womenLeague: true })],
    ])('%s refreshes every list and picker that shows summoners or players', async (_name, run) => {
        const { result } = renderHook(() => usePlayerMutations(), { wrapper })

        await act(async () => {
            await run(result.current)
        })

        expect(invalidated()).toEqual(PLAYER_VIEWS)
    })
})

describe('usePentakillVideoMutations', () => {
    type Mutations = ReturnType<typeof usePentakillVideoMutations>
    const video = { playerId: 7, championId: 103, url: 'https://youtu.be/abc' }

    test.each([
        ['create', (m: Mutations) => m.save.mutateAsync({ id: null, video })],
        ['update', (m: Mutations) => m.save.mutateAsync({ id: 3, video })],
        ['remove', (m: Mutations) => m.remove.mutateAsync(3)],
    ])('%s refreshes the dashboard list and the public video lists', async (_name, run) => {
        const { result } = renderHook(() => usePentakillVideoMutations(), { wrapper })

        await act(async () => {
            await run(result.current)
        })

        expect(invalidated()).toEqual(['adminVideos', 'publicPlayerPentakills', 'publicVideos', 'homeVideos'])
    })
})

describe('useSeasonMutations', () => {
    type Mutations = ReturnType<typeof useSeasonMutations>

    test.each([
        ['create season', (m: Mutations) => m.createSeason.mutateAsync({ name: 'S16', order: 16 })],
        ['create split', (m: Mutations) => m.createSplit.mutateAsync({ seasonId: 1, name: 'Split 1', order: 1 })],
        ['set current split', (m: Mutations) => m.setCurrentSplit.mutateAsync(2)],
        ['region window', (m: Mutations) => m.upsertWindow.mutateAsync({ splitId: 2, regionCode: 'KR', endAt: null })],
    ])('%s refreshes the seasons and the player pages that rank by split', async (_name, run) => {
        const { result } = renderHook(() => useSeasonMutations(), { wrapper })

        await act(async () => {
            await run(result.current)
        })

        expect(invalidated()).toEqual(['seasons', 'publicPlayer', 'publicPlayerPentakills'])
    })
})
