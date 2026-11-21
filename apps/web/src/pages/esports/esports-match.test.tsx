import { afterEach, describe, expect, test } from 'bun:test'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import type {
    EsportsEventTeam,
    EsportsGame,
    EsportsGameEvent,
    EsportsMatch,
    EsportsMedia,
    EsportsPlayerLine,
    EsportsSide,
} from '@prosbase/shared'

import { mockApi, renderRoute } from '@/test/render.tsx'
import { EsportsMatchPage } from './esports-match.tsx'

const PREFS_KEY = 'prosbase:esports-prefs'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

function team(id: string, gameWins: number, outcome: EsportsEventTeam['outcome'] = null): EsportsEventTeam {
    return { id, name: `${id} Esports`, code: id, image: null, prosbaseSlug: id.toLowerCase(), gameWins, outcome, record: null }
}

function player(participantId: number, name: string, champion: string): EsportsPlayerLine {
    return {
        participantId,
        esportsPlayerId: null,
        summonerName: name,
        name,
        champion,
        role: 'mid',
        level: 18,
        kills: 7,
        deaths: 1,
        assists: 9,
        cs: 312,
        gold: 15400,
        hp: 1200,
        maxHp: 2400,
        items: [3157],
        killParticipation: 0.64,
        damageShare: 0.31,
        wardsPlaced: 12,
        prosbaseSlug: name === 'Faker' ? 'faker' : null,
        photo: null,
    }
}

function side(teamId: string, players: EsportsPlayerLine[], kills: number): EsportsSide {
    return { teamId, gold: 60000, kills, towers: 9, inhibitors: 1, barons: 1, dragons: ['infernal'], players }
}

function game(id: string, number: number, state: EsportsGame['state'], overrides: Partial<EsportsGame> = {}): EsportsGame {
    return { id, number, state, blueTeamId: 'T1', redTeamId: 'GEN', vods: [], snapshot: null, ...overrides }
}

const SNAPSHOT = {
    hasStats: true,
    frameState: 'finished' as const,
    frameTime: '2026-11-20T11:00:00Z',
    patch: '16.22.1',
    blue: side('T1', [player(1, 'Faker', 'Ahri')], 21),
    red: side('GEN', [player(6, 'Chovy', 'Azir')], 9),
}

const VOD: EsportsMedia = {
    provider: 'youtube',
    locale: 'en-US',
    language: 'en',
    languageName: 'English',
    label: 'YouTube',
    url: 'https://youtu.be/game2',
}

function match(overrides: Partial<EsportsMatch> = {}): EsportsMatch {
    return {
        matchId: 'm1',
        state: 'completed',
        startTime: '2026-11-20T10:00:00Z',
        blockName: 'Finals',
        league: { slug: 'worlds', name: 'Worlds', image: null },
        tournamentId: 't1',
        bestOf: 3,
        teams: [team('T1', 2, 'win'), team('GEN', 0, 'loss')],
        games: [game('g1', 1, 'completed'), game('g2', 2, 'completed', { snapshot: SNAPSHOT, vods: [VOD] }), game('g3', 3, 'unstarted')],
        streams: [],
        updatedAt: '2026-11-20T12:00:00Z',
        ...overrides,
    }
}

function serve(answer: unknown) {
    const api = mockApi({ '/esports/matches/m1': answer, '/api/versions.json': ['16.22.1'], '/esports/games/g2/timeline': [] })
    restoreFetch = api.restore
    return api
}

// Preferences are one module-level store that only reloads from storage while a page is
// subscribed, so each test resets them once the page is mounted.
function renderMatch() {
    const view = renderRoute(<EsportsMatchPage />, { path: '/esports/match/:matchId', url: '/esports/match/m1' })
    act(() => {
        localStorage.removeItem(PREFS_KEY)
        window.dispatchEvent(new StorageEvent('storage', { key: PREFS_KEY }))
    })
    return view
}

