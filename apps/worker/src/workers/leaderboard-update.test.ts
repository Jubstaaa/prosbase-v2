import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import type { Database } from '@prosbase/db'
import type { SQL } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import { SHARED_REDIS_KEYS, SUMMONER_REGIONS } from '@prosbase/shared'
import type { RiotChallengerLeague } from '@prosbase/shared'
import { createLogger } from '../runtime/logger.ts'
import { dropLeaderboardResponseCache, onePerPuuid, processLeaderboardUpdate, splitByKnown } from './leaderboard-update.ts'
import type { LeaderboardUpdateDeps } from './leaderboard-update.ts'

type Row = Record<string, unknown>
type LadderEntry = RiotChallengerLeague['entries'][number]

const log = createLogger('leaderboard-update')
const dialect = new PgDialect()

const [firstRegion, secondRegion] = SUMMONER_REGIONS

// Every run logs a line per region; tests that check logging spy on top of these.
beforeEach(() => {
    for (const level of ['debug', 'info', 'warn', 'error'] as const) spyOn(log, level).mockImplementation(() => undefined)
})
afterEach(() => mock.restore())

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
                yield [...entries].filter((key) => key.startsWith(prefix))
            })()
        },
        unlink: (...unlinked: string[]) => Promise.resolve(unlinked.filter((key) => entries.delete(key)).length),
    }
}

function ladderEntry(puuid: string, leaguePoints = 1000): LadderEntry {
    return { puuid, leaguePoints, rank: 'I', wins: 100, losses: 50 }
}

function storedAccount(id: string): Row {
    return { id, gameName: `stored-${id}`, tagLine: 'OLD' }
}

interface Ladder {
    challenger?: LadderEntry[]
    grandmaster?: LadderEntry[]
}

interface Scenario {
    ladders?: Record<string, Ladder>
    stored?: Row[]
    failingLeagueRegions?: string[]
    failingAccounts?: string[]
}

// The lookup answers only for the ids it was asked about, so an id the worker forgot to
// look up comes back as a new account instead of passing silently.
function setup({ ladders = {}, stored = [], failingLeagueRegions = [], failingAccounts = [] }: Scenario = {}) {
    const state = {
        written: [] as Row[],
        linked: [] as string[],
        accountLookups: [] as { puuid: string; region: string }[],
        leagueCalls: [] as string[],
        peaksRefreshed: 0,
    }

    const db = {
        select: () => ({
            from: () => ({
                where: (condition: SQL) => {
                    const ids = new Set(dialect.sqlToQuery(condition).params)
                    return Promise.resolve(stored.filter((row) => ids.has(row.id)))
                },
            }),
        }),
        insert: () => ({
            values: (rows: Row[]) => ({
                onConflictDoUpdate: () => {
                    state.written.push(...rows)
                    return Promise.resolve()
                },
            }),
        }),
    }

    const league = (tier: keyof Ladder) => (regionCode: string) => {
        state.leagueCalls.push(`${tier}:${regionCode}`)
        if (failingLeagueRegions.includes(regionCode)) return Promise.reject(new Error('503 Service Unavailable'))
        return Promise.resolve({ tier, leagueId: 'x', queue: 'RANKED_SOLO_5x5', entries: ladders[regionCode]?.[tier] ?? [] })
    }

    const overrides: Partial<LeaderboardUpdateDeps> = {
        db: db as unknown as Database,
        getChallengerLeague: league('challenger'),
        getGrandmasterLeague: league('grandmaster'),
        getAccountByPuuid: (puuid: string, region = '') => {
            state.accountLookups.push({ puuid, region })
            if (failingAccounts.includes(puuid)) return Promise.reject(new Error('404 Not Found'))
            return Promise.resolve({ puuid, gameName: `riot-${puuid}`, tagLine: 'NEW' })
        },
        getSummonerByPuuid: (puuid: string) => Promise.resolve({ puuid, profileIconId: 7, summonerLevel: 300, revisionDate: 0 } as never),
        linkEarlierMatches: (_db: Database, puuids: string[]) => {
            state.linked.push(...puuids)
            return Promise.resolve()
        },
        refreshPlayerPeaks: () => {
            state.peaksRefreshed++
            return Promise.resolve()
        },
    }

    const cacheRedis = fakeCacheRedis(['leaderboard:/api/leaderboard:page=1', 'players:/api/players/faker:'])
    const run = () => processLeaderboardUpdate(cacheRedis as never, overrides)
    const writtenFor = (id: string) => state.written.filter((row) => row.id === id)

    return { state, cacheRedis, run, writtenFor }
}

