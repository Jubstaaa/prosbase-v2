import { Worker } from 'bullmq'
import { db, summoners } from '@prosbase/db'
import { eq, and } from 'drizzle-orm'
import { redis } from '../redis.ts'
import { getSummonerByPuuid } from '@prosbase/riot-api'

export const nameChangeWorker = new Worker(
    'name-change',
    async () => {
        console.log('[NameChange] Starting check cycle')

        const activeSummoners = await db.select().from(summoners)

        for (const s of activeSummoners) {
            try {
                const riotSummoner = await getSummonerByPuuid(s.id, s.region)
                // Check for name changes logic
            } catch (err: any) {
                console.error(`[NameChange] Error for ${s.gameName}:`, err.message)
            }
        }
    },
    { connection: redis, concurrency: 1 },
)
