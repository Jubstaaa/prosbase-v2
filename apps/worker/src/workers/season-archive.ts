import type { Database } from '@prosbase/db'
import type { ConnectionOptions } from 'bullmq'

import {
    db as defaultDb,
    rankArchivedRegion as defaultRankArchivedRegion,
    splitRegionWindows,
    splits,
    summonerArchives,
    summoners,
} from '@prosbase/db'
import { Worker } from 'bullmq'
import { eq, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit'

import { QUEUE_NAMES } from '../queues.ts'
import { createLogger } from '../runtime/logger.ts'

const log = createLogger('season-archive')

const INSERT_CHUNK = 500

export interface SeasonArchiveDeps {
    db: Database
    rankArchivedRegion: (
        splitId: number,
        region: string,
        executor: Pick<Database, 'execute'>
    ) => Promise<void>
}

const defaultDeps: SeasonArchiveDeps = {
    db: defaultDb,
    rankArchivedRegion: defaultRankArchivedRegion,
}

export function createSeasonArchiveWorker(connection: ConnectionOptions) {
    return new Worker(QUEUE_NAMES.seasonArchive, () => processSeasonArchive(), {
        concurrency: 1,
        connection,
    })
}

export async function processSeasonArchive(
    deps: Partial<SeasonArchiveDeps> = {}
) {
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
    const dueWindows = currentSplit.regionWindows.filter(
        window =>
            !window.isArchived && window.endAt && new Date(window.endAt) <= now
    )

    if (dueWindows.length === 0) {
        log.debug('No due region windows found')
        return
    }

    for (const window of dueWindows) {
        const archived = await db.transaction(async tx => {
            const regionSummoners = await tx
                .select({
                    id: summoners.id,
                    peakedLp: summoners.peakedLp,
                    peakedRank: summoners.peakedRank,
                    rank: summoners.rank,
                })
                .from(summoners)
                .where(eq(summoners.region, window.regionCode))

            for (const group of chunk(regionSummoners, INSERT_CHUNK)) {
                await tx
                    .insert(summonerArchives)
                    .values(
                        group.map(summoner => ({
                            createdAt: now,
                            peakedLp: summoner.peakedLp ?? 0,
                            rank: summoner.peakedRank ?? summoner.rank,
                            region: window.regionCode,
                            splitId: currentSplit.id,
                            summonerId: summoner.id,
                        }))
                    )
                    .onConflictDoNothing()
            }

            if (regionSummoners.length > 0) {
                await rankArchivedRegion(currentSplit.id, window.regionCode, tx)

                await tx
                    .update(summoners)
                    .set({
                        peakedLp: sql`COALESCE(${summoners.leaguePoints}, 0)`,
                        peakedRank: sql`${summoners.rank}`,
                    })
                    .where(eq(summoners.region, window.regionCode))
            }

            await tx
                .update(splitRegionWindows)
                .set({
                    archivedAt: now,
                    isArchived: true,
                    updatedAt: now,
                })
                .where(eq(splitRegionWindows.id, window.id))

            return regionSummoners.length
        })

        log.info(
            { archived, region: window.regionCode, splitId: currentSplit.id },
            `Archived ${archived} summoners for ${window.regionCode} in split ${currentSplit.id}`
        )
    }
}
