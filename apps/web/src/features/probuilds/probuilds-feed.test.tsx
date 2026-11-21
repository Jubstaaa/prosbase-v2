import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

import { failRequestsExcept, renderRoute, unavailable, type ApiRequest } from '@/test/render.tsx'
import { ProbuildsFeed } from './probuilds-feed.tsx'

function build(matchId: string, rosterName: string) {
    return {
        matchId,
        matchListId: 1,
        matchInfoId: Number(matchId.slice(-1)),
        playerSlug: rosterName.toLowerCase(),
        rosterName,
        region: 'KR',
        win: true,
        championId: 103,
        kills: 5,
        deaths: 1,
        assists: 7,
        gameStartTime: '2026-11-20T10:00:00Z',
        gameDurationMinutes: 30,
        gameDurationSeconds: 0,
    }
}

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

describe('ProbuildsFeed', () => {
    test('reports a failed load instead of saying there are no builds', async () => {
        restoreFetch = failRequestsExcept({ '/probuilds/patches': ['16.1'] })

        renderRoute(<ProbuildsFeed emptyMessage="No builds found" />)

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
        expect(screen.queryByText('No builds found')).toBeNull()
    })

    // On a player's profile the feed is that player's builds; a Player picker there would be
    // ignored, so it is not offered.
    test('offers no player picker when the page already fixes the player', async () => {
        restoreFetch = failRequestsExcept({ '/probuilds/patches': ['16.1'] })

        renderRoute(<ProbuildsFeed emptyMessage="No builds found" baseFilters={{ playerSlug: 'faker' }} />)
        await screen.findByRole('alert')

        expect(screen.queryAllByLabelText('Select Player')).toHaveLength(0)
        // Without a fixed player the picker is there, so the check above is not vacuous.
        cleanup()
        renderRoute(<ProbuildsFeed emptyMessage="No builds found" />)
        await screen.findByRole('alert')
        expect(screen.queryAllByLabelText('Select Player').length).toBeGreaterThan(0)
    })

    test('region toggles say whether they are on, not only by colour', async () => {
        restoreFetch = failRequestsExcept({ '/probuilds/patches': ['16.1'] })
        const { queryClient } = renderRoute(<ProbuildsFeed emptyMessage="No builds found" />)
        await screen.findByRole('alert')

        expect(screen.getByRole('button', { name: 'ALL', pressed: true })).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: 'EUW', pressed: false }))
        expect(screen.getByRole('button', { name: 'EUW', pressed: true })).toBeTruthy()
        expect(screen.getByRole('button', { name: 'ALL', pressed: false })).toBeTruthy()
        // Let the request the toggle started land while the test still owns the screen.
        await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    })

    test('one role at a time is pressed, and pressing it again clears it', async () => {
        restoreFetch = failRequestsExcept({ '/probuilds/patches': ['16.1'] })
        const { queryClient } = renderRoute(<ProbuildsFeed emptyMessage="No builds found" />)
        await screen.findByRole('alert')

        expect(screen.getByRole('toolbar', { name: 'Roles' })).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: 'mid', pressed: false }))
        fireEvent.click(screen.getByRole('button', { name: 'top', pressed: false }))
        expect(screen.getByRole('button', { name: 'top', pressed: true })).toBeTruthy()
        expect(screen.getByRole('button', { name: 'mid', pressed: false })).toBeTruthy()

        fireEvent.click(screen.getByRole('button', { name: 'top', pressed: true }))
        expect(screen.getByRole('button', { name: 'top', pressed: false })).toBeTruthy()
        // Let the request the toggle started land while the test still owns the screen.
        await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    })

    test('a failed next page keeps the loaded builds and retries just that page', async () => {
        let failNext = true
        restoreFetch = failRequestsExcept({
            '/probuilds/patches': ['16.1'],
            '/probuilds': (request: ApiRequest) => {
                if (!request.query.get('cursor')) return { data: [build('KR_1', 'Faker')], meta: { nextCursor: 'c2' } }
                return failNext ? unavailable() : { data: [build('KR_2', 'Chovy')], meta: { nextCursor: null } }
            },
        })
        renderRoute(<ProbuildsFeed emptyMessage="No builds found" />)

        fireEvent.click(await screen.findByRole('button', { name: 'Load More' }))
        expect((await screen.findByRole('alert')).textContent).toContain('Could not load more')
        expect(screen.getAllByText('Faker').length).toBeGreaterThan(0)

        failNext = false
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        expect((await screen.findAllByText('Chovy')).length).toBeGreaterThan(0)
    })
})
