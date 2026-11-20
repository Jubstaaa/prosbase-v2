import { describe, expect, test } from 'bun:test'
import { splitRegionWindows, summonerArchives, summoners } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { PgDialect } from 'drizzle-orm/pg-core'
import type { SQL } from 'drizzle-orm'
import { processSeasonArchive } from './season-archive.ts'
import type { SeasonArchiveDeps } from './season-archive.ts'

type Summoner = {
    id: string
    region: string
    rank: string | null
    leaguePoints: number | null
    peakedRank: string | null
    peakedLp: number | null
}
type Archive = { summonerId: string; splitId: number; rank: string | null; peakedLp: number; region: string }
type Window = { id: number; regionCode: string; endAt: Date | null; isArchived: boolean; archivedAt?: Date }

const SPLIT_ID = 3
const dialect = new PgDialect()
const paramOf = (condition: unknown) => dialect.sqlToQuery(condition as SQL).params[0]
const sqlOf = (value: unknown) => dialect.sqlToQuery(value as SQL).sql

const past = new Date(Date.now() - 60_000)
const future = new Date(Date.now() + 24 * 60 * 60_000)

// Stands in for Postgres: a transaction works on a copy of the tables and only replaces them
// on commit, so a throw anywhere inside leaves the committed state exactly as it was.
function fakeDb({
    windows,
    summonerRows,
    archives = [],
    hasSplit = true,
}: {
    windows: Window[]
    summonerRows: Summoner[]
    archives?: Archive[]
    hasSplit?: boolean
}) {
    const state = { summoners: summonerRows, archives, windows, transactions: 0, failOn: null as null | 'archive insert' | 'peak reset' }
    const clone = () => ({
        summoners: state.summoners.map((row) => ({ ...row })),
        archives: state.archives.map((row) => ({ ...row })),
        windows: state.windows.map((row) => ({ ...row })),
    })

    // The peak reset is written as SQL that copies other columns; these are the two it uses.
    const evaluate = (value: unknown, row: Summoner) => {
        const text = sqlOf(value)
        if (text === '"summoners"."rank"') return row.rank
        if (text === 'COALESCE("summoners"."league_points", 0)') return row.leaguePoints ?? 0
        throw new Error(`unexpected expression ${text}`)
    }

    const executor = (tables: ReturnType<typeof clone>) => ({
        execute: () => Promise.resolve([]),
        select: () => ({
            from: (table: unknown) => {
                if (table !== summoners) throw new Error('unexpected select')
                return {
                    where: (condition: unknown) => Promise.resolve(tables.summoners.filter((row) => row.region === paramOf(condition))),
                }
            },
        }),
        insert: (table: unknown) => ({
            values: (rows: Archive[]) => ({
                onConflictDoNothing: () => {
                    if (table !== summonerArchives) return Promise.reject(new Error('unexpected insert'))
                    if (state.failOn === 'archive insert') return Promise.reject(new Error('connection terminated'))
                    for (const row of rows) {
                        const taken = tables.archives.some(
                            (stored) => stored.summonerId === row.summonerId && stored.splitId === row.splitId,
                        )
                        if (!taken) tables.archives.push({ ...row })
                    }
                    return Promise.resolve()
                },
            }),
        }),
        update: (table: unknown) => ({
            set: (values: Record<string, unknown>) => ({
                // A throw below (an unexpected expression too) becomes a rejection, as a failed statement would.
                where: (condition: unknown) =>
                    Promise.resolve().then(() => {
                        if (table === summoners) {
                            if (state.failOn === 'peak reset') throw new Error('connection terminated')
                            for (const row of tables.summoners.filter((summoner) => summoner.region === paramOf(condition))) {
                                const next = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, evaluate(value, row)]))
                                Object.assign(row, next)
                            }
                            return
                        }
                        if (table === splitRegionWindows) {
                            Object.assign(
                                tables.windows.find((window) => window.id === paramOf(condition))!,
                                values,
                            )
                            return
                        }
                        throw new Error('unexpected update')
                    }),
            }),
        }),
    })

    const db = {
        query: {
            splits: {
                findFirst: () =>
                    Promise.resolve(
                        hasSplit
                            ? { id: SPLIT_ID, isCurrent: true, regionWindows: state.windows.map((window) => ({ ...window })) }
                            : undefined,
                    ),
            },
        },
        transaction: async <T>(work: (tx: unknown) => Promise<T>) => {
            state.transactions++
            const working = clone()
            const result = await work(executor(working))
            Object.assign(state, working)
            return result
        },
    }

    return { db: db as unknown as Database, state }
}

