import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'
import { useLocation } from 'react-router'

import { mockApi, renderRoute, unavailable } from '@/test/render.tsx'
import { InViewport } from '@/test/viewport.tsx'

import { ChampionDetailPage } from './champion-detail.tsx'
import { ChampionsPage } from './champions.tsx'

const champion = (id: string, name: string, key: string, tags: string[]) => ({
    blurb: '',
    id,
    image: { full: `${id}.png` },
    info: { attack: 0, defense: 0, difficulty: 0, magic: 0 },
    key,
    name,
    tags,
    title: `the ${name}`,
})

const AHRI = champion('Ahri', 'Ahri', '103', ['Mage', 'Assassin'])
const ZED = champion('Zed', 'Zed', '238', ['Assassin'])

const JADE_AHRI = champion('Jade_Ahri', 'Ahri', '9103', ['Mage'])

const DDRAGON = {
    '/champion.json': { data: { Ahri: AHRI, Jade_Ahri: JADE_AHRI, Zed: ZED } },
    '/versions.json': ['15.1.1'],
}

let api = mockApi()
api.restore()

afterEach(() => {
    api.restore()
    cleanup()
})

function hrefs() {
    return screen.queryAllByRole('link').map(link => link.getAttribute('href'))
}

describe('ChampionsPage', () => {
    test('lists champions by name, without cosmetic variants, each linking to its page', async () => {
        api = mockApi(DDRAGON)

        renderRoute(
            <InViewport>
                <ChampionsPage />
            </InViewport>,
            { path: '/champions' }
        )

        await screen.findByRole('link', { name: /Ahri/ })
        expect(hrefs()).toEqual(['/champions/Ahri', '/champions/Zed'])
        expect(screen.getAllByRole('link')[0]?.textContent).toContain('Mage')
    })

    test('loads the first row of squares at once and first, as one of them is the largest paint', async () => {
        const roster = ['Aatrox', 'Ahri', 'Akali', 'Akshan', 'Alistar'].map(
            (id, i) => champion(id, id, String(i + 1), ['Fighter'])
        )
        api = mockApi({
            ...DDRAGON,
            '/champion.json': {
                data: Object.fromEntries(roster.map(c => [c.id, c])),
            },
        })

        renderRoute(
            <InViewport>
                <ChampionsPage />
            </InViewport>,
            { path: '/champions' }
        )

        await screen.findByRole('link', { name: /Alistar/ })

        const squares = roster.map(c =>
            screen.getByRole('img', { name: c.name })
        )
        expect(squares.map(img => img.getAttribute('loading'))).toEqual([
            'eager',
            'eager',
            'eager',
            'lazy',
            'lazy',
        ])
        expect(squares.map(img => img.getAttribute('fetchpriority'))).toEqual([
            'high',
            'high',
            'high',
            null,
            null,
        ])
    })

    test('search narrows the list by name and says when nothing matches', async () => {
        api = mockApi(DDRAGON)
        renderRoute(
            <InViewport>
                <ChampionsPage />
            </InViewport>,
            { path: '/champions' }
        )
        await screen.findByRole('link', { name: /Ahri/ })

        fireEvent.change(
            screen.getByRole('searchbox', { name: 'Search champions' }),
            { target: { value: 'ze' } }
        )
        await waitFor(() => expect(hrefs()).toEqual(['/champions/Zed']), {
            timeout: 2000,
        })

        fireEvent.change(
            screen.getByRole('searchbox', { name: 'Search champions' }),
            { target: { value: 'teemo' } }
        )
        expect(
            await screen.findByText('Champion not found', {}, { timeout: 2000 })
        ).toBeTruthy()
    })

    test('a failed load is reported once, not also as "champion not found"', async () => {
        api = mockApi({}, { offline: true })

        renderRoute(<ChampionsPage />, { path: '/champions' })

        expect((await screen.findByRole('alert')).textContent).toContain(
            'Failed to load'
        )
        expect(screen.queryByText('Champion not found')).toBeNull()
    })
})

