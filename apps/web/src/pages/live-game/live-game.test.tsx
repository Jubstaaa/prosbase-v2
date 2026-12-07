import {
    act,
    cleanup,
    fireEvent,
    screen,
    waitFor,
} from '@testing-library/react'
import { afterEach, describe, expect, jest, test } from 'bun:test'
import { useLocation } from 'react-router'

import { mockApi, renderRoute, unavailable } from '@/test/render.tsx'

import { LiveGamePage } from './live-game.tsx'

const DDRAGON_DOWN = {
    '/champion.json': unavailable(),
    '/runesReforged.json': unavailable(),
}

let api = mockApi()
api.restore()

afterEach(() => {
    jest.useRealTimers()
    api.restore()
    cleanup()
})

function participant(
    teamId: number,
    championId: number,
    name: string,
    pro?: { rosterName: string; slug: string }
) {
    return {
        championId,
        perks: { perkIds: [8112], perkSubStyle: 8300 },
        player: pro ? { ...pro, photo: null, role: 'mid' } : null,
        riotId: `${name}#KR1`,
        spell1Id: 4,
        spell2Id: 14,
        summoner: pro
            ? {
                  gameName: name,
                  leaguePoints: 1500,
                  losses: 5,
                  playerId: 1,
                  rank: 'CHALLENGER',
                  tagLine: 'KR1',
                  wins: 10,
              }
            : { gameName: name, tagLine: 'KR1' },
        teamId,
    }
}

const GAME = {
    bannedChampions: [],
    gameLength: 300,
    participants: [
        participant(200, 103, 'Hide on bush', {
            rosterName: 'Faker',
            slug: 'faker',
        }),
        ...[1, 2, 3, 4].map(n => participant(200, n, `Blue ${n}`)),
        ...[5, 6, 7, 8, 9].map(n => participant(100, n, `Red ${n}`)),
    ],
    platformId: 'KR',
}

function Address() {
    const location = useLocation()
    return <output aria-label="address">{location.search}</output>
}

function checks() {
    return api.requests
        .filter(request => request.path.endsWith('/live/check'))
        .map(request => Object.fromEntries(request.query))
}

async function fillForm() {
    fireEvent.change(screen.getByRole('textbox', { name: 'Game Name' }), {
        target: { value: 'Hide on bush' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Tag Line' }), {
        target: { value: 'KR1' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Select region/ }))
    fireEvent.click(await screen.findByRole('option', { name: /^KR/ }))
}

function renderLive(url = '/live') {
    return renderRoute(
        <>
            <LiveGamePage />
            <Address />
        </>,
        { path: '/live', url }
    )
}

describe('LiveGamePage', () => {
    test('cannot be submitted until a region is picked', () => {
        api = mockApi()

        renderLive()

        expect(
            screen
                .getByRole('button', { name: 'Check Live Game' })
                .hasAttribute('disabled')
        ).toBe(true)
    })

    test('a search asks the API for that summoner, then puts it in the address and shows the game', async () => {
        api = mockApi({ ...DDRAGON_DOWN, '/live/check': GAME })
        renderLive()

        await fillForm()
        fireEvent.click(screen.getByRole('button', { name: 'Check Live Game' }))

        expect(await screen.findByText('Ranked Solo/Duo')).toBeTruthy()
        expect(checks()[0]).toEqual({
            gameName: 'Hide on bush',
            region: 'KR',
            tagLine: 'KR1',
        })
        expect(
            new URLSearchParams(
                screen.getByRole('status', { name: 'address' }).textContent
            ).get('game_name')
        ).toBe('Hide on bush')
        expect(
            screen
                .getAllByRole('link', { name: /Faker/ })[0]
                ?.getAttribute('href')
        ).toBe('/player/faker')
    })

    test('a summoner the API cannot find keeps the form and says why', async () => {
        api = mockApi({
            ...DDRAGON_DOWN,
            '/live/check': () =>
                Response.json({ error: 'Summoner not found' }, { status: 404 }),
        })
        renderLive()

        await fillForm()
        fireEvent.click(screen.getByRole('button', { name: 'Check Live Game' }))

        expect((await screen.findByRole('alert')).textContent).toBe(
            'Summoner not found'
        )
        expect(
            screen.getByRole('button', { name: 'Check Live Game' })
        ).toBeTruthy()
        expect(
            screen.getByRole('status', { name: 'address' }).textContent
        ).toBe('')
    })

    test('a shared link shows the game straight away, with the region and the running clock', async () => {
        api = mockApi({ ...DDRAGON_DOWN, '/live/check': GAME })

        renderLive('/live?game_name=Hide%20on%20bush&tag_line=KR1&region=KR')

        expect(await screen.findByText('Ranked Solo/Duo')).toBeTruthy()
        expect(screen.getByText('KR')).toBeTruthy()
        expect(checks()).toEqual([
            { gameName: 'Hide on bush', region: 'KR', tagLine: 'KR1' },
        ])
    })

    test('the clock starts two minutes past the game length and ticks every second', async () => {
        api = mockApi({ ...DDRAGON_DOWN, '/live/check': GAME })
        jest.useFakeTimers()

        renderLive('/live?game_name=Hide%20on%20bush&tag_line=KR1&region=KR')
        expect(await screen.findByText('7:00')).toBeTruthy()

        act(() => {
            jest.advanceTimersByTime(2000)
        })

        expect(screen.getByText('7:02')).toBeTruthy()
    })

    test('a game with no length yet shows a stopped clock', async () => {
        api = mockApi({
            ...DDRAGON_DOWN,
            '/live/check': { ...GAME, gameLength: 0 },
        })
        jest.useFakeTimers()

        renderLive('/live?game_name=Hide%20on%20bush&tag_line=KR1&region=KR')
        expect(await screen.findByText('0:00')).toBeTruthy()

        act(() => {
            jest.advanceTimersByTime(3000)
        })

        expect(screen.getByText('0:00')).toBeTruthy()
    })

    test('a refreshed game with a new length restarts the clock from it', async () => {
        let game = GAME
        api = mockApi({ ...DDRAGON_DOWN, '/live/check': () => game })
        jest.useFakeTimers()
        const { queryClient } = renderLive(
            '/live?game_name=Hide%20on%20bush&tag_line=KR1&region=KR'
        )
        expect(await screen.findByText('7:00')).toBeTruthy()
        act(() => {
            jest.advanceTimersByTime(5000)
        })

        game = { ...GAME, gameLength: 600 }
        await act(() => queryClient.refetchQueries({ queryKey: ['live'] }))

        expect(await screen.findByText('12:00')).toBeTruthy()
    })

    test('says so when the summoner is not in a game, in a live region that was there before the answer', async () => {
        api = mockApi({ ...DDRAGON_DOWN, '/live/check': null })

        renderLive('/live?game_name=Hide%20on%20bush&tag_line=KR1&region=KR')

        const region = screen.getByRole('status', { name: '' })
        expect(region.textContent).toBe('')
        await waitFor(() =>
            expect(region.textContent).toBe(
                'Summoner is not currently in a ranked solo game'
            )
        )
        expect(screen.getByRole('status', { name: '' })).toBe(region)
    })

    test('shows the reason when the check fails', async () => {
        api = mockApi({
            ...DDRAGON_DOWN,
            '/live/check': () =>
                Response.json(
                    { error: 'Riot API is unavailable' },
                    { status: 503 }
                ),
        })

        renderLive('/live?game_name=Hide%20on%20bush&tag_line=KR1&region=KR')

        expect((await screen.findByRole('alert')).textContent).toBe(
            'Riot API is unavailable'
        )
    })
})
