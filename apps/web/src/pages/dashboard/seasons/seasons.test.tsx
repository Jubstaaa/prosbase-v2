import {
    cleanup,
    fireEvent,
    screen,
    waitFor,
    within,
} from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { type ApiRequest, mockApi, renderRoute } from '@/test/render.tsx'

import { DashboardSeasonsPage } from './seasons.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

const SEASONS = [
    {
        id: 1,
        name: 'Season 2026',
        order: 16,
        splits: [
            {
                id: 10,
                isCurrent: true,
                name: null,
                order: 1,
                regionWindows: [
                    {
                        endAt: '2026-05-01T12:00:00.000Z',
                        isArchived: true,
                        regionCode: 'KR',
                    },
                ],
            },
            {
                id: 11,
                isCurrent: false,
                name: 'Summer',
                order: 2,
                regionWindows: [],
            },
        ],
    },
    { id: 2, name: 'Season 2025', order: 15, splits: [] },
]

async function open(name: string, scope: Document | HTMLElement = document) {
    const trigger = await screen.findByRole('button', {
        name: new RegExp(name),
    })
    if (!scope.contains(trigger))
        throw new Error(`${name} is not in this section`)
    fireEvent.click(trigger)
    const panel = document.getElementById(
        trigger.getAttribute('aria-controls') ?? ''
    )
    if (!panel) throw new Error(`No panel for ${name}`)
    return panel
}

function seasonsLoads(requests: ApiRequest[]) {
    return requests.filter(
        request =>
            request.method === 'GET' && request.path.endsWith('/admin/seasons')
    ).length
}

function setup(answers: Parameters<typeof mockApi>[0] = {}) {
    const api = mockApi({ 'GET /admin/seasons': SEASONS, ...answers })
    restoreFetch = api.restore
    const view = renderRoute(<DashboardSeasonsPage />)
    return { ...view, requests: api.requests }
}

function writes(requests: ApiRequest[]) {
    return requests.filter(request => request.method !== 'GET')
}

const openSeason = (name: string) => open(name)

