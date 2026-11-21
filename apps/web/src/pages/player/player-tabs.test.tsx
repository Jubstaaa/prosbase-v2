import { afterEach, describe, expect, test } from 'bun:test'
import { act, cleanup, screen } from '@testing-library/react'
import type { PlayerProfile } from '@prosbase/shared'

import { failRequestsExcept, renderRoute } from '@/test/render.tsx'
import { PlayerOverviewTab } from './player-overview.tsx'
import { PlayerPentakillsTab } from './player-pentakills.tsx'
import { PlayerRecordsTab } from './player-records.tsx'
import { PlayerStatsTab } from './player-stats.tsx'

const PLAYER = {
    id: 1,
    slug: 'faker',
    rosterName: 'Faker',
    summoners: [
        {
            id: 'puuid-1',
            gameName: 'Hide on bush',
            tagLine: 'KR1',
            region: { code: 'KR', name: 'Korea' },
            rank: 'CHALLENGER',
            leaguePoints: 1200,
            wins: 100,
            losses: 50,
            profileIcon: 1,
        },
    ],
    socialLinks: [],
    leagues: [],
    nationalities: [],
    stream: null,
} as unknown as PlayerProfile

const PEAK = { rank: 'CHALLENGER', leaguePoints: 1200, region: 'KR', split: null, regionPosition: 1 }

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

describe('PlayerStatsTab', () => {
    const group = (year: number) => ({
        year,
        overviewPage: `LCK/${year}`,
        tournament: `LCK ${year}`,
        champions: [],
        overall: { games: 10, wins: 6, losses: 4 },
    })

    test('opens on the latest year and switches years as tabs', async () => {
        restoreFetch = failRequestsExcept({
            '/players/faker': PLAYER,
            '/players/faker/stats': { tournaments: [group(2025), group(2026)], career: { champions: [], overall: { games: 20 } } },
        })
        renderRoute(<PlayerStatsTab />, { path: '/player/:slug', url: '/player/faker' })

        const latest = await screen.findByRole('tab', { name: '2026' })
        expect(latest.getAttribute('aria-selected')).toBe('true')
        expect(screen.getByText('LCK 2026')).toBeDefined()

        act(() => screen.getByRole('tab', { name: '2025' }).click())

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
    ])('%s says so instead of showing a placeholder or an empty state', async (_tab, element) => {
        restoreFetch = failRequestsExcept({ '/players/faker': PLAYER })

        renderRoute(element, { path: '/player/:slug', url: '/player/faker' })

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
    })

    test('a failed background refresh keeps the records already on screen', async () => {
        const records = { seasons: [{ seasonId: 1, seasonName: 'S2026', seasonPeak: PEAK, splits: [] }] }
        restoreFetch = failRequestsExcept({ '/players/faker': PLAYER, '/players/faker/records': records })
        const { queryClient } = renderRoute(<PlayerRecordsTab />, { path: '/player/:slug', url: '/player/faker' })
        await screen.findByText(/S2026 Season Peak Rank/)

        restoreFetch()
        restoreFetch = failRequestsExcept({ '/players/faker': PLAYER })
        await act(async () => {
            await queryClient.refetchQueries()
            // react-query tells observers about the result on its next scheduler tick.
            await Bun.sleep(20)
        })

        expect(screen.queryByRole('alert')).toBeNull()
        expect(screen.getByText(/S2026 Season Peak Rank/)).toBeDefined()
    })
})
