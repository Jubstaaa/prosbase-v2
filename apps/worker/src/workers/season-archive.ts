import { Worker } from 'bullmq'
import { db, rankArchivedRegion, splits, splitRegionWindows, summoners, summonerArchives } from '@prosbase/db'
import { eq, and, sql } from 'drizzle-orm'
import { redis } from '../redis.ts'

export const seasonArchiveWorker = new Worker(
    'season-archive',
    async () => {
        console.log('[SeasonArchive] Starting archive cycle')
        const currentSplit = await db.query.splits.findFirst({
            where: eq(splits.isCurrent, true),
            with: {
                regionWindows: true,
            },
        })

        if (!currentSplit) {
            console.log('[SeasonArchive] No current split configured')
            return
        }

        const now = new Date()
        const dueWindows = (currentSplit.regionWindows ?? []).filter((window) =>
            !window.isArchived && window.endAt && new Date(window.endAt) <= now,
        )

        if (dueWindows.length === 0) {
            console.log('[SeasonArchive] No due region windows found')
            return
        }

        for (const window of dueWindows) {
            const regionSummoners = await db.query.summoners.findMany({
                where: and(eq(summoners.region, window.regionCode)),
            })

            if (regionSummoners.length === 0) {
                await db.update(splitRegionWindows)
                    .set({
                        isArchived: true,
                        archivedAt: now,
                        updatedAt: now,
                    })
                    .where(eq(splitRegionWindows.id, window.id))
                continue
            }

            for (const summoner of regionSummoners) {
                await db.insert(summonerArchives).values({
                    summonerId: summoner.id,
                    splitId: currentSplit.id,
                    rank: summoner.peakedRank ?? summoner.rank,
                    peakedLp: summoner.peakedLp ?? 0,
                    region: window.regionCode,
                    createdAt: now,
                }).onConflictDoNothing()
            }

            await rankArchivedRegion(currentSplit.id, window.regionCode)

            // The archived split owns those peaks now; the next split starts from today's rank.
            await db.update(summoners)
                .set({ peakedRank: sql`${summoners.rank}`, peakedLp: sql`COALESCE(${summoners.leaguePoints}, 0)` })
                .where(eq(summoners.region, window.regionCode))

            await db.update(splitRegionWindows)
                .set({
                    isArchived: true,
                    archivedAt: now,
                    updatedAt: now,
                })
                .where(eq(splitRegionWindows.id, window.id))

            console.log(`[SeasonArchive] Archived ${regionSummoners.length} summoners for ${window.regionCode} in split ${currentSplit.id}`)
        }
    },
    { connection: redis, concurrency: 1 },
)
