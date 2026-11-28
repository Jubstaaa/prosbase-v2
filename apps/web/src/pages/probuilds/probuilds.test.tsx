import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'
import { MemoryRouter, Route, Routes } from 'react-router'

import { LocationProbe } from '@/test/location-probe.tsx'
import { mockApi, renderRoute, unavailable } from '@/test/render.tsx'

import { ProbuildsPage } from './probuilds.tsx'

let api = mockApi()
api.restore()

afterEach(() => {
    api.restore()
    cleanup()
})

function renderBothRoutes(url: string) {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    })
    render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={[url]}>
                <Routes>
                    <Route element={<ProbuildsPage />} path="/probuilds" />
                    <Route
                        element={<ProbuildsPage />}
                        path="/probuilds/patch/:patch"
                    />
                </Routes>
                <LocationProbe />
            </MemoryRouter>
        </QueryClientProvider>
    )
}

function renderProbuilds(url: string) {
    return renderRoute(<ProbuildsPage />, {
        path: url.startsWith('/probuilds/patch/')
            ? '/probuilds/patch/:patch'
            : '/probuilds',
        url,
    })
}

const address = () => screen.getByLabelText('Current address').textContent

function feedRequests() {
    return api.requests
        .filter(request => request.path.endsWith('/probuilds'))
        .map(request => Object.fromEntries(request.query))
}

async function pickPatch(patch: string) {
    fireEvent.click(screen.getByRole('button', { name: /Patch/ }))
    fireEvent.click(await screen.findByRole('option', { name: patch }))
}

const ANSWERS = {
    '/champion.json': unavailable(),
    '/probuilds': { data: [], meta: { nextCursor: null } },
    '/probuilds/patches': ['15.2', '15.1'],
    '/runesReforged.json': unavailable(),
}

describe('ProbuildsPage', () => {
    test('shows the latest builds of the newest patch', async () => {
        api = mockApi(ANSWERS)

        renderProbuilds('/probuilds')

        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
            'Probuilds'
        )
        expect(await screen.findByText('No builds found')).toBeTruthy()
        await waitFor(() => expect(feedRequests().at(-1)?.patch).toBe('15.2'))
    })

    test('a patch page is pinned to that patch', async () => {
        api = mockApi(ANSWERS)

        renderProbuilds('/probuilds/patch/15.1')

        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
            'Patch 15.1 Pro Builds'
        )
        expect(
            screen.getByText('Builds professional players used on patch 15.1')
        ).toBeTruthy()
        await waitFor(() => expect(feedRequests().length).toBeGreaterThan(0))
        expect(feedRequests().every(query => query.patch === '15.1')).toBe(true)
    })

    test('filters in the address are applied, so a filtered feed can be shared', async () => {
        api = mockApi(ANSWERS)

        renderProbuilds('/probuilds?role=mid&region=KR&rank=MASTER')

        await waitFor(() => expect(feedRequests().length).toBeGreaterThan(0))
        expect(feedRequests().at(-1)).toMatchObject({
            rank: 'MASTER',
            region: 'KR',
            role: 'mid',
        })
    })

    test('a patch that is not shaped like one is a missing page', () => {
        api = mockApi(ANSWERS)

        renderProbuilds('/probuilds/patch/latest')

        expect(screen.getByText('Page Not Found')).toBeTruthy()
        expect(feedRequests()).toEqual([])
    })

    test('filter values the feed does not know are ignored instead of sent', async () => {
        api = mockApi(ANSWERS)

        renderProbuilds(
            '/probuilds?rank=WOOD&role=carry&region=MARS&championId=ahri&patch=latest'
        )

        await waitFor(() => expect(feedRequests().length).toBeGreaterThan(0))
        const sent = feedRequests().at(-1) ?? {}
        expect(Object.keys(sent).sort()).toEqual(['limit', 'patch'])
        expect(sent.patch).toBe('15.2')
    })

    test('the rank filter can be cleared again', async () => {
        api = mockApi(ANSWERS)
        renderProbuilds('/probuilds?rank=MASTER')
        await waitFor(() => expect(feedRequests().at(-1)?.rank).toBe('MASTER'))

        fireEvent.click(screen.getByRole('button', { name: /Rank$/ }))
        fireEvent.click(await screen.findByRole('option', { name: 'Any rank' }))

        await waitFor(() => expect(feedRequests().at(-1)?.rank).toBeUndefined())
    })

    test('a patch page ignores a patch in the query and moves to the page of the patch picked', async () => {
        api = mockApi(ANSWERS)
        renderBothRoutes('/probuilds/patch/15.1?patch=15.2&role=mid')

        await waitFor(() => expect(feedRequests().length).toBeGreaterThan(0))
        expect(feedRequests().every(query => query.patch === '15.1')).toBe(true)

        await pickPatch('15.2')
        await waitFor(() => expect(address()).toBe('/probuilds?role=mid'))
    })

    test('picking the latest patch on the main page does not write it into the address', async () => {
        api = mockApi(ANSWERS)
        renderBothRoutes('/probuilds?patch=15.1')
        await waitFor(() => expect(feedRequests().at(-1)?.patch).toBe('15.1'))

        await pickPatch('15.2')

        await waitFor(() => expect(address()).toBe('/probuilds'))
    })
})
