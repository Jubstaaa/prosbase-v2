import type { Database } from '@prosbase/db'
import type { SQL } from 'drizzle-orm'

import { splitRegionWindows, summonerArchives, summoners } from '@prosbase/db'
import { describe, expect, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'

import type { SeasonArchiveDeps } from './season-archive.ts'

import { processSeasonArchive } from './season-archive.ts'

interface Archive {
    peakedLp: number
    rank: null | string
    region: string
    splitId: number
    summonerId: string
}
interface Summoner {
    id: string
    leaguePoints: null | number
    peakedLp: null | number
    peakedRank: null | string
    rank: null | string
    region: string
}
interface Window {
    archivedAt?: Date
    endAt: Date | null
    id: number
    isArchived: boolean
    regionCode: string
}

const SPLIT_ID = 3
const dialect = new PgDialect()
const paramOf = (condition: unknown) =>
    dialect.sqlToQuery(condition as SQL).params[0]
const sqlOf = (value: unknown) => dialect.sqlToQuery(value as SQL).sql

const past = new Date(Date.now() - 60_000)
const future = new Date(Date.now() + 24 * 60 * 60_000)

function fakeDb({
    archives = [],
    hasSplit = true,
    summonerRows,
    windows,
}: {
    archives?: Archive[]
    hasSplit?: boolean
    summonerRows: Summoner[]
    windows: Window[]
}) {
    const state = {
        archives,
        failOn: null as 'archive insert' | 'peak reset' | null,
        summoners: summonerRows,
        transactions: 0,
        windows,
    }
    const clone = () => ({
        archives: state.archives.map(row => ({ ...row })),
        summoners: state.summoners.map(row => ({ ...row })),
        windows: state.windows.map(row => ({ ...row })),
    })

    const evaluate = (value: unknown, row: Summoner) => {
        const text = sqlOf(value)
        if (text === '"summoners"."rank"') return row.rank
        if (text === 'COALESCE("summoners"."league_points", 0)')
            return row.leaguePoints ?? 0
        throw new Error(`unexpected expression ${text}`)
    }

    const executor = (tables: ReturnType<typeof clone>) => ({
        execute: () => Promise.resolve([]),
        insert: (table: unknown) => ({
            values: (rows: Archive[]) => ({
                onConflictDoNothing: () => {
                    if (table !== summonerArchives)
                        return Promise.reject(new Error('unexpected insert'))
                    if (state.failOn === 'archive insert')
                        return Promise.reject(
                            new Error('connection terminated')
                        )
                    for (const row of rows) {
                        const taken = tables.archives.some(
                            stored =>
                                stored.summonerId === row.summonerId &&
                                stored.splitId === row.splitId
                        )
                        if (!taken) tables.archives.push({ ...row })
                    }
                    return Promise.resolve()
                },
            }),
        }),
        select: () => ({
            from: (table: unknown) => {
                if (table !== summoners) throw new Error('unexpected select')
                return {
                    where: (condition: unknown) =>
                        Promise.resolve(
                            tables.summoners.filter(
                                row => row.region === paramOf(condition)
                            )
                        ),
                }
            },
        }),
        update: (table: unknown) => ({
            set: (values: Record<string, unknown>) => ({
                where: (condition: unknown) =>
                    Promise.resolve().then(() => {
                        if (table === summoners) {
                            if (state.failOn === 'peak reset')
                                throw new Error('connection terminated')
                            for (const row of tables.summoners.filter(
                                summoner =>
                                    summoner.region === paramOf(condition)
                            )) {
                                const next = Object.fromEntries(
                                    Object.entries(values).map(
                                        ([key, value]) => [
                                            key,
                                            evaluate(value, row),
                                        ]
                                    )
                                )
                                Object.assign(row, next)
                            }
                            return
                        }
                        if (table === splitRegionWindows) {
                            Object.assign(
                                tables.windows.find(
                                    window => window.id === paramOf(condition)
                                )!,
                                values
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
                            ? {
                                  id: SPLIT_ID,
                                  isCurrent: true,
                                  regionWindows: state.windows.map(window => ({
                                      ...window,
                                  })),
                              }
                            : undefined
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

const summoner = (
    id: string,
    region: string,
    current: [string, number],
    peak: [string, number] | null
): Summoner => ({
    id,
    leaguePoints: current[1],
    peakedLp: peak?.[1] ?? null,
    peakedRank: peak?.[0] ?? null,
    rank: current[0],
    region,
})

const ranked: SeasonArchiveDeps['rankArchivedRegion'] = () => Promise.resolve()

async function archive(db: Database, rankArchivedRegion = ranked) {
    await processSeasonArchive({ db, rankArchivedRegion })
}

describe('processSeasonArchive', () => {
    test('archives the split peak of every summoner in a due region, then starts them from their current rank', async () => {
        const { db, state } = fakeDb({
            summonerRows: [
                summoner('a', 'EUW', ['DIAMOND II', 40], ['MASTER I', 210]),
                summoner('b', 'EUW', ['GOLD I', 80], ['PLATINUM IV', 12]),
                summoner('c', 'KR', ['DIAMOND I', 10], ['CHALLENGER I', 1200]),
            ],
            windows: [
                { endAt: past, id: 1, isArchived: false, regionCode: 'EUW' },
            ],
        })

        await archive(db)

        expect(state.archives).toEqual([
            expect.objectContaining({
                peakedLp: 210,
                rank: 'MASTER I',
                region: 'EUW',
                splitId: SPLIT_ID,
                summonerId: 'a',
            }),
            expect.objectContaining({
                peakedLp: 12,
                rank: 'PLATINUM IV',
                region: 'EUW',
                splitId: SPLIT_ID,
                summonerId: 'b',
            }),
        ])
        expect(state.summoners.find(row => row.id === 'a')).toMatchObject({
            peakedLp: 40,
            peakedRank: 'DIAMOND II',
        })
        expect(state.summoners.find(row => row.id === 'b')).toMatchObject({
            peakedLp: 80,
            peakedRank: 'GOLD I',
        })

        expect(state.summoners.find(row => row.id === 'c')).toMatchObject({
            peakedLp: 1200,
            peakedRank: 'CHALLENGER I',
        })

        expect(state.windows[0]).toMatchObject({
            archivedAt: expect.any(Date),
            isArchived: true,
        })
    })

    test('ranks the archived region on the transaction that wrote it', async () => {
        const { db } = fakeDb({
            summonerRows: [
                summoner('a', 'EUW', ['DIAMOND II', 40], ['MASTER I', 210]),
            ],
            windows: [
                { endAt: past, id: 1, isArchived: false, regionCode: 'EUW' },
            ],
        })
        const calls: {
            onTransaction: boolean
            region: string
            splitId: number
        }[] = []

        await archive(db, (splitId, region, executor) => {
            calls.push({
                onTransaction: executor !== (db as unknown),
                region,
                splitId,
            })
            return Promise.resolve()
        })

        expect(calls).toEqual([
            { onTransaction: true, region: 'EUW', splitId: SPLIT_ID },
        ])
    })

    test('archives a large region in full', async () => {
        const many = Array.from({ length: 1234 }, (_, i) =>
            summoner(`s${i}`, 'EUW', ['GOLD I', 1], ['PLATINUM I', i])
        )
        const { db, state } = fakeDb({
            summonerRows: many,
            windows: [
                { endAt: past, id: 1, isArchived: false, regionCode: 'EUW' },
            ],
        })

        await archive(db)

        expect(state.archives).toHaveLength(1234)
        expect(new Set(state.archives.map(row => row.summonerId)).size).toBe(
            1234
        )
    })

    test('a region with no summoners is still marked archived', async () => {
        const { db, state } = fakeDb({
            summonerRows: [],
            windows: [
                { endAt: past, id: 1, isArchived: false, regionCode: 'BR' },
            ],
        })

        await archive(db)

        expect(state.windows[0]!.isArchived).toBe(true)
        expect(state.archives).toEqual([])
    })

    test('leaves windows that have not ended, have no end, or were already archived alone', async () => {
        const rows = [
            summoner('a', 'EUW', ['GOLD I', 1], ['MASTER I', 99]),
            summoner('k', 'KR', ['GOLD I', 1], ['MASTER I', 99]),
        ]
        const { db, state } = fakeDb({
            summonerRows: rows,
            windows: [
                { endAt: future, id: 1, isArchived: false, regionCode: 'EUW' },
                { endAt: null, id: 2, isArchived: false, regionCode: 'KR' },
                { endAt: past, id: 3, isArchived: true, regionCode: 'NA' },
            ],
        })

        await archive(db)

        expect(state.archives).toEqual([])
        expect(
            state.summoners.every(row => row.peakedRank === 'MASTER I')
        ).toBe(true)
    })

    test('running again after a window is archived does not wipe the peaks of the new split', async () => {
        const { db, state } = fakeDb({
            summonerRows: [
                summoner('a', 'EUW', ['DIAMOND II', 40], ['MASTER I', 210]),
            ],
            windows: [
                { endAt: past, id: 1, isArchived: false, regionCode: 'EUW' },
            ],
        })
        await archive(db)
        state.summoners[0]!.peakedRank = 'MASTER I'
        state.summoners[0]!.peakedLp = 50

        await archive(db)

        expect(state.archives).toHaveLength(1)
        expect(state.summoners[0]).toMatchObject({
            peakedLp: 50,
            peakedRank: 'MASTER I',
        })
    })

    describe('a failure part-way through loses nothing', () => {
        const setup = () =>
            fakeDb({
                summonerRows: [
                    summoner('a', 'EUW', ['DIAMOND II', 40], ['MASTER I', 210]),
                ],
                windows: [
                    {
                        endAt: past,
                        id: 1,
                        isArchived: false,
                        regionCode: 'EUW',
                    },
                ],
            })
        const untouched = (state: ReturnType<typeof setup>['state']) => {
            expect(state.archives).toEqual([])
            expect(state.summoners[0]).toMatchObject({
                peakedLp: 210,
                peakedRank: 'MASTER I',
            })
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

            await expect(
                archive(db, () =>
                    Promise.reject(new Error('statement timeout'))
                )
            ).rejects.toThrow('statement timeout')
            untouched(state)
        })

        test('when resetting the peaks fails, and the retry then archives the original peak', async () => {
            const { db, state } = setup()
            state.failOn = 'peak reset'

            await expect(archive(db)).rejects.toThrow('connection terminated')
            untouched(state)

            state.failOn = null
            await archive(db)

            expect(state.archives).toEqual([
                expect.objectContaining({
                    peakedLp: 210,
                    rank: 'MASTER I',
                    summonerId: 'a',
                }),
            ])
            expect(state.summoners[0]).toMatchObject({
                peakedLp: 40,
                peakedRank: 'DIAMOND II',
            })
            expect(state.windows[0]!.isArchived).toBe(true)
        })

        test('a failing region does not undo the regions archived before it', async () => {
            const { db, state } = fakeDb({
                summonerRows: [
                    summoner('a', 'EUW', ['GOLD I', 5], ['MASTER I', 210]),
                    summoner('k', 'KR', ['GOLD I', 5], ['MASTER I', 300]),
                ],
                windows: [
                    {
                        endAt: past,
                        id: 1,
                        isArchived: false,
                        regionCode: 'EUW',
                    },
                    { endAt: past, id: 2, isArchived: false, regionCode: 'KR' },
                ],
            })

            await expect(
                archive(db, (_split, region) =>
                    region === 'KR'
                        ? Promise.reject(new Error('statement timeout'))
                        : Promise.resolve()
                )
            ).rejects.toThrow('statement timeout')

            expect(state.archives.map(row => row.summonerId)).toEqual(['a'])
            expect(state.windows.map(window => window.isArchived)).toEqual([
                true,
                false,
            ])
            expect(state.summoners.find(row => row.id === 'k')).toMatchObject({
                peakedLp: 300,
                peakedRank: 'MASTER I',
            })
        })
    })

    test('does nothing without a current split', async () => {
        const { db, state } = fakeDb({
            hasSplit: false,
            summonerRows: [
                summoner('a', 'EUW', ['GOLD I', 1], ['MASTER I', 99]),
            ],
            windows: [],
        })

        await archive(db)

        expect(state.transactions).toBe(0)
        expect(state.summoners[0]).toMatchObject({
            peakedLp: 99,
            peakedRank: 'MASTER I',
        })
    })
})
