import { Worker } from 'bullmq'
import { db, summoners, matchList, matchListSummoner } from '@prosbase/db'
import { inArray, isNotNull } from 'drizzle-orm'
import { redis } from '../redis.ts'
import { matchProcessQueue } from '../queues/index.ts'
import { getMatchIdsByPuuid } from '@prosbase/riot-api'

const RIOT_PARALLEL = 10
const INSERT_CHUNK = 500
const LOOKUP_CHUNK = 1000

export const matchCollectionWorker = new Worker(
    'match-collection',
    async () => {
        console.log('[MatchCollection] Starting collection cycle')

        const activeSummoners = await db.select().from(summoners).where(isNotNull(summoners.playerId))

        const pairs: Array<{ summonerId: string; matchId: string }> = []
        let errors = 0

        for (let index = 0; index < activeSummoners.length; index += RIOT_PARALLEL) {
            const chunk = activeSummoners.slice(index, index + RIOT_PARALLEL)
            const results = await Promise.allSettled(chunk.map(async (summonerRow) => ({
                summonerId: summonerRow.id,
                matchIds: await getMatchIdsByPuuid(summonerRow.id, summonerRow.region),
            })))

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

        if (matchIds.length === 0) {
            console.log(`[MatchCollection] No matches returned, ${errors} errors`)
            return
        }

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

        const links = [...new Map(pairs.map((pair) => [
            `${pair.matchId}:${pair.summonerId}`,
            { matchListId: idByMatchId.get(pair.matchId), summonerId: pair.summonerId },
        ])).values()]
            .filter((link): link is { matchListId: number; summonerId: string } => link.matchListId !== undefined)

        for (let index = 0; index < links.length; index += INSERT_CHUNK) {
            await db
                .insert(matchListSummoner)
                .values(links.slice(index, index + INSERT_CHUNK))
                .onConflictDoNothing()
        }

        if (insertedIds.size > 0) {
            await matchProcessQueue.addBulk([...insertedIds].map(([matchId, matchListId]) => ({
                name: `process-${matchId}`,
                data: { matchListId, matchId },
                opts: { removeOnComplete: true, removeOnFail: 1000, attempts: 3, backoff: { type: 'exponential' as const, delay: 30000 } },
            })))
        }

        console.log(`[MatchCollection] ${matchIds.length} matches seen, ${insertedIds.size} new queued, ${errors} errors`)
    },
    { connection: redis, concurrency: 1, lockDuration: 600000, lockRenewTime: 300000 },
)
