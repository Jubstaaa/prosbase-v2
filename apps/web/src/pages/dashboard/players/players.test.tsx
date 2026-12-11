import {
    cleanup,
    fireEvent,
    screen,
    waitFor,
    within,
} from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { type ApiRequest, mockApi, renderRoute } from '@/test/render.tsx'

import { DashboardPlayersPage } from './players.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

const MANUAL = {
    birthdate: '1996-05-07',
    id: -7,
    nationalities: [{ countryCode: 'KR' }],
    photo: 'https://img.test/faker.png',
    realName: 'Lee Sang-hyeok',
    role: 'MID',
    rosterName: 'Faker',
    slug: 'faker',
    socialLinks: [{ link: 'https://twitch.tv/faker', platform: 'TWITCH' }],
    source: 'manual',
    summoners: [
        {
            gameName: 'Hide on bush',
            id: 'puuid-1',
            puuid: 'puuid-1',
            region: 'KR',
            tagLine: 'KR1',
        },
    ],
    team: { id: 1, logo: null, name: 'T1' },
    womenLeague: false,
}

const FANDOM = {
    ...MANUAL,
    id: 9,
    nationalities: [],
    realName: null,
    rosterName: 'Chovy',
    slug: 'chovy',
    socialLinks: [],
    source: 'fandom',
    summoners: [],
    team: null,
}

function listLoads(requests: ApiRequest[]) {
    return requests.filter(
        request =>
            request.method === 'GET' &&
            request.path.endsWith('/admin/manual-players')
    )
}

async function openEditor(name: string) {
    fireEvent.click(within(row(name)).getByRole('button', { name: 'Edit' }))
    return screen.findByRole('dialog', { name: 'Edit Manual Player' })
}

function playerPage(request: ApiRequest) {
    const source = request.query.get('source')
    const data =
        source === 'fandom'
            ? [FANDOM]
            : source === 'all'
              ? [MANUAL, FANDOM]
              : [MANUAL]
    return {
        data,
        meta: {
            hasNextPage: false,
            hasPrevPage: false,
            limit: 20,
            page: 1,
            total: data.length,
            totalPages: 1,
        },
    }
}

function row(name: string) {
    const element = screen
        .getByText(name)
        .closest('div.flex.items-center.gap-4')
    if (!(element instanceof HTMLElement))
        throw new TypeError(`No row for ${name}`)
    return element
}

function setup(answers: Parameters<typeof mockApi>[0] = {}) {
    const api = mockApi({ 'GET /admin/manual-players': playerPage, ...answers })
    restoreFetch = api.restore
    const view = renderRoute(<DashboardPlayersPage />)
    return { ...view, requests: api.requests }
}

function submit(dialog: HTMLElement) {
    const form = dialog.querySelector('form')
    if (!form) throw new Error('No form in the editor')
    fireEvent.submit(form)
}

function writes(requests: ApiRequest[]) {
    return requests.filter(request => request.method !== 'GET')
}

