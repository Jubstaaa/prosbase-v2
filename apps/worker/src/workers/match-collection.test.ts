import type { Database } from '@prosbase/db'

import { matchList, matchListSummoner, summoners } from '@prosbase/db'
import { describe, expect, test } from 'bun:test'

import type { MatchCollectionDeps } from './match-collection.ts'

import { processMatchCollection } from './match-collection.ts'

type Row = Record<string, unknown>

function fakeDb(tracked: Row[]) {
    const state = { links: [] as Row[], matches: [] as Row[] }

    const db = {
        insert: (table: unknown) => ({
            values: (rows: Row[]) => ({
                onConflictDoNothing: () => {
                    if (table === matchListSummoner) {
                        for (const row of rows) {
                            if (
                                !state.links.some(
                                    link =>
                                        link.matchListId === row.matchListId &&
                                        link.summonerId === row.summonerId
                                )
                            )
                                state.links.push(row)
                        }
                        return Promise.resolve()
                    }
                    if (table !== matchList)
                        throw new Error('unexpected insert')

                    const inserted: Row[] = []
                    for (const row of rows) {
                        if (
                            state.matches.some(
                                match => match.matchId === row.matchId
                            )
                        )
                            continue
                        inserted.push({ ...row, id: state.matches.length + 1 })
                        state.matches.push(inserted.at(-1)!)
                    }
                    return {
                        returning: () =>
                            Promise.resolve(
                                inserted.map(({ id, matchId }) => ({
                                    id,
                                    matchId,
                                }))
                            ),
                    }
                },
            }),
        }),
        select: () => ({
            from: (table: unknown) => {
                if (table === summoners)
                    return { where: () => Promise.resolve(tracked) }
                if (table !== matchList) throw new Error('unexpected select')

                const rows = state.matches.map(({ id, matchId }) => ({
                    id,
                    matchId,
                }))
                return {
                    where: () =>
                        Object.assign(Promise.resolve(rows), {
                            orderBy: () => ({
                                limit: () => Promise.resolve(rows),
                            }),
                        }),
                }
            },
        }),
    }

    return { db: db as unknown as Database, state }
}

function setup(matchIdsBySummoner: Record<string, Error | string[]>) {
    const tracked = Object.keys(matchIdsBySummoner).map(id => ({
        gameName: id,
        id,
        region: 'kr',
    }))
    const { db, state } = fakeDb(tracked)
    const queued: Parameters<
        MatchCollectionDeps['matchProcessQueue']['addBulk']
    >[0][] = []

    const deps: MatchCollectionDeps = {
        db,
        getMatchIdsByPuuid: puuid => {
            const answer = matchIdsBySummoner[puuid]!
            return answer instanceof Error
                ? Promise.reject(answer)
                : Promise.resolve(answer)
        },
        matchProcessQueue: {
            addBulk: jobs => {
                queued.push(jobs)
                return Promise.resolve([])
            },
        },
    }

    return { deps, queued, state }
}

describe('processMatchCollection', () => {
    test('stores a match shared by two tracked accounts once, linked to both', async () => {
        const { deps, state } = setup({
            chovy: ['KR_2'],
            faker: ['KR_1', 'KR_2'],
        })

        await processMatchCollection(deps)

        expect(state.matches.map(match => match.matchId).sort()).toEqual([
            'KR_1',
            'KR_2',
        ])
        expect(state.links).toHaveLength(3)
    })

    test('a second cycle adds no rows and re-queues the unfetched matches under the same job ids', async () => {
        const { deps, queued, state } = setup({
            chovy: ['KR_2'],
            faker: ['KR_1', 'KR_2'],
        })

        await processMatchCollection(deps)
        await processMatchCollection(deps)

        expect(state.matches).toHaveLength(2)
        expect(state.links).toHaveLength(3)
        expect(queued).toHaveLength(2)
        expect(queued[1]!.map(job => job.opts?.jobId).sort()).toEqual([
            'KR_1',
            'KR_2',
        ])
        expect(queued[1]!.map(job => job.opts?.jobId)).toEqual(
            queued[0]!.map(job => job.opts?.jobId)
        )
        expect(queued[0]![0]).toMatchObject({
            data: {
                matchId: expect.stringMatching(/^KR_/),
                matchListId: expect.any(Number),
            },
            opts: { attempts: 3, removeOnComplete: true, removeOnFail: true },
        })
    })

    test('one account whose Riot call fails does not cost the other accounts their matches', async () => {
        const { deps, state } = setup({
            chovy: ['KR_2'],
            faker: new Error('Request failed with status code 503'),
        })

        await processMatchCollection(deps)

        expect(state.matches.map(match => match.matchId)).toEqual(['KR_2'])
        expect(state.links).toEqual([{ matchListId: 1, summonerId: 'chovy' }])
    })
})
