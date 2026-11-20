import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { act, cleanup, screen, waitFor } from '@testing-library/react'
import type { QueryClient } from '@tanstack/react-query'
import type { OverlayActiveGame, OverlayPoll, OverlayState } from '@prosbase/shared'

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

const CHAMPIONS = { data: { Ahri: { id: 'Ahri', key: '103', name: 'Ahri', image: { full: 'Ahri.png' } } } }

function serve(state: unknown, extra: Record<string, unknown> = {}) {
    const api = mockApi({
        '/overlay/verify': { valid: true },
        '/overlay/state': state,
        '/api/versions.json': ['16.1.1'],
        '/champion.json': CHAMPIONS,
        ...extra,
    })
    restoreFetch = api.restore
    return api
}

function poll(overrides: Partial<OverlayPoll> = {}): OverlayPoll {
    return {
        status: 'active',
        totalVotes: 7,
        options: [
            { index: 1, label: 'Match 1', players: ['Faker', 'Keria'], votes: 2 },
            { index: 2, label: 'Match 2', players: ['Caps'], votes: 5 },
        ],
        ...overrides,
    }
}

const GAME: OverlayActiveGame = {
    gameId: 1,
    platformId: 'KR',
    gameLength: 754,
    proPlayers: [
        {
            rosterName: 'Faker',
            slug: 'faker',
            photo: null,
            nationalities: ['kr'],
            championId: 103,
            gameName: 'Hide on bush',
            tagLine: 'KR1',
            rank: 'CHALLENGER I',
            leaguePoints: 1200,
        },
    ],
}

// Waits until every request the page has made is answered and React has drawn the result, so
// a check that something did not happen runs after it could have.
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
        const api = serve({ mode: 'poll', poll: poll() }, { '/overlay/verify': { valid: false } })

        const { container, queryClient } = renderRoute(<OverlayPage />)

        await waitFor(() => expect(api.requests.map((r) => r.path)).toContain('/api/overlay/verify'))
        await settled(queryClient)
        expect(api.requests[0]?.query.get('key')).toBe('obs-key')
        expect(container.textContent).toBe('')
        expect(api.requests.some((r) => r.path.endsWith('/overlay/state'))).toBe(false)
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
        serve({ mode: 'poll', poll: poll(), activeGames: [GAME] })

        renderRoute(<OverlayPage />)

        expect(await screen.findByText('12 Mins')).toBeDefined()
        expect(screen.getByText('1200 LP')).toBeDefined()
        expect(screen.getByText('Hide on bush')).toBeDefined()
    })

    test('an ended poll announces the winning match', async () => {
        serve({ mode: 'poll', poll: poll({ status: 'ended', winner: 2 }) })

        renderRoute(<OverlayPage />)

        expect(await screen.findByText('Match 2 has been selected.')).toBeDefined()
        expect(screen.getByText('Please wait while the match is loading.')).toBeDefined()
    })

    test.each<[string, unknown]>([
        ['an idle poll', { mode: 'poll', poll: poll({ status: 'idle' }) }],
        ['idle mode', { mode: 'idle' }],
    ])('%s renders nothing', async (_name, state) => {
        const api = serve(state)

        const { container, queryClient } = renderRoute(<OverlayPage />)

        await waitFor(() => expect(api.requests.some((r) => r.path.endsWith('/overlay/state'))).toBe(true))
        await settled(queryClient)
        expect(container.textContent).toBe('')
    })

    test('a poll without options or active games still renders', async () => {
        serve({ mode: 'poll', poll: { status: 'active', options: [], totalVotes: 0 } } satisfies OverlayState)

        renderRoute(<OverlayPage />)

        expect(await screen.findByText('Voting has Started!')).toBeDefined()
        expect(screen.queryByText(/Pro Players Found/)).toBeNull()
    })

    test('spectating shows the known pros of each team and the server', async () => {
        const api = serve(
            { mode: 'spectating', region: 'kr', gameName: 'Hide on bush', tagLine: 'KR1' },
            {
                '/live/check': {
                    platformId: 'KR',
                    participants: [
                        {
                            teamId: 100,
                            championId: 103,
                            player: { rosterName: 'Faker', photo: null, nationalities: [{ code: 'kr' }] },
                            summoner: { gameName: 'Hide on bush', tagLine: 'KR1', rank: 'CHALLENGER I', leaguePoints: 1500 },
                        },
                        { teamId: 200, championId: 1, player: null, summoner: null, riotId: 'Random#EUW' },
                    ],
                },
            },
        )

        renderRoute(<OverlayPage />)

        expect(await screen.findByText('Faker')).toBeDefined()
        expect(screen.getByText('1500 LP')).toBeDefined()
        expect(screen.getByText('KR')).toBeDefined()
        expect(screen.getByText('RED Team.')).toBeDefined()
        expect(screen.queryByText('BLUE Team.')).toBeNull()
        const check = api.requests.find((r) => r.path.endsWith('/live/check'))
        expect(Object.fromEntries(check?.query ?? [])).toEqual({ region: 'kr', gameName: 'Hide on bush', tagLine: 'KR1' })
    })

    test('a spectated game with missing fields falls back instead of crashing', async () => {
        serve(
            { mode: 'spectating', region: 'euw1', gameName: 'Caps', tagLine: 'EUW' },
            {
                '/live/check': {
                    participants: [
                        { teamId: 100, championId: 999, player: { rosterName: null, photo: null }, summoner: { gameName: 'Caps' } },
                    ],
                },
            },
        )

        renderRoute(<OverlayPage />)

        // No platform falls back to EUW; no roster name to the summoner name; no LP to 0.
        expect(await screen.findByText('EUW')).toBeDefined()
        expect(screen.getAllByText('Caps').length).toBeGreaterThan(0)
        expect(screen.getByText('0 LP')).toBeDefined()
    })

    test('spectating a player who is not in a game renders nothing', async () => {
        const api = serve(
            { mode: 'spectating', region: 'kr', gameName: 'Hide on bush', tagLine: 'KR1' },
            { '/live/check': () => Response.json({ error: 'Not found' }, { status: 404 }) },
        )

        const { container } = renderRoute(<OverlayPage />)

        await waitFor(() => expect(api.requests.some((r) => r.path.endsWith('/live/check'))).toBe(true))
        await new Promise((resolve) => setTimeout(resolve, 20))
        expect(container.textContent).toBe('')
    })
})
