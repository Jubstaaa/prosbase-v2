import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import {
    type ApiRequest,
    mockApi,
    renderRoute,
    unavailable,
} from '@/test/render.tsx'
import { InViewport } from '@/test/viewport.tsx'

import { ProsPage } from './pros.tsx'

const FAKER = {
    photo: null,
    role: 'mid',
    rosterName: 'Faker',
    slug: 'faker',
    team: { logo: null, name: 'T1' },
}
const CANYON = {
    photo: null,
    role: 'jungle',
    rosterName: 'Canyon',
    slug: 'canyon',
    team: null,
}

let api = mockApi()

afterEach(() => {
    api.restore()
    cleanup()
})

function listRequests() {
    return api.requests
        .filter(request => request.path.endsWith('/players'))
        .map(request => Object.fromEntries(request.query))
}

function renderPros(url = '/pros') {
    return renderRoute(
        <InViewport>
            <ProsPage />
        </InViewport>,
        { path: url.startsWith('/pros/') ? '/pros/:role' : '/pros', url }
    )
}

describe('ProsPage', () => {
    test('lists players with their team, or as a free agent, each linking to the player page', async () => {
        api = mockApi({
            '/players': { data: [FAKER, CANYON], meta: { nextCursor: null } },
        })

        renderPros()

        const faker = await screen.findByRole('link', { name: /Faker/ })
        expect(faker.getAttribute('href')).toBe('/player/faker')
        expect(faker.textContent).toContain('T1')
        expect(
            screen.getByRole('link', { name: /Canyon/ }).textContent
        ).toContain('Free Agent')
        expect(screen.queryByRole('button', { name: 'Load More' })).toBeNull()
    })

    test('a role in the address filters the list and names the role in the heading', async () => {
        api = mockApi({
            '/players': { data: [FAKER], meta: { nextCursor: null } },
        })

        renderPros('/pros/MID')

        expect(
            (await screen.findByRole('heading', { level: 1 })).textContent
        ).toBe('Professional Mid Lane Players')
        await screen.findByRole('link', { name: /Faker/ })
        expect(listRequests()).toEqual([{ limit: '27', role: 'mid' }])
        expect(screen.getByRole('toolbar', { name: 'Roles' })).toBeTruthy()
        expect(
            screen
                .getByRole('button', { name: 'mid' })
                .getAttribute('aria-pressed')
        ).toBe('true')
    })

    test('search and the women filter are read from the address, so a filtered list can be shared', async () => {
        api = mockApi({
            '/players': { data: [FAKER], meta: { nextCursor: null } },
        })

        renderPros('/pros?search=fak&women=true')

        await screen.findByRole('link', { name: /Faker/ })
        expect(listRequests()).toEqual([
            { limit: '27', search: 'fak', women: 'true' },
        ])
        expect(
            screen.getByRole<HTMLInputElement>('searchbox', {
                name: 'Search players',
            }).value
        ).toBe('fak')
        expect(
            screen.getByRole('button', { name: 'Women', pressed: true })
        ).toBeTruthy()
    })

    test('a women filter value the page does not offer is ignored', async () => {
        api = mockApi({
            '/players': { data: [FAKER], meta: { nextCursor: null } },
        })

        renderPros('/pros?women=yes')

        await screen.findByRole('link', { name: /Faker/ })
        expect(listRequests()).toEqual([{ limit: '27' }])
    })

    test('an unknown role is a missing page, not an empty list', async () => {
        api = mockApi({ '/players': { data: [], meta: { nextCursor: null } } })

        renderPros('/pros/carry')

        expect(await screen.findByText('Page Not Found')).toBeTruthy()
    })

    test('search waits for typing to pause and the women toggle adds its filter', async () => {
        api = mockApi({
            '/players': { data: [FAKER], meta: { nextCursor: null } },
        })
        renderPros()
        await screen.findByRole('link', { name: /Faker/ })

        fireEvent.click(screen.getByRole('button', { name: 'Women' }))
        fireEvent.change(
            screen.getByRole('searchbox', { name: 'Search players' }),
            { target: { value: 'fa' } }
        )
        fireEvent.change(
            screen.getByRole('searchbox', { name: 'Search players' }),
            { target: { value: 'fak' } }
        )

        await waitFor(() => expect(listRequests()).toHaveLength(3), {
            timeout: 2000,
        })

        expect(listRequests()).toEqual([
            { limit: '27' },
            { limit: '27', women: 'true' },
            { limit: '27', search: 'fak', women: 'true' },
        ])
    })

    test('load more asks for the next page with the cursor the API returned', async () => {
        api = mockApi({
            '/players': (request: ApiRequest) =>
                request.query.get('cursor') === 'c2'
                    ? { data: [CANYON], meta: { nextCursor: null } }
                    : { data: [FAKER], meta: { nextCursor: 'c2' } },
        })
        renderPros()

        fireEvent.click(
            await screen.findByRole('button', { name: 'Load More' })
        )

        await screen.findByRole('link', { name: /Canyon/ })
        expect(screen.getByRole('link', { name: /Faker/ })).toBeTruthy()
        expect(listRequests().at(-1)).toEqual({ cursor: 'c2', limit: '27' })
    })

    test('a failed next page keeps the loaded players and offers to retry just that page', async () => {
        let failNext = true
        api = mockApi({
            '/players': (request: ApiRequest) => {
                if (request.query.get('cursor') !== 'c2')
                    return { data: [FAKER], meta: { nextCursor: 'c2' } }
                if (failNext) return unavailable()
                return { data: [CANYON], meta: { nextCursor: null } }
            },
        })
        renderPros()

        fireEvent.click(
            await screen.findByRole('button', { name: 'Load More' })
        )

        expect((await screen.findByRole('alert')).textContent).toContain(
            'Could not load more'
        )
        expect(screen.getByRole('link', { name: /Faker/ })).toBeTruthy()

        failNext = false
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

        await screen.findByRole('link', { name: /Canyon/ })
        expect(screen.queryByRole('alert')).toBeNull()
    })

    test('Try Again after a failed first load asks the API again', async () => {
        let fail = true
        api = mockApi({
            '/players': () =>
                fail
                    ? unavailable()
                    : { data: [FAKER], meta: { nextCursor: null } },
        })
        renderPros()

        await screen.findByRole('alert')
        fail = false
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))

        await screen.findByRole('link', { name: /Faker/ })
    })

    test('says so when there are no players', async () => {
        api = mockApi({ '/players': { data: [], meta: { nextCursor: null } } })

        renderPros()

        expect(await screen.findByText('No players found')).toBeTruthy()
    })

    test('reports a failed load as an error instead of an empty list', async () => {
        api = mockApi({}, { offline: true })

        renderPros()

        expect((await screen.findByRole('alert')).textContent).toContain(
            'Failed to load'
        )
        expect(screen.queryByText('No players found')).toBeNull()
    })
})
