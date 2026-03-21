import { Worker } from 'bullmq'
import { db, summoners, summonerRegions, matchList, matchListSummoner } from '@prosbase/db'
import { eq, isNotNull, and } from 'drizzle-orm'
import { getMatchIdsByPuuid } from '@prosbase/riot-api'
import type { Region } from '@prosbase/types'
import { RANKED_SOLO_QUEUE_ID } from '@prosbase/types'
import { redis } from '../redis.ts'

const API_KEY = process.env.RIOT_API_KEY!

export const matchCollectionWorker = new Worker(
    'match-collection',
    async () => {
        console.log('[MatchCollection] Starting collection cycle')

        const allSummoners = await db
            .select({
                id: summoners.id,
                puuid: summoners.puuid,
                region: summonerRegions.region,
            })
            .from(summoners)
            .innerJoin(summonerRegions, eq(summoners.summonerRegionId, summonerRegions.id))
            .where(and(isNotNull(summoners.playerId), isNotNull(summoners.puuid)))

        let collected = 0

        for (const summoner of allSummoners) {
            try {
                const matchIds = await getMatchIdsByPuuid(
                    summoner.puuid!,
                    summoner.region as Region,
                    API_KEY,
                    5,
                )

                for (const matchId of matchIds) {
                    const existing = await db
                        .select({ id: matchList.id })
                        .from(matchList)
                        .where(eq(matchList.matchId, matchId))
                        .limit(1)

                    if (existing.length > 0) {
                        const existingLink = await db
                            .select({ id: matchListSummoner.id })
                            .from(matchListSummoner)
                            .where(
                                and(
                                    eq(matchListSummoner.matchListId, existing[0]!.id),
                                    eq(matchListSummoner.summonerId, summoner.id),
                                ),
                            )
                            .limit(1)

                        if (existingLink.length === 0) {
                            await db.insert(matchListSummoner).values({
                                matchListId: existing[0]!.id,
                                summonerId: summoner.id,
                            })
                        }
                        continue
                    }

                    const regionCode = matchId.split('_')[0]!

                    const [inserted] = await db
                        .insert(matchList)
                        .values({
                            matchId,
                            region: regionCode,
                            queueId: RANKED_SOLO_QUEUE_ID,
                            isFetchedMatchInfo: false,
                            isFetchedMatchTimeline: false,
                        })
                        .returning({ id: matchList.id })

                    if (inserted) {
                        await db.insert(matchListSummoner).values({
                            matchListId: inserted.id,
                            summonerId: summoner.id,
                        })
                        collected++
                    }
                }
            } catch {
                // skip summoner on error
            }
        }

        console.log(`[MatchCollection] Collected ${collected} new matches`)
    },
    { connection: redis, concurrency: 1 },
)
