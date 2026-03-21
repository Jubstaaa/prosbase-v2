import { Worker } from 'bullmq'
import { db, summoners } from '@prosbase/db'
import { eq, and } from 'drizzle-orm'
import { redis } from '../redis.ts'

export const seasonArchiveWorker = new Worker(
    'season-archive',
    async () => {
        console.log('[SeasonArchive] Starting archive cycle')
        // Logic using fixed season/split constants
    },
    { connection: redis, concurrency: 1 },
)