describe('DashboardSeasonsPage', () => {
    test('counts the seasons and their splits', async () => {
        setup()

        await screen.findByText('Season 2026')
        expect(screen.getByText('Order 16 · 2 splits')).toBeTruthy()
        const stat = (label: string) =>
            screen
                .getAllByText(label)
                .find(element => element.tagName === 'DIV')?.nextElementSibling
        expect(stat('Seasons')?.textContent).toBe('2')
        expect(stat('Splits')?.textContent).toBe('2')
    })

    test('says the seasons failed to load', async () => {
        setup({
            'GET /admin/seasons': Response.json(
                { error: 'Database is down' },
                { status: 500 }
            ),
        })

        await screen.findByText('Database is down')
    })

    test('creating a season sends its name and order and refreshes the list', async () => {
        const { requests } = setup({
            'POST /admin/seasons': { id: 3, name: 'Season 2027', order: 17 },
        })
        await screen.findByText('Season 2026')

        fireEvent.click(screen.getByRole('button', { name: 'Create Season' }))
        const dialog = await screen.findByRole('dialog', {
            name: 'Create Season',
        })
        fireEvent.change(within(dialog).getByPlaceholderText('Season 2026'), {
            target: { value: '  Season 2027 ' },
        })
        fireEvent.change(within(dialog).getByPlaceholderText('1'), {
            target: { value: '17' },
        })
        const loadsBefore = seasonsLoads(requests)
        fireEvent.click(
            within(dialog).getByRole('button', { name: 'Create Season' })
        )

        await waitFor(() =>
            expect(
                screen.queryByRole('dialog', { name: 'Create Season' }) === null
            ).toBe(true)
        )
        expect(writes(requests)).toMatchObject([
            { body: { name: 'Season 2027', order: 17 }, method: 'POST' },
        ])
        await waitFor(() =>
            expect(seasonsLoads(requests)).toBeGreaterThan(loadsBefore)
        )
    })

    test('a rejected season stays in the dialog with the reason', async () => {
        setup({
            'POST /admin/seasons': Response.json(
                { error: 'Order already used' },
                { status: 409 }
            ),
        })
        await screen.findByText('Season 2026')

        fireEvent.click(screen.getByRole('button', { name: 'Create Season' }))
        const dialog = await screen.findByRole('dialog', {
            name: 'Create Season',
        })
        fireEvent.change(within(dialog).getByPlaceholderText('Season 2026'), {
            target: { value: 'Dupe' },
        })
        fireEvent.change(within(dialog).getByPlaceholderText('1'), {
            target: { value: '16' },
        })
        fireEvent.click(
            within(dialog).getByRole('button', { name: 'Create Season' })
        )

        await within(dialog).findByText('Order already used')
    })

    test('adding a split sends the season, a trimmed name and the order', async () => {
        const { requests } = setup({ 'POST /admin/splits': { id: 12 } })
        const season = within(await openSeason('Season 2026'))

        expect(
            season
                .getByRole('button', { name: 'Add Split' })
                .hasAttribute('disabled')
        ).toBe(true)
        fireEvent.change(season.getByRole('textbox', { name: 'Split name' }), {
            target: { value: ' Winter ' },
        })
        fireEvent.change(
            season.getByRole('spinbutton', { name: 'Split order' }),
            { target: { value: '3' } }
        )
        fireEvent.click(season.getByRole('button', { name: 'Add Split' }))

        await waitFor(() => expect(writes(requests)).toHaveLength(1))
        expect(writes(requests)[0]).toMatchObject({
            body: { name: 'Winter', order: 3, seasonId: 1 },
            path: '/api/admin/splits',
        })
    })

    test('a split without a name is sent as null', async () => {
        const { requests } = setup({ 'POST /admin/splits': { id: 12 } })
        const season = within(await openSeason('Season 2026'))

        fireEvent.change(
            season.getByRole('spinbutton', { name: 'Split order' }),
            { target: { value: '3' } }
        )
        fireEvent.click(season.getByRole('button', { name: 'Add Split' }))

        await waitFor(() => expect(writes(requests)).toHaveLength(1))
        expect(writes(requests)[0]?.body).toEqual({
            name: null,
            order: 3,
            seasonId: 1,
        })
    })

    test('setting the current split posts to that split and shows a failure', async () => {
        const { requests } = setup({
            'POST /admin/splits/11/current': Response.json(
                { error: 'Split is archived' },
                { status: 409 }
            ),
        })
        await openSeason('Season 2026')

        expect(screen.getByText('Split 1')).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: 'Set Current' }))

        await screen.findByText('Split is archived')
        expect(writes(requests)).toMatchObject([
            { method: 'POST', path: '/api/admin/splits/11/current' },
        ])
    })

    test('a split header is two separate controls: the expand toggle and Set Current', async () => {
        setup()
        await openSeason('Season 2026')

        const setCurrent = screen.getByRole('button', { name: 'Set Current' })
        expect(setCurrent.parentElement?.closest('button')).toBeNull()
        const toggle = screen.getByRole('button', { name: /Summer/ })
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        fireEvent.click(toggle)
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
    })

    test('a region end date is saved when the field loses focus, and clearing it sends null', async () => {
        const { requests } = setup({
            'POST /admin/split-region-windows': { success: true },
        })
        const season = await openSeason('Season 2026')
        const split = await open('Summer', season)

        const euw = within(split)
            .getByText('EUW')
            .parentElement?.querySelector('input')
        if (!euw) throw new Error('No EUW field')
        expect(within(euw.parentElement!).getByText('No end date')).toBeTruthy()
        fireEvent.change(euw, { target: { value: '2026-08-01T10:00' } })
        fireEvent.blur(euw)

        await waitFor(() => expect(writes(requests)).toHaveLength(1))
        expect(writes(requests)[0]?.body).toEqual({
            endAt: new Date('2026-08-01T10:00').toISOString(),
            regionCode: 'EUW',
            splitId: 11,
        })

        fireEvent.change(euw, { target: { value: '' } })
        fireEvent.blur(euw)
        await waitFor(() => expect(writes(requests)).toHaveLength(2))
        expect(writes(requests)[1]?.body).toEqual({
            endAt: null,
            regionCode: 'EUW',
            splitId: 11,
        })
    })

    test('a split shows each region window state', async () => {
        setup()
        const season = await openSeason('Season 2026')
        const split = await open('Split 1', season)

        const kr = within(split).getByText('KR').parentElement!
        expect(within(kr).getByText('Archived')).toBeTruthy()
        expect(kr.querySelector('input')!.value).toBe('2026-05-01T12:00')
    })
})
