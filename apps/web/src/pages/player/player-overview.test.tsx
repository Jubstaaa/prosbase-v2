import type {
    PlayerOverview,
    PlayerOverviewAccount,
    PlayerProfile,
} from '@prosbase/shared/player'

import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { mockApi, renderRoute, unavailable } from '@/test/render.tsx'

import { PlayerOverviewTab } from './player-overview.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

function account(
    id: string,
    gameName: string,
    overrides: Partial<PlayerOverviewAccount> = {}
): PlayerOverviewAccount {
    return {
        countryCode: 'KR',
        createdAt: '2026-01-01T00:00:00Z',
        gameName,
        id,
        leaguePoints: 1500,
        losses: 40,
        peakedLp: null,
        peakedRank: null,
        profileIcon: 1,
        rank: 'CHALLENGER',
        region: 'KR',
        role: 'MID',
        tagLine: 'KR1',
        updatedAt: null,
        wins: 60,
        ...overrides,
    }
}

function summoner(id: string, gameName: string, leaguePoints: number) {
    return {
        gameName,
        id,
        leaguePoints,
        losses: 40,
        profileIcon: 1,
        rank: 'CHALLENGER',
        region: { code: 'KR', name: 'Korea' },
        tagLine: 'KR1',
        wins: 60,
    }
}

const PLAYER = {
    id: 1,
    leagues: [],
    nationalities: [{ code: 'kr' }],
    role: 'MID',
    rosterName: 'Faker',
    slug: 'faker',
    socialLinks: [],
    stream: null,
    summoners: [
        summoner('main', 'Hide on bush', 1500),
        summoner('smurf', 'Faker2', 900),
    ],
} as unknown as PlayerProfile

const PEAK = {
    leaguePoints: 1800,
    rank: 'CHALLENGER',
    region: 'KR',
    regionPosition: 3,
    split: 'Split 2',
}

const OVERVIEW: PlayerOverview = {
    accounts: [
        account('main', 'Hide on bush'),
        account('smurf', 'Faker2', { leaguePoints: 900, losses: 1, wins: 3 }),
    ],
    countryCode: 'KR',
    peakSummaryByAccount: {
        main: {
            allTimePeak: { ...PEAK, leaguePoints: 2100 },
            seasonPeak: PEAK,
        },
    },
    placementsByAccount: {
        main: {
            global: {
                country: 5,
                label: 'GB',
                overall: 7,
                role: 2,
                roleCountry: 1,
            },
            region: {
                country: 3,
                label: 'KR',
                overall: 4,
                role: 1,
                roleCountry: 1,
            },
        },
    },
    playerId: 1,
    realName: null,
    role: 'MID',
    rosterName: 'Faker',
    slug: 'faker',
    summary: {
        allTimePeak: PEAK,
        currentRank: { leaguePoints: 1500, rank: 'CHALLENGER' },
        lastUpdated: null,
        seasonPeak: PEAK,
        selectedAccountId: 'main',
        totalGames: 0,
        totalLosses: 0,
        totalWins: 0,
        winRate: 0,
    },
}

function serve(answers: Record<string, unknown>) {
    restoreFetch = mockApi({
        '/api/versions.json': ['16.1.1'],
        '/players/faker': PLAYER,
        ...answers,
    }).restore
}

describe('PlayerOverviewTab', () => {
    test('shows the selected account’s rank, peaks and placements', async () => {
        serve({ '/players/faker/overview': OVERVIEW })

        renderRoute(<PlayerOverviewTab />, {
            path: '/player/:slug',
            url: '/player/faker',
        })

        expect(await screen.findByText('1500 LP')).toBeDefined()
        expect(screen.getByText('2100 LP')).toBeDefined()
        expect(screen.getByText('#7')).toBeDefined()
        expect(screen.getAllByText('#3 KR')).toHaveLength(2)
        expect(screen.getByText('60%')).toBeDefined()
        expect(
            screen.getByRole('link', { name: 'OP.GG' }).getAttribute('href')
        ).toBe('https://www.op.gg/summoners/KR/Hide on bush-KR1')
    })

    test('picking another account shows that account', async () => {
        serve({ '/players/faker/overview': OVERVIEW })
        renderRoute(<PlayerOverviewTab />, {
            path: '/player/:slug',
            url: '/player/faker',
        })
        await screen.findByText('1500 LP')

        expect(
            screen
                .getByRole('radio', { name: /Hide on bush#KR1/ })
                .getAttribute('aria-checked')
        ).toBe('true')
        fireEvent.click(screen.getByRole('radio', { name: /Faker2#KR1/ }))

        expect(await screen.findByText('900 LP')).toBeDefined()
        expect(screen.getByText('75%')).toBeDefined()
    })

    test('a live streamer gets the Twitch embed next to the overview', async () => {
        restoreFetch = mockApi({
            '/players/faker': {
                ...PLAYER,
                stream: { player: {}, username: 'faker', viewerCount: 12000 },
            },
            '/players/faker/overview': OVERVIEW,
        }).restore

        renderRoute(<PlayerOverviewTab />, {
            path: '/player/:slug',
            url: '/player/faker',
        })

        expect(await screen.findByText('Live on Twitch')).toBeDefined()
        expect(screen.getByText('12000 viewers')).toBeDefined()
        expect(
            screen
                .getByRole('link', { name: 'Open Twitch' })
                .getAttribute('href')
        ).toBe('https://twitch.tv/faker')
    })

    test('a Twitch link that is not live says so', async () => {
        restoreFetch = mockApi({
            '/players/faker': {
                ...PLAYER,
                socialLinks: [
                    { link: 'https://www.twitch.tv/faker', platform: 'TWITCH' },
                ],
                summoners: [],
            },
            '/players/faker/overview': unavailable(),
        }).restore

        renderRoute(<PlayerOverviewTab />, {
            path: '/player/:slug',
            url: '/player/faker',
        })

        expect(await screen.findByText('Not live right now.')).toBeDefined()
        expect(screen.queryByText('Player Ranked Overview')).toBeNull()
    })
})
