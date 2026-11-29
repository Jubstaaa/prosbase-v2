import type {
    OverlayActiveGame,
    OverlayPoll,
    OverlayState,
} from '@prosbase/shared/esports'
import type { QueryClient } from '@tanstack/react-query'

import { act, cleanup, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { mockApi, renderRoute } from '@/test/render.tsx'

import { OverlayPage } from './overlay.tsx'

let restoreFetch = () => {}

beforeEach(() => {
    window.history.replaceState(null, '', '/stream-overlay?key=obs-key')
})

afterEach(() => {
    restoreFetch()
    cleanup()
    window.history.replaceState(null, '', '/')
})

const CHAMPIONS = {
    data: {
        Ahri: {
            id: 'Ahri',
            image: { full: 'Ahri.png' },
            key: '103',
            name: 'Ahri',
        },
    },
}

function poll(overrides: Partial<OverlayPoll> = {}): OverlayPoll {
    return {
        options: [
            {
                index: 1,
                label: 'Match 1',
                players: ['Faker', 'Keria'],
                votes: 2,
            },
            { index: 2, label: 'Match 2', players: ['Caps'], votes: 5 },
        ],
        status: 'active',
        totalVotes: 7,
        ...overrides,
    }
}

function serve(state: unknown, extra: Record<string, unknown> = {}) {
    const api = mockApi({
        '/api/versions.json': ['16.1.1'],
        '/champion.json': CHAMPIONS,
        '/overlay/state': state,
        '/overlay/verify': { valid: true },
        ...extra,
    })
    restoreFetch = api.restore
    return api
}

const GAME: OverlayActiveGame = {
    gameId: 1,
    gameLength: 754,
    platformId: 'KR',
    proPlayers: [
        {
            championId: 103,
            gameName: 'Hide on bush',
            leaguePoints: 1200,
            nationalities: ['kr'],
            photo: null,
            rank: 'CHALLENGER I',
            rosterName: 'Faker',
            slug: 'faker',
            tagLine: 'KR1',
        },
    ],
}

async function settled(queryClient: QueryClient) {
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    await act(async () => {})
}

describe('OverlayPage', () => {
    test('renders nothing and asks for no state without an overlay key', async () => {
        window.history.replaceState(null, '', '/stream-overlay')
        const api = serve({ mode: 'idle' })

        const { container, queryClient } = renderRoute(<OverlayPage />)

        await settled(queryClient)
        expect(container.textContent).toBe('')
        expect(api.requests).toEqual([])
    })

    test('renders nothing when the key is rejected', async () => {
        const api = serve(
            { mode: 'poll', poll: poll() },
            { '/overlay/verify': { valid: false } }
        )

        const { container, queryClient } = renderRoute(<OverlayPage />)

        await waitFor(() =>
            expect(api.requests.map(r => r.path)).toContain(
                '/api/overlay/verify'
            )
        )
        await settled(queryClient)
        expect(api.requests[0]?.query.get('key')).toBe('obs-key')
        expect(container.textContent).toBe('')
        expect(api.requests.some(r => r.path.endsWith('/overlay/state'))).toBe(
            false
        )
    })

    test('an active poll shows every option with its votes and the voting instructions', async () => {
        serve({ mode: 'poll', poll: poll() })

        renderRoute(<OverlayPage />)

        expect(await screen.findByText('Voting has Started!')).toBeDefined()
        expect(screen.getByText('Faker')).toBeDefined()
        expect(screen.getByText('Caps')).toBeDefined()
        expect(screen.getByText('5')).toBeDefined()
        expect(screen.getByText('1 Pro Players Found')).toBeDefined()
        expect(screen.getAllByText('? Mins')).toHaveLength(2)
    })

    test('a poll option with a known game shows its length and its pros', async () => {
        serve({ activeGames: [GAME], mode: 'poll', poll: poll() })

        renderRoute(<OverlayPage />)

        expect(await screen.findByText('12 Mins')).toBeDefined()
        expect(screen.getByText('1200 LP')).toBeDefined()
        expect(screen.getByText('Hide on bush')).toBeDefined()
    })

    test('an ended poll announces the winning match', async () => {
        serve({ mode: 'poll', poll: poll({ status: 'ended', winner: 2 }) })

        renderRoute(<OverlayPage />)

        expect(
            await screen.findByText('Match 2 has been selected.')
        ).toBeDefined()
        expect(
            screen.getByText('Please wait while the match is loading.')
        ).toBeDefined()
    })

    test.each<[string, unknown]>([
        ['an idle poll', { mode: 'poll', poll: poll({ status: 'idle' }) }],
        ['idle mode', { mode: 'idle' }],
    ])('%s renders nothing', async (_name, state) => {
        const api = serve(state)

        const { container, queryClient } = renderRoute(<OverlayPage />)

        await waitFor(() =>
            expect(
                api.requests.some(r => r.path.endsWith('/overlay/state'))
            ).toBe(true)
        )
        await settled(queryClient)
        expect(container.textContent).toBe('')
    })

    test('a poll without options or active games still renders', async () => {
        serve({
            mode: 'poll',
            poll: { options: [], status: 'active', totalVotes: 0 },
        } satisfies OverlayState)

        renderRoute(<OverlayPage />)

        expect(await screen.findByText('Voting has Started!')).toBeDefined()
        expect(screen.queryByText(/Pro Players Found/)).toBeNull()
    })

    test('spectating shows the known pros of each team and the server', async () => {
        const api = serve(
            {
                gameName: 'Hide on bush',
                mode: 'spectating',
                region: 'kr',
                tagLine: 'KR1',
            },
            {
                '/live/check': {
                    participants: [
                        {
                            championId: 103,
                            player: {
                                nationalities: [{ code: 'kr' }],
                                photo: null,
                                rosterName: 'Faker',
                            },
                            summoner: {
                                gameName: 'Hide on bush',
                                leaguePoints: 1500,
                                rank: 'CHALLENGER I',
                                tagLine: 'KR1',
                            },
                            teamId: 100,
                        },
                        {
                            championId: 1,
                            player: null,
                            riotId: 'Random#EUW',
                            summoner: null,
                            teamId: 200,
                        },
                    ],
                    platformId: 'KR',
                },
            }
        )

        renderRoute(<OverlayPage />)

        expect(await screen.findByText('Faker')).toBeDefined()
        expect(screen.getByText('1500 LP')).toBeDefined()
        expect(screen.getByText('KR')).toBeDefined()
        expect(screen.getByText('RED Team.')).toBeDefined()
        expect(screen.queryByText('BLUE Team.')).toBeNull()
        const check = api.requests.find(r => r.path.endsWith('/live/check'))
        expect(Object.fromEntries(check?.query ?? [])).toEqual({
            gameName: 'Hide on bush',
            region: 'kr',
            tagLine: 'KR1',
        })
    })

    test('a spectated game with missing fields falls back instead of crashing', async () => {
        serve(
            {
                gameName: 'Caps',
                mode: 'spectating',
                region: 'euw1',
                tagLine: 'EUW',
            },
            {
                '/live/check': {
                    participants: [
                        {
                            championId: 999,
                            player: { photo: null, rosterName: null },
                            summoner: { gameName: 'Caps' },
                            teamId: 100,
                        },
                    ],
                },
            }
        )

        renderRoute(<OverlayPage />)

        expect(await screen.findByText('EUW')).toBeDefined()
        expect(screen.getAllByText('Caps').length).toBeGreaterThan(0)
        expect(screen.getByText('0 LP')).toBeDefined()
    })

    test('spectating a player who is not in a game renders nothing', async () => {
        const api = serve(
            {
                gameName: 'Hide on bush',
                mode: 'spectating',
                region: 'kr',
                tagLine: 'KR1',
            },
            {
                '/live/check': () =>
                    Response.json({ error: 'Not found' }, { status: 404 }),
            }
        )

        const { container } = renderRoute(<OverlayPage />)

        await waitFor(() =>
            expect(api.requests.some(r => r.path.endsWith('/live/check'))).toBe(
                true
            )
        )
        await new Promise(resolve => setTimeout(resolve, 20))
        expect(container.textContent).toBe('')
    })
})
