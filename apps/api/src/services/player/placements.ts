import { db, playerNationalities, players, summoners } from '@prosbase/db'
import { and, desc, eq, inArray, isNotNull, isNull, type SQL } from 'drizzle-orm'
import { byRankThenLeaguePoints, summonerRankScore } from '../../lib/rank-score.ts'

// Placements are the same for every player, so each overview shares one ranked list per
// region instead of recomputing all pros on every request.
const PLACEMENT_TTL_MS = 60_000
const placementCache = new Map<string, { expiresAt: number; rows: ReturnType<typeof loadPlacementRows> }>()

export function getPlacementRows(region?: string | null) {
    const key = region ?? ''
    const hit = placementCache.get(key)
    if (hit && hit.expiresAt > Date.now()) return hit.rows

    const rows = loadPlacementRows(region)
    placementCache.set(key, { expiresAt: Date.now() + PLACEMENT_TTL_MS, rows })
    // Callers get the rejection through `rows`; this only drops the failed load so the next
    // request retries instead of sharing the failure for the whole TTL.
    rows.catch(() => placementCache.delete(key))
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
