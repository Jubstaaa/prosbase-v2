import type { Database } from '@prosbase/db'

import {
    leagues,
    playerNationalities,
    players,
    playerSocialLinks,
    teams,
    teamSocialLinks,
} from '@prosbase/db'
import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { z } from 'zod'

import type { CargoQuery } from '../cargo.ts'
import type { EsportsSyncDeps } from './sync-deps.ts'

import { createLogger } from '../../runtime/logger.ts'
import { runLeagueSync } from './leagues.ts'
import { playerRecords, playerRow, runPlayerSync } from './players.ts'
import { runTeamSync } from './teams.ts'

type Row = Record<string, unknown>

afterEach(() => mock.restore())

function fakeDb(
    rejects: (table: unknown, row: Row) => boolean = () => false,
    stored = new Map<unknown, Row[]>()
) {
    const statements: { rows: Row[]; table: unknown }[] = []
    const run = (table: unknown, rows: Row[]) => () => {
        if (rows.some(row => rejects(table, row)))
            return Promise.reject(new Error('violates unique constraint'))
        statements.push({ rows, table })
        return Promise.resolve()
    }
    const db = {
        insert: (table: unknown) => ({
            values: (rows: Row[]) => ({
                onConflictDoNothing: run(table, rows),
                onConflictDoUpdate: run(table, rows),
            }),
        }),
        select: () => ({
            from: (table: unknown) => Promise.resolve(stored.get(table) ?? []),
        }),
    }
    const rowsOf = (table: unknown) =>
        statements
            .filter(statement => statement.table === table)
            .flatMap(statement => statement.rows)
    const statementsFor = (table: unknown) =>
        statements.filter(statement => statement.table === table).length
    return { db: db as unknown as Database, rowsOf, statementsFor }
}

function syncDeps(
    db: Database,
    rowsByTable: Record<string, Row[]>
): Partial<EsportsSyncDeps> {
    const cargoExportAll = <T>(query: CargoQuery, row: z.ZodType<T>) =>
        Promise.resolve(z.array(row).parse(rowsByTable[query.tables] ?? []))
    return {
        cargoExportAll,
        db,
        wikiFetch: () => Promise.resolve(Response.json({})),
    }
}

describe('runLeagueSync', () => {
    test('writes every league in one statement, the last Cargo row winning a repeated name', async () => {
        const { db, rowsOf, statementsFor } = fakeDb()
        await runLeagueSync(
            syncDeps(db, {
                Leagues: [
                    {
                        'IsOfficial': 'Yes',
                        'League': 'LCK',
                        'League Short': 'LCK',
                        'Level': 'Primary',
                        'Region': 'Korea',
                    },
                    {
                        'IsOfficial': 'Yes',
                        'League': 'LEC',
                        'League Short': 'LEC',
                        'Level': 'Primary',
                        'Region': 'Europe',
                    },
                    {
                        'IsOfficial': 'Yes',
                        'League': 'LCK',
                        'League Short': 'LCK',
                        'Level': 'Secondary',
                        'Region': 'Korea',
                    },
                ],
            })
        )

        expect(statementsFor(leagues)).toBe(1)
        expect(rowsOf(leagues).map(row => [row.name, row.level])).toEqual([
            ['LCK', 'Secondary'],
            ['LEC', 'Primary'],
        ])
    })

    test('stores IsOfficial as true only for "Yes", "1" or true', async () => {
        const { db, rowsOf } = fakeDb()
        await runLeagueSync(
            syncDeps(db, {
                Leagues: [
                    { IsOfficial: 'Yes', League: 'Yes' },
                    { IsOfficial: 'No', League: 'No' },
                    { IsOfficial: '1', League: 'One' },
                    { IsOfficial: '0', League: 'Zero' },
                    { IsOfficial: 1, League: 'NumericOne' },
                    { IsOfficial: 0, League: 'NumericZero' },
                    { IsOfficial: true, League: 'True' },
                    { IsOfficial: '', League: 'Empty' },
                    { IsOfficial: null, League: 'Null' },
                    { League: 'Missing' },
                ],
            })
        )

        expect(
            Object.fromEntries(
                rowsOf(leagues).map(row => [row.name, row.isOfficial])
            )
        ).toEqual({
            Empty: false,
            Missing: false,
            No: false,
            Null: false,
            NumericOne: true,
            NumericZero: false,
            One: true,
            True: true,
            Yes: true,
            Zero: false,
        })
    })
})

