import { Worker } from 'bullmq'
import { db, summoners } from '@prosbase/db'
import { eq, sql } from 'drizzle-orm'
import { redis } from '../redis.ts'
import { dataRedis } from '../data-redis.ts'
import { getChallengerLeague, getGrandmasterLeague, getAccountByPuuid, getSummonerByPuuid } from '@prosbase/riot-api'
import { SUMMONER_REGIONS } from '@prosbase/types'

export const leaderboardUpdateWorker = new Worker(
    'leaderboard-update',
    async () => {
        console.log('[Leaderboard] Starting update cycle')

        for (const region of SUMMONER_REGIONS) {
            try {
                console.log(`[Leaderboard] Fetching Challenger + Grandmaster for ${region.code}...`)
                const [challenger, grandmaster] = await Promise.all([
                    getChallengerLeague(region.code),
                    getGrandmasterLeague(region.code),
                ])

                const entries = [
                    ...challenger.entries.map((entry) => ({ ...entry, rankLabel: 'CHALLENGER I' })),
                    ...grandmaster.entries.map((entry) => ({ ...entry, rankLabel: 'GRANDMASTER I' })),
                ]

                let success = 0
                let errors = 0

                for (const entry of entries) {
                    if (!entry.puuid) continue

                    try {
                        const [account, summoner] = await Promise.all([
                            getAccountByPuuid(entry.puuid, region.region),
                            getSummonerByPuuid(entry.puuid, region.region),
                        ])

                        await db
                            .insert(summoners)
                            .values({
                                id: entry.puuid,
                                gameName: account.gameName,
                                tagLine: account.tagLine,
                                profileIcon: summoner.profileIconId,
                                summonerLevel: summoner.summonerLevel,
                                region: region.code,
                                rank: entry.rankLabel,
                                leaguePoints: entry.leaguePoints,
                                wins: entry.wins,
                                losses: entry.losses,
                                peakedLp: entry.leaguePoints,
                                peakedRank: entry.rankLabel,
                            })
                            .onConflictDoUpdate({
                                target: summoners.id,
                                set: {
                                    gameName: account.gameName,
                                    tagLine: account.tagLine,
                                    profileIcon: summoner.profileIconId,
                                    summonerLevel: summoner.summonerLevel,
                                    rank: entry.rankLabel,
                                    leaguePoints: entry.leaguePoints,
                                    wins: entry.wins,
                                    losses: entry.losses,
                                    peakedLp: sql`GREATEST(${summoners.peakedLp}, ${entry.leaguePoints})`,
                                    updatedAt: new Date(),
                                },
                            })

                        success++
                    } catch {
                        errors++
                    }
                }

                console.log(`[Leaderboard] ${region.code}: ${success} upserted, ${errors} errors`)
            } catch (err: any) {
                console.error(`[Leaderboard] Error for ${region.code}:`, err.message)
            }
        }

        const keys = await dataRedis.keys('leaderboard:*')
        if (keys.length > 0) await dataRedis.del(...keys)

        await db.execute(sql`
            UPDATE players p SET peak_lp = COALESCE((
                SELECT MAX(CASE s.rank
                    WHEN 'CHALLENGER I' THEN 30000
                    WHEN 'GRANDMASTER I' THEN 20000
                    WHEN 'MASTER I' THEN 10000
                    ELSE 0 END + COALESCE(s.league_points, 0))
                FROM summoners s WHERE s.player_id = p.id
            ), 0)
        `)
    },
    { connection: redis, concurrency: 1, lockDuration: 600000, lockRenewTime: 300000 },
)