const summoner = (id: string, region: string, current: [string, number], peak: [string, number] | null): Summoner => ({
    id,
    region,
    rank: current[0],
    leaguePoints: current[1],
    peakedRank: peak?.[0] ?? null,
    peakedLp: peak?.[1] ?? null,
})

const ranked: SeasonArchiveDeps['rankArchivedRegion'] = () => Promise.resolve()

async function archive(db: Database, rankArchivedRegion = ranked) {
    await processSeasonArchive({ db, rankArchivedRegion })
}

describe('processSeasonArchive', () => {
    test('archives the split peak of every summoner in a due region, then starts them from their current rank', async () => {
        const { db, state } = fakeDb({
            windows: [{ id: 1, regionCode: 'EUW', endAt: past, isArchived: false }],
            summonerRows: [
                summoner('a', 'EUW', ['DIAMOND II', 40], ['MASTER I', 210]),
                summoner('b', 'EUW', ['GOLD I', 80], ['PLATINUM IV', 12]),
                summoner('c', 'KR', ['DIAMOND I', 10], ['CHALLENGER I', 1200]),
            ],
        })

        await archive(db)

        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- bun-types types asymmetric matchers as any
        expect(state.archives).toEqual([
            expect.objectContaining({ summonerId: 'a', splitId: SPLIT_ID, rank: 'MASTER I', peakedLp: 210, region: 'EUW' }),
            expect.objectContaining({ summonerId: 'b', splitId: SPLIT_ID, rank: 'PLATINUM IV', peakedLp: 12, region: 'EUW' }),
        ])
        expect(state.summoners.find((row) => row.id === 'a')).toMatchObject({ peakedRank: 'DIAMOND II', peakedLp: 40 })
        expect(state.summoners.find((row) => row.id === 'b')).toMatchObject({ peakedRank: 'GOLD I', peakedLp: 80 })
        // A region whose window has not ended keeps its running peaks.
        expect(state.summoners.find((row) => row.id === 'c')).toMatchObject({ peakedRank: 'CHALLENGER I', peakedLp: 1200 })
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- bun-types types asymmetric matchers as any
        expect(state.windows[0]).toMatchObject({ isArchived: true, archivedAt: expect.any(Date) })
    })

    // Ranking runs on the transaction so it sees the uncommitted archive rows and rolls back with them.
    test('ranks the archived region on the transaction that wrote it', async () => {
        const { db } = fakeDb({
            windows: [{ id: 1, regionCode: 'EUW', endAt: past, isArchived: false }],
            summonerRows: [summoner('a', 'EUW', ['DIAMOND II', 40], ['MASTER I', 210])],
        })
        const calls: { splitId: number; region: string; onTransaction: boolean }[] = []

        await archive(db, (splitId, region, executor) => {
            calls.push({ splitId, region, onTransaction: executor !== (db as unknown) })
            return Promise.resolve()
        })

        expect(calls).toEqual([{ splitId: SPLIT_ID, region: 'EUW', onTransaction: true }])
    })

    test('archives a large region in full', async () => {
        const many = Array.from({ length: 1234 }, (_, i) => summoner(`s${i}`, 'EUW', ['GOLD I', 1], ['PLATINUM I', i]))
        const { db, state } = fakeDb({ windows: [{ id: 1, regionCode: 'EUW', endAt: past, isArchived: false }], summonerRows: many })

        await archive(db)

        expect(state.archives).toHaveLength(1234)
        expect(new Set(state.archives.map((row) => row.summonerId)).size).toBe(1234)
    })

    test('a region with no summoners is still marked archived', async () => {
        const { db, state } = fakeDb({ windows: [{ id: 1, regionCode: 'BR', endAt: past, isArchived: false }], summonerRows: [] })

        await archive(db)

        expect(state.windows[0]!.isArchived).toBe(true)
        expect(state.archives).toEqual([])
    })

    test('leaves windows that have not ended, have no end, or were already archived alone', async () => {
        const rows = [summoner('a', 'EUW', ['GOLD I', 1], ['MASTER I', 99]), summoner('k', 'KR', ['GOLD I', 1], ['MASTER I', 99])]
        const { db, state } = fakeDb({
            windows: [
                { id: 1, regionCode: 'EUW', endAt: future, isArchived: false },
                { id: 2, regionCode: 'KR', endAt: null, isArchived: false },
                { id: 3, regionCode: 'NA', endAt: past, isArchived: true },
            ],
            summonerRows: rows,
        })

        await archive(db)

        expect(state.archives).toEqual([])
        expect(state.summoners.every((row) => row.peakedRank === 'MASTER I')).toBe(true)
    })

    test('running again after a window is archived does not wipe the peaks of the new split', async () => {
        const { db, state } = fakeDb({
            windows: [{ id: 1, regionCode: 'EUW', endAt: past, isArchived: false }],
            summonerRows: [summoner('a', 'EUW', ['DIAMOND II', 40], ['MASTER I', 210])],
        })
        await archive(db)
        state.summoners[0]!.peakedRank = 'MASTER I'
        state.summoners[0]!.peakedLp = 50

        await archive(db)

        expect(state.archives).toHaveLength(1)
        expect(state.summoners[0]).toMatchObject({ peakedRank: 'MASTER I', peakedLp: 50 })
    })

    describe('a failure part-way through loses nothing', () => {
        const setup = () =>
            fakeDb({
                windows: [{ id: 1, regionCode: 'EUW', endAt: past, isArchived: false }],
                summonerRows: [summoner('a', 'EUW', ['DIAMOND II', 40], ['MASTER I', 210])],
            })
        const untouched = (state: ReturnType<typeof setup>['state']) => {
            expect(state.archives).toEqual([])
            expect(state.summoners[0]).toMatchObject({ peakedRank: 'MASTER I', peakedLp: 210 })
            expect(state.windows[0]!.isArchived).toBe(false)
        }

        test('when writing the archive fails', async () => {
            const { db, state } = setup()
            state.failOn = 'archive insert'

            await expect(archive(db)).rejects.toThrow('connection terminated')
            untouched(state)
        })

        test('when ranking the archive fails', async () => {
            const { db, state } = setup()

            await expect(archive(db, () => Promise.reject(new Error('statement timeout')))).rejects.toThrow('statement timeout')
            untouched(state)
        })

        test('when resetting the peaks fails, and the retry then archives the original peak', async () => {
            const { db, state } = setup()
            state.failOn = 'peak reset'

            await expect(archive(db)).rejects.toThrow('connection terminated')
            untouched(state)

            state.failOn = null
            await archive(db)

            // eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- bun-types types asymmetric matchers as any
            expect(state.archives).toEqual([expect.objectContaining({ summonerId: 'a', rank: 'MASTER I', peakedLp: 210 })])
            expect(state.summoners[0]).toMatchObject({ peakedRank: 'DIAMOND II', peakedLp: 40 })
            expect(state.windows[0]!.isArchived).toBe(true)
        })

        test('a failing region does not undo the regions archived before it', async () => {
            const { db, state } = fakeDb({
                windows: [
                    { id: 1, regionCode: 'EUW', endAt: past, isArchived: false },
                    { id: 2, regionCode: 'KR', endAt: past, isArchived: false },
                ],
                summonerRows: [
                    summoner('a', 'EUW', ['GOLD I', 5], ['MASTER I', 210]),
                    summoner('k', 'KR', ['GOLD I', 5], ['MASTER I', 300]),
                ],
            })

            await expect(
                archive(db, (_split, region) => (region === 'KR' ? Promise.reject(new Error('statement timeout')) : Promise.resolve())),
            ).rejects.toThrow('statement timeout')

            expect(state.archives.map((row) => row.summonerId)).toEqual(['a'])
            expect(state.windows.map((window) => window.isArchived)).toEqual([true, false])
            expect(state.summoners.find((row) => row.id === 'k')).toMatchObject({ peakedRank: 'MASTER I', peakedLp: 300 })
        })
    })

    test('does nothing without a current split', async () => {
        const { db, state } = fakeDb({
            windows: [],
            summonerRows: [summoner('a', 'EUW', ['GOLD I', 1], ['MASTER I', 99])],
            hasSplit: false,
        })

        await archive(db)

        expect(state.transactions).toBe(0)
        expect(state.summoners[0]).toMatchObject({ peakedRank: 'MASTER I', peakedLp: 99 })
    })
})
