import { Worker } from 'bullmq'
import { db, summoners } from '@prosbase/db'
import { eq, and } from 'drizzle-orm'
import { redis } from '../redis.ts'
import { getChallengerLeague } from '@prosbase/riot-api'
import { SUMMONER_REGIONS } from '@prosbase/types'

export const leaderboardUpdateWorker = new Worker(
    'leaderboard-update',
    async () => {
        console.log('[Leaderboard] Starting update cycle')

        for (const region of SUMMONER_REGIONS) {
            try {
                console.log(`[Leaderboard] Fetching Challenger for ${region.code}...`)
                const challenger = await getChallengerLeague(region.code)
                
                for (const entry of challenger.entries) {
                    await db
                        .insert(summoners)
                        .values({
                            id: 'TBD',
                            gameName: entry.summonerName,
                            tagLine: region.code,
                            region: region.code,
                            summonerId: entry.summonerId,
                            rank: 'CHALLENGER I',
                            leaguePoints: entry.leaguePoints,
                            wins: entry.wins,
                            losses: entry.losses,
                        })
                        .onConflictDoUpdate({
                            target: [summoners.gameName, summoners.tagLine, summoners.region],
                            set: {
                                leaguePoints: entry.leaguePoints,
                                wins: entry.wins,
                                losses: entry.losses,
                                updatedAt: new Date(),
                            },
                        })
                }
            } catch (err: any) {
                console.error(`[Leaderboard] Error for ${region.code}:`, err.message)
            }
        }
    },
    { connection: redis, concurrency: 1 },
)
