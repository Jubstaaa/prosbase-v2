import { Worker } from 'bullmq'
import { db, summoners } from '@prosbase/db'
import { redis } from '../redis.ts'
import { getChallengerLeague, getAccountByPuuid } from '@prosbase/riot-api'
import { SUMMONER_REGIONS } from '@prosbase/types'

export const leaderboardUpdateWorker = new Worker(
    'leaderboard-update',
    async () => {
        console.log('[Leaderboard] Starting update cycle')

        for (const region of SUMMONER_REGIONS) {
            try {
                console.log(`[Leaderboard] Fetching Challenger for ${region.code}...`)
                const challenger = await getChallengerLeague(region.code)

                let inserted = 0
                let updated = 0

                for (const entry of challenger.entries) {
                    if (!entry.puuid) continue

                    try {
                        const account = await getAccountByPuuid(entry.puuid, region.region)

                        await db
                            .insert(summoners)
                            .values({
                                id: entry.puuid,
                                gameName: account.gameName,
                                tagLine: account.tagLine,
                                region: region.code,
                                rank: 'CHALLENGER I',
                                leaguePoints: entry.leaguePoints,
                                wins: entry.wins,
                                losses: entry.losses,
                            })
                            .onConflictDoUpdate({
                                target: summoners.id,
                                set: {
                                    gameName: account.gameName,
                                    tagLine: account.tagLine,
                                    rank: 'CHALLENGER I',
                                    leaguePoints: entry.leaguePoints,
                                    wins: entry.wins,
                                    losses: entry.losses,
                                    updatedAt: new Date(),
                                },
                            })

                        inserted++
                    } catch (err: any) {
                        updated++
                    }
                }

                console.log(`[Leaderboard] ${region.code}: ${inserted} upserted, ${updated} errors`)
            } catch (err: any) {
                console.error(`[Leaderboard] Error for ${region.code}:`, err.message)
            }
        }
    },
    { connection: redis, concurrency: 1 },
)
