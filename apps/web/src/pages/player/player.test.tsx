import type { EsportsSchedule } from '@prosbase/shared/esports'
import type { PlayerProfile } from '@prosbase/shared/player'

import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'
import { MemoryRouter, Route, Routes } from 'react-router'

import { mockApi, renderComponent, unavailable } from '@/test/render.tsx'
import { createTestQueryClient } from '@/test/render.tsx'

import { PlayerLiveRoute } from './player-live-route.tsx'
import { PlayerPentakillsTab } from './player-pentakills.tsx'
import { PlayerProbuildsRoute } from './player-probuilds-route.tsx'
import { PlayerPage } from './player.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

const SUMMONER = {
    gameName: 'Hide on bush',
    id: 'puuid-1',
    leaguePoints: 1200,
    losses: 50,
    profileIcon: 1,
    rank: 'CHALLENGER',
    region: { code: 'KR', name: 'Korea' },
    tagLine: 'KR1',
    wins: 100,
}

function player(overrides: Partial<PlayerProfile> = {}): PlayerProfile {
    return {
        birthdate: null,
        id: 1,
        leagues: [],
        nationalities: [{ code: 'kr' }],
        photo: null,
        realName: 'Lee Sang-hyeok',
        role: 'MID',
        rosterName: 'Faker',
        slug: 'faker',
        socialLinks: [],
        stream: null,
        summoners: [SUMMONER],
        team: { logo: null, name: 'T1', slug: 't1' },
        ...overrides,
    } as unknown as PlayerProfile
}

function renderPlayer(url: string) {
    const queryClient = createTestQueryClient()
    renderComponent(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={[url]}>
                <Routes>
                    <Route element={<PlayerPage />} path="/player/:slug">
                        <Route element={<p>overview tab</p>} index />
                        <Route element={<p>stats tab</p>} path="stats" />
                        <Route element={<PlayerLiveRoute />} path="live" />
                        <Route
                            element={<PlayerProbuildsRoute />}
                            path="probuilds"
                        />
                        <Route
                            element={<PlayerPentakillsTab />}
                            path="pentakills"
                        />
                    </Route>
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>
    )
}

function serve(answers: Record<string, unknown>) {
    const api = mockApi({
        '/esports/schedule': unavailable(),
        '/live/player/faker': null,
        ...answers,
    })
    restoreFetch = api.restore
    return api
}