describe('runTeamSync', () => {
    const cargoTeams = [
        {
            _pageID: 1,
            IsDisbanded: 0,
            Name: 'T1',
            OverviewPage: 'T1',
            Twitter: 'T1LoL',
        },
        {
            _pageID: 2,
            IsDisbanded: 1,
            Name: 'Gen.G',
            OverviewPage: 'Gen.G',
            Twitter: 'GenG',
        },
    ]

    test('upserts the teams and their links in one statement each', async () => {
        const { db, rowsOf, statementsFor } = fakeDb()
        await runTeamSync(syncDeps(db, { Teams: cargoTeams }))

        expect(statementsFor(teams)).toBe(1)
        expect(
            rowsOf(teams).map(row => [row.id, row.slug, row.isDisbanded])
        ).toEqual([
            [1, 't1', false],
            [2, 'gen-g', true],
        ])
        expect(statementsFor(teamSocialLinks)).toBe(1)
        expect(
            rowsOf(teamSocialLinks).map(row => [row.teamId, row.platform])
        ).toEqual([
            [1, 'TWITTER'],
            [1, 'LEAGUEPEDIA'],
            [2, 'TWITTER'],
            [2, 'LEAGUEPEDIA'],
        ])
    })

    test('a team the database refuses keeps the others and writes no links of its own', async () => {
        const { db, rowsOf } = fakeDb(
            (table, row) => table === teams && row.id === 2
        )
        await runTeamSync(syncDeps(db, { Teams: cargoTeams }))

        expect(rowsOf(teams).map(row => row.id)).toEqual([1])
        expect(rowsOf(teamSocialLinks).map(row => row.teamId)).toEqual([1, 1])
    })

    test('reports its progress at info level while it resolves logos', async () => {
        const infoLog = spyOn(
            createLogger('esports-sync-teams'),
            'info'
        ).mockImplementation(() => {})
        const manyTeams = Array.from({ length: 600 }, (_, index) => ({
            _pageID: index + 1,
            Image: `Team${index + 1}.png`,
            Name: `Team ${index + 1}`,
        }))
        const { db } = fakeDb()

        const firstBatch = manyTeams.slice(0, 50).map(
            (team, index) =>
                [
                    index,
                    {
                        imageinfo: [{ url: `https://img/${team.Image}` }],
                        title: `File:${team.Image}`,
                    },
                ] as const
        )
        let lookups = 0
        const wikiFetch = () =>
            Promise.resolve(
                Response.json(
                    lookups++ === 0
                        ? { query: { pages: Object.fromEntries(firstBatch) } }
                        : {}
                )
            )

        let messages: unknown[]
        try {
            await runTeamSync({
                ...syncDeps(db, { Teams: manyTeams }),
                wikiFetch,
            })
            messages = infoLog.mock.calls.map(call => call.at(-1))
        } finally {
            infoLog.mockRestore()
        }

        expect(messages).toEqual([
            'Fetching teams from Leaguepedia',
            '600 teams fetched, resolving 600 logo URLs',
            'Looked up 500 of 600 logo files, 50 resolved so far',
            'Resolved 50 of 600 logo URLs',
            '600 teams synced',
        ])
    })

    test('keeps the slug a stored team already has when a new team shares its name', async () => {
        const { db, rowsOf } = fakeDb(
            undefined,
            new Map([[teams, [{ id: 8, slug: 'gen-g' }]]])
        )
        await runTeamSync(
            syncDeps(db, {
                Teams: [
                    { _pageID: 3, Name: 'Gen.G', OverviewPage: 'Gen.G' },
                    { _pageID: 8, Name: 'Gen.G', OverviewPage: 'Gen.G' },
                ],
            })
        )

        expect(rowsOf(teams).map(row => [row.id, row.slug])).toEqual([
            [3, 'gen-g-1'],
            [8, 'gen-g'],
        ])
    })
})

