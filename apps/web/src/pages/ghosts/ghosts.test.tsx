import {
    act,
    cleanup,
    fireEvent,
    screen,
    waitFor,
} from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import {
    type ApiRequest,
    mockApi,
    renderRoute,
    unavailable,
} from '@/test/render.tsx'
import { InViewport } from '@/test/viewport.tsx'

import { GhostsPage } from './ghosts.tsx'

let api = mockApi()
api.restore()

afterEach(() => {
    api.restore()
    cleanup()
})

const ghost = (
    gameName: string,
    wins: null | number,
    losses: null | number
) => ({
    gameName,
    leaguePoints: 1200,
    losses,
    rank: 'CHALLENGER',
    region: { code: 'KR' },
    tagLine: 'KR1',
    wins,
})

function ghostRequests() {
    return api.requests
        .filter(request => request.path.endsWith('/ghosts'))
        .map(request => Object.fromEntries(request.query))
}

function renderGhosts() {
    return renderRoute(
        <InViewport>
            <GhostsPage />
        </InViewport>,
        { path: '/ghosts' }
    )
}

describe('GhostsPage', () => {
    test('a failed next page keeps the loaded accounts and retries just that page', async () => {
        let failNext = true
        api = mockApi({
            '/ghosts': (request: ApiRequest) => {
                if (request.query.get('page') !== '2')
                    return {
                        data: [ghost('Hide on bush', 30, 10)],
                        meta: { hasNextPage: true, page: 1 },
                    }
                return failNext
                    ? unavailable()
                    : {
                          data: [ghost('Fresh', null, null)],
                          meta: { hasNextPage: false, page: 2 },
                      }
            },
        })
        renderGhosts()

        fireEvent.click(
            await screen.findByRole('button', { name: 'Load More' })
        )
        expect((await screen.findByRole('alert')).textContent).toContain(
            'Could not load more'
        )
        expect(
            screen.getByRole('link', { name: /Submit Hide on bush/ })
        ).toBeTruthy()

        failNext = false
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        expect(
            await screen.findByRole('link', { name: /Submit Fresh/ })
        ).toBeTruthy()
    })

    test('shows each account with its record and a link to submit it as a pro', async () => {
        api = mockApi({
            '/ghosts': {
                data: [
                    ghost('Hide on bush', 30, 10),
                    ghost('Fresh', null, null),
                ],
                meta: { hasNextPage: false, page: 1 },
            },
        })

        renderGhosts()

        expect(await screen.findByText('Hide on bush#KR1')).toBeTruthy()
        expect(screen.getByText('30/10')).toBeTruthy()
        expect(screen.getByText('75%')).toBeTruthy()
        expect(screen.getByText('0/0')).toBeTruthy()
        expect(screen.getByText('—')).toBeTruthy()
        const submitLinks = screen
            .getAllByRole('link')
            .map(link => link.getAttribute('href'))
        expect(submitLinks).toContain(
            '/create-profile?ghost_name=Hide%20on%20bush%23KR1'
        )
    })

    test('the submit link says which account it submits', async () => {
        api = mockApi({
            '/ghosts': {
                data: [ghost('Hide on bush', 30, 10)],
                meta: { hasNextPage: false, page: 1 },
            },
        })

        renderGhosts()

        const link = await screen.findByRole('link', {
            name: 'Submit Hide on bush#KR1 as a pro player',
        })
        expect(link.getAttribute('href')).toBe(
            '/create-profile?ghost_name=Hide%20on%20bush%23KR1'
        )
    })

    test('a region chosen in the filter, then a search, narrow the list', async () => {
        api = mockApi({
            '/ghosts': {
                data: [ghost('Hide on bush', 1, 1)],
                meta: { hasNextPage: false, page: 1 },
            },
        })
        renderGhosts()
        await screen.findByText('Hide on bush#KR1')

        fireEvent.click(screen.getByRole('combobox', { name: 'Region' }))
        fireEvent.click(await screen.findByRole('option', { name: 'Korea' }))
        fireEvent.change(
            screen.getByRole('searchbox', { name: 'Search summoners' }),
            { target: { value: 'hide' } }
        )
        await waitFor(() => expect(ghostRequests()).toHaveLength(3), {
            timeout: 2000,
        })

        expect(ghostRequests()).toEqual([
            { limit: '9', page: '1' },
            { limit: '9', page: '1', region: 'KR' },
            { limit: '9', page: '1', region: 'KR', search: 'hide' },
        ])
    })

    test('region and search are read from the address', async () => {
        api = mockApi({
            '/ghosts': {
                data: [ghost('Hide on bush', 1, 1)],
                meta: { hasNextPage: false, page: 1 },
            },
        })

        renderRoute(
            <InViewport>
                <GhostsPage />
            </InViewport>,
            { path: '/ghosts', url: '/ghosts?region=KR&search=hide' }
        )

        await screen.findByText('Hide on bush#KR1')
        expect(ghostRequests()).toEqual([
            { limit: '9', page: '1', region: 'KR', search: 'hide' },
        ])
        expect(
            screen
                .getByRole('button', { name: 'KR' })
                .getAttribute('aria-pressed')
        ).toBe('true')
    })

    test('the region buttons toggle a region on and off', async () => {
        api = mockApi({
            '/ghosts': {
                data: [ghost('Hide on bush', 1, 1)],
                meta: { hasNextPage: false, page: 1 },
            },
        })
        renderGhosts()
        await screen.findByText('Hide on bush#KR1')

        act(() => screen.getByRole('button', { name: 'EUW' }).click())
        await waitFor(() => expect(ghostRequests().at(-1)?.region).toBe('EUW'))
        act(() => screen.getByRole('button', { name: 'EUW' }).click())

        await waitFor(() =>
            expect(ghostRequests().at(-1)?.region).toBeUndefined()
        )
    })

    test('says when there are none, and reports a failed load as an error', async () => {
        api = mockApi({
            '/ghosts': { data: [], meta: { hasNextPage: false, page: 1 } },
        })
        renderGhosts()
        expect(await screen.findByText('No ghost players found')).toBeTruthy()
        cleanup()
        api.restore()

        api = mockApi({}, { offline: true })
        renderGhosts()
        expect((await screen.findByRole('alert')).textContent).toContain(
            'Failed to load'
        )
    })
})
