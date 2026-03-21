import { Worker } from 'bullmq'
import { db, summoners, summonerRegions, ranks } from '@prosbase/db'
import { eq, isNotNull, and } from 'drizzle-orm'
import { getLeagueEntriesByPuuid, getSummonerByPuuid } from '@prosbase/riot-api'
import { redis } from '../redis.ts'

const API_KEY = process.env.RIOT_API_KEY!

export const leaderboardUpdateWorker = new Worker(
    'leaderboard-update',
    async () => {
        console.log('[Leaderboard] Starting update cycle')

        const allSummoners = await db
            .select({
                id: summoners.id,
                puuid: summoners.puuid,
                region: summonerRegions.region,
                peakedLp: summoners.peakedLp,
                peakedRank: summoners.peakedRank,
                rank: summoners.rank,
            })
            .from(summoners)
            .innerJoin(summonerRegions, eq(summoners.summonerRegionId, summonerRegions.id))
            .where(and(isNotNull(summoners.playerId), isNotNull(summoners.puuid)))

        let updated = 0
        let errors = 0

        for (const summoner of allSummoners) {
            try {
                const summonerData = await getSummonerByPuuid(
                    summoner.puuid!,
                    summoner.region,
                    API_KEY,
                )

                const leagueEntries = await getLeagueEntriesByPuuid(
                    summoner.puuid!,
                    summoner.region,
                    API_KEY,
                )

                const soloQ = leagueEntries.find(
                    (entry) => entry.queueType === 'RANKED_SOLO_5x5',
                )

                const currentRank = soloQ
                    ? `${soloQ.tier} ${soloQ.rank}`
                    : 'UNRANKED'
                const currentLp = soloQ?.leaguePoints ?? 0
                const wins = soloQ?.wins ?? 0
                const losses = soloQ?.losses ?? 0

                const allRanks = await db.select().from(ranks)
                const rankMap = new Map(allRanks.map((r) => [r.id, r.order ?? 0]))
                const currentRankOrder = rankMap.get(currentRank) ?? 0
                const peakedRankOrder = rankMap.get(summoner.peakedRank ?? '') ?? 0

                const shouldUpdatePeak =
                    currentRankOrder > peakedRankOrder ||
                    (currentRankOrder === peakedRankOrder && currentLp > summoner.peakedLp)

                await db
                    .update(summoners)
                    .set({
                        rank: currentRank,
                        leaguePoints: currentLp,
                        wins,
                        losses,
                        profileIcon: summonerData.profileIconId,
                        summonerLevel: summonerData.summonerLevel,
                        updatedAt: new Date(),
                        ...(shouldUpdatePeak
                            ? {
                                peakedLp: currentLp,
                                peakedRank: currentRank,
                                peakedWins: wins,
                                peakedLosses: losses,
                            }
                            : {}),
                    })
                    .where(eq(summoners.id, summoner.id))

                updated++
            } catch (error) {
                errors++
            }
        }

        console.log(`[Leaderboard] Done: ${updated} updated, ${errors} errors out of ${allSummoners.length}`)
    },
    { connection: redis, concurrency: 1 },
)
