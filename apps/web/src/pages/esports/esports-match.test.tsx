import type {
    EsportsEventTeam,
    EsportsGame,
    EsportsGameEvent,
    EsportsMatch,
    EsportsMedia,
    EsportsPlayerLine,
    EsportsSide,
} from '@prosbase/shared/esports'

import {
    act,
    cleanup,
    fireEvent,
    screen,
    waitFor,
} from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { mockApi, renderRoute } from '@/test/render.tsx'

import { EsportsMatchPage } from './esports-match.tsx'

const PREFS_KEY = 'prosbase:esports-prefs'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

function game(
    id: string,
    number: number,
    state: EsportsGame['state'],
    overrides: Partial<EsportsGame> = {}
): EsportsGame {
    return {
        blueTeamId: 'T1',
        id,
        number,
        redTeamId: 'GEN',
        snapshot: null,
        state,
        vods: [],
        ...overrides,
    }
}

function player(
    participantId: number,
    name: string,
    champion: string
): EsportsPlayerLine {
    return {
        assists: 9,
        champion,
        cs: 312,
        damageShare: 0.31,
        deaths: 1,
        esportsPlayerId: null,
        gold: 15400,
        hp: 1200,
        items: [3157],
        killParticipation: 0.64,
        kills: 7,
        level: 18,
        maxHp: 2400,
        name,
        participantId,
        photo: null,
        prosbaseSlug: name === 'Faker' ? 'faker' : null,
        role: 'mid',
        summonerName: name,
        wardsPlaced: 12,
    }
}

function side(
    teamId: string,
    players: EsportsPlayerLine[],
    kills: number
): EsportsSide {
    return {
        barons: 1,
        dragons: ['infernal'],
        gold: 60000,
        inhibitors: 1,
        kills,
        players,
        teamId,
        towers: 9,
    }
}

function team(
    id: string,
    gameWins: number,
    outcome: EsportsEventTeam['outcome'] = null
): EsportsEventTeam {
    return {
        code: id,
        gameWins,
        id,
        image: null,
        name: `${id} Esports`,
        outcome,
        prosbaseSlug: id.toLowerCase(),
        record: null,
    }
}

const SNAPSHOT = {
    blue: side('T1', [player(1, 'Faker', 'Ahri')], 21),
    frameState: 'finished' as const,
    frameTime: '2026-11-20T11:00:00Z',
    hasStats: true,
    patch: '16.22.1',
    red: side('GEN', [player(6, 'Chovy', 'Azir')], 9),
}

const VOD: EsportsMedia = {
    label: 'YouTube',
    language: 'en',
    languageName: 'English',
    locale: 'en-US',
    provider: 'youtube',
    url: 'https://youtu.be/game2',
}

function match(overrides: Partial<EsportsMatch> = {}): EsportsMatch {
    return {
        bestOf: 3,
        blockName: 'Finals',
        games: [
            game('g1', 1, 'completed'),
            game('g2', 2, 'completed', { snapshot: SNAPSHOT, vods: [VOD] }),
            game('g3', 3, 'unstarted'),
        ],
        league: { image: null, name: 'Worlds', slug: 'worlds' },
        matchId: 'm1',
        startTime: '2026-11-20T10:00:00Z',
        state: 'completed',
        streams: [],
        teams: [team('T1', 2, 'win'), team('GEN', 0, 'loss')],
        tournamentId: 't1',
        updatedAt: '2026-11-20T12:00:00Z',
        ...overrides,
    }
}

function renderMatch() {
    const view = renderRoute(<EsportsMatchPage />, {
        path: '/esports/match/:matchId',
        url: '/esports/match/m1',
    })
    act(() => {
        localStorage.removeItem(PREFS_KEY)
        window.dispatchEvent(new StorageEvent('storage', { key: PREFS_KEY }))
    })
    return view
}

function serve(answer: unknown) {
    const api = mockApi({
        '/api/versions.json': ['16.22.1'],
        '/esports/games/g2/timeline': [],
        '/esports/matches/m1': answer,
    })
    restoreFetch = api.restore
    return api
}

