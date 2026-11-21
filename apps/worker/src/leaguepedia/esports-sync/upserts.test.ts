import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { leagues, playerNationalities, players, playerSocialLinks, teams, teamSocialLinks } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { z } from 'zod'
import type { CargoQuery } from '../cargo.ts'
import { createLogger } from '../../runtime/logger.ts'
import { runLeagueSync } from './leagues.ts'
import { playerRecords, playerRow, runPlayerSync } from './players.ts'
import type { EsportsSyncDeps } from './sync-deps.ts'
import { runTeamSync } from './teams.ts'

type Row = Record<string, unknown>

afterEach(() => mock.restore())

// Records every insert statement; `rejects` makes the database refuse any statement that
// carries a matching row, the way a unique or foreign key violation would. `stored` is what
// a select from each table returns.
function fakeDb(rejects: (table: unknown, row: Row) => boolean = () => false, stored = new Map<unknown, Row[]>()) {
    const statements: { table: unknown; rows: Row[] }[] = []
    const run = (table: unknown, rows: Row[]) => () => {
        if (rows.some((row) => rejects(table, row))) return Promise.reject(new Error('violates unique constraint'))
        statements.push({ table, rows })
        return Promise.resolve()
    }
    const db = {
        insert: (table: unknown) => ({
            values: (rows: Row[]) => ({ onConflictDoUpdate: run(table, rows), onConflictDoNothing: run(table, rows) }),
        }),
        select: () => ({ from: (table: unknown) => Promise.resolve(stored.get(table) ?? []) }),
    }
    const rowsOf = (table: unknown) => statements.filter((statement) => statement.table === table).flatMap((statement) => statement.rows)
    const statementsFor = (table: unknown) => statements.filter((statement) => statement.table === table).length
    return { db: db as unknown as Database, rowsOf, statementsFor }
}

function syncDeps(db: Database, rowsByTable: Record<string, Row[]>): Partial<EsportsSyncDeps> {
    const cargoExportAll = <T>(query: CargoQuery, row: z.ZodType<T>) => Promise.resolve(z.array(row).parse(rowsByTable[query.tables] ?? []))
    return { db, cargoExportAll, wikiFetch: () => Promise.resolve(Response.json({})) }
}

describe('runLeagueSync', () => {
    test('writes every league in one statement, the last Cargo row winning a repeated name', async () => {
        const { db, rowsOf, statementsFor } = fakeDb()
        await runLeagueSync(
            syncDeps(db, {
                Leagues: [
                    { League: 'LCK', 'League Short': 'LCK', Region: 'Korea', Level: 'Primary', IsOfficial: 'Yes' },
                    { League: 'LEC', 'League Short': 'LEC', Region: 'Europe', Level: 'Primary', IsOfficial: 'Yes' },
                    { League: 'LCK', 'League Short': 'LCK', Region: 'Korea', Level: 'Secondary', IsOfficial: 'Yes' },
                ],
            }),
        )

        expect(statementsFor(leagues)).toBe(1)
        expect(rowsOf(leagues).map((row) => [row.name, row.level])).toEqual([
            ['LCK', 'Secondary'],
            ['LEC', 'Primary'],
        ])
    })

    // "No" is a truthy string, so plain truthiness would mark every league official.
    test('stores IsOfficial as true only for "Yes", "1" or true', async () => {
        const { db, rowsOf } = fakeDb()
        await runLeagueSync(
            syncDeps(db, {
                Leagues: [
                    { League: 'Yes', IsOfficial: 'Yes' },
                    { League: 'No', IsOfficial: 'No' },
                    { League: 'One', IsOfficial: '1' },
                    { League: 'Zero', IsOfficial: '0' },
                    { League: 'NumericOne', IsOfficial: 1 },
                    { League: 'NumericZero', IsOfficial: 0 },
                    { League: 'True', IsOfficial: true },
                    { League: 'Empty', IsOfficial: '' },
                    { League: 'Null', IsOfficial: null },
                    { League: 'Missing' },
                ],
            }),
        )

        expect(Object.fromEntries(rowsOf(leagues).map((row) => [row.name, row.isOfficial]))).toEqual({
            Yes: true,
            No: false,
            One: true,
            Zero: false,
            NumericOne: true,
            NumericZero: false,
            True: true,
            Empty: false,
            Null: false,
            Missing: false,
        })
    })
})