describe('DashboardPlayersPage', () => {
    test('lists manual players with their accounts and nationality', async () => {
        setup()

        await screen.findByText('Faker')
        expect(screen.getByText('1 players')).toBeTruthy()
        expect(within(row('Faker')).getByText('1 summoner • KR')).toBeTruthy()
        expect(within(row('Faker')).getByText('manual')).toBeTruthy()
    })

    test('a failed load is reported instead of an empty list', async () => {
        setup({
            'GET /admin/manual-players': Response.json(
                { error: 'Database is down' },
                { status: 500 }
            ),
        })

        await screen.findByText('Database is down')
        expect(
            screen.queryByText('No players match these filters') === null
        ).toBe(true)
    })

    test('the source filter asks for Leaguepedia records, which open instead of being edited', async () => {
        const { requests } = setup()
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('combobox', { name: 'Source' }))
        fireEvent.click(
            await screen.findByRole('option', { name: 'Leaguepedia' })
        )

        await screen.findByText('Chovy')
        expect(listLoads(requests).at(-1)?.query.get('source')).toBe('fandom')
        expect(
            within(row('Chovy'))
                .getByRole('link', { name: 'Open' })
                .getAttribute('href')
        ).toBe('/player/chovy')
        expect(
            within(row('Chovy')).queryByRole('button', { name: 'Edit' }) ===
                null
        ).toBe(true)
    })

    test('the search and accounts filters become query parameters and the export link follows them', async () => {
        const { requests } = setup()
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('combobox', { name: 'Accounts' }))
        fireEvent.click(
            await screen.findByRole('option', { name: 'Without accounts' })
        )
        fireEvent.change(
            screen.getByRole('searchbox', { name: 'Search players' }),
            { target: { value: 'fak' } }
        )

        await waitFor(
            () =>
                expect(listLoads(requests).at(-1)?.query.get('search')).toBe(
                    'fak'
                ),
            { timeout: 2000 }
        )
        expect(listLoads(requests).at(-1)?.query.get('accounts')).toBe(
            'without'
        )
        const exportUrl = new URL(
            screen.getByRole('link', { name: 'Excel' }).getAttribute('href') ??
                ''
        )
        expect(exportUrl.pathname).toMatch(/\/admin\/export\/players$/)
        expect(Object.fromEntries(exportUrl.searchParams)).toEqual({
            accounts: 'without',
            search: 'fak',
            source: 'manual',
        })
    })

    test('the editor opens with the player filled in, and saving sends the edited player', async () => {
        const { requests } = setup({
            'PATCH /admin/manual-players/-7': { success: true },
        })
        await screen.findByText('Faker')
        const loadsBefore = listLoads(requests).length

        const dialog = await openEditor('Faker')
        const rosterName = within(dialog).getByRole('textbox', {
            name: 'Roster Name',
        })
        expect((rosterName as HTMLInputElement).value).toBe('Faker')
        expect(
            within(dialog).getByRole<HTMLInputElement>('textbox', {
                name: 'Real Name',
            }).value
        ).toBe('Lee Sang-hyeok')

        fireEvent.change(rosterName, { target: { value: '  Faker the GOAT ' } })
        fireEvent.change(
            within(dialog).getByRole('textbox', { name: 'Real Name' }),
            { target: { value: '' } }
        )
        fireEvent.click(
            within(dialog).getByRole('combobox', { name: 'Platform 1' })
        )
        fireEvent.click(await screen.findByRole('option', { name: 'YOUTUBE' }))
        fireEvent.change(
            within(dialog).getByRole('textbox', { name: 'Link 1' }),
            { target: { value: ' https://youtube.com/@faker ' } }
        )
        submit(dialog)

        await waitFor(() =>
            expect(
                screen.queryByRole('dialog', { name: 'Edit Manual Player' }) ===
                    null
            ).toBe(true)
        )
        expect(writes(requests)).toMatchObject([
            {
                body: {
                    birthdate: '1996-05-07',
                    nationalities: ['KR'],
                    photo: 'https://img.test/faker.png',
                    puuids: ['puuid-1'],
                    realName: null,
                    role: 'MID',
                    rosterName: 'Faker the GOAT',
                    socialLinks: [
                        {
                            link: 'https://youtube.com/@faker',
                            platform: 'YOUTUBE',
                        },
                    ],
                    teamId: 1,
                },
                method: 'PATCH',
                path: '/api/admin/manual-players/-7',
            },
        ])
        await waitFor(() =>
            expect(listLoads(requests).length).toBeGreaterThan(loadsBefore)
        )
    })

    test('a rejected save keeps the editor open with the reason', async () => {
        setup({
            'PATCH /admin/manual-players/-7': Response.json(
                { error: 'Slug already taken' },
                { status: 409 }
            ),
        })
        await screen.findByText('Faker')

        const dialog = await openEditor('Faker')
        submit(dialog)

        await within(dialog).findByText('Slug already taken')
    })

    test('creating a player drops empty social links and optional fields', async () => {
        const { requests } = setup({ 'POST /admin/manual-players': { id: 12 } })
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'Add Player' }))
        const dialog = await screen.findByRole('dialog', {
            name: 'Add Manual Player',
        })
        fireEvent.change(
            within(dialog).getByRole('textbox', { name: 'Roster Name' }),
            { target: { value: 'Zeus' } }
        )
        fireEvent.click(
            within(dialog).getByRole('button', { name: 'Add Link' })
        )
        expect(
            within(dialog).getAllByRole('button', { name: 'Remove' })
        ).toHaveLength(2)
        submit(dialog)

        await waitFor(() => expect(writes(requests)).toHaveLength(1))
        expect(writes(requests)[0]).toMatchObject({
            body: {
                birthdate: null,
                nationalities: [],
                photo: null,
                puuids: [],
                realName: null,
                role: null,
                rosterName: 'Zeus',
                socialLinks: [],
                teamId: null,
            },
            method: 'POST',
        })
    })

    test('a player without a roster name is not sent', async () => {
        const { requests } = setup()
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'Add Player' }))
        const dialog = await screen.findByRole('dialog', {
            name: 'Add Manual Player',
        })
        fireEvent.change(
            within(dialog).getByRole('textbox', { name: 'Roster Name' }),
            { target: { value: '   ' } }
        )
        submit(dialog)

        await new Promise(resolve => setTimeout(resolve, 50))
        expect(writes(requests)).toEqual([])
    })

    test('removing the photo clears it from the saved player', async () => {
        const { requests } = setup({
            'PATCH /admin/manual-players/-7': { success: true },
        })
        await screen.findByText('Faker')

        const dialog = await openEditor('Faker')
        const [removePhoto] = within(dialog).getAllByRole('button', {
            name: 'Remove',
        })
        if (!removePhoto) throw new Error('No photo Remove button')
        fireEvent.click(removePhoto)

        expect(
            within(dialog).getAllByRole('button', { name: 'Remove' })
        ).toHaveLength(1)
        submit(dialog)

        await waitFor(() => expect(writes(requests)).toHaveLength(1))
        expect(writes(requests)[0]?.body).toMatchObject({ photo: null })
    })

    test('an uploaded photo becomes the player photo', async () => {
        const { requests } = setup({
            'PATCH /admin/manual-players/-7': { success: true },
            'POST /admin/player-images': Response.json(
                { url: 'https://img.test/new.png' },
                { status: 201 }
            ),
        })
        await screen.findByText('Faker')

        const dialog = await openEditor('Faker')
        const fileInput = dialog.querySelector('input[type="file"]')
        if (!fileInput) throw new Error('No file input')
        fireEvent.change(fileInput, {
            target: {
                files: [new File(['png'], 'faker.png', { type: 'image/png' })],
            },
        })
        await waitFor(() =>
            expect(
                within(dialog).getByAltText('Preview').getAttribute('src')
            ).toBe('https://img.test/new.png')
        )
        submit(dialog)

        await waitFor(() =>
            expect(
                writes(requests).some(request => request.method === 'PATCH')
            ).toBe(true)
        )
        expect(
            writes(requests).find(request => request.method === 'PATCH')?.body
        ).toMatchObject({ photo: 'https://img.test/new.png' })
    })

    test('a failed upload is shown in the editor', async () => {
        setup({
            'POST /admin/player-images': Response.json(
                { error: 'Image too large' },
                { status: 413 }
            ),
        })
        await screen.findByText('Faker')

        const dialog = await openEditor('Faker')
        const fileInput = dialog.querySelector('input[type="file"]')
        if (!fileInput) throw new Error('No file input')
        fireEvent.change(fileInput, {
            target: {
                files: [new File(['png'], 'faker.png', { type: 'image/png' })],
            },
        })

        await within(dialog).findByText('Image too large')
    })

    test('delete asks first and sends nothing when cancelled', async () => {
        const { requests } = setup({
            'DELETE /admin/manual-players/-7': { success: true },
        })
        await screen.findByText('Faker')

        fireEvent.click(
            within(row('Faker')).getByRole('button', { name: 'Delete' })
        )
        const dialog = await screen.findByRole('alertdialog')
        expect(
            within(dialog).getByText('Delete manual player "Faker"?')
        ).toBeTruthy()
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

        await waitFor(() =>
            expect(screen.queryByRole('alertdialog') === null).toBe(true)
        )
        expect(writes(requests)).toEqual([])
    })

    test('a confirmed delete removes the player and refreshes the list', async () => {
        const { requests } = setup({
            'DELETE /admin/manual-players/-7': { success: true },
        })
        await screen.findByText('Faker')
        const loadsBefore = listLoads(requests).length

        fireEvent.click(
            within(row('Faker')).getByRole('button', { name: 'Delete' })
        )
        fireEvent.click(
            within(await screen.findByRole('alertdialog')).getByRole('button', {
                name: 'Delete',
            })
        )

        await waitFor(() => expect(writes(requests)).toHaveLength(1))
        expect(writes(requests)[0]).toMatchObject({
            method: 'DELETE',
            path: '/api/admin/manual-players/-7',
        })
        await waitFor(() =>
            expect(listLoads(requests).length).toBeGreaterThan(loadsBefore)
        )
    })

    test('a failed delete is reported on the page', async () => {
        setup({
            'DELETE /admin/manual-players/-7': Response.json(
                { error: 'Player has pentakills' },
                { status: 409 }
            ),
        })
        await screen.findByText('Faker')

        fireEvent.click(
            within(row('Faker')).getByRole('button', { name: 'Delete' })
        )
        fireEvent.click(
            within(await screen.findByRole('alertdialog')).getByRole('button', {
                name: 'Delete',
            })
        )

        await screen.findByText('Player has pentakills')
    })

    test('the women league toggle flips the flag', async () => {
        const { requests } = setup({
            'PATCH /admin/players/-7/women-league': { success: true },
        })
        await screen.findByText('Faker')

        const toggle = within(row('Faker')).getByRole('button', {
            name: 'Women',
        })
        expect(toggle.getAttribute('aria-pressed')).toBe('false')
        fireEvent.click(toggle)

        await waitFor(() => expect(writes(requests)).toHaveLength(1))
        expect(writes(requests)[0]).toMatchObject({
            body: { womenLeague: true },
            method: 'PATCH',
        })
    })

    test('merging moves the manual player into the chosen Leaguepedia player', async () => {
        const { requests } = setup({
            'GET /admin/players': (request: ApiRequest) =>
                request.query.get('source') === 'fandom' ? [FANDOM] : [],
            'POST /admin/manual-players/-7/merge': { success: true },
        })
        await screen.findByText('Faker')

        fireEvent.click(
            within(row('Faker')).getByRole('button', { name: 'Merge' })
        )
        const dialog = await screen.findByRole('dialog', {
            name: 'Merge into Fandom Player',
        })
        fireEvent.click(
            within(dialog).getByRole('button', { name: /Find fandom player/ })
        )
        fireEvent.click(
            await screen.findByRole(
                'option',
                { name: /Chovy/ },
                { timeout: 2000 }
            )
        )
        fireEvent.click(within(dialog).getByRole('button', { name: 'Merge' }))

        await waitFor(() => expect(writes(requests)).toHaveLength(1))
        expect(writes(requests)[0]).toMatchObject({
            body: { targetPlayerId: 9 },
            method: 'POST',
            path: '/api/admin/manual-players/-7/merge',
        })
        await waitFor(() =>
            expect(
                screen.queryByRole('dialog', {
                    name: 'Merge into Fandom Player',
                }) === null
            ).toBe(true)
        )
    })

    test('merging without a target sends nothing', async () => {
        const { requests } = setup()
        await screen.findByText('Faker')

        fireEvent.click(
            within(row('Faker')).getByRole('button', { name: 'Merge' })
        )
        const dialog = await screen.findByRole('dialog', {
            name: 'Merge into Fandom Player',
        })
        fireEvent.click(within(dialog).getByRole('button', { name: 'Merge' }))

        await new Promise(resolve => setTimeout(resolve, 50))
        expect(writes(requests)).toEqual([])
    })
})
