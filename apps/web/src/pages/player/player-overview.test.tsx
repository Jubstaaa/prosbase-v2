import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import type { PlayerOverview, PlayerOverviewAccount, PlayerProfile } from '@prosbase/shared'

import { mockApi, renderRoute, unavailable } from '@/test/render.tsx'
import { PlayerOverviewTab } from './player-overview.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

function summoner(id: string, gameName: string, leaguePoints: number) {
    return {
        id,
        gameName,
        tagLine: 'KR1',
        region: { code: 'KR', name: 'Korea' },
        rank: 'CHALLENGER',
        leaguePoints,
        wins: 60,
        losses: 40,
        profileIcon: 1,
    }
}

function account(id: string, gameName: string, overrides: Partial<PlayerOverviewAccount> = {}): PlayerOverviewAccount {
    return {
        id,
        gameName,
        tagLine: 'KR1',
        region: 'KR',
        profileIcon: 1,
        role: 'MID',
        countryCode: 'KR',
        rank: 'CHALLENGER',
        leaguePoints: 1500,
        wins: 60,
        losses: 40,
        peakedRank: null,
        peakedLp: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: null,
        ...overrides,
    }
}

const PLAYER = {
    id: 1,
    slug: 'faker',
    rosterName: 'Faker',
    role: 'MID',
    nationalities: [{ code: 'kr' }],
    summoners: [summoner('main', 'Hide on bush', 1500), summoner('smurf', 'Faker2', 900)],
    socialLinks: [],
    leagues: [],
    stream: null,
} as unknown as PlayerProfile

const PEAK = { rank: 'CHALLENGER', leaguePoints: 1800, region: 'KR', split: 'Split 2', regionPosition: 3 }

const OVERVIEW: PlayerOverview = {
    playerId: 1,
    slug: 'faker',
    rosterName: 'Faker',
    realName: null,
    role: 'MID',
    countryCode: 'KR',
    summary: {
        selectedAccountId: 'main',
        currentRank: { rank: 'CHALLENGER', leaguePoints: 1500 },
        seasonPeak: PEAK,
        allTimePeak: PEAK,
        totalWins: 0,
        totalLosses: 0,
        totalGames: 0,
        winRate: 0,
        lastUpdated: null,
    },
    peakSummaryByAccount: { main: { seasonPeak: PEAK, allTimePeak: { ...PEAK, leaguePoints: 2100 } } },
    placementsByAccount: {
        main: {
            global: { label: 'GB', overall: 7, role: 2, country: 5, roleCountry: 1 },
            region: { label: 'KR', overall: 4, role: 1, country: 3, roleCountry: 1 },
        },
    },
    accounts: [account('main', 'Hide on bush'), account('smurf', 'Faker2', { leaguePoints: 900, wins: 3, losses: 1 })],
}

function serve(answers: Record<string, unknown>) {
    restoreFetch = mockApi({ '/players/faker': PLAYER, '/api/versions.json': ['16.1.1'], ...answers }).restore
}

describe('PlayerOverviewTab', () => {
    test('shows the selected account’s rank, peaks and placements', async () => {
        serve({ '/players/faker/overview': OVERVIEW })

        renderRoute(<PlayerOverviewTab />, { path: '/player/:slug', url: '/player/faker' })

        expect(await screen.findByText('1500 LP')).toBeDefined()
        expect(screen.getByText('2100 LP')).toBeDefined()
        expect(screen.getByText('#7')).toBeDefined()
        expect(screen.getAllByText('#3 KR')).toHaveLength(2)
        expect(screen.getByText('60%')).toBeDefined()
        expect(screen.getByRole('link', { name: 'OP.GG' }).getAttribute('href')).toBe('https://www.op.gg/summoners/KR/Hide on bush-KR1')
    })

    test('picking another account shows that account', async () => {
        serve({ '/players/faker/overview': OVERVIEW })
        renderRoute(<PlayerOverviewTab />, { path: '/player/:slug', url: '/player/faker' })
        await screen.findByText('1500 LP')

        expect(screen.getByRole('radio', { name: /Hide on bush#KR1/ }).getAttribute('aria-checked')).toBe('true')
        fireEvent.click(screen.getByRole('radio', { name: /Faker2#KR1/ }))

        expect(await screen.findByText('900 LP')).toBeDefined()
        expect(screen.getByText('75%')).toBeDefined()
    })

    test('a live streamer gets the Twitch embed next to the overview', async () => {
        restoreFetch = mockApi({
            '/players/faker': { ...PLAYER, stream: { username: 'faker', viewerCount: 12000, player: {} } },
            '/players/faker/overview': OVERVIEW,
        }).restore

        renderRoute(<PlayerOverviewTab />, { path: '/player/:slug', url: '/player/faker' })

        expect(await screen.findByText('Live on Twitch')).toBeDefined()
        expect(screen.getByText('12000 viewers')).toBeDefined()
        expect(screen.getByRole('link', { name: 'Open Twitch' }).getAttribute('href')).toBe('https://twitch.tv/faker')
    })

    test('a Twitch link that is not live says so', async () => {
        restoreFetch = mockApi({
            '/players/faker': { ...PLAYER, summoners: [], socialLinks: [{ platform: 'TWITCH', link: 'https://www.twitch.tv/faker' }] },
            '/players/faker/overview': unavailable(),
        }).restore

        renderRoute(<PlayerOverviewTab />, { path: '/player/:slug', url: '/player/faker' })

        expect(await screen.findByText('Not live right now.')).toBeDefined()
        expect(screen.queryByText('Player Ranked Overview')).toBeNull()
    })
})