describe('runTeamSync', () => {
    const cargoTeams = [
        { _pageID: 1, OverviewPage: 'T1', Name: 'T1', Twitter: 'T1LoL', IsDisbanded: 0 },
        { _pageID: 2, OverviewPage: 'Gen.G', Name: 'Gen.G', Twitter: 'GenG', IsDisbanded: 1 },
    ]

    test('upserts the teams and their links in one statement each', async () => {
        const { db, rowsOf, statementsFor } = fakeDb()
        await runTeamSync(syncDeps(db, { Teams: cargoTeams }))

        expect(statementsFor(teams)).toBe(1)
        expect(rowsOf(teams).map((row) => [row.id, row.slug, row.isDisbanded])).toEqual([
            [1, 't1', false],
            [2, 'gen-g', true],
        ])
        expect(statementsFor(teamSocialLinks)).toBe(1)
        expect(rowsOf(teamSocialLinks).map((row) => [row.teamId, row.platform])).toEqual([
            [1, 'TWITTER'],
            [1, 'LEAGUEPEDIA'],
            [2, 'TWITTER'],
            [2, 'LEAGUEPEDIA'],
        ])
    })

    test('a team the database refuses keeps the others and writes no links of its own', async () => {
        const { db, rowsOf } = fakeDb((table, row) => table === teams && row.id === 2)
        await runTeamSync(syncDeps(db, { Teams: cargoTeams }))

        expect(rowsOf(teams).map((row) => row.id)).toEqual([1])
        expect(rowsOf(teamSocialLinks).map((row) => row.teamId)).toEqual([1, 1])
    })

    // The first sync on an empty database spends minutes on logo lookups; with only debug lines
    // it looked hung at the default log level.
    test('reports its progress at info level while it resolves logos', async () => {
        const infoLog = spyOn(createLogger('esports-sync-teams'), 'info').mockImplementation(() => {})
        const manyTeams = Array.from({ length: 600 }, (_, index) => ({
            _pageID: index + 1,
            Name: `Team ${index + 1}`,
            Image: `Team${index + 1}.png`,
        }))
        const { db } = fakeDb()
        // The wiki answers with a URL for every file of the first batch only.
        const firstBatch = manyTeams
            .slice(0, 50)
            .map((team, index) => [index, { title: `File:${team.Image}`, imageinfo: [{ url: `https://img/${team.Image}` }] }] as const)
        let lookups = 0
        const wikiFetch = () => Promise.resolve(Response.json(lookups++ === 0 ? { query: { pages: Object.fromEntries(firstBatch) } } : {}))

        let messages: unknown[]
        try {
            await runTeamSync({ ...syncDeps(db, { Teams: manyTeams }), wikiFetch })
            messages = infoLog.mock.calls.map((call) => call.at(-1))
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

    // Team slugs are public URLs. A new Cargo page with a lower id and the same name used to
    // take the base slug and push the stored team to "-1".
    test('keeps the slug a stored team already has when a new team shares its name', async () => {
        const { db, rowsOf } = fakeDb(undefined, new Map([[teams, [{ id: 8, slug: 'gen-g' }]]]))
        await runTeamSync(
            syncDeps(db, {
                Teams: [
                    { _pageID: 3, OverviewPage: 'Gen.G', Name: 'Gen.G' },
                    { _pageID: 8, OverviewPage: 'Gen.G', Name: 'Gen.G' },
                ],
            }),
        )

        expect(rowsOf(teams).map((row) => [row.id, row.slug])).toEqual([
            [3, 'gen-g-1'],
            [8, 'gen-g'],
        ])
    })
})

describe('runPlayerSync', () => {
    const cargoPlayers = [
        { _pageID: 10, ID: 'Faker', Player: 'Faker', OverviewPage: 'Faker', _pageName: 'Faker', Role: 'Mid', Country: 'South Korea' },
        { _pageID: 11, ID: 'Chovy', Player: 'Chovy', OverviewPage: 'Chovy', _pageName: 'Chovy', Role: 'Mid', Country: 'South Korea' },
    ]

    test('writes nationalities and links only for the players that were saved', async () => {
        const { db, rowsOf, statementsFor } = fakeDb((table, row) => table === players && row.id === 11)
        await runPlayerSync(syncDeps(db, { Players: cargoPlayers }))

        expect(rowsOf(players).map((row) => [row.id, row.role, row.source])).toEqual([[10, 'MID', 'fandom']])
        expect(statementsFor(playerNationalities)).toBe(1)
        expect(rowsOf(playerNationalities)).toEqual([{ playerId: 10, countryCode: 'KR' }])
        expect(rowsOf(playerSocialLinks).map((row) => [row.playerId, row.platform])).toEqual([[10, 'LEAGUEPEDIA']])
    })

    test('names the nationalities it could not map instead of dropping them silently', async () => {
        const warnLog = spyOn(createLogger('esports-sync-players'), 'warn').mockImplementation(() => undefined)
        const { db, rowsOf } = fakeDb()

        await runPlayerSync(syncDeps(db, { Players: [{ ...cargoPlayers[0], Nationality: ['Atlantis'] }] }))

        const calls = warnLog.mock.calls as unknown as [Record<string, unknown>, string][]
        expect(rowsOf(playerNationalities)).toEqual([{ playerId: 10, countryCode: 'KR' }])
        const unmapped = calls.find(([fields]) => 'unmappedCountries' in fields)
        expect(unmapped?.[0]).toEqual({ unmappedCountries: 1 })
        expect(unmapped?.[1]).toContain('Atlantis (1)')
    })
})

describe('playerRecords', () => {
    const context = {
        teamIdLookup: new Map([['T1', 7]]),
        slugById: new Map<number, string>(),
        photoMap: new Map(),
        handleCounts: new Map(),
    }

    test('collects the rows of every player with the team names and countries it could not resolve', () => {
        const records = playerRecords(
            [
                { _pageID: 10, ID: 'Faker', Team: 'T1', Country: 'South Korea', Stream: 'twitch.tv/faker' },
                { _pageID: 11, ID: 'Rookie', Team: 'Unknown Squad', Nationality: ['Atlantis', 'China'] },
                { _pageID: 0, ID: 'No page' },
            ].map((row) => playerRow.parse(row)),
            context,
        )

        expect([...records.players.values()].map((row) => [row.id, row.teamId, row.slug])).toEqual([
            [10, 7, 'faker'],
            [11, null, 'rookie'],
        ])
        expect([...records.nationalities.values()]).toEqual([
            { playerId: 10, countryCode: 'KR' },
            { playerId: 11, countryCode: 'CN' },
        ])
        expect(records.socialLinks.get('10:TWITCH')).toEqual({ playerId: 10, platform: 'TWITCH', link: 'twitch.tv/faker' })
        expect(records.unresolvedTeams).toEqual(new Map([['Unknown Squad', 1]]))
        expect(records.unmappedCountries).toEqual(new Map([['Atlantis', 1]]))
        expect(records.withoutPageId).toBe(1)
    })

    test('names the player whose row could not be built and carries on with the others', () => {
        const errorLog = spyOn(createLogger('esports-sync-players'), 'error').mockImplementation(() => undefined)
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
            ].map((row) => playerRow.parse(row)),
            { ...context, handleCounts: brokenCounts },
        )

        expect([...records.players.keys()]).toEqual([13])
        expect(records.failed).toEqual([12])
        expect(errorLog.mock.calls.map(([fields]) => fields)).toContainEqual(expect.objectContaining({ wikiId: 12 }))
    })
})
