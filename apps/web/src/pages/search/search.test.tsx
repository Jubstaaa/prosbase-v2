import { afterEach, describe, expect, jest, test } from 'bun:test'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import type { SearchResults } from '@prosbase/shared'

import { mockApi, renderRoute, type ApiRequest } from '@/test/render.tsx'
import { SearchPage } from './search.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
    jest.useRealTimers()
})

const NO_RESULTS: SearchResults = { players: [], teams: [], leagues: [], champions: [], summoners: [] }

const RESULTS: SearchResults = {
    players: [
        {
            id: 1,
            slug: 'faker',
            rosterName: 'Faker',
            realName: null,
            role: 'MID',
            photo: null,
            isRetired: false,
            team: { name: 'T1', slug: 't1', logo: null },
            nationalities: [],
        },
    ],
    teams: [{ id: 2, slug: 'fnatic', name: 'Fnatic', shortName: 'FNC', logo: null, regionCode: 'EU' }],
    leagues: [{ id: 3, slug: 'lck', name: 'LCK', shortName: 'LCK', regionCode: 'KR' }],
    champions: [{ id: 'Ahri', name: 'Ahri', title: 'the Nine-Tailed Fox' }],
    summoners: [
        {
            id: 'puuid-9',
            gameName: 'Mystery',
            tagLine: 'EUW',
            region: 'EUW',
            rank: null,
            leaguePoints: null,
            profileIcon: null,
            previousName: 'Old Name',
            player: null,
        },
    ],
}

function serve(answer: unknown) {
    const api = mockApi({ '/search': answer })
    restoreFetch = api.restore
    return api
}

function searchTerms(requests: ApiRequest[]) {
    return requests.filter((r) => r.path.endsWith('/search')).map((r) => r.query.get('q'))
}

function renderSearch(url = '/search') {
    renderRoute(<SearchPage />, { path: '/search', url })
}

describe('SearchPage', () => {
    test('asks for more characters before it searches', async () => {
        jest.useFakeTimers()
        const api = serve(RESULTS)
        renderSearch()

        fireEvent.change(screen.getByRole('searchbox', { name: 'Search Prosbase' }), { target: { value: 'f' } })

        expect(screen.getByText('Type at least 2 characters to search')).toBeDefined()
        await act(() => {
            jest.advanceTimersByTime(300)
        })
        expect(searchTerms(api.requests)).toEqual([])
    })

    test('searches the query from the address and links every kind of result', async () => {
        const api = serve(RESULTS)

        renderSearch('/search?q=%20fa%20')

        expect((await screen.findByText('Faker')).closest('a')?.getAttribute('href')).toBe('/player/faker')
        expect(searchTerms(api.requests)).toEqual(['fa'])
        expect(screen.getByRole('link', { name: /Fnatic/ }).getAttribute('href')).toBe('/teams/fnatic')
        expect(screen.getByRole('link', { name: /LCK/ }).getAttribute('href')).toBe('/leagues/lck')
        expect(screen.getByRole('link', { name: /Ahri/ }).getAttribute('href')).toBe('/champions/Ahri')
        const unclaimed = screen.getByRole('link', { name: /Mystery/ })
        expect(unclaimed.getAttribute('href')).toBe('/create-profile?ghost_name=Mystery%23EUW')
        expect(unclaimed.textContent).toContain('formerly Old Name · EUW')
    })

    test('typing searches the debounced term once', async () => {
        const api = serve(RESULTS)
        renderSearch()
        const input = screen.getByRole('searchbox', { name: 'Search Prosbase' })

        fireEvent.change(input, { target: { value: 'fa' } })
        fireEvent.change(input, { target: { value: 'fak' } })

        expect(await screen.findByText('Faker')).toBeDefined()
        expect(searchTerms(api.requests)).toEqual(['fak'])
    })

    test('says when nothing matches', async () => {
        serve(NO_RESULTS)

        renderSearch('/search?q=zzz')

        expect(await screen.findByText('No results found for "zzz"')).toBeDefined()
    })

    test('reports a failed search instead of an empty result', async () => {
        serve(() => Response.json({ error: 'boom' }, { status: 500 }))

        renderSearch('/search?q=faker')

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
        expect(screen.queryByText(/No results found/)).toBeNull()
    })
})
