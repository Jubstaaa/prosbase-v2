import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'

import { mockApi, renderRoute, type ApiRequest } from '@/test/render.tsx'
import { DashboardPentakillVideosPage } from './pentakill-videos.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

const CHAMPIONS = {
    data: {
        Ahri: { id: 'Ahri', key: '103', name: 'Ahri', image: { full: 'Ahri.png' } },
        Zed: { id: 'Zed', key: '238', name: 'Zed', image: { full: 'Zed.png' } },
    },
}

const VIDEOS = [
    {
        id: 3,
        playerId: 7,
        playerSlug: 'faker',
        playerRosterName: 'Faker',
        playerPhoto: null,
        championId: 103,
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    },
    {
        id: 4,
        playerId: 8,
        playerSlug: 'chovy',
        playerRosterName: 'Chovy',
        playerPhoto: null,
        championId: 999,
        url: 'https://example.com/v',
    },
]

function videoPage() {
    return { data: VIDEOS, meta: { page: 1, limit: 20, total: VIDEOS.length, totalPages: 1, hasNextPage: false, hasPrevPage: false } }
}

function setup(answers: Parameters<typeof mockApi>[0] = {}) {
    const api = mockApi({
        '/api/versions.json': ['15.1.1'],
        '/champion.json': CHAMPIONS,
        'GET /admin/pentakill-videos': videoPage,
        ...answers,
    })
    restoreFetch = api.restore
    const view = renderRoute(<DashboardPentakillVideosPage />)
    return { ...view, requests: api.requests }
}

function writes(requests: ApiRequest[]) {
    return requests.filter((request) => request.method !== 'GET')
}

function listLoads(requests: ApiRequest[]) {
    return requests.filter((request) => request.method === 'GET' && request.path.endsWith('/admin/pentakill-videos'))
}

function row(name: string) {
    const element = screen.getByText(name).closest('div.flex.items-center')
    if (!(element instanceof HTMLElement)) throw new Error(`No row for ${name}`)
    return element
}