describe('ChampionDetailPage', () => {
    function Address() {
        const { hash, pathname, search } = useLocation()
        return (
            <output aria-label="address">{`${pathname}${search}${hash}`}</output>
        )
    }

    function renderDetail(slugAndQuery: string) {
        return renderRoute(
            <>
                <ChampionDetailPage />
                <Address />
            </>,
            { path: '/champions/:slug', url: `/champions/${slugAndQuery}` }
        )
    }

    const AHRI_DETAIL = {
        ...DDRAGON,
        '/champion/Ahri.json': {
            data: {
                Ahri: {
                    ...AHRI,
                    passive: {
                        image: { full: 'Ahri_P.png' },
                        name: 'Essence Theft',
                    },
                    spells: ['Q', 'W', 'E', 'R'].map(key => ({
                        id: `Ahri${key}`,
                        image: { full: `Ahri${key}.png` },
                        name: key,
                    })),
                },
            },
        },
        '/probuilds': { data: [], meta: { nextCursor: null } },
        '/probuilds/patches': ['15.1'],
        '/runesReforged.json': unavailable(),
    }

    function championListRequests() {
        return api.requests.filter(request =>
            request.path.endsWith('/champion.json')
        ).length
    }

    test("shows the champion with its skills and asks for that champion's builds", async () => {
        api = mockApi(AHRI_DETAIL)

        renderDetail('Ahri')

        expect(
            await screen.findByRole('heading', { level: 1, name: 'Ahri' })
        ).toBeTruthy()
        expect(screen.getByText('the Ahri')).toBeTruthy()
        expect(screen.getByText('Assassin')).toBeTruthy()
        for (const key of ['P', 'Q', 'W', 'E', 'R'])
            expect(await screen.findByText(key)).toBeTruthy()
        await waitFor(() =>
            expect(
                api.requests.some(
                    request =>
                        request.path.endsWith('/probuilds') &&
                        request.query.get('championId') === '103'
                )
            ).toBe(true)
        )
    })

    test('loads the splash first, as decoration the heading already names, from the URL the server preloads', async () => {
        api = mockApi(AHRI_DETAIL)

        const { container } = renderDetail('Ahri')

        await screen.findByRole('heading', { level: 1, name: 'Ahri' })
        expect(screen.queryByRole('img', { name: 'Ahri' })).toBeNull()
        const splash = container.querySelector('img[src$="/splash/Ahri_0.jpg"]')
        expect(splash?.getAttribute('alt')).toBe('')
        expect(splash?.getAttribute('fetchpriority')).toBe('high')
    })

    test('another casing of the name redirects to the one canonical address', async () => {
        api = mockApi(AHRI_DETAIL)

        renderDetail('ahri')

        expect(
            await screen.findByRole('heading', { level: 1, name: 'Ahri' })
        ).toBeTruthy()
        expect(
            screen.getByRole('status', { name: 'address' }).textContent
        ).toBe('/champions/Ahri')
    })

    test('the redirect keeps the query and the fragment', async () => {
        api = mockApi(AHRI_DETAIL)

        renderDetail('ahri?patch=15.1#builds')

        expect(
            await screen.findByRole('heading', { level: 1, name: 'Ahri' })
        ).toBeTruthy()
        expect(
            screen.getByRole('status', { name: 'address' }).textContent
        ).toBe('/champions/Ahri?patch=15.1#builds')
    })

    test('a champion that does not exist is a page not found, not a load failure', async () => {
        api = mockApi(DDRAGON)

        renderDetail('Teemo')

        expect(
            await screen.findByRole('heading', { name: 'Page Not Found' })
        ).toBeTruthy()
        expect(screen.queryByRole('alert')).toBeNull()
    })

    test('a failed champion list is reported, and Try Again asks for the list again', async () => {
        api = mockApi({}, { offline: true })

        renderDetail('Ahri')

        expect((await screen.findByRole('alert')).textContent).toContain(
            'Failed to load'
        )
        const requestsBeforeRetry = championListRequests()
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
        await waitFor(() =>
            expect(championListRequests()).toBeGreaterThan(requestsBeforeRetry)
        )
    })
})
