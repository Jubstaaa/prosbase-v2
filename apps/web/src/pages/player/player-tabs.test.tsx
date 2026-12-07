import type { PlayerProfile } from '@prosbase/shared/player'

import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { failRequestsExcept, renderRoute } from '@/test/render.tsx'

import { PlayerOverviewTab } from './player-overview.tsx'
import { PlayerPentakillsTab } from './player-pentakills.tsx'
import { PlayerRecordsTab } from './player-records.tsx'
import { PlayerStatsTab } from './player-stats.tsx'

const PLAYER = {
    id: 1,
    leagues: [],
    nationalities: [],
    rosterName: 'Faker',
    slug: 'faker',
    socialLinks: [],
    stream: null,
    summoners: [
        {
            gameName: 'Hide on bush',
            id: 'puuid-1',
            leaguePoints: 1200,
            losses: 50,
            profileIcon: 1,
            rank: 'CHALLENGER',
            region: { code: 'KR', name: 'Korea' },
            tagLine: 'KR1',
            wins: 100,
        },
    ],
} as unknown as PlayerProfile

const PEAK = {
    leaguePoints: 1200,
    rank: 'CHALLENGER',
    region: 'KR',
    regionPosition: 1,
    split: null,
}

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

describe('PlayerStatsTab', () => {
    const group = (year: number) => ({
        champions: [],
        overall: { games: 10, losses: 4, wins: 6 },
        overviewPage: `LCK/${year}`,
        tournament: `LCK ${year}`,
        year,
    })

    test('opens on the latest year and switches years as tabs', async () => {
        restoreFetch = failRequestsExcept({
            '/players/faker': PLAYER,
            '/players/faker/stats': {
                career: { champions: [], overall: { games: 20 } },
                tournaments: [group(2025), group(2026)],
            },
        })
        renderRoute(<PlayerStatsTab />, {
            path: '/player/:slug',
            url: '/player/faker',
        })

        const latest = await screen.findByRole('tab', { name: '2026' })
        expect(latest.getAttribute('aria-selected')).toBe('true')
        expect(screen.getByText('LCK 2026')).toBeDefined()

        fireEvent.mouseDown(screen.getByRole('tab', { name: '2025' }))

        expect(await screen.findByText('LCK 2025')).toBeDefined()
        expect(screen.queryByText('LCK 2026')).toBeNull()
    })
})

describe('player tabs when their data fails to load', () => {
    test.each([
        ['records', <PlayerRecordsTab />],
        ['stats', <PlayerStatsTab />],
        ['pentakills', <PlayerPentakillsTab />],
        ['overview', <PlayerOverviewTab />],
    ])(
        '%s says so instead of showing a placeholder or an empty state',
        async (_tab, element) => {
            restoreFetch = failRequestsExcept({ '/players/faker': PLAYER })

            renderRoute(element, {
                path: '/player/:slug',
                url: '/player/faker',
            })

            expect((await screen.findByRole('alert')).textContent).toContain(
                'Failed to load'
            )
        }
    )

    test('a failed background refresh keeps the records already on screen', async () => {
        const records = {
            seasons: [
                {
                    seasonId: 1,
                    seasonName: 'S2026',
                    seasonPeak: PEAK,
                    splits: [],
                },
            ],
        }
        restoreFetch = failRequestsExcept({
            '/players/faker': PLAYER,
            '/players/faker/records': records,
        })
        const { queryClient } = renderRoute(<PlayerRecordsTab />, {
            path: '/player/:slug',
            url: '/player/faker',
        })
        await screen.findByText(/S2026 Season Peak Rank/)

        restoreFetch()
        restoreFetch = failRequestsExcept({ '/players/faker': PLAYER })
        await act(() => queryClient.refetchQueries())

        expect(screen.queryByRole('alert')).toBeNull()
        expect(screen.getByText(/S2026 Season Peak Rank/)).toBeDefined()
    })
})
