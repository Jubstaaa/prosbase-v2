import { Worker } from 'bullmq'
import type { ConnectionOptions, Queue } from 'bullmq'
import { db, summoners, matchList, matchListSummoner } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { and, desc, eq, gt, inArray, isNotNull, or, sql } from 'drizzle-orm'
import { getMatchIdsByPuuid } from '@prosbase/riot-api'

const RIOT_PARALLEL = 10
const INSERT_CHUNK = 500
const LOOKUP_CHUNK = 1000
const SWEEP_LIMIT = 300

export interface MatchCollectionDeps {
    db: Database
    getMatchIdsByPuuid: typeof getMatchIdsByPuuid
    matchProcessQueue: Pick<Queue, 'addBulk'>
}

const defaultDeps = { db, getMatchIdsByPuuid }

// Re-queues matches whose info or timeline never landed: the process died between the
// insert and the enqueue, or the job ran out of attempts. The job id is the match id, so
// a match that is still queued or running is not added twice.
async function queueUnfetchedMatches({ db, matchProcessQueue }: MatchCollectionDeps) {
    const pending = await db
        .select({ id: matchList.id, matchId: matchList.matchId })
        .from(matchList)
        .where(
            and(
                or(eq(matchList.isFetchedMatchInfo, false), eq(matchList.isFetchedMatchTimeline, false)),
                gt(matchList.createdAt, sql`now() - interval '7 days'`),
            ),
        )
        .orderBy(desc(matchList.id))
        .limit(SWEEP_LIMIT)

    if (pending.length > 0) {
        await matchProcessQueue.addBulk(
            pending.map((row) => ({
                name: `process-${row.matchId}`,
                data: { matchListId: row.id, matchId: row.matchId },
                opts: {
                    jobId: row.matchId,
                    removeOnComplete: true,
                    removeOnFail: true,
                    attempts: 3,
                    backoff: { type: 'exponential' as const, delay: 30000 },
                },
            })),
        )
    }

    return pending.length
}

export async function processMatchCollection(deps: MatchCollectionDeps) {
    const { db, getMatchIdsByPuuid } = deps

    console.log('[MatchCollection] Starting collection cycle')

    const activeSummoners = await db.select().from(summoners).where(isNotNull(summoners.playerId))

    const pairs: Array<{ summonerId: string; matchId: string }> = []
    let errors = 0

    for (let index = 0; index < activeSummoners.length; index += RIOT_PARALLEL) {
        const chunk = activeSummoners.slice(index, index + RIOT_PARALLEL)
        const results = await Promise.allSettled(
            chunk.map(async (summonerRow) => ({
                summonerId: summonerRow.id,
                matchIds: await getMatchIdsByPuuid(summonerRow.id, summonerRow.region),
            })),
        )

        for (const [resultIndex, result] of results.entries()) {
            if (result.status !== 'fulfilled') {
                errors++
                console.error(`[MatchCollection] Error for ${chunk[resultIndex]!.gameName}:`, (result.reason as Error).message)
                continue
            }

            for (const matchId of result.value.matchIds) {
                pairs.push({ summonerId: result.value.summonerId, matchId })
            }
        }
    }

    const matchIds = [...new Set(pairs.map((pair) => pair.matchId))]

    const insertedIds = new Map<string, number>()

    for (let index = 0; index < matchIds.length; index += INSERT_CHUNK) {
        const chunk = matchIds.slice(index, index + INSERT_CHUNK)
        const inserted = await db
            .insert(matchList)
            .values(chunk.map((matchId) => ({ matchId, region: matchId.split('_')[0] ?? 'UNKNOWN' })))
            .onConflictDoNothing()
            .returning({ id: matchList.id, matchId: matchList.matchId })

        for (const row of inserted) insertedIds.set(row.matchId, row.id)
    }

    const idByMatchId = new Map(insertedIds)

    for (let index = 0; index < matchIds.length; index += LOOKUP_CHUNK) {
        const chunk = matchIds.slice(index, index + LOOKUP_CHUNK).filter((matchId) => !idByMatchId.has(matchId))
        if (chunk.length === 0) continue

        const rows = await db
            .select({ id: matchList.id, matchId: matchList.matchId })
            .from(matchList)
            .where(inArray(matchList.matchId, chunk))

        for (const row of rows) idByMatchId.set(row.matchId, row.id)
    }

    const links = [
        ...new Map(
            pairs.map((pair) => [
                `${pair.matchId}:${pair.summonerId}`,
                { matchListId: idByMatchId.get(pair.matchId), summonerId: pair.summonerId },
            ]),
        ).values(),
    ].filter((link): link is { matchListId: number; summonerId: string } => link.matchListId !== undefined)

    for (let index = 0; index < links.length; index += INSERT_CHUNK) {
        await db
            .insert(matchListSummoner)
            .values(links.slice(index, index + INSERT_CHUNK))
            .onConflictDoNothing()
    }

    const queued = await queueUnfetchedMatches(deps)

    console.log(`[MatchCollection] ${matchIds.length} matches seen, ${insertedIds.size} new, ${queued} unfetched queued, ${errors} errors`)
}

export function createMatchCollectionWorker(connection: ConnectionOptions, deps: Pick<MatchCollectionDeps, 'matchProcessQueue'>) {
    return new Worker('match-collection', () => processMatchCollection({ ...defaultDeps, ...deps }), {
        connection,
        concurrency: 1,
        lockDuration: 600000,
        lockRenewTime: 300000,
    })
}
