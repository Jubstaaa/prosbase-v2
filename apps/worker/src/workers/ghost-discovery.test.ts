import { describe, expect, test } from 'bun:test'
import { deletedSummoners, matchInfo, summoners } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { processGhostDiscovery } from './ghost-discovery.ts'

type Row = Record<string, unknown>

const candidate = (puuid: string) => ({ puuid, gameName: puuid, tagLine: 'EUW', platform: 'EUW1', appearances: 12 })

function fakeDb({ candidates, stored = [], deleted = [] }: { candidates: Row[]; stored?: string[]; deleted?: string[] }) {
    const inserted: Row[] = []

    const db = {
        // The default linkEarlierMatches runs against this fake too; it has nothing to link.
        update: () => ({ set: () => ({ where: async () => [] }) }),
        select: () => ({
            from: (table: unknown) => {
                if (table === matchInfo) {
                    const grouped = { groupBy: () => grouped, having: () => grouped, orderBy: () => grouped, limit: async () => candidates }
                    return { innerJoin: () => ({ where: () => grouped }) }
                }
                if (table === summoners) return { where: async () => stored.map((id) => ({ id })) }
                if (table === deletedSummoners) return { where: async () => deleted.map((puuid) => ({ puuid })) }
                throw new Error('unexpected select')
            },
        }),
        insert: (table: unknown) => ({
            values: (rows: Row[]) => ({
                onConflictDoNothing: async () => {
                    if (table !== summoners) throw new Error('unexpected insert')
                    inserted.push(...rows)
                },
            }),
        }),
    }

    return { db: db as unknown as Database, inserted }
}

const master = async () => [{ queueType: 'RANKED_SOLO_5x5', tier: 'MASTER', rank: 'I', leaguePoints: 100, wins: 10, losses: 5 }]

describe('processGhostDiscovery', () => {
    test('promotes a high-elo account that is not stored yet', async () => {
        const { db, inserted } = fakeDb({ candidates: [candidate('new-ghost')] })

        await processGhostDiscovery({ db, getLeagueEntriesByPuuid: master })

        expect(inserted.map((row) => row.id)).toEqual(['new-ghost'])
    })

    test('links the earlier games of the accounts it promoted, after storing them', async () => {
        const { db, inserted } = fakeDb({ candidates: [candidate('new-ghost'), candidate('stored-one')], stored: ['stored-one'] })
        const linked: string[][] = []

        await processGhostDiscovery({
            db,
            getLeagueEntriesByPuuid: master,
            linkEarlierMatches: async (_db, puuids) => {
                expect(inserted.map((row) => row.id)).toEqual(['new-ghost'])
                linked.push(puuids)
            },
        })

        expect(linked).toEqual([['new-ghost']])
    })

    test('links nothing when nobody was promoted', async () => {
        const { db } = fakeDb({ candidates: [candidate('stored-one')], stored: ['stored-one'] })
        const linked: string[][] = []

        await processGhostDiscovery({
            db,
            getLeagueEntriesByPuuid: master,
            linkEarlierMatches: async (_db, puuids) => void linked.push(puuids),
        })

        expect(linked).toEqual([])
    })

    test('never brings back an account an admin deleted', async () => {
        const lookups: string[] = []
        const { db, inserted } = fakeDb({ candidates: [candidate('deleted-one'), candidate('new-ghost')], deleted: ['deleted-one'] })

        await processGhostDiscovery({
            db,
            getLeagueEntriesByPuuid: async (puuid: string) => {
                lookups.push(puuid)
                return master()
            },
        })

        expect(lookups).toEqual(['new-ghost'])
        expect(inserted.map((row) => row.id)).toEqual(['new-ghost'])
    })
})
