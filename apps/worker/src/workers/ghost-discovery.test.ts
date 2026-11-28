import type { Database } from '@prosbase/db'

import { deletedSummoners, matchInfo, summoners } from '@prosbase/db'
import { describe, expect, spyOn, test } from 'bun:test'

import type { BelowTierMemory } from './ghost-discovery.ts'

import { createLogger } from '../runtime/logger.ts'
import {
    processGhostDiscovery,
    promotionRow,
    redisBelowTierMemory,
} from './ghost-discovery.ts'

type Row = Record<string, unknown>

const candidate = (puuid: string) => ({
    appearances: 12,
    gameName: puuid,
    platform: 'EUW1',
    puuid,
    tagLine: 'EUW',
})

function fakeDb({
    candidates,
    deleted = [],
    stored = [],
}: {
    candidates: Row[]
    deleted?: string[]
    stored?: string[]
}) {
    const inserted: Row[] = []

    const db = {
        insert: (table: unknown) => ({
            values: (rows: Row[]) => ({
                onConflictDoNothing: () => {
                    if (table !== summoners)
                        return Promise.reject(new Error('unexpected insert'))
                    inserted.push(...rows)
                    return Promise.resolve()
                },
            }),
        }),
        select: () => ({
            from: (table: unknown) => {
                if (table === matchInfo) {
                    const grouped = {
                        groupBy: () => grouped,
                        having: () => grouped,
                        limit: () => Promise.resolve(candidates),
                        orderBy: () => grouped,
                    }
                    return { innerJoin: () => ({ where: () => grouped }) }
                }
                if (table === summoners)
                    return {
                        where: () =>
                            Promise.resolve(stored.map(id => ({ id }))),
                    }
                if (table === deletedSummoners)
                    return {
                        where: () =>
                            Promise.resolve(deleted.map(puuid => ({ puuid }))),
                    }
                throw new Error('unexpected select')
            },
        }),
        update: () => ({ set: () => ({ where: () => Promise.resolve([]) }) }),
    }

    return { db: db as unknown as Database, inserted }
}

function memory(known: string[] = []) {
    const remembered = new Set(known)
    const store: BelowTierMemory = {
        recent: puuids =>
            Promise.resolve(
                new Set(puuids.filter(puuid => remembered.has(puuid)))
            ),
        remember: puuids => {
            for (const puuid of puuids) remembered.add(puuid)
            return Promise.resolve()
        },
    }
    return { remembered, store }
}

const diamond = () =>
    Promise.resolve([
        {
            leaguePoints: 50,
            losses: 5,
            queueType: 'RANKED_SOLO_5x5',
            rank: 'I',
            tier: 'DIAMOND',
            wins: 10,
        },
    ])

const master = () =>
    Promise.resolve([
        {
            leaguePoints: 100,
            losses: 5,
            queueType: 'RANKED_SOLO_5x5',
            rank: 'I',
            tier: 'MASTER',
            wins: 10,
        },
    ])

