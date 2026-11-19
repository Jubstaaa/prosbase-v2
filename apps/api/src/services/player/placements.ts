import { db, playerNationalities, players, summoners } from '@prosbase/db'
import { and, desc, eq, inArray, isNotNull, isNull, type SQL } from 'drizzle-orm'
import { LRUCache } from 'lru-cache'
import { byRankThenLeaguePoints, summonerRankScore } from '../../lib/rank-score.ts'

// Placements are the same for every player, so each overview shares one ranked list per
// region instead of recomputing all pros on every request. Concurrent overviews share one
// load, and a failed load is dropped so the next request retries instead of sharing the
// failure for the whole TTL.
const PLACEMENT_TTL_MS = 60_000

type PlacementRow = Awaited<ReturnType<typeof loadPlacementRows>>[number]

// Keyed by region; '' is the global list, which loadPlacementRows reads as "no region".
const placementCache = new LRUCache<string, PlacementRow[]>({
    // summoners.region is free text, so keys are not limited to the known regions; evicting a
    // list while it loads would abort that load and fail the player page. The cap only bounds
    // memory and sits far above any real number of regions.
    max: 128,
    ttl: PLACEMENT_TTL_MS,
    fetchMethod: (region) => loadPlacementRows(region),
})

export async function getPlacementRows(region?: string | null): Promise<PlacementRow[]> {
    const rows = await placementCache.fetch(region ?? '')
    // fetch() resolves undefined only when a load is evicted mid-flight, which needs more
    // regions than the cache holds.
    if (rows === undefined) throw new Error(`Placement load for "${region}" was aborted`)
    return rows
}

async function loadPlacementRows(region?: string | null) {
    const conditions: SQL[] = [isNotNull(summoners.playerId), isNull(players.deathdate)]

    if (region) {
        conditions.push(eq(summoners.region, region))
    }

    const rows = await db
        .selectDistinctOn([summoners.playerId], {
            playerId: players.id,
            role: players.role,
            region: summoners.region,
            rankScore: summonerRankScore,
            leaguePoints: summoners.leaguePoints,
        })
        .from(summoners)
        .innerJoin(players, eq(summoners.playerId, players.id))
        .where(and(...conditions))
        .orderBy(summoners.playerId, desc(summonerRankScore), desc(summoners.leaguePoints))

    rows.sort(byRankThenLeaguePoints)

    const playerIds = rows.map((row) => row.playerId)
    const nationalities =
        playerIds.length > 0
            ? await db
                  .select({
                      playerId: playerNationalities.playerId,
                      code: playerNationalities.countryCode,
                  })
                  .from(playerNationalities)
                  .where(inArray(playerNationalities.playerId, playerIds))
            : []

    const nationalityMap = new Map<number, string[]>()
    for (const nationality of nationalities) {
        const codes = nationalityMap.get(nationality.playerId) ?? []
        codes.push(nationality.code)
        nationalityMap.set(nationality.playerId, codes)
    }

    return rows.map((row, index) => ({
        placement: index + 1,
        playerId: row.playerId,
        role: row.role?.toLowerCase() ?? null,
        region: row.region,
        countryCodes: nationalityMap.get(row.playerId) ?? [],
    }))
}

export function findPlacement(
    rows: Array<{ placement: number; playerId: number; role: string | null; countryCodes: string[] }>,
    playerId: number,
    filters: { role?: string | null; countryCode?: string | null } = {},
) {
    const filteredRows = rows.filter((row) => {
        if (filters.role && row.role !== filters.role.toLowerCase()) return false
        if (filters.countryCode && !row.countryCodes.includes(filters.countryCode)) return false
        return true
    })

    const placement = filteredRows.findIndex((row) => row.playerId === playerId)
    return placement === -1 ? null : placement + 1
}
