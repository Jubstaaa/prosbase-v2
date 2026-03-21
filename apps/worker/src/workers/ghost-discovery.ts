import { Worker } from 'bullmq'
import { db, summoners, summonerRegions } from '@prosbase/db'
import { eq } from 'drizzle-orm'
import {
    getChallengerLeague,
    getGrandmasterLeague,
    getMasterLeague,
    getSummonerBySummonerId,
    getAccountByPuuid,
} from '@prosbase/riot-api'
import { REGIONS } from '@prosbase/types'
import type { Region } from '@prosbase/types'
import { redis } from '../redis.ts'

const API_KEY = process.env.RIOT_API_KEY!

export const ghostDiscoveryWorker = new Worker(
    'ghost-discovery',
    async () => {
        console.log('[GhostDiscovery] Scanning Master+ leaderboards')

        const regions = await db.select().from(summonerRegions)
        const regionMap = new Map(regions.map((r) => [r.region, r.id]))

        let discovered = 0
        let skipped = 0

        for (const regionCode of REGIONS) {
            const regionId = regionMap.get(regionCode)
            if (!regionId) continue

            const tiers = [
                { fn: getChallengerLeague, tier: 'CHALLENGER' },
                { fn: getGrandmasterLeague, tier: 'GRANDMASTER' },
                { fn: getMasterLeague, tier: 'MASTER' },
            ]

            for (const { fn, tier } of tiers) {
                try {
                    const league = await fn(regionCode, API_KEY)

                    for (const entry of league.entries) {
                        const existing = await db
                            .select({ id: summoners.id })
                            .from(summoners)
                            .where(eq(summoners.encryptedSummonerId, entry.summonerId))
                            .limit(1)

                        if (existing.length > 0) {
                            skipped++
                            continue
                        }

                        try {
                            const summonerData = await getSummonerBySummonerId(
                                entry.summonerId,
                                regionCode,
                                API_KEY,
                            )

                            const account = await getAccountByPuuid(
                                summonerData.puuid,
                                API_KEY,
                                regionCode as Region,
                            )

                            await db.insert(summoners).values({
                                puuid: summonerData.puuid,
                                encryptedSummonerId: entry.summonerId,
                                gameName: account.gameName,
                                tagLine: account.tagLine,
                                summonerRegionId: regionId,
                                rank: `${tier} I`,
                                leaguePoints: entry.leaguePoints,
                                peakedLp: entry.leaguePoints,
                                peakedRank: `${tier} I`,
                                peakedWins: entry.wins,
                                peakedLosses: entry.losses,
                                wins: entry.wins,
                                losses: entry.losses,
                                profileIcon: summonerData.profileIconId,
                                summonerLevel: summonerData.summonerLevel,
                            }).onConflictDoNothing()

                            discovered++
                        } catch {
                            continue
                        }
                    }

                    console.log(`[GhostDiscovery] ${regionCode} ${tier}: ${league.entries.length} entries`)
                } catch (err: any) {
                    console.error(`[GhostDiscovery] ${regionCode} ${tier} failed: ${err.message}`)
                }
            }
        }

        console.log(`[GhostDiscovery] Discovered ${discovered} new summoners (${skipped} already known)`)
    },
    { connection: redis, concurrency: 1 },
)
