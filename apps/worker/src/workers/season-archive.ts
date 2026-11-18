import { Worker } from 'bullmq'
import { db, rankArchivedRegion, splits, splitRegionWindows, summoners, summonerArchives } from '@prosbase/db'
import { eq, sql } from 'drizzle-orm'
import { redis } from '../redis.ts'

const INSERT_CHUNK = 500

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
            // One transaction per window: a crash between the archive and the peak reset
            // would otherwise leave the split archived twice over or the peaks unreset.
            const archived = await db.transaction(async (tx) => {
                const regionSummoners = await tx
                    .select({ id: summoners.id, rank: summoners.rank, peakedRank: summoners.peakedRank, peakedLp: summoners.peakedLp })
                    .from(summoners)
                    .where(eq(summoners.region, window.regionCode))

                for (let index = 0; index < regionSummoners.length; index += INSERT_CHUNK) {
                    await tx
                        .insert(summonerArchives)
                        .values(regionSummoners.slice(index, index + INSERT_CHUNK).map((summoner) => ({
                            summonerId: summoner.id,
                            splitId: currentSplit.id,
                            rank: summoner.peakedRank ?? summoner.rank,
                            peakedLp: summoner.peakedLp ?? 0,
                            region: window.regionCode,
                            createdAt: now,
                        })))
                        .onConflictDoNothing()
                }

                if (regionSummoners.length > 0) {
                    await rankArchivedRegion(currentSplit.id, window.regionCode, tx)

                    // The archived split owns those peaks now; the next split starts from today's rank.
                    await tx.update(summoners)
                        .set({ peakedRank: sql`${summoners.rank}`, peakedLp: sql`COALESCE(${summoners.leaguePoints}, 0)` })
                        .where(eq(summoners.region, window.regionCode))
                }

                await tx.update(splitRegionWindows)
                    .set({
                        isArchived: true,
                        archivedAt: now,
                        updatedAt: now,
                    })
                    .where(eq(splitRegionWindows.id, window.id))

                return regionSummoners.length
            })

            console.log(`[SeasonArchive] Archived ${archived} summoners for ${window.regionCode} in split ${currentSplit.id}`)
        }
    },
    { connection: redis, concurrency: 1 },
)