describe('runPlayerSync', () => {
    const cargoPlayers = [
        {
            _pageID: 10,
            _pageName: 'Faker',
            Country: 'South Korea',
            ID: 'Faker',
            OverviewPage: 'Faker',
            Player: 'Faker',
            Role: 'Mid',
        },
        {
            _pageID: 11,
            _pageName: 'Chovy',
            Country: 'South Korea',
            ID: 'Chovy',
            OverviewPage: 'Chovy',
            Player: 'Chovy',
            Role: 'Mid',
        },
    ]

    test('writes nationalities and links only for the players that were saved', async () => {
        const { db, rowsOf, statementsFor } = fakeDb(
            (table, row) => table === players && row.id === 11
        )
        await runPlayerSync(syncDeps(db, { Players: cargoPlayers }))

        expect(
            rowsOf(players).map(row => [row.id, row.role, row.source])
        ).toEqual([[10, 'MID', 'fandom']])
        expect(statementsFor(playerNationalities)).toBe(1)
        expect(rowsOf(playerNationalities)).toEqual([
            { countryCode: 'KR', playerId: 10 },
        ])
        expect(
            rowsOf(playerSocialLinks).map(row => [row.playerId, row.platform])
        ).toEqual([[10, 'LEAGUEPEDIA']])
    })

    test('names the nationalities it could not map instead of dropping them silently', async () => {
        const warnLog = spyOn(
            createLogger('esports-sync-players'),
            'warn'
        ).mockImplementation(() => undefined)
        const { db, rowsOf } = fakeDb()

        await runPlayerSync(
            syncDeps(db, {
                Players: [{ ...cargoPlayers[0], Nationality: ['Atlantis'] }],
            })
        )

        const calls = warnLog.mock.calls as unknown as [
            Record<string, unknown>,
            string,
        ][]
        expect(rowsOf(playerNationalities)).toEqual([
            { countryCode: 'KR', playerId: 10 },
        ])
        const unmapped = calls.find(([fields]) => 'unmappedCountries' in fields)
        expect(unmapped?.[0]).toEqual({ unmappedCountries: 1 })
        expect(unmapped?.[1]).toContain('Atlantis (1)')
    })
})

describe('playerRecords', () => {
    const context = {
        handleCounts: new Map(),
        photoMap: new Map(),
        slugById: new Map<number, string>(),
        teamIdLookup: new Map([['T1', 7]]),
    }

    test('collects the rows of every player with the team names and countries it could not resolve', () => {
        const records = playerRecords(
            [
                {
                    _pageID: 10,
                    Country: 'South Korea',
                    ID: 'Faker',
                    Stream: 'twitch.tv/faker',
                    Team: 'T1',
                },
                {
                    _pageID: 11,
                    ID: 'Rookie',
                    Nationality: ['Atlantis', 'China'],
                    Team: 'Unknown Squad',
                },
                { _pageID: 0, ID: 'No page' },
            ].map(row => playerRow.parse(row)),
            context
        )

        expect(
            [...records.players.values()].map(row => [
                row.id,
                row.teamId,
                row.slug,
            ])
        ).toEqual([
            [10, 7, 'faker'],
            [11, null, 'rookie'],
        ])
        expect([...records.nationalities.values()]).toEqual([
            { countryCode: 'KR', playerId: 10 },
            { countryCode: 'CN', playerId: 11 },
        ])
        expect(records.socialLinks.get('10:TWITCH')).toEqual({
            link: 'twitch.tv/faker',
            platform: 'TWITCH',
            playerId: 10,
        })
        expect(records.unresolvedTeams).toEqual(new Map([['Unknown Squad', 1]]))
        expect(records.unmappedCountries).toEqual(new Map([['Atlantis', 1]]))
        expect(records.withoutPageId).toBe(1)
    })

    test('names the player whose row could not be built and carries on with the others', () => {
        const errorLog = spyOn(
            createLogger('esports-sync-players'),
            'error'
        ).mockImplementation(() => undefined)
        const brokenCounts = {
            get: (handle: string) => {
                if (handle === 'broken') throw new Error('boom')
                return undefined
            },
        } as unknown as Map<string, number>

        const records = playerRecords(
            [
                { _pageID: 12, ID: 'Broken', Player: 'broken' },
                { _pageID: 13, ID: 'Fine' },
            ].map(row => playerRow.parse(row)),
            { ...context, handleCounts: brokenCounts }
        )

        expect([...records.players.keys()]).toEqual([13])
        expect(records.failed).toEqual([12])
        expect(errorLog.mock.calls.map(([fields]) => fields)).toContainEqual(
            expect.objectContaining({ wikiId: 12 })
        )
    })
})
