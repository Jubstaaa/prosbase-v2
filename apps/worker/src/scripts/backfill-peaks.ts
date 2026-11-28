import {
    db,
    peakScore,
    rankArchivedRegion,
    refreshPlayerPeaks,
    summonerArchives,
    summoners,
} from '@prosbase/db'
import { and, exists, gte, isNotNull, isNull, sql } from 'drizzle-orm'

async function main() {
    await db
        .update(summoners)
        .set({
            peakedLp: sql`COALESCE(${summoners.leaguePoints}, 0)`,
            peakedRank: sql`${summoners.rank}`,
        })
        .where(
            exists(
                db
                    .select({ id: summonerArchives.id })
                    .from(summonerArchives)
                    .where(
                        and(
                            sql`${summonerArchives.summonerId} = ${summoners.id}`,
                            gte(
                                peakScore(
                                    summonerArchives.rank,
                                    summonerArchives.peakedLp
                                ),
                                peakScore(
                                    summoners.peakedRank,
                                    summoners.peakedLp
                                )
                            )
                        )
                    )
            )
        )

    await db
        .update(summonerArchives)
        .set({ region: sql`${summoners.region}` })
        .from(summoners)
        .where(
            sql`${summoners.id} = ${summonerArchives.summonerId} AND ${isNull(summonerArchives.region)}`
        )

    const pairs = await db
        .selectDistinct({
            region: summonerArchives.region,
            splitId: summonerArchives.splitId,
        })
        .from(summonerArchives)
        .where(isNotNull(summonerArchives.region))
    for (const { region, splitId } of pairs) {
        if (region === null) continue
        await rankArchivedRegion(splitId, region)
    }
    console.log(`[BackfillPeaks] ranked ${pairs.length} split/region ladders`)

    await refreshPlayerPeaks()
    console.log('[BackfillPeaks] player peaks rebuilt')
    process.exit(0)
}

main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.stack || err.message : err)
    process.exit(1)
})
