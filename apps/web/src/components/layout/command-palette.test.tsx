import { afterEach, describe, expect, mock, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import type { SearchResults } from '@prosbase/shared'

import { mockApi } from '@/test/render.tsx'
import { CommandPalette } from './command-palette.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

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
    teams: [],
    leagues: [],
    champions: [{ id: 'Ahri', name: 'Ahri', title: 'the Nine-Tailed Fox' }],
    summoners: [
        {
            id: 'puuid-9',
            gameName: 'Mystery',
            tagLine: 'EUW',
            region: 'EUW',
            rank: 'GOLD',
            leaguePoints: 10,
            profileIcon: null,
            previousName: null,
            player: null,
        },
    ],
}

function Location() {
    const location = useLocation()
    return <p data-testid="location">{location.pathname + location.search}</p>
}

function renderPalette(answer: unknown) {
    const api = mockApi({ '/search': answer })
    restoreFetch = api.restore
    const onClose = mock(() => {})
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <MemoryRouter initialEntries={['/']}>
                <CommandPalette isOpen onClose={onClose} />
                <Location />
            </MemoryRouter>
        </QueryClientProvider>,
    )
    return { api, onClose }
}

function type(value: string) {
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search Prosbase' }), { target: { value } })
}

describe('CommandPalette', () => {
    test('asks for more characters before it searches', () => {
        renderPalette(RESULTS)

        expect(screen.getByText('Type at least 2 characters to search')).toBeDefined()
    })

    test('groups the results and opens the chosen one', async () => {
        const { api, onClose } = renderPalette(RESULTS)

        type('fak')

        expect(await screen.findByRole('option', { name: /Faker/ })).toBeDefined()
        expect(api.requests.map((r) => r.query.get('q'))).toEqual(['fak'])
        expect(screen.getByText('Players')).toBeDefined()
        expect(screen.getByText('Champions')).toBeDefined()
        expect(screen.getByText('GOLD · EUW')).toBeDefined()

        fireEvent.click(screen.getByRole('option', { name: /Faker/ }))

        expect(screen.getByTestId('location').textContent).toBe('/player/faker')
        expect(onClose).toHaveBeenCalledTimes(1)
    })

    test('an unclaimed Riot ID opens the claim form', async () => {
        renderPalette(RESULTS)
        type('mystery')

        fireEvent.click(await screen.findByRole('option', { name: /Mystery#EUW/ }))

        expect(screen.getByTestId('location').textContent).toBe('/create-profile?ghost_name=Mystery%23EUW')
    })

    test('says when nothing matches', async () => {
        renderPalette({ players: [], teams: [], leagues: [], champions: [], summoners: [] })

        type('zzz')

        expect(await screen.findByText('No results for “zzz”')).toBeDefined()
    })

    test('Escape closes the palette', () => {
        const { onClose } = renderPalette(RESULTS)

        fireEvent.keyDown(screen.getByRole('searchbox', { name: 'Search Prosbase' }), { key: 'Escape' })

        expect(onClose).toHaveBeenCalled()
    })
})