describe('EsportsMatchPage', () => {
    test('a finished series opens on its last game with stats, with the final score and the replay', async () => {
        serve(match())

        renderMatch()

        expect(await screen.findByText('Faker')).toBeDefined()
        expect(screen.getByText('Final')).toBeDefined()
        expect(screen.getByRole('button', { name: 'Game 2' }).getAttribute('aria-pressed')).toBe('true')
        expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Game 3' }).disabled).toBe(true)
        expect(screen.getByRole('link', { name: 'Faker' }).getAttribute('href')).toBe('/player/faker')
        expect(screen.getByText('Chovy')).toBeDefined()
        expect(screen.getByText('Patch 16.22')).toBeDefined()
        expect(screen.getByRole('link', { name: 'YouTube' }).getAttribute('href')).toBe('https://youtu.be/game2')
        expect(screen.queryByText('Watch')).toBeNull()
    })

    test('a game without stats says so', async () => {
        serve(match())
        renderMatch()
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'Game 1' }))

        expect(screen.getByText('No stats were recorded for this game')).toBeDefined()
        expect(screen.queryByText('Faker')).toBeNull()
    })

    test('hiding scores hides the series score and goes back to Game 1', async () => {
        serve(match())
        renderMatch()
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'Hide scores' }))

        expect(screen.getByText('VS')).toBeDefined()
        expect(screen.getByRole('button', { name: 'Game 1' }).getAttribute('aria-pressed')).toBe('true')
    })

    test('an upcoming match shows where to watch and waits for lineups', async () => {
        serve(
            match({
                state: 'unstarted',
                teams: [team('T1', 0), team('GEN', 0)],
                games: [game('g1', 1, 'unstarted')],
                streams: [{ ...VOD, label: 'Twitch', url: 'https://twitch.tv/lck' }],
            }),
        )

        renderMatch()

        expect(await screen.findByText('Watch')).toBeDefined()
        expect(screen.getByRole('link', { name: 'Twitch' }).getAttribute('href')).toBe('https://twitch.tv/lck')
        expect(screen.getByText('VS')).toBeDefined()
        expect(screen.getByText('Lineups and live stats appear once this game starts')).toBeDefined()
        expect(screen.queryByRole('button', { name: 'Game 1' })).toBeNull()
        expect(screen.queryByRole('button', { name: /match sounds/ })).toBeNull()
    })

    test('a live game announces the biggest new event after a refresh', async () => {
        const firstBlood: EsportsGameEvent = {
            id: 1,
            type: 'kill',
            side: 'blue',
            gameSeconds: 300,
            killers: [{ name: 'Faker', champion: 'Ahri' }],
            victims: [{ name: 'Chovy', champion: 'Azir' }],
            isFirstBlood: true,
        }
        const baron: EsportsGameEvent = { id: 3, type: 'baron', side: 'red', gameSeconds: 1500 }
        const tower: EsportsGameEvent = { id: 2, type: 'tower', side: 'blue', gameSeconds: 1400 }
        let events = [firstBlood]
        serve(() =>
            match({
                state: 'inProgress',
                teams: [team('T1', 1), team('GEN', 0)],
                games: [
                    game('g1', 1, 'completed'),
                    game('g2', 2, 'inProgress', { snapshot: { ...SNAPSHOT, frameState: 'in_game' }, events }),
                ],
            }),
        )
        const { queryClient } = renderMatch()
        // The event log names Faker too.
        await screen.findAllByText('Faker')
        expect(screen.getByRole('button', { name: 'Turn match sounds on' })).toBeDefined()
        // Events already recorded when the page opens are not replayed.
        expect(screen.queryByRole('status')).toBeNull()

        events = [firstBlood, tower, baron]
        await act(async () => {
            await queryClient.refetchQueries({ queryKey: ['esports', 'match', 'm1'] })
        })

        // The event log lists every event; the banner carries only the biggest. A role query walks
        // this whole scoreboard and outlasts findBy's timeout in happy-dom, so look the banner up directly.
        await waitFor(() => expect(document.querySelector('[role="status"]')?.textContent).toBe('GEN slays Baron Nashor'))
    })

    test('an unknown match is a 404 page', async () => {
        serve(() => Response.json({ error: 'Not found' }, { status: 404 }))

        renderMatch()

        expect(await screen.findByRole('heading', { name: 'Page Not Found' })).toBeDefined()
    })

    test('a server error is reported as a failure, not a missing match, and Try Again asks again', async () => {
        let calls = 0
        serve(() => {
            calls += 1
            return Response.json({ error: 'Service unavailable' }, { status: 503 })
        })

        renderMatch()

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
        expect(screen.queryByText('Match not found')).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
        await waitFor(() => expect(calls).toBe(2))
    })
})
