import { Worker } from 'bullmq'
import { db, summoners, summonerRegions, nameChangeLogs } from '@prosbase/db'
import { eq, isNotNull, and } from 'drizzle-orm'
import { getAccountByPuuid } from '@prosbase/riot-api'
import type { Region } from '@prosbase/types'
import { redis } from '../redis.ts'

const API_KEY = process.env.RIOT_API_KEY!

export const nameChangeWorker = new Worker(
    'name-change',
    async () => {
        console.log('[NameChange] Checking for name changes')

        const allSummoners = await db
            .select({
                id: summoners.id,
                puuid: summoners.puuid,
                gameName: summoners.gameName,
                tagLine: summoners.tagLine,
                region: summonerRegions.region,
            })
            .from(summoners)
            .innerJoin(summonerRegions, eq(summoners.summonerRegionId, summonerRegions.id))
            .where(and(isNotNull(summoners.playerId), isNotNull(summoners.puuid)))

        let changes = 0

        for (const summoner of allSummoners) {
            try {
                const account = await getAccountByPuuid(
                    summoner.puuid!,
                    API_KEY,
                    summoner.region as Region,
                )

                const nameChanged = account.gameName !== summoner.gameName
                const tagChanged = account.tagLine !== summoner.tagLine

                if (nameChanged || tagChanged) {
                    await db.insert(nameChangeLogs).values({
                        oldGameName: summoner.gameName ?? '',
                        oldTagLine: summoner.tagLine ?? '',
                        newGameName: account.gameName,
                        newTagLine: account.tagLine,
                        summonerId: summoner.id,
                    })

                    await db
                        .update(summoners)
                        .set({
                            gameName: account.gameName,
                            tagLine: account.tagLine,
                            updatedAt: new Date(),
                        })
                        .where(eq(summoners.id, summoner.id))

                    changes++
                    console.log(`[NameChange] ${summoner.gameName}#${summoner.tagLine} → ${account.gameName}#${account.tagLine}`)
                }
            } catch {
                // skip
            }
        }

        console.log(`[NameChange] Detected ${changes} name changes`)
    },
    { connection: redis, concurrency: 1 },
)
