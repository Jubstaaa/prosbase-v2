import { Worker } from 'bullmq'
import { db, summoners } from '@prosbase/db'
import { eq, and } from 'drizzle-orm'
import { redis } from '../redis.ts'
import { SUMMONER_REGIONS } from '@prosbase/types'

export const ghostDiscoveryWorker = new Worker(
    'ghost-discovery',
    async () => {
        console.log('[GhostDiscovery] Starting discovery cycle')

        for (const region of SUMMONER_REGIONS) {
            console.log(`[GhostDiscovery] Scanning ${region.code}...`)
        }
    },
    { connection: redis, concurrency: 1 },
)
