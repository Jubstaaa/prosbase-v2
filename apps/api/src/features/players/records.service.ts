import { db } from '@prosbase/db'
import { and } from 'drizzle-orm'
import type { PlayerPeak } from '@prosbase/shared'
import { playerSlugIs } from '../../lib/player-slug.ts'
import { loadPeakHistory, toPeak } from './peaks.ts'
import { visiblePlayerCondition, playerNotFound } from './visibility.ts'

export async function getPlayerRecords(slug: string) {
    const player = await db.query.players.findFirst({
        where: and(playerSlugIs(slug), visiblePlayerCondition()),
    })
    if (!player) throw playerNotFound()

    const archived = (await loadPeakHistory(player.id)).filter((row) => row.splitId !== null)
    const seasonsById = new Map<
        number,
        {
            seasonId: number
            seasonName: string
            seasonOrder: number
            seasonPeak: PlayerPeak
            splits: Array<{ splitId: number; splitName: string; splitOrder: number; peak: PlayerPeak }>
        }
    >()

    for (const row of archived) {
        const season = seasonsById.get(row.seasonId!) ?? {
            seasonId: row.seasonId!,
            seasonName: row.seasonName!,
            seasonOrder: row.seasonOrder!,
            seasonPeak: toPeak(row),
            splits: [],
        }
        if (!season.splits.some((split) => split.splitId === row.splitId)) {
            season.splits.push({
                splitId: row.splitId!,
                splitName: row.splitName ?? `Split ${row.splitOrder}`,
                splitOrder: row.splitOrder!,
                peak: toPeak(row),
            })
        }
        seasonsById.set(row.seasonId!, season)
    }

    const seasonsList = [...seasonsById.values()]
        .sort((a, b) => a.seasonOrder - b.seasonOrder)
        .map((season) => ({
            ...season,
            splits: season.splits.sort((a, b) => a.splitOrder - b.splitOrder),
        }))
    const allTimePeak = toPeak(archived[0])

    return {
        playerId: player.id,
        playerSlug: player.slug,
        seasons: seasonsList,
        allTimePeak,
    }
}
