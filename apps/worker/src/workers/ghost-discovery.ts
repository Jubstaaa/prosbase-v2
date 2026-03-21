import { Worker } from 'bullmq'
import { db, summoners, summonerRegions, ranks } from '@prosbase/db'
import { eq } from 'drizzle-orm'
import { getChallengerLeague, getAccountByPuuid, getSummonerByPuuid } from '@prosbase/riot-api'
import { REGIONS } from '@prosbase/types'
import type { Region } from '@prosbase/types'
import { redis } from '../redis.ts'

const API_KEY = process.env.RIOT_API_KEY!

export const ghostDiscoveryWorker = new Worker(
    'ghost-discovery',
    async () => {
        console.log('[GhostDiscovery] Scanning Challenger leaderboards')

        const regions = await db.select().from(summonerRegions)
        const regionMap = new Map(regions.map((r) => [r.region, r.id]))

        let discovered = 0

        for (const regionCode of REGIONS) {
            try {
                const league = await getChallengerLeague(regionCode, API_KEY)

                for (const entry of league.entries) {
                    const existing = await db
                        .select({ id: summoners.id })
                        .from(summoners)
                        .where(eq(summoners.encryptedSummonerId, entry.summonerId))
                        .limit(1)

                    if (existing.length > 0) continue

                    try {
                        const summonerData = await getSummonerByPuuid(
                            entry.summonerId,
                            regionCode,
                            API_KEY,
                        )

                        const account = await getAccountByPuuid(
                            summonerData.puuid,
                            API_KEY,
                            regionCode as Region,
                        )

                        const regionId = regionMap.get(regionCode)
                        if (!regionId) continue

                        await db.insert(summoners).values({
                            puuid: summonerData.puuid,
                            encryptedSummonerId: entry.summonerId,
                            gameName: account.gameName,
                            tagLine: account.tagLine,
                            summonerRegionId: regionId,
                            rank: `CHALLENGER I`,
                            leaguePoints: entry.leaguePoints,
                            peakedLp: entry.leaguePoints,
                            peakedRank: 'CHALLENGER I',
                            wins: entry.wins,
                            losses: entry.losses,
                            profileIcon: summonerData.profileIconId,
                            summonerLevel: summonerData.summonerLevel,
                        }).onConflictDoNothing()

                        discovered++
                    } catch {
                        // skip individual summoner errors
                    }
                }
            } catch {
                // skip region errors
            }
        }

        console.log(`[GhostDiscovery] Discovered ${discovered} new ghost summoners`)
    },
    { connection: redis, concurrency: 1 },
)
