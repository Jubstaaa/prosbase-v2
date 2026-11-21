import { afterEach, describe, expect, test } from 'bun:test'
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import type { EsportsEvent, EsportsEventTeam, EsportsSchedule } from '@prosbase/shared'

import { mockApi, renderRoute } from '@/test/render.tsx'
import { EsportsPage } from './esports.tsx'

const PREFS_KEY = 'prosbase:esports-prefs'

let restoreFetch = () => {}

// Preferences live in one module-level store fed by localStorage; a storage event reloads it.
function setPrefs(prefs: object | null) {
    act(() => {
        if (prefs) localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
        else localStorage.removeItem(PREFS_KEY)
        window.dispatchEvent(new StorageEvent('storage', { key: PREFS_KEY }))
    })
}

afterEach(() => {
    restoreFetch()
    cleanup()
})

// The store only reloads from storage while a page is subscribed, so reset once mounted.
function renderEsports() {
    const view = renderRoute(<EsportsPage />, { path: '/esports' })
    setPrefs(null)
    return view
}

function team(code: string, gameWins: number, overrides: Partial<EsportsEventTeam> = {}): EsportsEventTeam {
    return {
        id: code,
        name: `${code} Esports`,
        code,
        image: null,
        prosbaseSlug: code.toLowerCase(),
        gameWins,
        outcome: null,
        record: null,
        ...overrides,
    }
}

function event(
    matchId: string,
    state: EsportsEvent['state'],
    league: string,
    teams: EsportsEventTeam[],
    startTime = '2026-11-20T10:00:00Z',
): EsportsEvent {
    return {
        matchId,
        startTime,
        state,
        blockName: 'Week 1',
        league: { slug: league, name: league.toUpperCase(), image: null },
        bestOf: 3,
        teams,
        streams: [],
    }
}

const LIVE = event('live-1', 'inProgress', 'lck', [team('T1', 1), team('GEN', 0)])
const UPCOMING = event('next-1', 'unstarted', 'lec', [team('G2', 0), team('FNC', 0)], '2026-11-21T18:00:00Z')
const RESULT = event('done-1', 'completed', 'lck', [
    team('HLE', 2, { outcome: 'win' }),
    team('DK', 1, { outcome: 'loss', record: { wins: 3, losses: 4 } }),
])

function schedule(overrides: Partial<EsportsSchedule> = {}): EsportsSchedule {
    return {
        leagues: [
            { slug: 'lck', name: 'LCK', image: null },
            { slug: 'lec', name: 'LEC', image: null },
        ],
        live: [LIVE],
        upcoming: [UPCOMING],
        recent: [RESULT],
        updatedAt: '2026-11-20T10:00:00Z',
        ...overrides,
    }
}

function serve(answer: unknown) {
    restoreFetch = mockApi({ '/esports/schedule': answer }).restore
}

function matchLinks() {
    return screen.queryAllByRole('link').map((link) => link.getAttribute('href'))
}

describe('EsportsPage', () => {
    test('opens on the live tab with a card for each live match', async () => {
        serve(schedule())

        renderEsports()

        expect(await screen.findByRole('heading', { name: 'Esports' })).toBeDefined()
        expect(screen.getByRole('button', { name: /^Live/ }).getAttribute('aria-pressed')).toBe('true')
        // The live card and the live tab's row both open the match.
        expect(matchLinks().filter((href) => href === '/esports/match/live-1')).toHaveLength(2)
        expect(matchLinks()).not.toContain('/esports/match/next-1')
    })

    test('opens on upcoming when nothing is live, and switching tabs shows that list', async () => {
        serve(schedule({ live: [] }))
        renderEsports()

        expect((await screen.findByRole('button', { name: /^Upcoming/ })).getAttribute('aria-pressed')).toBe('true')
        expect(matchLinks()).toEqual(['/esports/match/next-1'])

        fireEvent.click(screen.getByRole('button', { name: /^Results/ }))

        expect(matchLinks()).toEqual(['/esports/match/done-1'])
        expect(screen.getByText('Final')).toBeDefined()
        expect(screen.getByText('3–4')).toBeDefined()

        fireEvent.click(screen.getByRole('button', { name: /^Live/ }))

        expect(screen.getByText('No matches are live right now')).toBeDefined()
    })

    test('a league filter narrows every tab to that league', async () => {
        serve(schedule())
        renderEsports()
        await screen.findByRole('heading', { name: 'Esports' })

        fireEvent.click(screen.getByRole('button', { name: 'LEC' }))

        expect(within(screen.getByRole('button', { name: /^Live/ })).getByText('0')).toBeDefined()
        expect(within(screen.getByRole('button', { name: /^Upcoming/ })).getByText('1')).toBeDefined()
        expect(within(screen.getByRole('button', { name: /^Results/ })).getByText('0')).toBeDefined()
    })

    test('the Following filter keeps only matches of followed teams', async () => {
        serve(schedule())
        renderEsports()
        await screen.findByRole('heading', { name: 'Esports' })
        expect(screen.queryByRole('button', { name: /^Following/ })).toBeNull()

        setPrefs({ followedTeams: ['dk'] })
        fireEvent.click(screen.getByRole('button', { name: 'Following (1)' }))

        expect(within(screen.getByRole('button', { name: /^Live/ })).getByText('0')).toBeDefined()
        expect(within(screen.getByRole('button', { name: /^Results/ })).getByText('1')).toBeDefined()
    })

    test('hiding scores replaces the series score on live cards and rows', async () => {
        serve(schedule())
        renderEsports()
        await screen.findByRole('heading', { name: 'Esports' })

        fireEvent.click(screen.getByRole('button', { name: 'Hide scores' }))

        expect(screen.getByRole('button', { name: 'Scores hidden' }).getAttribute('aria-pressed')).toBe('true')
        expect(screen.getByText('VS')).toBeDefined()
        expect(screen.getAllByText('•')).toHaveLength(2)
    })

    test('an empty schedule says so', async () => {
        serve(schedule({ live: [], upcoming: [], recent: [] }))

        renderEsports()

        expect(await screen.findByText('No upcoming matches scheduled')).toBeDefined()
    })

    test('a failed refresh keeps the schedule already on screen', async () => {
        let fail = false
        serve(() => (fail ? Response.json({ error: 'boom' }, { status: 502 }) : schedule({ live: [], upcoming: [], recent: [] })))
        const { queryClient } = renderEsports()
        await screen.findByText('No upcoming matches scheduled')

        fail = true
        await act(() => queryClient.refetchQueries())

        expect(screen.getByText('No upcoming matches scheduled')).toBeDefined()
        expect(screen.queryByText(/Esports data is not available/)).toBeNull()
    })

    test('a failed load says esports data is unavailable', async () => {
        serve(() => Response.json({ error: 'boom' }, { status: 502 }))

        renderEsports()

        expect((await screen.findByRole('alert')).textContent).toContain('Esports data is not available right now')
    })
})
