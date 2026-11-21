import { Worker } from 'bullmq'
import type { ConnectionOptions } from 'bullmq'
import {
    db as defaultDb,
    rankArchivedRegion as defaultRankArchivedRegion,
    splits,
    splitRegionWindows,
    summoners,
    summonerArchives,
} from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { eq, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit'
import { createLogger } from '../runtime/logger.ts'
import { QUEUE_NAMES } from '../queues.ts'

const log = createLogger('season-archive')

const INSERT_CHUNK = 500

export interface SeasonArchiveDeps {
    db: Database
    rankArchivedRegion: (splitId: number, region: string, executor: Pick<Database, 'execute'>) => Promise<void>
}

const defaultDeps: SeasonArchiveDeps = { db: defaultDb, rankArchivedRegion: defaultRankArchivedRegion }

export async function processSeasonArchive(deps: Partial<SeasonArchiveDeps> = {}) {
    const { db, rankArchivedRegion } = { ...defaultDeps, ...deps }
    log.debug('Starting archive cycle')
    const currentSplit = await db.query.splits.findFirst({
        where: eq(splits.isCurrent, true),
        with: {
            regionWindows: true,
        },
    })

    if (!currentSplit) {
        log.info('No current split configured')
        return
    }

    const now = new Date()
    const dueWindows = (currentSplit.regionWindows ?? []).filter(
        (window) => !window.isArchived && window.endAt && new Date(window.endAt) <= now,
    )

    if (dueWindows.length === 0) {
        log.debug('No due region windows found')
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

            for (const group of chunk(regionSummoners, INSERT_CHUNK)) {
                await tx
                    .insert(summonerArchives)
                    .values(
                        group.map((summoner) => ({
                            summonerId: summoner.id,
                            splitId: currentSplit.id,
                            rank: summoner.peakedRank ?? summoner.rank,
                            peakedLp: summoner.peakedLp ?? 0,
                            region: window.regionCode,
                            createdAt: now,
                        })),
                    )
                    .onConflictDoNothing()
            }

            if (regionSummoners.length > 0) {
                await rankArchivedRegion(currentSplit.id, window.regionCode, tx)

                // The archived split owns those peaks now; the next split starts from today's rank.
                await tx
                    .update(summoners)
                    .set({ peakedRank: sql`${summoners.rank}`, peakedLp: sql`COALESCE(${summoners.leaguePoints}, 0)` })
                    .where(eq(summoners.region, window.regionCode))
            }

            await tx
                .update(splitRegionWindows)
                .set({
                    isArchived: true,
                    archivedAt: now,
                    updatedAt: now,
                })
                .where(eq(splitRegionWindows.id, window.id))

            return regionSummoners.length
        })

        log.info(
            { archived, region: window.regionCode, splitId: currentSplit.id },
            `Archived ${archived} summoners for ${window.regionCode} in split ${currentSplit.id}`,
        )
    }
}

export function createSeasonArchiveWorker(connection: ConnectionOptions) {
    return new Worker(QUEUE_NAMES.seasonArchive, () => processSeasonArchive(), { connection, concurrency: 1 })
}
