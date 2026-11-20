import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

import { mockApi, renderRoute, unavailable } from '@/test/render.tsx'
import { InViewport } from '@/test/viewport.tsx'
import { ChampionDetailPage } from './champion-detail.tsx'
import { ChampionsPage } from './champions.tsx'

const champion = (id: string, name: string, key: string, tags: string[]) => ({
    id,
    key,
    name,
    title: `the ${name}`,
    blurb: '',
    info: { attack: 0, defense: 0, magic: 0, difficulty: 0 },
    tags,
    image: { full: `${id}.png` },
})

const AHRI = champion('Ahri', 'Ahri', '103', ['Mage', 'Assassin'])
const ZED = champion('Zed', 'Zed', '238', ['Assassin'])
// Data Dragon lists cosmetic variants next to the real champions.
const JADE_AHRI = champion('Jade_Ahri', 'Ahri', '9103', ['Mage'])

const DDRAGON = {
    '/versions.json': ['15.1.1'],
    '/champion.json': { data: { Zed: ZED, Ahri: AHRI, Jade_Ahri: JADE_AHRI } },
}

let api = mockApi()
api.restore()

afterEach(() => {
    api.restore()
    cleanup()
})

function hrefs() {
    return screen.queryAllByRole('link').map((link) => link.getAttribute('href'))
}

describe('ChampionsPage', () => {
    test('lists champions by name, without cosmetic variants, each linking to its page', async () => {
        api = mockApi(DDRAGON)

        renderRoute(
            <InViewport>
                <ChampionsPage />
            </InViewport>,
            { path: '/champions' },
        )

        await screen.findByRole('link', { name: /Ahri/ })
        expect(hrefs()).toEqual(['/champions/Ahri', '/champions/Zed'])
        expect(screen.getAllByRole('link')[0]?.textContent).toContain('Mage')
    })

    test('search narrows the list by name and says when nothing matches', async () => {
        api = mockApi(DDRAGON)
        renderRoute(
            <InViewport>
                <ChampionsPage />
            </InViewport>,
            { path: '/champions' },
        )
        await screen.findByRole('link', { name: /Ahri/ })

        fireEvent.change(screen.getByPlaceholderText('Search Champion'), { target: { value: 'ze' } })
        await waitFor(() => expect(hrefs()).toEqual(['/champions/Zed']), { timeout: 2000 })

        fireEvent.change(screen.getByPlaceholderText('Search Champion'), { target: { value: 'teemo' } })
        expect(await screen.findByText('Champion not found', {}, { timeout: 2000 })).toBeTruthy()
    })

    test('a failed load is reported once, not also as "champion not found"', async () => {
        api = mockApi({}, { offline: true })

        renderRoute(<ChampionsPage />, { path: '/champions' })

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
        expect(screen.queryByText('Champion not found')).toBeNull()
    })
})

describe('ChampionDetailPage', () => {
    function renderDetail(slug: string) {
        return renderRoute(<ChampionDetailPage />, { path: '/champions/:slug', url: `/champions/${slug}` })
    }

    test("shows the champion with its skills and asks for that champion's builds", async () => {
        api = mockApi({
            ...DDRAGON,
            '/runesReforged.json': unavailable(),
            '/champion/Ahri.json': {
                data: {
                    Ahri: {
                        ...AHRI,
                        passive: { name: 'Essence Theft', image: { full: 'Ahri_P.png' } },
                        spells: ['Q', 'W', 'E', 'R'].map((key) => ({ id: `Ahri${key}`, name: key, image: { full: `Ahri${key}.png` } })),
                    },
                },
            },
            '/probuilds/patches': ['15.1'],
            '/probuilds': { data: [], meta: { nextCursor: null } },
        })

        renderDetail('Ahri')

        expect(await screen.findByRole('heading', { level: 1, name: 'Ahri' })).toBeTruthy()
        expect(screen.getByText('the Ahri')).toBeTruthy()
        expect(screen.getByText('Assassin')).toBeTruthy()
        for (const key of ['P', 'Q', 'W', 'E', 'R']) expect(await screen.findByText(key)).toBeTruthy()
        await waitFor(() =>
            expect(api.requests.some((request) => request.path.endsWith('/probuilds') && request.query.get('championId') === '103')).toBe(
                true,
            ),
        )
    })

    test('an unknown champion is reported as an error', async () => {
        api = mockApi(DDRAGON)

        renderDetail('Teemo')

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
    })

    test('a failed champion list is reported instead of loading forever', async () => {
        api = mockApi({}, { offline: true })

        renderDetail('Ahri')

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
    })
})
