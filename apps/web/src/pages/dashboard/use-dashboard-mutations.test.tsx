import type { ReactNode } from 'react'

import {
    QueryClient,
    QueryClientProvider,
    type QueryKey,
} from '@tanstack/react-query'
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import {
    usePentakillVideoMutations,
    usePlayerMutations,
    useSeasonMutations,
    useSummonerMutations,
} from './use-dashboard-mutations.ts'

const realFetch = globalThis.fetch

const CACHED = {
    adminVideos: ['admin', 'pentakill-videos', { limit: 20, page: 2 }],
    champions: ['ddragon', 'champions'],
    homeVideos: ['pentakill-videos', 'latest', 4],
    manualPlayers: [
        'admin',
        'manual-players',
        { limit: 20, page: 1, source: 'manual' },
    ],
    playerPicker: ['admin', 'options', 'assign-player-select', 'faker'],
    publicPlayer: ['players', 'detail', 'faker'],
    publicPlayerPentakills: ['players', 'detail', 'faker', 'pentakills'],
    publicPlayerSearch: ['options', 'players', 'fak'],
    publicVideos: ['pentakill-videos', 'list', null],
    schedule: ['esports', 'schedule'],
    seasons: ['admin', 'seasons'],
    summonerPicker: ['admin', 'options', 'manual-player-summoners', ''],
    summoners: ['admin', 'summoners', { limit: 20, page: 2 }],
} satisfies Record<string, QueryKey>

type CachedName = keyof typeof CACHED

let queryClient: QueryClient

function invalidated(): CachedName[] {
    return (Object.keys(CACHED) as CachedName[]).filter(
        name => queryClient.getQueryState(CACHED[name])?.isInvalidated
    )
}

function wrapper({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={queryClient}>
            {children}
        </QueryClientProvider>
    )
}

beforeEach(() => {
    queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    })
    for (const key of Object.values(CACHED))
        queryClient.setQueryData(key, { data: [] })
    globalThis.fetch = (() =>
        Promise.resolve(
            Response.json({ success: true })
        )) as unknown as typeof fetch
})

afterEach(() => {
    globalThis.fetch = realFetch
    cleanup()
    queryClient.clear()
})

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
        [
            'assign',
            (m: Mutations) =>
                m.assign.mutateAsync({ playerId: 7, summonerId: 'puuid-1' }),
        ],
        ['remove', (m: Mutations) => m.remove.mutateAsync('puuid-1')],
        [
            'create',
            (m: Mutations) =>
                m.create.mutateAsync({
                    gameName: 'Faker',
                    id: 'puuid-1',
                    region: 'KR',
                    tagLine: 'KR1',
                } as never),
        ],
    ])(
        '%s refreshes every list and picker that shows summoners or players',
        async (_name, run) => {
            const { result } = renderHook(() => useSummonerMutations(), {
                wrapper,
            })

            await act(async () => {
                await run(result.current)
            })

            expect(invalidated().sort()).toEqual([...PLAYER_VIEWS].sort())
        }
    )
})

describe('usePlayerMutations', () => {
    type Mutations = ReturnType<typeof usePlayerMutations>
    const payload = {
        nationalities: [],
        puuids: [],
        rosterName: 'Faker',
        socialLinks: [],
    }

    test.each([
        ['create', (m: Mutations) => m.save.mutateAsync({ id: null, payload })],
        ['update', (m: Mutations) => m.save.mutateAsync({ id: 7, payload })],
        ['remove', (m: Mutations) => m.remove.mutateAsync(7)],
        [
            'merge',
            (m: Mutations) => m.merge.mutateAsync({ id: 7, targetPlayerId: 9 }),
        ],
        [
            'women league',
            (m: Mutations) =>
                m.setWomenLeague.mutateAsync({ id: 7, womenLeague: true }),
        ],
    ])(
        '%s refreshes every list and picker that shows summoners or players',
        async (_name, run) => {
            const { result } = renderHook(() => usePlayerMutations(), {
                wrapper,
            })

            await act(async () => {
                await run(result.current)
            })

            expect(invalidated().sort()).toEqual([...PLAYER_VIEWS].sort())
        }
    )
})

describe('usePentakillVideoMutations', () => {
    type Mutations = ReturnType<typeof usePentakillVideoMutations>
    const video = { championId: 103, playerId: 7, url: 'https://youtu.be/abc' }

    test.each([
        ['create', (m: Mutations) => m.save.mutateAsync({ id: null, video })],
        ['update', (m: Mutations) => m.save.mutateAsync({ id: 3, video })],
        ['remove', (m: Mutations) => m.remove.mutateAsync(3)],
    ])(
        '%s refreshes the dashboard list and the public video lists',
        async (_name, run) => {
            const { result } = renderHook(() => usePentakillVideoMutations(), {
                wrapper,
            })

            await act(async () => {
                await run(result.current)
            })

            expect(invalidated().sort() as unknown).toEqual(
                [
                    'adminVideos',
                    'publicPlayerPentakills',
                    'publicVideos',
                    'homeVideos',
                ].sort()
            )
        }
    )
})

describe('useSeasonMutations', () => {
    type Mutations = ReturnType<typeof useSeasonMutations>

    test.each([
        [
            'create season',
            (m: Mutations) =>
                m.createSeason.mutateAsync({ name: 'S16', order: 16 }),
        ],
        [
            'create split',
            (m: Mutations) =>
                m.createSplit.mutateAsync({
                    name: 'Split 1',
                    order: 1,
                    seasonId: 1,
                }),
        ],
        [
            'set current split',
            (m: Mutations) => m.setCurrentSplit.mutateAsync(2),
        ],
        [
            'region window',
            (m: Mutations) =>
                m.upsertWindow.mutateAsync({
                    endAt: null,
                    regionCode: 'KR',
                    splitId: 2,
                }),
        ],
    ])(
        '%s refreshes the seasons and the player pages that rank by split',
        async (_name, run) => {
            const { result } = renderHook(() => useSeasonMutations(), {
                wrapper,
            })

            await act(async () => {
                await run(result.current)
            })

            expect(invalidated().sort() as unknown).toEqual(
                ['seasons', 'publicPlayer', 'publicPlayerPentakills'].sort()
            )
        }
    )
})
