import type { Database } from '@prosbase/db'
import type { RiotChallengerLeague } from '@prosbase/shared/api'
import type { SQL } from 'drizzle-orm'

import { deletedSummoners } from '@prosbase/db'
import { SUMMONER_REGIONS } from '@prosbase/shared/constants'
import { SHARED_REDIS_KEYS } from '@prosbase/shared/redis-keys'
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    mock,
    spyOn,
    test,
} from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'

import type { LeaderboardUpdateDeps } from './leaderboard-update.ts'

import { createLogger } from '../runtime/logger.ts'
import {
    dropLeaderboardResponseCache,
    onePerPuuid,
    processLeaderboardUpdate,
    splitByKnown,
} from './leaderboard-update.ts'

type LadderEntry = RiotChallengerLeague['entries'][number]
type Row = Record<string, unknown>

const log = createLogger('leaderboard-update')
const dialect = new PgDialect()

const [firstRegion, secondRegion] = SUMMONER_REGIONS

beforeEach(() => {
    for (const level of ['debug', 'info', 'warn', 'error'] as const)
        spyOn(log, level).mockImplementation(() => undefined)
})
afterEach(() => mock.restore())

interface Ladder {
    challenger?: LadderEntry[]
    grandmaster?: LadderEntry[]
}

interface Scenario {
    deleted?: string[]
    failingAccounts?: string[]
    failingLeagueRegions?: string[]
    ladders?: Record<string, Ladder>
    stored?: Row[]
}

function fakeCacheRedis(keys: string[]) {
    const entries = new Set(keys)
    const patterns: string[] = []
    return {
        entries,
        patterns,
        scanStream: ({ match }: { match: string }) => {
            patterns.push(match)
            const prefix = match.replace(/\*$/, '')
            return (function* () {
                yield [...entries].filter(key => key.startsWith(prefix))
            })()
        },
        unlink: (...unlinked: string[]) =>
            Promise.resolve(unlinked.filter(key => entries.delete(key)).length),
    }
}

function ladderEntry(puuid: string, leaguePoints = 1000): LadderEntry {
    return { leaguePoints, losses: 50, puuid, rank: 'I', wins: 100 }
}

function setup({
    deleted = [],
    failingAccounts = [],
    failingLeagueRegions = [],
    ladders = {},
    stored = [],
}: Scenario = {}) {
    const state = {
        accountLookups: [] as { puuid: string; region: string }[],
        leagueCalls: [] as string[],
        linked: [] as string[],
        peaksRefreshed: 0,
        written: [] as Row[],
    }

    const db = {
        insert: () => ({
            values: (rows: Row[]) => ({
                onConflictDoUpdate: () => {
                    state.written.push(...rows)
                    return Promise.resolve()
                },
            }),
        }),
        select: () => ({
            from: (table: unknown) => ({
                where: (condition: SQL) => {
                    const ids = new Set(dialect.sqlToQuery(condition).params)
                    return Promise.resolve(
                        table === deletedSummoners
                            ? deleted
                                  .filter(puuid => ids.has(puuid))
                                  .map(puuid => ({ puuid }))
                            : stored.filter(row => ids.has(row.id))
                    )
                },
            }),
        }),
    }

    const league = (tier: keyof Ladder) => (regionCode: string) => {
        state.leagueCalls.push(`${tier}:${regionCode}`)
        if (failingLeagueRegions.includes(regionCode))
            return Promise.reject(new Error('503 Service Unavailable'))
        return Promise.resolve({
            entries: ladders[regionCode]?.[tier] ?? [],
            leagueId: 'x',
            queue: 'RANKED_SOLO_5x5',
            tier,
        })
    }

    const overrides: Partial<LeaderboardUpdateDeps> = {
        db: db as unknown as Database,
        getAccountByPuuid: (puuid: string, region?: string) => {
            state.accountLookups.push({ puuid, region: region ?? '' })
            if (failingAccounts.includes(puuid))
                return Promise.reject(new Error('404 Not Found'))
            return Promise.resolve({
                gameName: `riot-${puuid}`,
                puuid,
                tagLine: 'NEW',
            })
        },
        getChallengerLeague: league('challenger'),
        getGrandmasterLeague: league('grandmaster'),
        getSummonerByPuuid: (puuid: string) =>
            Promise.resolve({
                profileIconId: 7,
                puuid,
                revisionDate: 0,
                summonerLevel: 300,
            } as never),
        linkEarlierMatches: (_db: Database, puuids: string[]) => {
            state.linked.push(...puuids)
            return Promise.resolve()
        },
        refreshPlayerPeaks: () => {
            state.peaksRefreshed++
            return Promise.resolve()
        },
    }

    const cacheRedis = fakeCacheRedis([
        'leaderboard:/api/leaderboard:page=1',
        'players:/api/players/faker:',
    ])
    const run = () => processLeaderboardUpdate(cacheRedis as never, overrides)
    const writtenFor = (id: string) =>
        state.written.filter(row => row.id === id)

    return { cacheRedis, run, state, writtenFor }
}

