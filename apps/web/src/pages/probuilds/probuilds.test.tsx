import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, screen, waitFor } from '@testing-library/react'

import { mockApi, renderRoute, unavailable } from '@/test/render.tsx'
import { ProbuildsPage } from './probuilds.tsx'

let api = mockApi()
api.restore()

afterEach(() => {
    api.restore()
    cleanup()
})

function renderProbuilds(url: string) {
    return renderRoute(<ProbuildsPage />, { path: url.startsWith('/probuilds/patch/') ? '/probuilds/patch/:patch' : '/probuilds', url })
}

function feedRequests() {
    return api.requests.filter((request) => request.path.endsWith('/probuilds')).map((request) => Object.fromEntries(request.query))
}

const ANSWERS = {
    '/runesReforged.json': unavailable(),
    '/champion.json': unavailable(),
    '/probuilds/patches': ['15.2', '15.1'],
    '/probuilds': { data: [], meta: { nextCursor: null } },
}

describe('ProbuildsPage', () => {
    test('shows the latest builds of the newest patch', async () => {
        api = mockApi(ANSWERS)

        renderProbuilds('/probuilds')

        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Probuilds')
        expect(await screen.findByText('No builds found')).toBeTruthy()
        await waitFor(() => expect(feedRequests().at(-1)?.patch).toBe('15.2'))
    })

    test('a patch page is pinned to that patch', async () => {
        api = mockApi(ANSWERS)

        renderProbuilds('/probuilds/patch/15.1')

        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Patch 15.1 Pro Builds')
        expect(screen.getByText('Builds professional players used on patch 15.1')).toBeTruthy()
        await waitFor(() => expect(feedRequests().length).toBeGreaterThan(0))
        expect(feedRequests().every((query) => query.patch === '15.1')).toBe(true)
    })

    test('filters in the address are applied, so a filtered feed can be shared', async () => {
        api = mockApi(ANSWERS)

        renderProbuilds('/probuilds?role=mid&region=KR&rank=MASTER')

        await waitFor(() => expect(feedRequests().length).toBeGreaterThan(0))
        expect(feedRequests().at(-1)).toMatchObject({ role: 'mid', region: 'KR', rank: 'MASTER' })
    })

    test('a patch that is not shaped like one is a missing page', () => {
        api = mockApi(ANSWERS)

        renderProbuilds('/probuilds/patch/latest')

        expect(screen.getByText('Page Not Found')).toBeTruthy()
        expect(feedRequests()).toEqual([])
    })
})
