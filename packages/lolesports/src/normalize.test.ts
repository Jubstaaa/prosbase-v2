import { describe, expect, test } from 'bun:test'

import type { RawScheduleResponse } from './raw-schemas.ts'

import completedDetails from './fixtures/get-event-details-completed.json'
import unstartedDetails from './fixtures/get-event-details-unstarted.json'
import live from './fixtures/get-live.json'
import schedule from './fixtures/get-schedule.json'
import leagueStandings from './fixtures/get-standings-league.json'
import worldsStandings from './fixtures/get-standings.json'
import tournaments from './fixtures/get-tournaments-for-league.json'
import {
    buildSchedule,
    normalizeMatch,
    normalizeMedia,
    normalizeStandings,
    normalizeTournaments,
} from './normalize.ts'

describe('buildSchedule', () => {
    const board = buildSchedule(
        [schedule, live],
        new Date('2026-10-11T12:00:00Z')
    )

    test('splits tracked matches by state', () => {
        expect(board.recent.length).toBe(4)
        expect(board.upcoming.length).toBe(4)
        expect(board.live.every(event => event.state === 'inProgress')).toBe(
            true
        )
    })

    test('orders upcoming soonest first and results newest first', () => {
        const upcoming = board.upcoming.map(event => event.startTime)
        const recent = board.recent.map(event => event.startTime)
        expect(upcoming).toEqual([...upcoming].sort())
        expect(recent).toEqual([...recent].sort().reverse())
    })

    test('keeps series score, record and https logos', () => {
        const quarterfinal = board.recent.find(
            event => event.matchId === '113475871523985211'
        )!
        expect(quarterfinal.bestOf).toBe(5)
        expect(quarterfinal.teams[0]).toMatchObject({
            code: 'T1',
            gameWins: 3,
            outcome: 'win',
            record: { losses: 0, wins: 3 },
        })
        expect(quarterfinal.teams[0]!.image).toStartWith('https://')
    })

    test('getLive overrides a stale schedule entry', () => {
        const staleId = live.data.schedule.events.find(
            event => event.type === 'match'
        )!.match.id
        const stale: RawScheduleResponse = {
            data: {
                schedule: {
                    events: [
                        {
                            ...live.data.schedule.events.find(
                                event => event.type === 'match'
                            )!,
                            state: 'unstarted',
                        },
                    ],
                },
            },
        }
        const merged = buildSchedule([stale, live])
        expect(
            [...merged.live, ...merged.upcoming]
                .filter(event => event.matchId === staleId)
                .map(event => event.state)
        ).toEqual(['inProgress'])
    })

    test('lists the leagues present, in display order', () => {
        expect(board.leagues.map(league => league.slug)[0]).toBe('worlds')
        expect(new Set(board.leagues.map(league => league.slug)).size).toBe(
            board.leagues.length
        )
    })

    test('drops untracked leagues and non-match events', () => {
        const merged = buildSchedule([
            {
                data: {
                    schedule: {
                        events: [
                            {
                                league: { slug: 'worlds' },
                                startTime: '2026-10-11T10:00:00Z',
                                type: 'show',
                            },
                            {
                                league: { slug: 'some_cup' },
                                match: { id: '1', teams: [] },
                                startTime: '2026-10-11T10:00:00Z',
                                state: 'unstarted',
                                type: 'match',
                            },
                        ],
                    },
                },
            },
        ])
        expect(merged.upcoming).toEqual([])
    })
})

