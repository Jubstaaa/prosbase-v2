import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, screen } from '@testing-library/react'
import type { PlayerProfile } from '@prosbase/types'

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

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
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
})