function storedAccount(id: string): Row {
    return { gameName: `stored-${id}`, id, tagLine: 'OLD' }
}

describe('dropLeaderboardResponseCache', () => {
    test('drops the API leaderboard responses and nothing else', async () => {
        expect(SHARED_REDIS_KEYS.leaderboardCachePattern).toBe('leaderboard:*')
        const cacheRedis = fakeCacheRedis([
            'leaderboard:/api/leaderboard:page=1',
            'lbsnap:abc:cur',
            'players:/api/players/faker:',
        ])

        await dropLeaderboardResponseCache(cacheRedis as never)

        expect(cacheRedis.patterns).toEqual([
            SHARED_REDIS_KEYS.leaderboardCachePattern,
        ])
        expect([...cacheRedis.entries].sort()).toEqual([
            'lbsnap:abc:cur',
            'players:/api/players/faker:',
        ])
    })
})

describe('onePerPuuid', () => {
    const challenger = {
        ...ladderEntry('p', 900),
        rankLabel: 'CHALLENGER I' as const,
    }
    const grandmaster = {
        ...ladderEntry('p', 700),
        rankLabel: 'GRANDMASTER I' as const,
    }
    const laterGrandmaster = {
        ...ladderEntry('p', 750),
        rankLabel: 'GRANDMASTER I' as const,
    }

    test.each([
        ['Challenger first', [challenger, grandmaster], challenger],
        ['Grandmaster first', [grandmaster, challenger], challenger],
        [
            'the same tier twice',
            [grandmaster, laterGrandmaster],
            laterGrandmaster,
        ],
    ])('keeps one entry per puuid with %s', (_case, entries, kept) => {
        expect(onePerPuuid(entries)).toEqual([kept])
    })
})

describe('splitByKnown', () => {
    const entry = (puuid: string) => ({
        ...ladderEntry(puuid, 777),
        rankLabel: 'GRANDMASTER I' as const,
    })
    const known = new Map([['stored', { gameName: 'Stored', tagLine: 'OLD' }]])

    test('turns a known account into a row with its stored identity and the ladder region', () => {
        const { knownRows } = splitByKnown([entry('stored')], known, 'KR')

        expect(knownRows).toEqual([
            {
                gameName: 'Stored',
                id: 'stored',
                leaguePoints: 777,
                losses: 50,
                peakedLp: 777,
                peakedRank: 'GRANDMASTER I',
                rank: 'GRANDMASTER I',
                region: 'KR',
                tagLine: 'OLD',
                wins: 100,
            },
        ])
    })

    test('leaves an account the database does not have for an identity lookup', () => {
        const { knownRows, newEntries } = splitByKnown(
            [entry('stored'), entry('fresh')],
            known,
            'KR'
        )

        expect(knownRows.map(row => row.id)).toEqual(['stored'])
        expect(newEntries.map(newEntry => newEntry.puuid)).toEqual(['fresh'])
    })
})

