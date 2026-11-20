import { db, peakScore, rankArchivedRegion, refreshPlayerPeaks, summonerArchives, summoners } from '@prosbase/db'
import { and, exists, gte, isNotNull, isNull, sql } from 'drizzle-orm'

// One-off: archives written before region tracking get the account's current region,
// then every archived split is ranked and player peaks are rebuilt from the archives.
async function main() {
    // Live peaks were never reset at split end, and each archive copied that running max.
    // A live peak no higher than an archived one therefore predates the last archive, so
    // the running split falls back to today's rank; a higher one was set since and stays.
    await db
        .update(summoners)
        .set({ peakedRank: sql`${summoners.rank}`, peakedLp: sql`COALESCE(${summoners.leaguePoints}, 0)` })
        .where(
            exists(
                db
                    .select({ id: summonerArchives.id })
                    .from(summonerArchives)
                    .where(
                        and(
                            sql`${summonerArchives.summonerId} = ${summoners.id}`,
                            gte(
                                peakScore(summonerArchives.rank, summonerArchives.peakedLp),
                                peakScore(summoners.peakedRank, summoners.peakedLp),
                            ),
                        ),
                    ),
            ),
        )

    await db
        .update(summonerArchives)
        .set({ region: sql`${summoners.region}` })
        .from(summoners)
        .where(sql`${summoners.id} = ${summonerArchives.summonerId} AND ${isNull(summonerArchives.region)}`)

    const pairs = await db
        .selectDistinct({ splitId: summonerArchives.splitId, region: summonerArchives.region })
        .from(summonerArchives)
        .where(isNotNull(summonerArchives.region))
    for (const { splitId, region } of pairs) await rankArchivedRegion(splitId, region!)
    console.log(`[BackfillPeaks] ranked ${pairs.length} split/region ladders`)

    await refreshPlayerPeaks()
    console.log('[BackfillPeaks] player peaks rebuilt')
    process.exit(0)
}

main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.stack || err.message : err)
    process.exit(1)
})