describe('DashboardPentakillVideosPage', () => {
    test('lists each video with its player, champion and YouTube id', async () => {
        setup()

        await screen.findByText('Faker')
        expect(screen.getByText('2 pentakill videos')).toBeTruthy()
        await within(row('Faker')).findByText('Ahri')
        expect(within(row('Faker')).getByRole('link', { name: 'dQw4w9WgXcQ' }).getAttribute('href')).toBe(
            'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        )
        expect(within(row('Chovy')).getByText('#999')).toBeTruthy()
    })

    test('an empty list says so', async () => {
        setup({
            'GET /admin/pentakill-videos': {
                data: [],
                meta: { page: 1, limit: 20, total: 0, totalPages: 1, hasNextPage: false, hasPrevPage: false },
            },
        })

        await screen.findByText('No pentakill videos found')
    })

    test('a failed load is reported instead of an empty list', async () => {
        setup({ 'GET /admin/pentakill-videos': Response.json({ error: 'Database is down' }, { status: 500 }) })

        await screen.findByText('Database is down')
        expect(screen.queryByText('No pentakill videos found') === null).toBe(true)
    })

    test('searching asks the API for that player', async () => {
        const { requests } = setup()
        await screen.findByText('Faker')

        fireEvent.change(screen.getByRole('searchbox', { name: 'Search videos by player' }), { target: { value: 'chovy' } })

        await waitFor(() => expect(listLoads(requests).at(-1)?.query.get('search')).toBe('chovy'), { timeout: 2000 })
        expect(listLoads(requests).at(-1)?.query.get('page')).toBe('1')
    })

    test('editing a video saves the changed URL with its player and champion', async () => {
        const { requests } = setup({ 'PATCH /admin/pentakill-videos/3': { success: true } })
        await screen.findByText('Faker')
        const loadsBefore = listLoads(requests).length

        fireEvent.click(within(row('Faker')).getByRole('button', { name: 'Edit' }))
        const dialog = await screen.findByRole('dialog', { name: 'Edit Entry' })
        const url = within(dialog).getByPlaceholderText('https://www.youtube.com/watch?v=...')
        expect((url as HTMLInputElement).value).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
        fireEvent.change(url, { target: { value: ' https://youtu.be/new ' } })
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save Changes' }))

        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit Entry' }) === null).toBe(true))
        expect(writes(requests)).toMatchObject([
            {
                method: 'PATCH',
                path: '/api/admin/pentakill-videos/3',
                body: { playerId: 7, championId: 103, url: 'https://youtu.be/new' },
            },
        ])
        await waitFor(() => expect(listLoads(requests).length).toBeGreaterThan(loadsBefore))
    })

    test('a failed save stays open with the reason', async () => {
        setup({ 'PATCH /admin/pentakill-videos/3': Response.json({ error: 'Not a YouTube link' }, { status: 400 }) })
        await screen.findByText('Faker')

        fireEvent.click(within(row('Faker')).getByRole('button', { name: 'Edit' }))
        const dialog = await screen.findByRole('dialog', { name: 'Edit Entry' })
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save Changes' }))

        await within(dialog).findByText('Not a YouTube link')
    })

    test('a new entry needs a player, a champion and a URL before it can be created', async () => {
        const { requests } = setup({
            'GET /admin/players': [{ id: 9, rosterName: 'Zeus', slug: 'zeus', photo: null }],
            'POST /admin/pentakill-videos': { id: 5 },
        })
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'Add Entry' }))
        const dialog = await screen.findByRole('dialog', { name: 'Add Entry' })
        const create = () => within(dialog).getByRole('button', { name: 'Create Entry' })
        expect(create().hasAttribute('disabled')).toBe(true)

        fireEvent.click(within(dialog).getByRole('button', { name: /Search player/ }))
        fireEvent.change(await screen.findByRole('searchbox', { name: 'Search player...' }), { target: { value: 'ze' } })
        fireEvent.click(await screen.findByRole('option', { name: /Zeus/ }, { timeout: 2000 }))

        fireEvent.click(within(dialog).getByRole('button', { name: /Select champion/ }))
        fireEvent.click(await screen.findByRole('option', { name: 'Zed' }))

        expect(create().hasAttribute('disabled')).toBe(true)
        fireEvent.change(within(dialog).getByPlaceholderText('https://www.youtube.com/watch?v=...'), {
            target: { value: 'https://youtu.be/zeus' },
        })
        await waitFor(() => expect(create().hasAttribute('disabled')).toBe(false))
        fireEvent.click(create())

        await waitFor(() => expect(writes(requests)).toHaveLength(1))
        expect(writes(requests)[0]).toMatchObject({
            method: 'POST',
            body: { playerId: 9, championId: 238, url: 'https://youtu.be/zeus' },
        })
    })

    test('delete asks first and sends nothing when cancelled', async () => {
        const { requests } = setup({ 'DELETE /admin/pentakill-videos/3': { success: true } })
        await screen.findByText('Faker')

        fireEvent.click(within(row('Faker')).getByRole('button', { name: 'Delete' }))
        const dialog = await screen.findByRole('alertdialog')
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

        await waitFor(() => expect(screen.queryByRole('alertdialog') === null).toBe(true))
        expect(writes(requests)).toEqual([])
    })

    test('a confirmed delete removes the video and refreshes the list', async () => {
        const { requests } = setup({ 'DELETE /admin/pentakill-videos/3': { success: true } })
        await screen.findByText('Faker')
        const loadsBefore = listLoads(requests).length

        fireEvent.click(within(row('Faker')).getByRole('button', { name: 'Delete' }))
        fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }))

        await waitFor(() => expect(writes(requests)).toHaveLength(1))
        expect(writes(requests)[0]).toMatchObject({ method: 'DELETE', path: '/api/admin/pentakill-videos/3' })
        await waitFor(() => expect(listLoads(requests).length).toBeGreaterThan(loadsBefore))
    })
})
