import type { SearchResults } from '@prosbase/shared/api'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, mock, test } from 'bun:test'
import { MemoryRouter, useLocation } from 'react-router'

import { mockApi } from '@/test/render.tsx'

import { CommandPalette } from './command-palette.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

const RESULTS: SearchResults = {
    champions: [{ id: 'Ahri', name: 'Ahri', title: 'the Nine-Tailed Fox' }],
    leagues: [],
    players: [
        {
            id: 1,
            isRetired: false,
            nationalities: [],
            photo: null,
            realName: null,
            role: 'MID',
            rosterName: 'Faker',
            slug: 'faker',
            team: { logo: null, name: 'T1', slug: 't1' },
        },
    ],
    summoners: [
        {
            gameName: 'Mystery',
            id: 'puuid-9',
            leaguePoints: 10,
            player: null,
            previousName: null,
            profileIcon: null,
            rank: 'GOLD',
            region: 'EUW',
            tagLine: 'EUW',
        },
    ],
    teams: [],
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
        <QueryClientProvider
            client={
                new QueryClient({
                    defaultOptions: { queries: { retry: false } },
                })
            }>
            <MemoryRouter initialEntries={['/']}>
                <CommandPalette isOpen onClose={onClose} />
                <Location />
            </MemoryRouter>
        </QueryClientProvider>
    )
    return { api, onClose }
}

function type(value: string) {
    fireEvent.change(
        screen.getByRole('searchbox', { name: 'Search Prosbase' }),
        { target: { value } }
    )
}

describe('CommandPalette', () => {
    test('asks for more characters before it searches', () => {
        renderPalette(RESULTS)

        expect(
            screen.getByText('Type at least 2 characters to search')
        ).toBeDefined()
    })

    test('groups the results and opens the chosen one', async () => {
        const { api, onClose } = renderPalette(RESULTS)

        type('fak')

        expect(
            await screen.findByRole('option', { name: /Faker/ })
        ).toBeDefined()
        expect(api.requests.map(r => r.query.get('q'))).toEqual(['fak'])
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

        fireEvent.click(
            await screen.findByRole('option', { name: /Mystery#EUW/ })
        )

        expect(screen.getByTestId('location').textContent).toBe(
            '/create-profile?ghost_name=Mystery%23EUW'
        )
    })

    test('says when nothing matches', async () => {
        renderPalette({
            champions: [],
            leagues: [],
            players: [],
            summoners: [],
            teams: [],
        })

        type('zzz')

        expect(await screen.findByText('No results for “zzz”')).toBeDefined()
    })

    test('Escape closes the palette', () => {
        const { onClose } = renderPalette(RESULTS)

        fireEvent.keyDown(
            screen.getByRole('searchbox', { name: 'Search Prosbase' }),
            { key: 'Escape' }
        )

        expect(onClose).toHaveBeenCalled()
    })
})
