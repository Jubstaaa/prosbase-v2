import { afterEach, describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { EsportsSchedule, PlayerProfile } from '@prosbase/shared'

import { mockApi, unavailable } from '@/test/render.tsx'
import { PlayerPage } from './player.tsx'
import { PlayerPentakillsTab } from './player-pentakills.tsx'
import { PlayerProbuildsRoute } from './player-probuilds-route.tsx'
import { PlayerLiveRoute } from './player-live-route.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

const SUMMONER = {
    id: 'puuid-1',
    gameName: 'Hide on bush',
    tagLine: 'KR1',
    region: { code: 'KR', name: 'Korea' },
    rank: 'CHALLENGER',
    leaguePoints: 1200,
    wins: 100,
    losses: 50,
    profileIcon: 1,
}

function player(overrides: Partial<PlayerProfile> = {}): PlayerProfile {
    return {
        id: 1,
        slug: 'faker',
        rosterName: 'Faker',
        realName: 'Lee Sang-hyeok',
        role: 'MID',
        photo: null,
        birthdate: null,
        team: { name: 'T1', slug: 't1', logo: null },
        summoners: [SUMMONER],
        socialLinks: [],
        leagues: [],
        nationalities: [{ code: 'kr' }],
        stream: null,
        ...overrides,
    } as unknown as PlayerProfile
}

// The player page renders its tab into an outlet, so each child route stands in for its tab.
function renderPlayer(url: string) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={[url]}>
                <Routes>
                    <Route path="/player/:slug" element={<PlayerPage />}>
                        <Route index element={<p>overview tab</p>} />
                        <Route path="stats" element={<p>stats tab</p>} />
                        <Route path="live" element={<PlayerLiveRoute />} />
                        <Route path="probuilds" element={<PlayerProbuildsRoute />} />
                        <Route path="pentakills" element={<PlayerPentakillsTab />} />
                    </Route>
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    )
}

function serve(answers: Record<string, unknown>) {
    const api = mockApi({ '/live/player/faker': null, '/esports/schedule': unavailable(), ...answers })
    restoreFetch = api.restore
    return api
}

describe('PlayerPage', () => {
    test('shows the player and links every tab, with Live Game disabled while not in a game', async () => {
        serve({ '/players/faker': player() })

        renderPlayer('/player/faker')

        expect(await screen.findByRole('heading', { name: 'Faker' })).toBeDefined()
        expect(screen.getByText('Lee Sang-hyeok')).toBeDefined()
        expect(screen.getByRole('link', { name: 'T1' }).getAttribute('href')).toBe('/teams/t1')
        expect(screen.getByText('overview tab')).toBeDefined()
        for (const [tab, href] of [
            ['Overview', '/player/faker'],
            ['Stats', '/player/faker/stats'],
            ['Records', '/player/faker/records'],
            ['Probuilds', '/player/faker/probuilds'],
            ['Pentakills', '/player/faker/pentakills'],
        ] as const) {
            expect(screen.getByRole('link', { name: tab }).getAttribute('href')).toBe(href)
        }
        expect(screen.queryByRole('link', { name: 'Live Game' })).toBeNull()
        expect(screen.getByText('Live Game').closest('[aria-disabled="true"]')).not.toBeNull()
    })

    test('a tab link opens its tab in the outlet', async () => {
        serve({ '/players/faker': player() })
        renderPlayer('/player/faker')

        fireEvent.click(await screen.findByRole('link', { name: 'Stats' }))

        expect(await screen.findByText('stats tab')).toBeDefined()
        expect(screen.queryByText('overview tab')).toBeNull()
    })

    test('Live Game becomes a link while the player is in a game', async () => {
        serve({ '/players/faker': player(), '/live/player/faker': { gameId: 1, participants: [] } })

        renderPlayer('/player/faker')

        expect((await screen.findByRole('link', { name: 'Live Game' })).getAttribute('href')).toBe('/player/faker/live')
    })

    test('a player without accounts or a stream shows the profile without tabs', async () => {
        serve({ '/players/faker': player({ summoners: [], team: null, realName: null }) })

        renderPlayer('/player/faker')

        expect(await screen.findByRole('heading', { name: 'Faker' })).toBeDefined()
        expect(screen.getByText('Free Agent')).toBeDefined()
        expect(screen.queryByRole('link', { name: 'Stats' })).toBeNull()
        expect(screen.queryByText('overview tab')).toBeNull()
    })

    test('a streamer without accounts keeps the overview and stats tabs only', async () => {
        serve({
            '/players/faker': player({
                summoners: [],
                socialLinks: [{ platform: 'TWITCH', link: 'https://twitch.tv/faker' }] as PlayerProfile['socialLinks'],
            }),
        })

        renderPlayer('/player/faker')

        expect(await screen.findByRole('link', { name: 'Overview' })).toBeDefined()
        expect(screen.getByRole('link', { name: 'Stats' })).toBeDefined()
        expect(screen.queryByRole('link', { name: 'Records' })).toBeNull()
        expect(screen.queryByText('Live Game')).toBeNull()
    })

    test('shows the live banner while the player’s team is on stage', async () => {
        const schedule: EsportsSchedule = {
            leagues: [],
            live: [
                {
                    matchId: 'm1',
                    startTime: '2026-11-20T10:00:00Z',
                    state: 'inProgress',
                    blockName: 'Week 1',
                    league: { slug: 'lck', name: 'LCK', image: null },
                    bestOf: 3,
                    streams: [],
                    teams: [
                        { id: '1', name: 'T1', code: 'T1', image: null, prosbaseSlug: 't1', gameWins: 1, outcome: null, record: null },
                        {
                            id: '2',
                            name: 'Gen.G',
                            code: 'GEN',
                            image: null,
                            prosbaseSlug: 'geng',
                            gameWins: 0,
                            outcome: null,
                            record: null,
                        },
                    ],
                },
            ],
            upcoming: [],
            recent: [],
            updatedAt: '2026-11-20T10:00:00Z',
        }
        serve({ '/players/faker': player(), '/esports/schedule': schedule })

        renderPlayer('/player/faker')

        expect(await screen.findByText('On stage now')).toBeDefined()
        expect(screen.getByText('On stage now').closest('a')?.getAttribute('href')).toBe('/esports/match/m1')
    })

    test('an unknown player is a 404 page', async () => {
        serve({ '/players/faker': () => Response.json({ error: 'Player not found' }, { status: 404 }) })

        renderPlayer('/player/faker')

        expect(await screen.findByRole('heading', { name: 'Page Not Found' })).toBeDefined()
    })

    test('a failed load says so', async () => {
        serve({ '/players/faker': unavailable() })

        renderPlayer('/player/faker')

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
    })

    test.each(['probuilds', 'pentakills'])('the %s tab sends a player without accounts back to the overview', async (tab) => {
        serve({
            '/players/faker': player({ summoners: [], socialLinks: [{ platform: 'TWITCH', link: 'https://twitch.tv/faker' }] as never }),
        })

        renderPlayer(`/player/faker/${tab}`)

        expect(await screen.findByText('overview tab')).toBeDefined()
    })

    test('the live tab says when the player is not in a game', async () => {
        serve({ '/players/faker': player(), '/runesReforged.json': unavailable(), '/champion.json': unavailable() })

        renderPlayer('/player/faker/live')

        expect(await screen.findByText('This player is not currently in a live game')).toBeDefined()
    })
})
