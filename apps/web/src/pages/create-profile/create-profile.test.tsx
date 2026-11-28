import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { mockApi, renderRoute } from '@/test/render.tsx'

import { CreateProfilePage } from './create-profile.tsx'

let api = mockApi()
api.restore()

afterEach(() => {
    api.restore()
    cleanup()
})

function submitted() {
    return api.requests.filter(
        request =>
            request.method === 'POST' &&
            request.path.endsWith('/profile-requests')
    )
}

function type(label: string, value: string) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

describe('CreateProfilePage', () => {
    test('a ghost link fills in the account it was opened from', () => {
        api = mockApi()

        renderRoute(<CreateProfilePage />, {
            path: '/create-profile',
            url: '/create-profile?ghost_name=Hide%20on%20bush%23KR1',
        })

        expect(
            screen.getByLabelText<HTMLInputElement>('Account (Riot ID)').value
        ).toBe('Hide on bush#KR1')
    })

    test('the player name is required before anything is sent', () => {
        api = mockApi({ 'POST /profile-requests': { id: 1, success: true } })
        renderRoute(<CreateProfilePage />, { path: '/create-profile' })

        fireEvent.click(screen.getByRole('button', { name: 'Submit Profile' }))

        expect(
            screen.getByLabelText<HTMLInputElement>('Player Name').validity
                .valueMissing
        ).toBe(true)
        expect(submitted()).toEqual([])
    })

    test('sends every field it was given, the role as the API spells it, and thanks the visitor', async () => {
        api = mockApi({ 'POST /profile-requests': { id: 1, success: true } })
        renderRoute(<CreateProfilePage />, {
            path: '/create-profile',
            url: '/create-profile?ghost_name=Hide%20on%20bush%23KR1',
        })

        type('Player Name', 'Faker')
        fireEvent.click(screen.getByRole('button', { name: /Select role/ }))
        fireEvent.click(await screen.findByRole('option', { name: 'Mid' }))
        type('Discord', 'faker#0001')
        type('Social Media Links', 'https://x.com/faker')
        type('Anything else?', 'T1 mid')
        fireEvent.click(screen.getByRole('button', { name: 'Submit Profile' }))

        expect(
            await screen.findByRole('heading', { name: 'Thanks, we got it' })
        ).toBeTruthy()
        expect(submitted().map(request => request.body)).toEqual([
            {
                discord: 'faker#0001',
                ghostName: 'Hide on bush#KR1',
                note: 'T1 mid',
                role: 'MIDDLE',
                rosterName: 'Faker',
                socialLinks: 'https://x.com/faker',
            },
        ])
        expect(
            screen
                .getByRole('link', { name: 'Back to ghosts' })
                .getAttribute('href')
        ).toBe('/ghosts')
    })

    test('leaves an unpicked role out, since the API only accepts a known role', async () => {
        api = mockApi({ 'POST /profile-requests': { id: 1, success: true } })
        renderRoute(<CreateProfilePage />, { path: '/create-profile' })

        type('Player Name', 'Faker')
        fireEvent.click(screen.getByRole('button', { name: 'Submit Profile' }))

        await screen.findByRole('heading', { name: 'Thanks, we got it' })
        expect(submitted()[0]?.body).not.toHaveProperty('role')
    })

    test('shows the reason the API gave when it refuses, and keeps the form filled in', async () => {
        api = mockApi({
            'POST /profile-requests': () =>
                Response.json(
                    { error: 'Too many requests, try again later' },
                    { status: 429 }
                ),
        })
        renderRoute(<CreateProfilePage />, { path: '/create-profile' })

        type('Player Name', 'Faker')
        fireEvent.click(screen.getByRole('button', { name: 'Submit Profile' }))

        expect((await screen.findByRole('alert')).textContent).toBe(
            'Too many requests, try again later'
        )
        await waitFor(() =>
            expect(
                screen.getByLabelText<HTMLInputElement>('Player Name').value
            ).toBe('Faker')
        )
        expect(
            screen.queryByRole('heading', { name: 'Thanks, we got it' })
        ).toBeNull()
    })
})