describe('processGhostDiscovery', () => {
    test('promotes a high-elo account that is not stored yet', async () => {
        const { db, inserted } = fakeDb({
            candidates: [candidate('new-ghost')],
        })

        await processGhostDiscovery({
            belowTierMemory: memory().store,
            db,
            getLeagueEntriesByPuuid: master,
        })

        expect(inserted.map(row => row.id)).toEqual(['new-ghost'])
    })

    test('links the earlier games of the accounts it promoted, after storing them', async () => {
        const { db, inserted } = fakeDb({
            candidates: [candidate('new-ghost'), candidate('stored-one')],
            stored: ['stored-one'],
        })
        const linked: string[][] = []

        await processGhostDiscovery({
            belowTierMemory: memory().store,
            db,
            getLeagueEntriesByPuuid: master,
            linkEarlierMatches: (_db, puuids) => {
                expect(inserted.map(row => row.id)).toEqual(['new-ghost'])
                linked.push(puuids)
                return Promise.resolve()
            },
        })

        expect(linked).toEqual([['new-ghost']])
    })

    test('links nothing when nobody was promoted', async () => {
        const { db } = fakeDb({
            candidates: [candidate('stored-one')],
            stored: ['stored-one'],
        })
        const linked: string[][] = []

        await processGhostDiscovery({
            belowTierMemory: memory().store,
            db,
            getLeagueEntriesByPuuid: master,
            linkEarlierMatches: (_db, puuids) =>
                Promise.resolve(void linked.push(puuids)),
        })

        expect(linked).toEqual([])
    })

    test('never brings back an account an admin deleted', async () => {
        const lookups: string[] = []
        const { db, inserted } = fakeDb({
            candidates: [candidate('deleted-one'), candidate('new-ghost')],
            deleted: ['deleted-one'],
        })

        await processGhostDiscovery({
            belowTierMemory: memory().store,
            db,
            getLeagueEntriesByPuuid: async (puuid: string) => {
                lookups.push(puuid)
                return master()
            },
        })

        expect(lookups).toEqual(['new-ghost'])
        expect(inserted.map(row => row.id)).toEqual(['new-ghost'])
    })

    test('remembers an account below Master and skips it on the next cycles', async () => {
        const lookups: string[] = []
        const { remembered, store } = memory()
        const run = async () => {
            const { db } = fakeDb({ candidates: [candidate('diamond-one')] })
            await processGhostDiscovery({
                belowTierMemory: store,
                db,
                getLeagueEntriesByPuuid: async (puuid: string) => {
                    lookups.push(puuid)
                    return diamond()
                },
            })
        }

        await run()
        await run()

        expect(lookups).toEqual(['diamond-one'])
        expect([...remembered]).toEqual(['diamond-one'])
    })

    test('does not remember an account whose match platform is unknown as below Master', async () => {
        const { remembered, store } = memory()
        const { db } = fakeDb({
            candidates: [{ ...candidate('far-away'), platform: 'XX9' }],
        })
        const info = spyOn(
            createLogger('ghost-discovery'),
            'info'
        ).mockImplementation(() => undefined)

        try {
            await processGhostDiscovery({
                belowTierMemory: store,
                db,
                getLeagueEntriesByPuuid: master,
            })

            expect([...remembered]).toEqual([])
            expect(info.mock.calls.map(([fields]) => fields)).toContainEqual(
                expect.objectContaining({ belowTier: 0, unknownPlatform: 1 })
            )
        } finally {
            info.mockRestore()
        }
    })

    test('does not remember an account whose lookup failed, so it is tried again', async () => {
        const { remembered, store } = memory()
        const { db } = fakeDb({ candidates: [candidate('flaky')] })

        await processGhostDiscovery({
            belowTierMemory: store,
            db,
            getLeagueEntriesByPuuid: () =>
                Promise.reject(new Error('Riot 503')),
        })

        expect(remembered.size).toBe(0)
    })

    test('never looks up the shared bot puuid', async () => {
        const lookups: string[] = []
        const { db } = fakeDb({
            candidates: [candidate('BOT'), candidate('new-ghost')],
        })

        await processGhostDiscovery({
            belowTierMemory: memory().store,
            db,
            getLeagueEntriesByPuuid: async (puuid: string) => {
                lookups.push(puuid)
                return master()
            },
        })

        expect(lookups).toEqual(['new-ghost'])
    })
})

describe('redisBelowTierMemory', () => {
    test('remembers accounts for six hours and reports only those', async () => {
        const values = new Map<string, string>()
        const expiries = new Map<string, number>()
        const redis = {
            mget: (keys: string[]) =>
                Promise.resolve(keys.map(key => values.get(key) ?? null)),
            multi: () => {
                const ops: [string, number][] = []
                const tx = {
                    exec: () => {
                        for (const [key, seconds] of ops) {
                            values.set(key, '1')
                            expiries.set(key, seconds)
                        }
                        return Promise.resolve([])
                    },
                    set: (
                        key: string,
                        _value: string,
                        _mode: 'EX',
                        seconds: number
                    ) => {
                        ops.push([key, seconds])
                        return tx
                    },
                }
                return tx
            },
        }
        const store = redisBelowTierMemory(
            redis as unknown as Parameters<typeof redisBelowTierMemory>[0]
        )

        await store.remember(['a'])

        expect([...(await store.recent(['a', 'b']))]).toEqual(['a'])
        expect([...expiries.values()]).toEqual([6 * 60 * 60])
    })
})

describe('promotionRow', () => {
    const entry = (queueType: string, tier: string) => ({
        leaguePoints: 321,
        losses: 30,
        queueType,
        rank: 'I',
        tier,
        wins: 40,
    })

    test('promotes a solo queue account at Master or above with its rank as peak', () => {
        expect(
            promotionRow(candidate('pro'), 'EUW', [
                entry('RANKED_FLEX_SR', 'IRON'),
                entry('RANKED_SOLO_5x5', 'master'),
            ])
        ).toEqual({
            gameName: 'pro',
            id: 'pro',
            leaguePoints: 321,
            losses: 30,
            peakedLp: 321,
            peakedRank: 'MASTER I',
            rank: 'MASTER I',
            region: 'EUW',
            tagLine: 'EUW',
            wins: 40,
        })
    })

    test.each([
        ['below Master', [entry('RANKED_SOLO_5x5', 'DIAMOND')]],
        ['ranked only in flex', [entry('RANKED_FLEX_SR', 'CHALLENGER')]],
        ['unranked', []],
    ])('leaves an account %s out', (_case, entries) => {
        expect(promotionRow(candidate('ladder'), 'EUW', entries)).toBeNull()
    })
})