describe('processLeaderboardUpdate', () => {
    test('asks Riot for both ladders of every supported region', async () => {
        const { run, state } = setup()

        await run()

        expect(state.leagueCalls.sort()).toEqual(
            SUMMONER_REGIONS.flatMap(({ code }) => [
                `challenger:${code}`,
                `grandmaster:${code}`,
            ]).sort()
        )
    })

    test('writes a puuid that sits in both tiers once', async () => {
        const { run, state, writtenFor } = setup({
            ladders: {
                [firstRegion.code]: {
                    challenger: [ladderEntry('promoted', 900)],
                    grandmaster: [
                        ladderEntry('promoted', 700),
                        ladderEntry('gm'),
                    ],
                },
            },
        })

        await run()

        expect(writtenFor('promoted')).toHaveLength(1)
        expect(state.written.map(row => row.id).sort()).toEqual([
            'gm',
            'promoted',
        ])
    })

    test('a puuid that sits in both tiers is written with its Challenger entry', async () => {
        const { run, writtenFor } = setup({
            ladders: {
                [firstRegion.code]: {
                    challenger: [ladderEntry('promoted', 900)],
                    grandmaster: [ladderEntry('promoted', 700)],
                },
            },
        })

        await run()

        const [row, ...extra] = writtenFor('promoted')
        expect(extra).toHaveLength(0)
        expect(row).toMatchObject({
            leaguePoints: 900,
            peakedLp: 900,
            peakedRank: 'CHALLENGER I',
            rank: 'CHALLENGER I',
        })
    })

    test('a puuid listed twice in one tier keeps the later entry', async () => {
        const { run, writtenFor } = setup({
            ladders: {
                [firstRegion.code]: {
                    grandmaster: [
                        ladderEntry('twice', 600),
                        ladderEntry('twice', 650),
                    ],
                },
            },
        })

        await run()

        const [row, ...extra] = writtenFor('twice')
        expect(extra).toHaveLength(0)
        expect(row).toMatchObject({ leaguePoints: 650, rank: 'GRANDMASTER I' })
    })

    test('ignores ladder entries that carry no puuid', async () => {
        const { run, state } = setup({
            ladders: {
                [firstRegion.code]: {
                    challenger: [ladderEntry(''), ladderEntry('real')],
                },
            },
        })

        await run()

        expect(state.written.map(row => row.id)).toEqual(['real'])
        expect(state.accountLookups.map(({ puuid }) => puuid)).toEqual(['real'])
    })

    test('a known account skips Riot, keeps its stored name and moves to the ladder region', async () => {
        const { run, state, writtenFor } = setup({
            ladders: {
                [secondRegion.code]: {
                    challenger: [ladderEntry('known', 1234)],
                },
            },
            stored: [storedAccount('known')],
        })

        await run()

        expect(state.accountLookups).toEqual([])
        expect(writtenFor('known')).toEqual([
            {
                gameName: 'stored-known',
                id: 'known',
                leaguePoints: 1234,
                losses: 50,
                peakedLp: 1234,
                peakedRank: 'CHALLENGER I',
                rank: 'CHALLENGER I',
                region: secondRegion.code,
                tagLine: 'OLD',
                wins: 100,
            },
        ])
        expect(state.linked).toEqual([])
    })

    test('a new account is written with its Riot identity and is the only one linked to earlier matches', async () => {
        const { run, state, writtenFor } = setup({
            ladders: {
                [firstRegion.code]: {
                    challenger: [ladderEntry('known')],
                    grandmaster: [ladderEntry('fresh', 600)],
                },
            },
            stored: [storedAccount('known')],
        })

        await run()

        expect(state.accountLookups).toEqual([
            { puuid: 'fresh', region: firstRegion.code },
        ])
        const [fresh] = writtenFor('fresh')
        expect(fresh).toMatchObject({
            gameName: 'riot-fresh',
            leaguePoints: 600,
            peakedLp: 600,
            peakedRank: 'GRANDMASTER I',
            profileIcon: 7,
            rank: 'GRANDMASTER I',
            region: firstRegion.code,
            summonerLevel: 300,
            tagLine: 'NEW',
        })
        expect(fresh?.identityCheckedAt).toBeInstanceOf(Date)
        expect(state.linked).toEqual(['fresh'])
    })

    test('an admin-deleted account still on the ladder is not written back', async () => {
        const { run, state, writtenFor } = setup({
            deleted: ['gone', 'gone-known'],
            ladders: {
                [firstRegion.code]: {
                    challenger: [ladderEntry('gone'), ladderEntry('kept')],
                    grandmaster: [ladderEntry('gone-known', 600)],
                },
            },
            stored: [storedAccount('gone-known'), storedAccount('kept')],
        })

        await run()

        expect(writtenFor('gone')).toEqual([])
        expect(writtenFor('gone-known')).toEqual([])
        expect(writtenFor('kept')).toHaveLength(1)
        expect(state.accountLookups).toEqual([])
        expect(state.linked).toEqual([])
    })

    test('a new account Riot cannot resolve is counted and skipped while the rest are written', async () => {
        const warnLog = spyOn(log, 'warn')
        const infoLog = spyOn(log, 'info')
        const { run, state } = setup({
            failingAccounts: ['lost'],
            ladders: {
                [firstRegion.code]: {
                    challenger: [
                        ladderEntry('known'),
                        ladderEntry('lost'),
                        ladderEntry('found'),
                    ],
                },
            },
            stored: [storedAccount('known')],
        })

        await run()

        expect(state.written.map(row => row.id).sort()).toEqual([
            'found',
            'known',
        ])
        expect(state.linked).toEqual(['found'])
        expect(warnLog.mock.calls.map(([fields]) => fields)).toContainEqual(
            expect.objectContaining({ puuid: 'lost', region: firstRegion.code })
        )
        expect(infoLog.mock.calls.map(([fields]) => fields)).toContainEqual({
            errors: 1,
            new: 1,
            region: firstRegion.code,
            upserted: 2,
        })
    })

    test('writes every row of a ladder larger than one lookup and one upsert batch', async () => {
        const knownIds = Array.from(
            { length: 1100 },
            (_, index) => `known-${index}`
        )
        const newIds = Array.from({ length: 250 }, (_, index) => `new-${index}`)
        const { run, state } = setup({
            ladders: {
                [firstRegion.code]: {
                    challenger: knownIds.map(id => ladderEntry(id)),
                    grandmaster: newIds.map(id => ladderEntry(id)),
                },
            },
            stored: knownIds.map(storedAccount),
        })

        await run()

        const writtenIds = state.written.map(row => row.id as string)
        expect(writtenIds).toHaveLength(knownIds.length + newIds.length)
        expect(new Set(writtenIds)).toEqual(new Set([...knownIds, ...newIds]))
        expect(state.accountLookups.map(({ puuid }) => puuid).sort()).toEqual(
            [...newIds].sort()
        )
        expect(state.linked.sort()).toEqual([...newIds].sort())
    })

    test('a region whose ladder fails is named in the error, leaves the cache, and the others still update', async () => {
        const { cacheRedis, run, state } = setup({
            failingLeagueRegions: [firstRegion.code],
            ladders: {
                [secondRegion.code]: { challenger: [ladderEntry('elsewhere')] },
            },
        })

        const result = run()

        await expect(result).rejects.toThrow(firstRegion.code)
        expect(state.written.map(row => row.id)).toEqual(['elsewhere'])
        expect(state.peaksRefreshed).toBe(1)
        expect(
            cacheRedis.entries.has('leaderboard:/api/leaderboard:page=1')
        ).toBe(true)
    })

    test('a run where every region succeeds refreshes peaks and drops the cached leaderboard', async () => {
        const { cacheRedis, run, state } = setup({
            ladders: { [firstRegion.code]: { challenger: [ladderEntry('a')] } },
        })

        await run()

        expect(state.peaksRefreshed).toBe(1)
        expect([...cacheRedis.entries]).toEqual(['players:/api/players/faker:'])
    })
})
