import { Worker } from 'bullmq'
import { db, summoners, matchList, matchListSummoner } from '@prosbase/db'
import { eq, isNotNull } from 'drizzle-orm'
import { redis } from '../redis.ts'
import { matchProcessQueue } from '../queues/index.ts'
import { getMatchIdsByPuuid } from '@prosbase/riot-api'

export const matchCollectionWorker = new Worker(
    'match-collection',
    async () => {
        console.log('[MatchCollection] Starting collection cycle')

        const activeSummoners = await db.select().from(summoners).where(isNotNull(summoners.playerId))
        let newMatches = 0

        for (const s of activeSummoners) {
            try {
                const matchIds = await getMatchIdsByPuuid(s.id, s.region)

                for (const mId of matchIds) {
                    const region = mId.split('_')[0]
                    const [inserted] = await db
                        .insert(matchList)
                        .values({ matchId: mId, region })
                        .onConflictDoNothing()
                        .returning({ id: matchList.id })

                    const actualMatchId = inserted?.id || (await db.query.matchList.findFirst({ where: eq(matchList.matchId, mId) }))?.id

                    if (actualMatchId) {
                        await db
                            .insert(matchListSummoner)
                            .values({ matchListId: actualMatchId, summonerId: s.id })
                            .onConflictDoNothing()
                    }

                    if (inserted) {
                        await matchProcessQueue.add(
                            `process-${mId}`,
                            { matchListId: inserted.id, matchId: mId },
                            { removeOnComplete: true, removeOnFail: 1000, attempts: 3, backoff: { type: 'exponential', delay: 30000 } },
                        )
                        newMatches++
                    }
                }
            } catch (err: any) {
                console.error(`[MatchCollection] Error for ${s.gameName}:`, err.message)
            }
        }

        console.log(`[MatchCollection] Found ${newMatches} new matches, queued for processing`)
    },
    { connection: redis, concurrency: 1 },
)