describe('normalizeMatch', () => {
    test('maps games, sides and vods of a finished series', () => {
        const match = normalizeMatch(completedDetails, null)!
        expect(match.state).toBe('completed')
        expect(match.bestOf).toBe(5)
        expect(match.games.map(game => game.number)).toEqual([1, 2, 3, 4, 5])
        expect(match.games[0]!.blueTeamId).toBe('98767991853197861')
        expect(match.games[0]!.vods.length).toBeGreaterThan(0)
        expect(match.tournamentId).toBe('113475452383887518')
    })

    test('a series nobody has won yet is not completed', () => {
        const match = normalizeMatch(unstartedDetails, null)!
        expect(match.state).toBe('unstarted')
        expect(match.games.every(game => game.state === 'unstarted')).toBe(true)
    })

    test('schedule outcomes follow the team, not the list position', () => {
        const scheduled = buildSchedule([schedule]).recent[0]!
        const reversed = {
            ...scheduled,
            matchId: '113475871524050783',
            teams: [...scheduled.teams].reverse(),
        }
        const match = normalizeMatch(completedDetails, reversed)!
        for (const team of match.teams) {
            const source = reversed.teams.find(
                candidate => candidate.code === team.code
            )
            expect(team.outcome).toBe(source?.outcome ?? null)
        }
    })

    test('the schedule entry supplies state, start time and records', () => {
        const scheduled = buildSchedule([schedule]).recent[0]!
        const match = normalizeMatch(completedDetails, {
            ...scheduled,
            matchId: '113475871524050783',
        })!
        expect(match.startTime).toBe(scheduled.startTime)
        expect(match.teams[0]!.outcome).toBe(scheduled.teams[0]!.outcome)
    })
})

describe('normalizeMedia', () => {
    test('keeps every language, one link per provider and language', () => {
        const media = normalizeMedia(
            [
                { locale: 'ko-KR', parameter: 'a', provider: 'youtube' },
                { locale: 'en-US', parameter: 'riotgames', provider: 'twitch' },
                {
                    locale: 'en-GB',
                    parameter: 'riotgames2',
                    provider: 'twitch',
                },
                { locale: 'tr-TR', parameter: 'b', provider: 'youtube' },
                { locale: 'es-MX', parameter: 'c', provider: 'youtube' },
                { locale: 'de-DE', parameter: 'd', provider: 'youtube' },
            ],
            'live'
        )
        expect(media.map(item => item.url)).toEqual([
            'https://www.youtube.com/watch?v=a',
            'https://www.twitch.tv/riotgames',
            'https://www.youtube.com/watch?v=b',
            'https://www.youtube.com/watch?v=c',
            'https://www.youtube.com/watch?v=d',
        ])
        expect(media[2]).toMatchObject({
            label: 'YouTube',
            language: 'tr',
            languageName: 'Turkish',
        })
    })

    test('twitch vods link to the video, not the channel', () => {
        expect(
            normalizeMedia(
                [
                    {
                        locale: 'en-US',
                        parameter: '2613709438',
                        provider: 'twitch',
                    },
                ],
                'vod'
            )[0]!.url
        ).toBe('https://www.twitch.tv/videos/2613709438')
    })
})

describe('normalizeStandings', () => {
    test('league stages carry ranked tables', () => {
        const standings = normalizeStandings(leagueStandings, 'x')
        const legend = standings.stages[0]!.sections[0]!
        expect(legend.name).toBe('Legend Group')
        expect(legend.rankings[0]).toMatchObject({
            ordinal: 1,
            record: { losses: 3, wins: 5 },
            team: { code: 'GEN' },
        })
    })

    test('knockout stages carry bracket matches and no table', () => {
        const standings = normalizeStandings(worldsStandings, 'x')
        const knockouts = standings.stages.find(
            stage => stage.slug === 'knockouts'
        )!
        expect(knockouts.sections[0]!.rankings).toEqual([])
        expect(
            knockouts.sections[0]!.matches[0]!.teams.map(team => team.code)
        ).toEqual(['T1', 'AL'])
    })
})

describe('normalizeTournaments', () => {
    test('labels tournaments and orders newest first', () => {
        const result = normalizeTournaments(tournaments, 'worlds')!
        expect(result.prosbaseSlugs).toEqual(['wcs'])
        expect(result.tournaments[0]!.label).toMatch(/^Worlds \d{4}$/)
        const starts = result.tournaments.map(
            tournament => tournament.startDate
        )
        expect(starts).toEqual([...starts].sort().reverse())
    })

    test('ignores leagues that are not tracked', () => {
        expect(normalizeTournaments(tournaments, 'some_cup')).toBeNull()
    })
})