describe('EsportsMatchPage', () => {
    test('a finished series opens on its last game with stats, with the final score and the replay', async () => {
        serve(match())

        renderMatch()

        expect(await screen.findByText('Faker')).toBeDefined()
        expect(screen.getByText('Final')).toBeDefined()
        expect(
            screen
                .getByRole('button', { name: 'Game 2' })
                .getAttribute('aria-pressed')
        ).toBe('true')
        expect(
            screen.getByRole<HTMLButtonElement>('button', { name: 'Game 3' })
                .disabled
        ).toBe(true)
        expect(
            screen.getByRole('link', { name: 'Faker' }).getAttribute('href')
        ).toBe('/player/faker')
        expect(screen.getByText('Chovy')).toBeDefined()
        expect(screen.getByText('Patch 16.22')).toBeDefined()
        expect(
            screen.getByRole('link', { name: 'YouTube' }).getAttribute('href')
        ).toBe('https://youtu.be/game2')
        expect(screen.queryByText('Watch')).toBeNull()
    })

    test('a game without stats says so', async () => {
        serve(match())
        renderMatch()
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'Game 1' }))

        expect(
            screen.getByText('No stats were recorded for this game')
        ).toBeDefined()
        expect(screen.queryByText('Faker')).toBeNull()
    })

    test('hiding scores hides the series score and goes back to Game 1', async () => {
        serve(match())
        renderMatch()
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'Hide scores' }))

        expect(screen.getByText('VS')).toBeDefined()
        expect(
            screen
                .getByRole('button', { name: 'Game 1' })
                .getAttribute('aria-pressed')
        ).toBe('true')
    })

    test('an upcoming match shows where to watch and waits for lineups', async () => {
        serve(
            match({
                games: [game('g1', 1, 'unstarted')],
                state: 'unstarted',
                streams: [
                    { ...VOD, label: 'Twitch', url: 'https://twitch.tv/lck' },
                ],
                teams: [team('T1', 0), team('GEN', 0)],
            })
        )

        renderMatch()

        expect(await screen.findByText('Watch')).toBeDefined()
        expect(
            screen.getByRole('link', { name: 'Twitch' }).getAttribute('href')
        ).toBe('https://twitch.tv/lck')
        expect(screen.getByText('VS')).toBeDefined()
        expect(
            screen.getByText(
                'Lineups and live stats appear once this game starts'
            )
        ).toBeDefined()
        expect(screen.queryByRole('button', { name: 'Game 1' })).toBeNull()
        expect(
            screen.queryByRole('button', { name: /match sounds/ })
        ).toBeNull()
    })

    test('a live game announces the biggest new event after a refresh', async () => {
        const firstBlood: EsportsGameEvent = {
            gameSeconds: 300,
            id: 1,
            isFirstBlood: true,
            killers: [{ champion: 'Ahri', name: 'Faker' }],
            side: 'blue',
            type: 'kill',
            victims: [{ champion: 'Azir', name: 'Chovy' }],
        }
        const baron: EsportsGameEvent = {
            gameSeconds: 1500,
            id: 3,
            side: 'red',
            type: 'baron',
        }
        const tower: EsportsGameEvent = {
            gameSeconds: 1400,
            id: 2,
            side: 'blue',
            type: 'tower',
        }
        let events = [firstBlood]
        serve(() =>
            match({
                games: [
                    game('g1', 1, 'completed'),
                    game('g2', 2, 'inProgress', {
                        events,
                        snapshot: { ...SNAPSHOT, frameState: 'in_game' },
                    }),
                ],
                state: 'inProgress',
                teams: [team('T1', 1), team('GEN', 0)],
            })
        )
        const { queryClient } = renderMatch()

        await screen.findAllByText('Faker')
        expect(
            screen.getByRole('button', { name: 'Turn match sounds on' })
        ).toBeDefined()

        expect(screen.queryByRole('status')).toBeNull()

        events = [firstBlood, tower, baron]
        await act(async () => {
            await queryClient.refetchQueries({
                queryKey: ['esports', 'match', 'm1'],
            })
        })

        await waitFor(() =>
            expect(document.querySelector('[role="status"]')?.textContent).toBe(
                'GEN slays Baron Nashor'
            )
        )
    })

    test('an unknown match is a 404 page', async () => {
        serve(() => Response.json({ error: 'Not found' }, { status: 404 }))

        renderMatch()

        expect(
            await screen.findByRole('heading', { name: 'Page Not Found' })
        ).toBeDefined()
    })

    test('a server error is reported as a failure, not a missing match, and Try Again asks again', async () => {
        let calls = 0
        serve(() => {
            calls += 1
            return Response.json(
                { error: 'Service unavailable' },
                { status: 503 }
            )
        })

        renderMatch()

        expect((await screen.findByRole('alert')).textContent).toContain(
            'Failed to load'
        )
        expect(screen.queryByText('Match not found')).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
        await waitFor(() => expect(calls).toBe(2))
    })
})
