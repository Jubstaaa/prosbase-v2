import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import {
    type ApiRequest,
    failRequestsExcept,
    renderRoute,
    unavailable,
} from '@/test/render.tsx'

import { ProbuildsFeed } from './probuilds-feed.tsx'

function build(matchId: string, rosterName: string) {
    return {
        assists: 7,
        championId: 103,
        deaths: 1,
        gameDurationMinutes: 30,
        gameDurationSeconds: 0,
        gameStartTime: '2026-11-20T10:00:00Z',
        kills: 5,
        matchId,
        matchInfoId: Number(matchId.slice(-1)),
        matchListId: 1,
        playerSlug: rosterName.toLowerCase(),
        region: 'KR',
        rosterName,
        win: true,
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

        expect((await screen.findByRole('alert')).textContent).toContain(
            'Failed to load'
        )
        expect(screen.queryByText('No builds found')).toBeNull()
    })

    test('offers no player picker when the page already fixes the player', async () => {
        restoreFetch = failRequestsExcept({ '/probuilds/patches': ['16.1'] })

        renderRoute(
            <ProbuildsFeed
                baseFilters={{ playerSlug: 'faker' }}
                emptyMessage="No builds found"
            />
        )
        await screen.findByRole('alert')

        expect(screen.queryAllByLabelText('Select Player')).toHaveLength(0)

        cleanup()
        renderRoute(<ProbuildsFeed emptyMessage="No builds found" />)
        await screen.findByRole('alert')
        expect(
            screen.queryAllByLabelText('Select Player').length
        ).toBeGreaterThan(0)
    })

    test('region toggles say whether they are on, not only by colour', async () => {
        restoreFetch = failRequestsExcept({ '/probuilds/patches': ['16.1'] })
        const { queryClient } = renderRoute(
            <ProbuildsFeed emptyMessage="No builds found" />
        )
        await screen.findByRole('alert')

        expect(
            screen.getByRole('button', { name: 'ALL', pressed: true })
        ).toBeTruthy()
        fireEvent.click(
            screen.getByRole('button', { name: 'EUW', pressed: false })
        )
        expect(
            screen.getByRole('button', { name: 'EUW', pressed: true })
        ).toBeTruthy()
        expect(
            screen.getByRole('button', { name: 'ALL', pressed: false })
        ).toBeTruthy()

        await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    })

    test('one role at a time is pressed, and pressing it again clears it', async () => {
        restoreFetch = failRequestsExcept({ '/probuilds/patches': ['16.1'] })
        const { queryClient } = renderRoute(
            <ProbuildsFeed emptyMessage="No builds found" />
        )
        await screen.findByRole('alert')

        expect(screen.getByRole('toolbar', { name: 'Roles' })).toBeTruthy()
        fireEvent.click(
            screen.getByRole('button', { name: 'mid', pressed: false })
        )
        fireEvent.click(
            screen.getByRole('button', { name: 'top', pressed: false })
        )
        expect(
            screen.getByRole('button', { name: 'top', pressed: true })
        ).toBeTruthy()
        expect(
            screen.getByRole('button', { name: 'mid', pressed: false })
        ).toBeTruthy()

        fireEvent.click(
            screen.getByRole('button', { name: 'top', pressed: true })
        )
        expect(
            screen.getByRole('button', { name: 'top', pressed: false })
        ).toBeTruthy()

        await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    })

    test('a failed next page keeps the loaded builds and retries just that page', async () => {
        let failNext = true
        restoreFetch = failRequestsExcept({
            '/probuilds': (request: ApiRequest) => {
                if (!request.query.get('cursor'))
                    return {
                        data: [build('KR_1', 'Faker')],
                        meta: { nextCursor: 'c2' },
                    }
                return failNext
                    ? unavailable()
                    : {
                          data: [build('KR_2', 'Chovy')],
                          meta: { nextCursor: null },
                      }
            },
            '/probuilds/patches': ['16.1'],
        })
        renderRoute(<ProbuildsFeed emptyMessage="No builds found" />)

        fireEvent.click(
            await screen.findByRole('button', { name: 'Load More' })
        )
        expect((await screen.findByRole('alert')).textContent).toContain(
            'Could not load more'
        )
        expect(screen.getAllByText('Faker').length).toBeGreaterThan(0)

        failNext = false
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        expect((await screen.findAllByText('Chovy')).length).toBeGreaterThan(0)
    })
})
