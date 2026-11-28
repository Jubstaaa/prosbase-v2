import type { Database } from '@prosbase/db'
import type { ConnectionOptions, Queue } from 'bullmq'

import { db, matchList, matchListSummoner, summoners } from '@prosbase/db'
import { getMatchIdsByPuuid } from '@prosbase/riot-api'
import { Worker } from 'bullmq'
import { and, desc, eq, gt, inArray, isNotNull, or, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit'

import type { MatchProcessPayload } from './match-process.ts'

import { QUEUE_NAMES, SWEEP_WORKER_OPTIONS } from '../queues.ts'
import { createLogger } from '../runtime/logger.ts'

const log = createLogger('match-collection')

const RIOT_PARALLEL = 10
const INSERT_CHUNK = 500
const LOOKUP_CHUNK = 1000
const SWEEP_LIMIT = 300

export interface MatchCollectionDeps {
    db: Database
    getMatchIdsByPuuid: typeof getMatchIdsByPuuid
    matchProcessQueue: Pick<Queue, 'addBulk'>
}

const defaultDeps: Omit<MatchCollectionDeps, 'matchProcessQueue'> = {
    db,
    getMatchIdsByPuuid,
}

export function createMatchCollectionWorker(
    connection: ConnectionOptions,
    deps: Pick<MatchCollectionDeps, 'matchProcessQueue'>
) {
    return new Worker(
        QUEUE_NAMES.matchCollection,
        () => processMatchCollection(deps),
        { connection, ...SWEEP_WORKER_OPTIONS }
    )
}

export async function processMatchCollection(
    overrides: Partial<MatchCollectionDeps> &
        Pick<MatchCollectionDeps, 'matchProcessQueue'>
) {
    const deps = { ...defaultDeps, ...overrides }
    const { db, getMatchIdsByPuuid } = deps

    log.debug('Starting collection cycle')

    const activeSummoners = await db
        .select()
        .from(summoners)
        .where(isNotNull(summoners.playerId))

    const pairs: { matchId: string; summonerId: string }[] = []
    let errors = 0

    for (const group of chunk(activeSummoners, RIOT_PARALLEL)) {
        const results = await Promise.allSettled(
            group.map(async summonerRow => ({
                matchIds: await getMatchIdsByPuuid(
                    summonerRow.id,
                    summonerRow.region
                ),
                summonerId: summonerRow.id,
            }))
        )

        for (const [resultIndex, result] of results.entries()) {
            if (result.status !== 'fulfilled') {
                errors++
                const summoner = group[resultIndex]
                if (summoner === undefined) continue
                log.warn(
                    { err: result.reason, summonerId: summoner.id },
                    `Match list for ${summoner.gameName} failed`
                )
                continue
            }

            for (const matchId of result.value.matchIds) {
                pairs.push({ matchId, summonerId: result.value.summonerId })
            }
        }
    }

    const matchIds = [...new Set(pairs.map(pair => pair.matchId))]

    const insertedIds = new Map<string, number>()

    for (const group of chunk(matchIds, INSERT_CHUNK)) {
        const inserted = await db
            .insert(matchList)
            .values(
                group.map(matchId => ({
                    matchId,
                    region: matchId.split('_')[0] ?? 'UNKNOWN',
                }))
            )
            .onConflictDoNothing()
            .returning({ id: matchList.id, matchId: matchList.matchId })

        for (const row of inserted) insertedIds.set(row.matchId, row.id)
    }

    const idByMatchId = new Map(insertedIds)

    for (const group of chunk(matchIds, LOOKUP_CHUNK)) {
        const pending = group.filter(matchId => !idByMatchId.has(matchId))
        if (pending.length === 0) continue

        const rows = await db
            .select({ id: matchList.id, matchId: matchList.matchId })
            .from(matchList)
            .where(inArray(matchList.matchId, pending))

        for (const row of rows) idByMatchId.set(row.matchId, row.id)
    }

    const links = [
        ...new Map(
            pairs.map(pair => [
                `${pair.matchId}:${pair.summonerId}`,
                {
                    matchListId: idByMatchId.get(pair.matchId),
                    summonerId: pair.summonerId,
                },
            ])
        ).values(),
    ].filter(
        (link): link is { matchListId: number; summonerId: string } =>
            link.matchListId !== undefined
    )

    for (const group of chunk(links, INSERT_CHUNK)) {
        await db.insert(matchListSummoner).values(group).onConflictDoNothing()
    }

    const queued = await queueUnfetchedMatches(deps)

    log.info(
        { errors, new: insertedIds.size, queued, seen: matchIds.length },
        `${matchIds.length} matches seen, ${insertedIds.size} new, ${queued} unfetched queued, ${errors} errors`
    )
}

async function queueUnfetchedMatches({
    db,
    matchProcessQueue,
}: MatchCollectionDeps) {
    const pending = await db
        .select({ id: matchList.id, matchId: matchList.matchId })
        .from(matchList)
        .where(
            and(
                or(
                    eq(matchList.isFetchedMatchInfo, false),
                    eq(matchList.isFetchedMatchTimeline, false)
                ),
                gt(matchList.createdAt, sql`now() - interval '7 days'`)
            )
        )
        .orderBy(desc(matchList.id))
        .limit(SWEEP_LIMIT)

    if (pending.length > 0) {
        await matchProcessQueue.addBulk(
            pending.map(row => ({
                data: {
                    matchId: row.matchId,
                    matchListId: row.id,
                } satisfies MatchProcessPayload,
                name: `process-${row.matchId}`,
                opts: {
                    attempts: 3,
                    backoff: { delay: 30000, type: 'exponential' as const },
                    jobId: row.matchId,
                    removeOnComplete: true,
                    removeOnFail: true,
                },
            }))
        )
    }

    return pending.length
}