describe('dropLeaderboardResponseCache', () => {
    // The API's response cache writes `leaderboard:<path>:<params>`; production entries live
    // under that prefix, so the worker must keep scanning exactly it.
    test('drops the API leaderboard responses and nothing else', async () => {
        expect(SHARED_REDIS_KEYS.leaderboardCachePattern).toBe('leaderboard:*')
        const cacheRedis = fakeCacheRedis(['leaderboard:/api/leaderboard:page=1', 'lbsnap:abc:cur', 'players:/api/players/faker:'])

        await dropLeaderboardResponseCache(cacheRedis as never)

        expect(cacheRedis.patterns).toEqual([SHARED_REDIS_KEYS.leaderboardCachePattern])
        expect([...cacheRedis.entries].sort()).toEqual(['lbsnap:abc:cur', 'players:/api/players/faker:'])
    })
})

describe('onePerPuuid', () => {
    const challenger = { ...ladderEntry('p', 900), rankLabel: 'CHALLENGER I' as const }
    const grandmaster = { ...ladderEntry('p', 700), rankLabel: 'GRANDMASTER I' as const }
    const laterGrandmaster = { ...ladderEntry('p', 750), rankLabel: 'GRANDMASTER I' as const }

    test.each([
        ['Challenger first', [challenger, grandmaster], challenger],
        ['Grandmaster first', [grandmaster, challenger], challenger],
        ['the same tier twice', [grandmaster, laterGrandmaster], laterGrandmaster],
    ])('keeps one entry per puuid with %s', (_case, entries, kept) => {
        expect(onePerPuuid(entries)).toEqual([kept])
    })
})

describe('splitByKnown', () => {
    const entry = (puuid: string) => ({ ...ladderEntry(puuid, 777), rankLabel: 'GRANDMASTER I' as const })
    const known = new Map([['stored', { gameName: 'Stored', tagLine: 'OLD' }]])

    test('turns a known account into a row with its stored identity and the ladder region', () => {
        const { knownRows } = splitByKnown([entry('stored')], known, 'KR')

        expect(knownRows).toEqual([
            {
                id: 'stored',
                gameName: 'Stored',
                tagLine: 'OLD',
                region: 'KR',
                rank: 'GRANDMASTER I',
                leaguePoints: 777,
                wins: 100,
                losses: 50,
                peakedLp: 777,
                peakedRank: 'GRANDMASTER I',
            },
        ])
    })

    test('leaves an account the database does not have for an identity lookup', () => {
        const { knownRows, newEntries } = splitByKnown([entry('stored'), entry('fresh')], known, 'KR')

        expect(knownRows.map((row) => row.id)).toEqual(['stored'])
        expect(newEntries.map((newEntry) => newEntry.puuid)).toEqual(['fresh'])
    })
})

