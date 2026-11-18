import { Worker } from 'bullmq'
import { db, summoners } from '@prosbase/db'
import { inArray, sql } from 'drizzle-orm'
import { redis } from '../redis.ts'
import { cacheRedis } from '../data-redis.ts'
import { getChallengerLeague, getGrandmasterLeague, getAccountByPuuid, getSummonerByPuuid } from '@prosbase/riot-api'
import { SUMMONER_REGIONS } from '@prosbase/types'

const LOOKUP_CHUNK = 1000
const UPSERT_CHUNK = 200
const NEW_ACCOUNT_PARALLEL = 12

type SummonerRow = typeof summoners.$inferInsert

async function findKnown(puuids: string[]) {
    const known = new Map<string, { gameName: string; tagLine: string; profileIcon: number | null; summonerLevel: number | null; region: string }>()

    for (let index = 0; index < puuids.length; index += LOOKUP_CHUNK) {
        const rows = await db
            .select({
                id: summoners.id,
                gameName: summoners.gameName,
                tagLine: summoners.tagLine,
                profileIcon: summoners.profileIcon,
                summonerLevel: summoners.summonerLevel,
                region: summoners.region,
            })
            .from(summoners)
            .where(inArray(summoners.id, puuids.slice(index, index + LOOKUP_CHUNK)))

        for (const row of rows) known.set(row.id, row)
    }

    return known
}

async function upsertRows(rows: SummonerRow[]) {
    for (let index = 0; index < rows.length; index += UPSERT_CHUNK) {
        await db
            .insert(summoners)
            .values(rows.slice(index, index + UPSERT_CHUNK))
            .onConflictDoUpdate({
                target: summoners.id,
                set: {
                    gameName: sql`excluded.game_name`,
                    tagLine: sql`excluded.tag_line`,
                    profileIcon: sql`excluded.profile_icon`,
                    summonerLevel: sql`excluded.summoner_level`,
                    region: sql`excluded.region`,
                    rank: sql`excluded.rank`,
                    leaguePoints: sql`excluded.league_points`,
                    wins: sql`excluded.wins`,
                    losses: sql`excluded.losses`,
                    peakedLp: sql`GREATEST(${summoners.peakedLp}, excluded.league_points)`,
                    updatedAt: new Date(),
                },
            })
    }
}

export const leaderboardUpdateWorker = new Worker(
    'leaderboard-update',
    async () => {
        console.log('[Leaderboard] Starting update cycle')

        for (const region of SUMMONER_REGIONS) {
            try {
                const [challenger, grandmaster] = await Promise.all([
                    getChallengerLeague(region.code),
                    getGrandmasterLeague(region.code),
                ])

                // A puuid can briefly appear in both tiers while Riot settles a promotion.
                // Deduping keeps the bulk upsert from touching the same row twice, which
                // Postgres rejects outright.
                const entries = [...new Map(
                    [
                        ...challenger.entries.map((entry) => ({ ...entry, rankLabel: 'CHALLENGER I' })),
                        ...grandmaster.entries.map((entry) => ({ ...entry, rankLabel: 'GRANDMASTER I' })),
                    ]
                        .filter((entry) => entry.puuid)
                        .map((entry) => [entry.puuid, entry] as const),
                ).values()]

                // Rank, LP and W/L already come inside the league entry. Riot is only needed
                // for identity (name, icon, level), so known puuids skip the API entirely.
                const known = await findKnown(entries.map((entry) => entry.puuid))

                const rows: SummonerRow[] = []
                const newEntries: typeof entries = []

                for (const entry of entries) {
                    const existing = known.get(entry.puuid)

                    if (!existing) {
                        newEntries.push(entry)
                        continue
                    }

                    rows.push({
                        id: entry.puuid,
                        gameName: existing.gameName,
                        tagLine: existing.tagLine,
                        profileIcon: existing.profileIcon,
                        summonerLevel: existing.summonerLevel,
                        // Found on this region's ladder, so this is where it plays now,
                        // even if the stored region predates a transfer.
                        region: region.code,
                        rank: entry.rankLabel,
                        leaguePoints: entry.leaguePoints,
                        wins: entry.wins,
                        losses: entry.losses,
                        peakedLp: entry.leaguePoints,
                        peakedRank: entry.rankLabel,
                    })
                }

                let errors = 0

                for (let index = 0; index < newEntries.length; index += NEW_ACCOUNT_PARALLEL) {
                    const chunk = newEntries.slice(index, index + NEW_ACCOUNT_PARALLEL)
                    const results = await Promise.allSettled(chunk.map(async (entry) => {
                        const [account, summoner] = await Promise.all([
                            getAccountByPuuid(entry.puuid, region.region),
                            getSummonerByPuuid(entry.puuid, region.region),
                        ])

                        return {
                            id: entry.puuid,
                            gameName: account.gameName,
                            tagLine: account.tagLine,
                            profileIcon: summoner.profileIconId,
                            summonerLevel: summoner.summonerLevel,
                            region: region.code,
                            rank: entry.rankLabel,
                            leaguePoints: entry.leaguePoints,
                            wins: entry.wins,
                            losses: entry.losses,
                            peakedLp: entry.leaguePoints,
                            peakedRank: entry.rankLabel,
                            identityCheckedAt: new Date(),
                        } satisfies SummonerRow
                    }))

                    for (const result of results) {
                        if (result.status === 'fulfilled') rows.push(result.value)
                        else errors++
                    }
                }

                await upsertRows(rows)

                console.log(`[Leaderboard] ${region.code}: ${rows.length} upserted (${newEntries.length - errors} new), ${errors} errors`)
            } catch (err: any) {
                console.error(`[Leaderboard] Error for ${region.code}:`, err.cause?.message ?? err.message)
            }
        }

        for await (const keys of cacheRedis.scanStream({ match: 'leaderboard:*', count: 500 })) {
            if (keys.length > 0) await cacheRedis.unlink(...keys)
        }

        await db.execute(sql`
            UPDATE players p SET peak_lp = COALESCE((
                SELECT MAX(CASE s.rank
                    WHEN 'CHALLENGER I' THEN 30000
                    WHEN 'GRANDMASTER I' THEN 20000
                    WHEN 'MASTER I' THEN 10000
                    ELSE 0 END + COALESCE(s.league_points, 0))
                FROM summoners s WHERE s.player_id = p.id
            ), 0)
        `)
    },
    { connection: redis, concurrency: 1, lockDuration: 600000, lockRenewTime: 300000 },
)