describe('PlayerPage', () => {
    test('shows the player and links every tab, with Live Game disabled while not in a game', async () => {
        serve({ '/players/faker': player() })

        renderPlayer('/player/faker')

        expect(
            await screen.findByRole('heading', { name: 'Faker' })
        ).toBeDefined()
        expect(screen.getByText('Lee Sang-hyeok')).toBeDefined()
        expect(
            screen.getByRole('link', { name: 'T1' }).getAttribute('href')
        ).toBe('/teams/t1')
        expect(screen.getByText('overview tab')).toBeDefined()
        for (const [tab, href] of [
            ['Overview', '/player/faker'],
            ['Stats', '/player/faker/stats'],
            ['Records', '/player/faker/records'],
            ['Probuilds', '/player/faker/probuilds'],
            ['Pentakills', '/player/faker/pentakills'],
        ] as const) {
            expect(
                screen.getByRole('link', { name: tab }).getAttribute('href')
            ).toBe(href)
        }
        expect(screen.queryByRole('link', { name: 'Live Game' })).toBeNull()
        expect(
            screen.getByText('Live Game').closest('[aria-disabled="true"]')
        ).not.toBeNull()
    })

    test('a tab link opens its tab in the outlet', async () => {
        serve({ '/players/faker': player() })
        renderPlayer('/player/faker')

        fireEvent.click(await screen.findByRole('link', { name: 'Stats' }))

        expect(await screen.findByText('stats tab')).toBeDefined()
        expect(screen.queryByText('overview tab')).toBeNull()
    })

    test('Live Game becomes a link while the player is in a game', async () => {
        serve({
            '/live/player/faker': { gameId: 1, participants: [] },
            '/players/faker': player(),
        })

        renderPlayer('/player/faker')

        expect(
            (
                await screen.findByRole('link', { name: 'Live Game' })
            ).getAttribute('href')
        ).toBe('/player/faker/live')
    })

    test('a player without accounts or a stream shows the profile without tabs', async () => {
        serve({
            '/players/faker': player({
                realName: null,
                summoners: [],
                team: null,
            }),
        })

        renderPlayer('/player/faker')

        expect(
            await screen.findByRole('heading', { name: 'Faker' })
        ).toBeDefined()
        expect(screen.getByText('Free Agent')).toBeDefined()
        expect(screen.queryByRole('link', { name: 'Stats' })).toBeNull()
        expect(screen.queryByText('overview tab')).toBeNull()
    })

    test('a streamer without accounts keeps the overview and stats tabs only', async () => {
        serve({
            '/players/faker': player({
                socialLinks: [
                    { link: 'https://twitch.tv/faker', platform: 'TWITCH' },
                ] as PlayerProfile['socialLinks'],
                summoners: [],
            }),
        })

        renderPlayer('/player/faker')

        expect(
            await screen.findByRole('link', { name: 'Overview' })
        ).toBeDefined()
        expect(screen.getByRole('link', { name: 'Stats' })).toBeDefined()
        expect(screen.queryByRole('link', { name: 'Records' })).toBeNull()
        expect(screen.queryByText('Live Game')).toBeNull()
    })

    test('shows the live banner while the player’s team is on stage', async () => {
        const schedule: EsportsSchedule = {
            leagues: [],
            live: [
                {
                    bestOf: 3,
                    blockName: 'Week 1',
                    league: { image: null, name: 'LCK', slug: 'lck' },
                    matchId: 'm1',
                    startTime: '2026-11-20T10:00:00Z',
                    state: 'inProgress',
                    streams: [],
                    teams: [
                        {
                            code: 'T1',
                            gameWins: 1,
                            id: '1',
                            image: null,
                            name: 'T1',
                            outcome: null,
                            prosbaseSlug: 't1',
                            record: null,
                        },
                        {
                            code: 'GEN',
                            gameWins: 0,
                            id: '2',
                            image: null,
                            name: 'Gen.G',
                            outcome: null,
                            prosbaseSlug: 'geng',
                            record: null,
                        },
                    ],
                },
            ],
            recent: [],
            upcoming: [],
            updatedAt: '2026-11-20T10:00:00Z',
        }
        serve({ '/esports/schedule': schedule, '/players/faker': player() })

        renderPlayer('/player/faker')

        expect(await screen.findByText('On stage now')).toBeDefined()
        expect(
            screen.getByText('On stage now').closest('a')?.getAttribute('href')
        ).toBe('/esports/match/m1')
    })

    test('an unknown player is a 404 page', async () => {
        serve({
            '/players/faker': () =>
                Response.json({ error: 'Player not found' }, { status: 404 }),
        })

        renderPlayer('/player/faker')

        expect(
            await screen.findByRole('heading', { name: 'Page Not Found' })
        ).toBeDefined()
    })

    test('a failed load says so', async () => {
        serve({ '/players/faker': unavailable() })

        renderPlayer('/player/faker')

        expect((await screen.findByRole('alert')).textContent).toContain(
            'Failed to load'
        )
    })

    test.each(['probuilds', 'pentakills'])(
        'the %s tab sends a player without accounts back to the overview',
        async tab => {
            serve({
                '/players/faker': player({
                    socialLinks: [
                        { link: 'https://twitch.tv/faker', platform: 'TWITCH' },
                    ] as never,
                    summoners: [],
                }),
            })

            renderPlayer(`/player/faker/${tab}`)

            expect(await screen.findByText('overview tab')).toBeDefined()
        }
    )

    test('the live tab says when the player is not in a game', async () => {
        serve({
            '/champion.json': unavailable(),
            '/players/faker': player(),
            '/runesReforged.json': unavailable(),
        })

        renderPlayer('/player/faker/live')

        expect(
            await screen.findByText(
                'This player is not currently in a live game'
            )
        ).toBeDefined()
    })
})