describe('processLeaderboardUpdate', () => {
    test('asks Riot for both ladders of every supported region', async () => {
        const { run, state } = setup()

        await run()

        expect(state.leagueCalls.sort()).toEqual(
            SUMMONER_REGIONS.flatMap(({ code }) => [`challenger:${code}`, `grandmaster:${code}`]).sort(),
        )
    })

    // Postgres refuses an upsert that touches the same row twice in one statement.
    test('writes a puuid that sits in both tiers once', async () => {
        const { run, state, writtenFor } = setup({
            ladders: {
                [firstRegion.code]: {
                    challenger: [ladderEntry('promoted', 900)],
                    grandmaster: [ladderEntry('promoted', 700), ladderEntry('gm')],
                },
            },
        })

        await run()

        expect(writtenFor('promoted')).toHaveLength(1)
        expect(state.written.map((row) => row.id).sort()).toEqual(['gm', 'promoted'])
    })

    // Riot lists a promoted player on both ladders until the move settles; the player has
    // reached the higher tier, so that entry is the one shown.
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
        expect(row).toMatchObject({ rank: 'CHALLENGER I', leaguePoints: 900, peakedRank: 'CHALLENGER I', peakedLp: 900 })
    })

    test('a puuid listed twice in one tier keeps the later entry', async () => {
        const { run, writtenFor } = setup({
            ladders: { [firstRegion.code]: { grandmaster: [ladderEntry('twice', 600), ladderEntry('twice', 650)] } },
        })

        await run()

        const [row, ...extra] = writtenFor('twice')
        expect(extra).toHaveLength(0)
        expect(row).toMatchObject({ rank: 'GRANDMASTER I', leaguePoints: 650 })
    })

    test('ignores ladder entries that carry no puuid', async () => {
        const { run, state } = setup({ ladders: { [firstRegion.code]: { challenger: [ladderEntry(''), ladderEntry('real')] } } })

        await run()

        expect(state.written.map((row) => row.id)).toEqual(['real'])
        expect(state.accountLookups.map(({ puuid }) => puuid)).toEqual(['real'])
    })

    // A stored name may be newer than this snapshot (summoner-refresh renames in between),
    // and Riot's quota is too tight to re-fetch identities the database already has.
    test('a known account skips Riot, keeps its stored name and moves to the ladder region', async () => {
        const { run, state, writtenFor } = setup({
            ladders: { [secondRegion.code]: { challenger: [ladderEntry('known', 1234)] } },
            stored: [storedAccount('known')],
        })

        await run()

        expect(state.accountLookups).toEqual([])
        expect(writtenFor('known')).toEqual([
            {
                id: 'known',
                gameName: 'stored-known',
                tagLine: 'OLD',
                region: secondRegion.code,
                rank: 'CHALLENGER I',
                leaguePoints: 1234,
                wins: 100,
                losses: 50,
                peakedLp: 1234,
                peakedRank: 'CHALLENGER I',
            },
        ])
        expect(state.linked).toEqual([])
    })

    test('a new account is written with its Riot identity and is the only one linked to earlier matches', async () => {
        const { run, state, writtenFor } = setup({
            ladders: { [firstRegion.code]: { challenger: [ladderEntry('known')], grandmaster: [ladderEntry('fresh', 600)] } },
            stored: [storedAccount('known')],
        })

        await run()

        // The same region code the ladder was fetched with, as summoners.region stores it.
        expect(state.accountLookups).toEqual([{ puuid: 'fresh', region: firstRegion.code }])
        const [fresh] = writtenFor('fresh')
        expect(fresh).toMatchObject({
            gameName: 'riot-fresh',
            tagLine: 'NEW',
            profileIcon: 7,
            summonerLevel: 300,
            region: firstRegion.code,
            rank: 'GRANDMASTER I',
            leaguePoints: 600,
            peakedLp: 600,
            peakedRank: 'GRANDMASTER I',
        })
        expect(fresh?.identityCheckedAt).toBeInstanceOf(Date)
        expect(state.linked).toEqual(['fresh'])
    })

    test('a new account Riot cannot resolve is counted and skipped while the rest are written', async () => {
        const warnLog = spyOn(log, 'warn')
        const infoLog = spyOn(log, 'info')
        const { run, state } = setup({
            ladders: { [firstRegion.code]: { challenger: [ladderEntry('known'), ladderEntry('lost'), ladderEntry('found')] } },
            stored: [storedAccount('known')],
            failingAccounts: ['lost'],
        })

        await run()

        expect(state.written.map((row) => row.id).sort()).toEqual(['found', 'known'])
        expect(state.linked).toEqual(['found'])
        expect(warnLog.mock.calls.map(([fields]) => fields)).toContainEqual(
            expect.objectContaining({ region: firstRegion.code, puuid: 'lost' }),
        )
        expect(infoLog.mock.calls.map(([fields]) => fields)).toContainEqual({ region: firstRegion.code, upserted: 2, new: 1, errors: 1 })
    })

    // Lookups and upserts run in batches; a batch boundary must not drop or repeat a row.
    test('writes every row of a ladder larger than one lookup and one upsert batch', async () => {
        const knownIds = Array.from({ length: 1100 }, (_, index) => `known-${index}`)
        const newIds = Array.from({ length: 250 }, (_, index) => `new-${index}`)
        const { run, state } = setup({
            ladders: {
                [firstRegion.code]: { challenger: knownIds.map((id) => ladderEntry(id)), grandmaster: newIds.map((id) => ladderEntry(id)) },
            },
            stored: knownIds.map(storedAccount),
        })

        await run()

        const writtenIds = state.written.map((row) => row.id as string)
        expect(writtenIds).toHaveLength(knownIds.length + newIds.length)
        expect(new Set(writtenIds)).toEqual(new Set([...knownIds, ...newIds]))
        expect(state.accountLookups.map(({ puuid }) => puuid).sort()).toEqual([...newIds].sort())
        expect(state.linked.sort()).toEqual([...newIds].sort())
    })

    // A half-updated ladder must stay behind the old cached responses, and the other
    // regions' work must not be thrown away because one Riot shard was down.
    test('a region whose ladder fails is named in the error, leaves the cache, and the others still update', async () => {
        const { run, state, cacheRedis } = setup({
            ladders: { [secondRegion.code]: { challenger: [ladderEntry('elsewhere')] } },
            failingLeagueRegions: [firstRegion.code],
        })

        const result = run()

        await expect(result).rejects.toThrow(firstRegion.code)
        expect(state.written.map((row) => row.id)).toEqual(['elsewhere'])
        expect(state.peaksRefreshed).toBe(1)
        expect(cacheRedis.entries.has('leaderboard:/api/leaderboard:page=1')).toBe(true)
    })

    test('a run where every region succeeds refreshes peaks and drops the cached leaderboard', async () => {
        const { run, state, cacheRedis } = setup({ ladders: { [firstRegion.code]: { challenger: [ladderEntry('a')] } } })

        await run()

        expect(state.peaksRefreshed).toBe(1)
        expect([...cacheRedis.entries]).toEqual(['players:/api/players/faker:'])
    })
})
